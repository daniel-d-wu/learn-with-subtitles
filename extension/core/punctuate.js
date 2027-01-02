// Punctuation for automatic subtitles that have none (since v0.96.0), through our own small server (server/punctuate/).
// Only when "Add missing punctuation" is on in Settings (settings.punctuation). Off at first.
// Sent, part by part: the part being watched and at most three ahead. One at a time, each chosen by where the video is then: nothing waits
// to be sent, so after a skip, on another video or with the switch off, nothing of the old place follows.
// What is sent: the language and the words of the subtitles. Not the video, its title or a name.
// The words stay YouTube's: only signs (. , ? ! …) and capitals are taken from the answer, word by word.
// youtube.js decides when (punctuateNext), background.js is the only one that sends.
// Kept on this computer, `punct:<id of the track>`: { rec: 'punct', n: words of the track, parts: [[number of the first word, "the words with signs"]] },
// next to the track, which itself stays as YouTube sent it. Never synced, not exported. punctCount: { day, n } = words sent today.
(function (g) {
  'use strict';
  const LANGS = ['de', 'es'];
  const URL = 'https://lomb-punctuate.flag-inbox.workers.dev/v1/punctuate';
  const PART = 130, LOOK = 30, AHEAD = 3, MAX_TEXT = 1500, A_DAY = 25000, WAIT = 20000, SAME = .9;

  const core = w => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}$€%]/gu, '');
  const ends = w => /[.!?…]$/.test(w);
  const canLang = lang => LANGS.includes(lang);
  // Has the track too few signs to tell its sentences? Under 15 % of its lines have one. "[Musik]" doesn't count.
  function needs(cues) {
    const said = cues.filter(c => core(c.t.replace(/\[[^\]]*\]/g, '')));
    return said.length > 0 && said.filter(c => /[.!?…]/.test(c.t)).length < said.length * .15;
  }
  // A line in pieces: its words, and what isn't said ("[Musik]", "♪", ">>") in between.
  const piecesOf = t => [...t.matchAll(/\[[^\]]*\]|[^\s[]+|\[/g)].map(m => m[0]);
  const isSaid = x => !x.startsWith('[') && !!core(x);
  const wordsOf = cues => cues.flatMap((c, i) => piecesOf(c.t).filter(isSaid).map(w => ({ w, i })));

  // The longest run of equal words in both, in order: for each old word the new one, or null.
  function align(a, b) {
    const A = a.map(core), B = b.map(core), L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] && A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = a.map(() => null);
    for (let i = 0, j = 0; i < A.length && j < B.length;) if (A[i] && A[i] === B[j]) out[i++] = b[j++]; else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    return out;
  }
  // The old word with the capitals and the signs of the new one, and nothing else of it.
  const LETTER = /[\p{L}\p{M}\p{N}]/u, EDGE = /^[¿¡.,?!;:…]+|[.,?!;:…]+$/gu;
  function dress(old, now) {
    const to = [...now].filter(x => LETTER.test(x)), from = [...old].filter(x => LETTER.test(x));
    let k = 0;
    const same = to.length === from.length && to.every((x, i) => x.toLowerCase() === from[i].toLowerCase());
    const word = [...old.replace(EDGE, '')].map(x => same && LETTER.test(x) ? to[k++] : x).join('');
    const before = (/^[^\p{L}\p{N}]*/u.exec(now)[0].match(/[¿¡]/g) || []).join('').slice(0, 2);
    const after = (/[^\p{L}\p{M}\p{N}$€%]*$/u.exec(now)[0].match(/[.,?!;:…]/g) || []).join('');
    return before + word + (after === '...' ? '…' : after.slice(0, 2) || (/[.,?!;:…]+$/.exec(old) || [''])[0]);
  }
  // What a part becomes. words: the ones that were sent; last: the track ends with them. -> { upto, words: with signs, or null: stays as it is }
  // It is cut at the last full sentence, and the next part starts behind it: no made-up stop at a seam.
  function take(words, text, last) {
    const now = align(words, String(text || '').split(/\s+/).filter(Boolean)), same = now.filter(Boolean).length / words.length;
    let upto = last ? words.length : Math.min(PART, words.length);
    if (same < SAME) return { upto, words: null };
    const done = words.map((w, k) => now[k] ? dress(w, now[k]) : w);
    if (!last) for (let k = upto - 1; k > PART / 3; k--) if (ends(done[k])) { upto = k + 1; break; }
    return { upto, words: done.slice(0, upto) };
  }

  // Is one of these words, in the lines first..last, the one that was in `line` at about t seconds? The lines may have been cut differently
  // then, and without signs. So the line is looked for by its words, the place nearest to t.
  function sameMoment(cues, first, last, words, line, t) {
    const all = wordsOf(cues), keys = all.map(x => core(x.w)), old = wordsOf([{ t: String(line || '').split(' … ')[0] }]).map(x => core(x.w)), mine = words.map(core).filter(Boolean);
    if (!old.length || !mine.length) return false;
    let at = -1, far = Infinity;
    for (let k = 0; k + old.length <= keys.length; k++) {
      if (keys[k] !== old[0] || !old.every((w, n) => keys[k + n] === w)) continue;
      const c = cues[all[k].i], d = t == null ? 0 : t < c.s ? c.s - t : t > c.e ? t - c.e : 0;
      if (d < far) { far = d; at = k; }
    }
    return at >= 0 && old.some((w, n) => mine.includes(w) && all[at + n].i >= first && all[at + n].i <= last);
  }
  const samePlain = (a, b) => { const x = wordsOf([{ t: a }]).map(y => core(y.w)).join(' '); return !!x && x === wordsOf([{ t: b }]).map(y => core(y.w)).join(' '); };

  // The state of one track: which of its words have been looked at, and what they became.
  function track(cues, kept) {
    const words = wordsOf(cues), now = new Array(words.length).fill(undefined);      // the word with signs; undefined: not looked at yet
    const put = (at, list) => list.forEach((w, k) => { if (at + k < words.length) now[at + k] = w; });
    const fits = (at, list) => list.every((w, k) => words[at + k] && core(words[at + k].w) === core(w));
    if (kept && kept.rec === 'punct' && kept.n === words.length && Array.isArray(kept.parts)) {
      for (const [at, text] of kept.parts) { const list = String(text).split(' '); if (Number.isInteger(at) && at >= 0 && fits(at, list)) put(at, list); }
    }
    return {
      n: words.length, put,
      any: () => now.some((w, k) => w && w !== words[k].w),
      done: () => now.every(Boolean),
      // The next part for somebody watching raw line i, or null: enough is ready.
      next(i) {
        let pos = words.findIndex(x => x.i >= i);
        if (pos < 0) return null;
        let at = pos;
        while (at < words.length && now[at]) at++;
        if (at === words.length || at - pos >= AHEAD * PART) return null;
        let to = Math.min(words.length, at + PART + LOOK);
        const text = () => words.slice(at, to).map(x => x.w).join(' ');
        while (to > at + 1 && text().length > MAX_TEXT) to--;
        return { at, words: words.slice(at, to).map(x => x.w), last: to === words.length };
      },
      // The lines with their signs. only: a list of parts { at, n }; without it all of them.
      cues(shown = now) {
        let k = 0;
        return cues.map(c => {
          let changed = false;
          const t = piecesOf(c.t).map(x => { if (!isSaid(x)) return x; const w = shown[k++]; if (w && w !== x) { changed = true; return w; } return x; }).join(' ');
          return changed ? Object.assign({}, c, { t }) : c;
        });
      },
      words: now,
      record() {
        const parts = [];
        for (let a = 0; a < now.length; a++) { if (!now[a]) continue; let b = a; while (now[b]) b++; parts.push([a, now.slice(a, b).join(' ')]); a = b; }
        return { rec: 'punct', n: words.length, parts };
      },
    };
  }

  // The sending side. count: { get() -> { day, n } or undefined, set(v) }; today() -> '2027-01-01' (local day).
  // ask(lang, words) -> { text } or { error: 'day' (today's words are used up) | 'no' (the server could do nothing with it) | 'later' }
  function create({ count, today, url = URL, fetch = (...a) => g.fetch(...a) }) {
    let turn = Promise.resolve();
    const inTurn = fn => { const p = turn.then(fn); turn = p.catch(() => {}); return p; };
    const room = n => inTurn(async () => {
      const c = await count.get(), day = today(), had = c && c.day === day && c.n > 0 ? c.n : 0;
      if (had + n > A_DAY) return false;
      await count.set({ day, n: had + n });
      return true;
    });
    return async function ask(lang, words) {
      if (!canLang(lang) || !Array.isArray(words) || !words.length || words.length > PART + LOOK || !words.every(w => typeof w === 'string')) return { error: 'no' };
      const text = words.join(' ');
      if (text.length > MAX_TEXT) return { error: 'no' };
      try {
        if (!await room(words.length)) return { error: 'day' };
        const r = await fetch(url, { method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT),
          headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang, text }) });
        if (r.status === 502 || r.status === 400) return { error: 'no' };
        const got = r.ok ? (await r.json()).text : '';
        return typeof got === 'string' && got ? { text: got } : { error: 'later' };
      } catch { return { error: 'later' }; }       // no internet, too slow, or not an answer
    };
  }
  g.LombPunctuate = { create, track, take, align, dress, needs, canLang, wordsOf, sameMoment, samePlain, LANGS, PART, LOOK, AHEAD, A_DAY, MAX_TEXT };
})(typeof globalThis !== 'undefined' ? globalThis : self);
