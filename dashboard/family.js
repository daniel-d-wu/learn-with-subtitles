// A saved word opens on My Words (since v0.47.0): what the user heard of it since saving it. Only logic, no page and no dictionary: index.html hands in
// the heard lines, the base words and the marks of the lines (from the extension, core/marks.js; the example words bring theirs along).
//
//   stems(lang, base)      the plain verbs whose forms can be part of it: "sich umziehen" -> umziehen, ziehen
//   collect(o)             -> { forms: [{ text, n, refs, lines }], others: Map(base -> times heard), split }
//     o: { lang, base, noun, refs, baseOf(word, noun), marksOf(text) }
//       noun    German: true = the noun (das Essen), false = not the noun (essen), null = either
//       refs    heard lines [{ text, at, … }], one object for each line and day
//       marksOf [{ base, at }] = the verbs in several pieces in a line, or null = not known
//     forms: the most often heard first; n = how often; lines = different sentences with it, the newest first
//     others: verbs in several pieces that took the word with them ("ziehe … um" is no "ziehen")
//     split: the pieces of a split verb as heard most, "ruft … an"
//   start(saves)           -> { save, line, counts(ref) }: the earliest save of a word, the sentence it was saved from, and whether a heard
//     line counts: everything after that save and the whole viewing it was made in, but not that sentence itself (since v0.57.1)
//   separable(base, isVerb)  "rufen … an" for a verb that is surely separable, else ''
//   plurals(base, keys)      the ones that are the word's own plural (not "manitos" for "mano")
//   related(base, others)    other standard forms to link to
(g => {
  'use strict';
  const lc = s => String(s || '').toLowerCase();
  const plain = b => b.startsWith('sich ') ? b.slice(5) : /[aeií]rse$/.test(b) ? b.slice(0, -2) : b;
  // Particles that always split off. über, um, unter, durch, wieder … can stay (übersetzen, wiederholen): only what was heard counts there.
  const SPLIT = 'zurück zusammen weiter fest statt teil fern nach her hin los mit vor weg auf aus bei ab an ein zu'.split(' ');
  const PARTICLE = [...SPLIT, 'herunter', 'hinunter', 'heraus', 'hinaus', 'herein', 'hinein', 'herum', 'herauf', 'hinauf', 'vorbei', 'voraus', 'wieder', 'durch', 'unter', 'über', 'um'];
  const isVerbName = (lang, b) => lang === 'es' ? /[aeií]r(se)?$/.test(b) : /(en|ern|eln|tun)$/.test(b);

  function stems(lang, base) {
    const b = lc(base), out = new Set([b, plain(b)]);
    if (lang === 'de' && isVerbName('de', b)) for (const p of PARTICLE) { const v = plain(b); if (v.startsWith(p) && v.length > p.length + 2) out.add(v.slice(p.length)); }
    return [...out];
  }

  function collect({ lang, base, noun = null, refs, baseOf, marksOf }) {
    const want = lc(base), forms = new Map(), others = new Map(), splits = new Map(), read = new Map();
    // What each line has of it is worked out once per text: the same line comes back on other days.
    const inLine = text => {
      if (read.has(text)) return read.get(text);
      const words = g.LombHeard.tokens(text), pairs = marksOf(text) || [], out = [], taken = new Set();
      for (const p of pairs) {
        for (const i of p.at) taken.add(i);
        const b = lc(p.base), pieces = p.at.map(i => words[i] && words[i].word);
        if (!pieces.every(Boolean)) continue;
        if (b === want && noun !== true) out.push({ text: lc(pieces.join(' ')), at: p.at }); else out.push({ other: b });
        const v = plain(b), last = lc(pieces[pieces.length - 1]);
        if (b === want && lang === 'de' && pieces.length > 1 && v.startsWith(last)) { const s = lc(pieces.find(x => !/^(mich|mir|dich|dir|sich|uns|euch)$/i.test(x))) + ' … ' + last; out[out.length - 1].split = s; }
      }
      words.forEach((w, i) => {
        if (taken.has(i) || lang === 'de' && noun !== null && w.noun !== null && w.noun !== noun) return;
        if (baseOf(g.LombHeard.wordKey(w.word), lang === 'de' ? w.noun : null) === want) out.push({ text: lang === 'de' && (noun === true || w.noun) ? w.word : lc(w.word), at: [i] });
      });
      read.set(text, out);
      return out;
    };
    for (const ref of new Set(refs)) for (const x of inLine(ref.text)) {
      if (x.other) { others.set(x.other, (others.get(x.other) || 0) + 1); continue; }
      if (x.split) splits.set(x.split, (splits.get(x.split) || 0) + 1);
      const k = lc(x.text), f = forms.get(k) || forms.set(k, { text: x.text, n: 0, byText: new Map() }).get(k);
      if (x.text === k) f.text = x.text;                                       // "Zieht" at the start of a sentence is "zieht"
      f.n++;
      const had = f.byText.get(ref.text);
      if (!had || String(ref.at) > String(had.at)) f.byText.set(ref.text, Object.assign({}, ref, { hits: x.at }));
    }
    const newest = (a, b) => String(b.at).localeCompare(String(a.at)) || (b.s || 0) - (a.s || 0);
    const list = [...forms.values()].map(f => ({ text: f.text, n: f.n, lines: [...f.byText.values()].sort(newest) }));
    // The noun itself has a capital, also where its form was only seen in a line without one.
    list.sort((a, b) => b.n - a.n || newest(a.lines[0], b.lines[0]));
    const split = [...splits].sort((a, b) => b[1] - a[1])[0];
    return { forms: list, others, split: split ? split[0] : '' };
  }

  const p2 = n => String(n).padStart(2, '0'), flat = s => String(s || '').replace(/\s+/g, ' ').trim();
  function start(saves) {
    const at = s => String(s.first_saved || s.last_saved || ''), save = [...saves || []].filter(at).sort((a, b) => at(a).localeCompare(at(b)))[0] || null;
    if (!save) return { save, line: null, counts: () => false };
    const since = at(save), d = new Date(since), day = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    const line = (save.occurrences || [])[0] || null, video = line && (line.content_id || line.vid && 'youtube:' + line.vid) || '';
    const here = r => !!video && !!r.x && r.x.content_id === video && r.x.watched_on === day;
    return { save, line, counts: r => (String(r.at) >= since || here(r)) && !(here(r) && flat(r.text) === flat(line.cue_text)) };
  }

  function separable(base, isVerb) {
    const v = plain(lc(base)), p = SPLIT.find(x => v.startsWith(x) && isVerb(v.slice(x.length)));
    return p && isVerbName('de', v) ? v.slice(p.length) + ' … ' + p : '';
  }
  const bare = s => lc(s).normalize('NFD').replace(/\p{M}/gu, '');
  // Longer than the word (Küche, Küchen), or with another ending of the same length (Datum, Daten).
  const plurals = (base, keys) => keys.filter(k => bare(k).startsWith(bare(base)) || k.length <= base.length + 1 && bare(k).startsWith(bare(base).slice(0, Math.max(2, base.length - 2))));
  // umziehen and sich umziehen; from "ziehen" also umziehen, anziehen …, heard as "ziehe … um".
  function related(base, others) {
    const b = lc(base), v = plain(b);
    return [...others].filter(([o]) => o !== b && (plain(o) === v || PARTICLE.some(p => plain(o) === p + v))).sort((x, y) => y[1] - x[1]).map(([o]) => o);
  }
  g.LombFamily = { stems, collect, start, separable, plurals, related, plain, isVerbName };
})(typeof globalThis !== 'undefined' ? globalThis : self);
