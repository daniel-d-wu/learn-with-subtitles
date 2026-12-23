// Join subtitle lines into full sentences. Shared by every site (no site-specific code here).
//
// toSentences(cues) -> cues, where each cue is { s, e, t } (seconds, seconds, text) and the result has the
// same shape plus `from` / `to` (indexes of the first / last original line it uses) and, for a piece of a long sentence (step 5),
// `whole` (the full sentence, for the translator).
//
// How:
//  1. Each line is cut where a sentence ends inside it ("Ja. Und dann ging er" -> "Ja." + "Und dann ging er");
//     the time of each piece is shared out by its length in characters.
//  2. Pieces are joined until one ends a sentence (. ! ? …, also before closing quotes or brackets).
//  3. A sentence also ends after MAX_SECONDS, MAX_CHARS, or when the speech pauses for more than MAX_GAP
//     seconds (step 5 then makes long ones readable).
//  4. A tiny sentence ("Ja.", under MIN_SECONDS) is joined with the next one, if that follows right away.
//  5. A sentence that is still long (many clauses) is cut at clause breaks (see splitLong).
// Subtitles with almost no punctuation (many auto-generated tracks) can't be split into sentences:
// they are returned unchanged.
(() => {
  const MAX_SECONDS = 25, MAX_CHARS = 300, MAX_GAP = 2, MIN_SECONDS = 1, MIN_PUNCT = 0.2;

  // Words that end with a period but don't end a sentence (German, English, French, Spanish, Italian).
  const ABBR = new Set(('z b d h u a o ä s v vgl bzw usw etc ca dr nr st str prof hr fr frl evtl ggf inkl ' +
    'zb dh ua uvm mr mrs ms jr sr vs mt mme mlle sra sr srta dra núm pág sig ecc pag').split(' '));
  const END = /[.!?…]+["'»«“”‘’)\]]*$/;               // text ends a sentence
  const CLOSERS = /["'»«“”‘’)\]]+$/;

  // Does `text` (a line, or the part of a line before a cut) end a sentence?
  function endsSentence(text) {
    const t = text.trim();
    if (!END.test(t)) return false;
    const core = t.replace(CLOSERS, '');
    if (/[!?…]$/.test(core) || /\.\.+$/.test(core)) return true;
    // A single period: not after an abbreviation ("z. B.", "Dr.") or a number ("am 1. Mai").
    const m = core.match(/([\p{L}\d]+)\.$/u);
    if (!m) return true;
    const w = m[1].toLowerCase();
    if (/^\d+$/.test(w)) return false;
    if (ABBR.has(w)) return false;
    if (w.length === 1 && /\p{L}/u.test(w) && !/^[IA]$/.test(m[1])) return false;   // initials: "J. K."
    return true;
  }

  // Cut one line where sentences end inside it. -> [{ s, e, t }]
  function splitLine(c) {
    const pieces = [];
    const re = /[.!?…]+["'»«“”‘’)\]]*\s+(?=[-–—]?\s?["'»«“”‘’¿¡(]?[\p{Lu}\d])/gu;
    let start = 0, m;
    while ((m = re.exec(c.t))) {
      const cut = m.index + m[0].length;
      const head = c.t.slice(start, cut);
      if (!endsSentence(head)) continue;
      pieces.push(head.trim());
      start = cut;
    }
    pieces.push(c.t.slice(start).trim());
    const parts = pieces.filter(Boolean);
    if (parts.length < 2) return [{ s: c.s, e: c.e, t: c.t }];
    const total = parts.reduce((a, p) => a + p.length, 0), dur = c.e - c.s;
    let at = 0;
    return parts.map(p => {
      const s = c.s + (dur * at) / total;
      at += p.length;
      return { s, e: c.s + (dur * at) / total, t: p };
    });
  }

  // Enough punctuation to find sentences? (Share of lines that contain sentence-ending punctuation.)
  function hasPunctuation(cues) {
    if (!cues.length) return false;
    const n = cues.filter(c => /[.!?…]/.test(c.t)).length;
    return n / cues.length >= MIN_PUNCT;
  }

  // ---- long sentences -> clauses ----
  // A sentence longer than LONG_CHARS is cut into about equal chunks of up to ~CHUNK_MAX characters
  // (none under CHUNK_MIN), at clause breaks: after a comma, semicolon, colon or dash, or before a
  // joining word ("und", "aber", "weil", "and", "but", …).
  const LONG_CHARS = 100, CHUNK_MAX = 80, CHUNK_MIN = 20, JOINER_COST = 8, LINE_COST = 20, SLACK = 12;
  const JOINERS = new Set(('und aber oder denn sondern weil dass wenn als obwohl damit während bevor nachdem ' +
    'and but or because so although while when which ' +
    'y pero porque cuando aunque mientras et mais parce quand donc ma perché quando mentre e').split(' '));

  function cutPoints(t) {
    const punct = [], joiners = [];
    for (const m of t.matchAll(/[,;:]\s+|\s+[-–—]\s+/g)) punct.push(m.index + m[0].length);
    for (const m of t.matchAll(/\s(\p{L}+)/gu)) if (JOINERS.has(m[1].toLowerCase())) joiners.push(m.index + 1);
    return { punct, joiners };
  }

  // Time at character x of a sentence, from the pieces it was built from (parts: [{ a, b, s, e, i }]).
  function partAt(parts, x) {
    return parts.find(p => x < p.b) || parts[parts.length - 1];
  }
  function timeAt(parts, x) {
    const p = partAt(parts, x);
    if (x <= p.a) return p.s;
    return p.s + ((p.e - p.s) * Math.min(x - p.a, p.b - p.a)) / Math.max(1, p.b - p.a);
  }

  function splitLong(c) {
    const t = c.t;
    if (t.length <= LONG_CHARS) return [c];
    const { punct, joiners } = cutPoints(t);
    // Where a cut may go, and how much it costs (in characters of distance from the ideal spot):
    // after , ; : or a dash = 0; before a joining word = JOINER_COST; at one of the original subtitle
    // line breaks (last resort, e.g. no commas at all) = LINE_COST.
    const cands = punct.map(x => ({ x, cost: 0 }))
      .concat(joiners.map(x => ({ x, cost: JOINER_COST })))
      .concat(c.parts.slice(1).map(p => ({ x: p.a, cost: LINE_COST })));
    // Cut into about equal chunks: each cut goes to the cheapest spot near the even split point;
    // a chunk longer than CHUNK_MAX costs 2 per extra character.
    const cuts = [];
    let start = 0;
    while (t.length - start > CHUNK_MAX + SLACK) {   // a rest just over CHUNK_MAX stays whole
      const target = start + (t.length - start) / Math.ceil((t.length - start) / CHUNK_MAX);
      let best = null;
      for (const c2 of cands) {
        const len = c2.x - start;
        if (len < CHUNK_MIN || t.length - c2.x < CHUNK_MIN) continue;
        const d = Math.abs(c2.x - target) + c2.cost + 2 * Math.max(0, len - CHUNK_MAX);
        if (!best || d < best.d) best = { x: c2.x, d };
      }
      if (!best) break;
      cuts.push(best.x);
      start = best.x;
    }
    if (!cuts.length) return [c];
    const bounds = [0, ...cuts, t.length];
    const out = [];
    for (let k = 0; k < bounds.length - 1; k++) {
      const a = bounds[k], b = bounds[k + 1];
      const text = t.slice(a, b).trim();
      if (!text) continue;
      out.push({ s: timeAt(c.parts, a), e: k === bounds.length - 2 ? c.e : timeAt(c.parts, b),
                 t: text, from: partAt(c.parts, a).i, to: partAt(c.parts, Math.max(a, b - 1)).i, whole: t });
    }
    return out;
  }

  // Add piece p to sentence c (keeping where each piece sits in the text, for splitLong).
  function append(c, p) {
    const a = c.t.length + 1;
    c.parts.push({ a, b: a + p.t.length, s: p.s, e: p.e, i: p.i });
    c.t += ' ' + p.t; c.e = Math.max(c.e, p.e); c.to = p.i;
  }
  const start = p => ({ s: p.s, e: p.e, t: p.t, from: p.i, to: p.i, parts: [{ a: 0, b: p.t.length, s: p.s, e: p.e, i: p.i }] });

  function toSentences(cues) {
    if (!hasPunctuation(cues)) return cues;
    const pieces = [];
    cues.forEach((c, i) => splitLine(c).forEach(p => pieces.push(Object.assign(p, { i }))));
    const out = [];
    let cur = null;
    const close = () => { if (cur) out.push(cur); cur = null; };
    pieces.forEach((p, k) => {
      if (cur && (p.s - cur.e > MAX_GAP || p.e - cur.s > MAX_SECONDS || cur.t.length + p.t.length > MAX_CHARS)) close();
      if (!cur) cur = start(p);
      else append(cur, p);
      const next = pieces[k + 1];
      if (endsSentence(p.t) || !next) close();
    });
    close();
    // Join a tiny sentence with the next one when it follows right away and the result stays short.
    const merged = [];
    for (let k = 0; k < out.length; k++) {
      const a = out[k], b = out[k + 1];
      if (b && a.e - a.s < MIN_SECONDS && b.s - a.e < 0.5 && b.e - a.s <= MAX_SECONDS && a.t.length + b.t.length < MAX_CHARS) {
        for (const p of b.parts) append(a, { s: p.s, e: p.e, t: b.t.slice(p.a, p.b), i: p.i });
        out[k + 1] = a;
        continue;
      }
      merged.push(a);
    }
    // Long sentences -> clauses; then drop the bookkeeping.
    return merged.flatMap(splitLong).map(({ s, e, t, from, to, whole }) => whole ? { s, e, t, from, to, whole } : { s, e, t, from, to });
  }

  globalThis.LombSentences = { toSentences, endsSentence, splitLine, hasPunctuation, splitLong };
})();
