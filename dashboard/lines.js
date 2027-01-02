// The whole sentence around a heard line (since v0.90.0), put together from the stored captions as it is while watching (core/sentences.js). Only logic, no page.
//   of(track, lang)               the sentences of a track: [{ text, parts: [{ a, b, i }], from, to }], i = the caption a part comes from
//   join(refs, lang)              heard lines -> one per sentence and viewing, { …ref, text, own: [[a, b], …] }: own = the places that were heard
//   find(tracks, line, lang)      a saved line { text, s, hits, word } -> the sentence it is in, its hits moved along; the line itself, cleaned, without one; with line.sentence that one
//   cut(text, hits, max)          [from, to]: the part to show when the sentence is too long, always with the hits in it
(g => {
  'use strict';
  // Nobody looks these up: "äh", "ähm" and a sound like "[Musik]". A comma behind one goes with it.
  const FILLER = /(?<![\p{L}\p{M}])(?:äh+m*|öh+m*|ehm+)(?![\p{L}\p{M}])(?:\s*,)?/giu, SOUND = /\[[^\[\]]*\]|[♪♫]/g;

  // -> { text, at(x), gone(x) }: the text without them, where the character x of the old one is now, and whether it was taken out.
  function clean(old) {
    const s = String(old || '');
    if (!/[äöÄÖ]h|[eE]hm|[[♪♫]/.test(s)) return { text: s, at: x => x, gone: () => false };
    const off = new Uint8Array(s.length), place = new Uint32Array(s.length + 1);
    for (const re of [FILLER, SOUND]) for (const m of s.matchAll(re)) off.fill(1, m.index, m.index + m[0].length);
    let text = '';
    for (let i = 0; i < s.length; i++) {
      place[i] = text.length;
      if (off[i]) continue;
      if (/\s/.test(s[i])) { if (text && !text.endsWith(' ')) text += ' '; }
      else if (/[,.;:!?…]/.test(s[i]) && text.endsWith(' ') && i && off[i - 1]) text = text.slice(0, -1) + s[i];         // "und [Musik]." -> "und."
      else text += s[i];
    }
    place[s.length] = text.length;
    return { text: text.trimEnd(), at: x => place[x], gone: x => !!off[x] };
  }

  const made = new WeakMap();                                              // track -> its sentences, worked out once
  function of(track, lang) {
    if (made.has(track)) return made.get(track);
    const cues = track.cues.map(([s, e, t]) => ({ s, e, t: String(t || '').replace(/\s+/g, ' ').trim() }));
    const list = g.LombSentences.whole(cues, lang).map(x => {
      const c = clean(x.t);
      return { text: c.text, from: x.from, to: x.to, s: x.s, parts: x.parts.map(p => ({ a: c.at(p.a), b: c.at(p.b), i: p.i })) };
    });
    const byLine = new Map();
    for (const x of list) for (const i of new Set(x.parts.map(p => p.i))) (byLine.get(i) || byLine.set(i, []).get(i)).push(x);
    const out = { list, byLine };
    made.set(track, out);
    return out;
  }

  function join(refs, lang) {
    const out = [], views = new Map();                                     // a viewing -> its sentences so far
    for (const ref of refs) {
      const all = ref.track && of(ref.track, lang).byLine.get(ref.i);
      if (!all) { out.push(ref); continue; }
      const seen = views.get(ref.x) || views.set(ref.x, new Map()).get(ref.x);
      for (const x of all) {
        let one = seen.get(x);
        if (!one) { seen.set(x, one = { text: x.text, s: ref.s, at: ref.at, x: ref.x, track: ref.track, i: ref.i, own: [] }); out.push(one); }
        for (const p of x.parts) if (p.i === ref.i && p.b > p.a) one.own.push([p.a, p.b]);
        if (ref.s < one.s) one.s = ref.s;
      }
    }
    return out;
  }

  // Saved with its whole sentence (since v0.95.0): no captions needed.
  function kept(line) {
    const { text: old, at, from = 0 } = line.sentence, c = clean(old), index = t => [...t.matchAll(g.LombHeard.WORD_RE)].map(m => m.index), places = index(old), now = index(c.text);
    const hits = (at || (line.hits || []).map(i => i + from)).map(i => c.gone(places[i]) ? -1 : now.indexOf(c.at(places[i])));
    return { ...line, text: c.text, hits: hits.length && !hits.includes(-1) ? hits : null };
  }

  const words = t => [...t.matchAll(g.LombHeard.WORD_RE)].map(m => m[0].toLowerCase());
  function find(tracks, line, lang) {
    if (line.sentence && line.sentence.text) return kept(line);
    const old = String(line.text || ''), c = clean(old);
    let said = words(c.text), skip = 0;
    // The word number in the old text -> in the cleaned one.
    const places = [...old.matchAll(g.LombHeard.WORD_RE)].map(m => m.index), now = [...c.text.matchAll(g.LombHeard.WORD_RE)].map(m => m.index);
    const hits = (line.hits || []).map(i => c.gone(places[i]) ? -1 : now.indexOf(c.at(places[i])));
    if (!said.length || hits.includes(-1)) return line;                    // the saved word itself is an "äh"
    // A caption with the end of one sentence and the start of the next: the sentence with the word.
    const want = hits[0] ?? said.indexOf(String(line.word || '').toLowerCase());
    for (const p of g.LombSentences.splitLine({ s: 0, e: 1, t: c.text })) { const part = words(p.t); if (want < skip + part.length && part.length) { said = part; break; } skip += part.length; }
    let best = null;
    for (const track of tracks || []) {
      if (!Array.isArray(track.cues) || track.lang && lang && String(track.lang).split('-')[0].toLowerCase() !== lang) continue;
      for (const x of of(track, lang).list) {
        const far = Number.isFinite(line.s) ? Math.abs(x.s - line.s) : 0;
        if (best && best.far <= far || far > 60) continue;
        const all = words(x.text), at = all.findIndex((w, k) => w === said[0] && said.every((y, j) => all[k + j] === y));
        if (at >= 0) best = { far, text: x.text, at };
      }
    }
    const move = by => line.hits ? hits.map(i => i + by) : line.hits;
    return best ? { ...line, text: best.text, hits: move(best.at - skip) } : { ...line, text: c.text, hits: move(0) };
  }

  function cut(text, hits, max) {
    if (text.length <= max) return [0, text.length];
    const a = Math.min(text.length, ...hits.map(h => h[0])), b = Math.max(0, ...hits.map(h => h[1]));
    let from = 0;
    if (hits.length && b > max - 8) from = Math.max(0, Math.min(a, b - Math.round(max * .7), text.length - max));
    if (from) { const gap = text.indexOf(' ', from - 1); from = gap >= 0 && gap < a ? gap + 1 : a; }
    let to = Math.min(text.length, from + max);
    if (to < text.length) { const gap = text.lastIndexOf(' ', to); if (gap > from) to = gap; }
    return [from, to];
  }
  g.LombLines = { clean, of, join, find, cut };
})(typeof globalThis !== 'undefined' ? globalThis : self);
