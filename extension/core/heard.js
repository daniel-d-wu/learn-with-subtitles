// What counts as heard (ops/pm/specs/heard-count.md, since v0.21.0): a subtitle line counts once a day, when at least half of
// its time played with the sound on. Replays on the same day add nothing; another day counts again; muted lines never count.
// Shared by the YouTube script (recording), the popup and the dashboard (counting), so that all of them agree.
//
// A viewing record keeps plays: [[start, end, sound], …], the stretches played, in order and not merged (sound 1 = on, 0 = muted).
// A new stretch starts at every jump and every mute or unmute; a pause does not start one. Replays stay in the record.
// Records from before v0.21.0 have only merged ranges: there, any overlap counts as heard, unless nearly all of it was muted.
(function (g) {
  'use strict';
  const PART = 0.5, EPS = 0.02;                 // EPS: plays are rounded to 1/100 s
  const RESUME_GAP = 0.5;                       // going on after a pause: the first moment is not measured
  const MUTED_PART = 0.9;                       // older records: muted for this much of the time = not heard
  const NEW_RULE = 'v2', OLD_RULE = 'before_0.21.0';

  // Writes the stretches into `plays`. played(): the video ran from a to b; seek(): the user jumped; landed(): the position
  // after a jump or a pause is known; cut(): stop the stretch (an ad, another video).
  function recorder(plays) {
    let cur = null, jumping = false;
    return {
      played(a, b, sound) {
        const on = sound ? 1 : 0;
        if (jumping) { jumping = false; cur = null; return; }          // a and b are on both sides of the jump
        if (cur && (cur[2] !== on || a < cur[1] - EPS || a > cur[1] + RESUME_GAP)) cur = null;
        if (cur) cur[1] = b; else plays.push(cur = [a, b, on]);
      },
      seek() { jumping = true; cur = null; },
      landed() { jumping = false; },
      cut() { jumping = false; cur = null; },
    };
  }
  const r2 = x => Math.round(x * 100) / 100;
  const stored = plays => plays.map(([a, b, on]) => [r2(a), r2(b), on]).filter(([a, b]) => b > a);

  // Stretches as a sorted list without overlaps; gaps stay gaps.
  function union(list) {
    const out = [];
    for (const [a, b] of list.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
      const last = out[out.length - 1];
      if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]);
    }
    return out;
  }
  // Seconds of [s, e] inside a union.
  function covered(u, s, e) {
    let lo = 0, hi = u.length, sum = 0;
    while (lo < hi) { const m = (lo + hi) >> 1; if (u[m][1] <= s) lo = m + 1; else hi = m; }
    for (; lo < u.length && u[lo][0] < e; lo++) sum += Math.min(e, u[lo][1]) - Math.max(s, u[lo][0]);
    return sum;
  }

  const base = l => String(l || '').split('-')[0].toLowerCase();
  // The caption track of a viewing, out of the tracks stored for that video.
  const trackOf = (x, list) => (list = list || []).find(t => t.lang === x.track_lang && t.kind === x.track_kind) ||
    list.find(t => t.kind !== 'asr' && t.lang && x.audio_lang && base(t.lang) === base(x.audio_lang)) || list.find(t => t.kind === 'asr') || null;
  const langOf = (x, tr) => base(x.audio_lang || (tr && (tr.audio_lang || tr.lang)) || x.track_lang);

  // All viewings of one video on one day, taken together -> [{ day, lang, content_id, last, lines }]
  //   last = the latest of the viewings, track = the subtitles used, lines = [{ cue: [start, end, text], i: its number, heard, shown, rule }] (only lines that were shown)
  function perDay(exps, tracks) {
    const groups = new Map();
    for (const x of exps) {
      const tr = trackOf(x, tracks[x.content_id]), lang = langOf(x, tr), day = x.watched_on || '';
      const key = [day, lang, x.content_id].join('|'), at = String(x.t_end || x.t_start || day);
      const d = groups.get(key) || groups.set(key, { day, lang, content_id: x.content_id, last: null, at: '', track: null, trackAt: '', views: [] }).get(key);
      d.views.push(x);
      if (!d.last || at > d.at) { d.last = x; d.at = at; }
      if (tr && Array.isArray(tr.cues) && (!d.track || at > d.trackAt)) { d.track = tr; d.trackAt = at; }      // one track a day: a line is not counted in two versions
    }
    return [...groups.values()].map(d => {
      const sound = [], any = [], old = [];
      for (const x of d.views) {
        if (Array.isArray(x.plays)) for (const p of x.plays) { any.push(p); if (p[2]) sound.push(p); }
        else { const muted = x.play_s > 0 && x.muted_s >= MUTED_PART * x.play_s; for (const r of x.ranges || []) { any.push(r); if (!muted) old.push(r); } }
      }
      const uSound = union(sound), uAny = union(any), uOld = union(old), lines = [];
      for (const [i, cue] of (d.track ? d.track.cues : []).entries()) {
        const [s, e] = cue;
        if (!(covered(uAny, s, e) > 0)) continue;
        const now = covered(uSound, s, e) >= PART * (e - s) - EPS && covered(uSound, s, e) > 0, before = !now && covered(uOld, s, e) > 0;
        lines.push({ cue, i, shown: true, heard: now || before, rule: now ? NEW_RULE : before ? OLD_RULE : '' });
      }
      return { day: d.day, lang: d.lang, content_id: d.content_id, last: d.last, track: d.track, lines };
    });
  }
  // The words of a subtitle line, the same everywhere: the YouTube page (overlay, sidebar, lookups), the reading chooser
  // (core/reading.js: "which word of the line" must match the page) and the dashboard (All words).
  // Abbreviations with dots stay one word (before v0.26.3 "z.B." was "z" and "B"): letters and dots without spaces
  // ("z.B.", "d.h.", "u.a.", "i.d.R.", "EE.UU."), or two single letters (or doubled capitals) with a space ("z. B.", "d. h.",
  // "EE. UU."). A single word with a dot ("usw.", "bzw.") stays a word without it: its dot can also end a sentence.
  const ABBR = '(?:\\p{L}{1,3}\\.){2,}|(?:\\p{L}|\\p{Lu}{2})\\.\\s(?:\\p{L}|\\p{Lu}{2})\\.';
  // A letter with a number is one piece and no word (since v0.83.0): "B1", "A380", "MP3", "3D", "90er" were "B", "A", "MP", "D", "er" (he).
  // Up to two letters before a number, up to three after one; "Kapitel3" and "20jährige" still have their word.
  const R = '[\\p{L}\\p{M}]', PIECE = `(?!${R}{1,2}\\p{N})(?<!\\p{N}(?=${R}{1,3}(?!${R}))|\\p{N}${R}(?=${R}{1,2}(?!${R}))|\\p{N}${R}{2}(?=${R}(?!${R})))`;
  const WORD_RE = new RegExp(ABBR + '|' + PIECE + '[\\p{L}\\p{M}][\\p{L}\\p{M}\'’\\-]*', 'gu');
  const words = text => [...String(text || '').matchAll(WORD_RE)].map(m => m[0]);
  const wordKey = w => String(w).toLowerCase().replace(/\s+/g, '');      // "z. B." and "z.B." are one word
  // The same words with what their capital says in German: noun = true (a capital inside a sentence: "der Grad"), false (lower
  // case: "grad"), or null (a sentence start, or a line in capitals: it can be either).
  // Sound labels: "[Musik]", "[risas]". Nobody says these words, so they are not marked, suggested or counted as heard (since v0.60.3). A label
  // can begin in one line and end in the next. They stay words of the line, with a number like the others: only `sound` tells them apart.
  const LABEL = /\[[^\[\]]*(?:\]|$)|^[^\[\]]*\]/g;
  const unlabeled = text => String(text || '').replace(LABEL, ' ');
  function labels(text) {                                       // -> is the character at this place inside a label?
    const s = String(text || ''), all = /[[\]]/.test(s) ? [...s.matchAll(LABEL)].map(m => [m.index, m.index + m[0].length]) : [];
    return at => all.some(([a, b]) => at >= a && at < b);
  }
  // What was counted before v0.60.3 stays counted. view: a viewing record.
  const countsLabels = view => { const v = String((view && view.ext_ver) || '0').split('.').map(Number); return (v[0] - 0 || v[1] - 60 || (v[2] || 0) - 3) < 0; };
  const INSIDE = /[\p{L}\p{N},;]["“”»)]*\s+["„“»(]*$/u;       // the text before a word: not a sentence start
  // at(place): only these words are looked at closely, the others are just words (a long sentence of which one caption counts).
  function tokens(text, at) {
    const s = String(text || ''), shout = s === s.toUpperCase(), label = labels(s);
    return [...s.matchAll(WORD_RE)].map(m => {
      const word = m[0], first = word[0];
      if (at && !at(m.index)) return { word, noun: null };
      const noun = first === first.toLowerCase() ? false : !shout && INSIDE.test(s.slice(0, m.index)) ? true : null;
      return label(m.index) ? { word, noun, sound: true } : { word, noun };
    });
  }
  g.LombHeard = { recorder, stored, perDay, trackOf, langOf, NEW_RULE, OLD_RULE, ABBR, WORD_RE, INSIDE, words, tokens, wordKey, labels, unlabeled, countsLabels };
})(typeof globalThis !== 'undefined' ? globalThis : self);
