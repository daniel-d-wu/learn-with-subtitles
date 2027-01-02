// Join subtitle lines into full sentences. Shared by every site (no site-specific code here).
//
// toSentences(cues, lang) -> cues, where each cue is { s, e, t } (seconds, seconds, text) and the result has the
// same shape plus `from` / `to` (indexes of the first / last original line it uses) and, for a piece of a long sentence (step 5),
// `whole` (the full sentence).
//
// How:
//  1. Each line is cut where a sentence ends inside it ("Ja. Und dann ging er" -> "Ja." + "Und dann ging er");
//     the time of each piece is shared out by its length in characters.
//  2. Pieces are joined until one ends a sentence (. ! ? …, also before closing quotes or brackets).
//  3. A sentence also ends after MAX_SECONDS, MAX_CHARS, or when the speech pauses for more than MAX_GAP
//     seconds (step 5 then makes long ones readable).
//  4. A tiny sentence ("Ja.", under MIN_SECONDS) is joined with the next one, if that follows right away.
//  5. A sentence that is still long (many clauses) is cut at clause breaks (see splitLong).
// whole(cues, lang) -> the same without step 5, with `parts` = [{ a, b, s, e, i }]: which characters come from which line (since v0.90.0, My Words).
// Sparse sections use pauses and local clause cues. The original timed track is never edited.
(() => {
  const MAX_SECONDS = 25, MAX_CHARS = 300, MAX_GAP = 2, MIN_SECONDS = 1;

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

  // ---- long sentences -> clauses ----
  // A sentence longer than LONG_CHARS is cut into about equal chunks of up to ~CHUNK_MAX characters
  // (none under CHUNK_MIN), at clause breaks: after a comma, semicolon, colon or dash, or before a
  // joining word ("und", "aber", "weil", "and", "but", …).
  const LONG_CHARS = 100, CHUNK_MAX = 80, CHUNK_MIN = 20, JOINER_COST = 8, LINE_COST = 20, SLACK = 12;
  const JOINERS = new Set(('und aber oder denn sondern weil dass wenn als obwohl damit während bevor nachdem ' +
    'and but or because so although while when which ' +
    'y pero porque cuando aunque mientras et mais parce quand donc ma perché quando mentre e').split(' '));

  // Spanish (since v0.77.0). A clause starts before these words. Not "que" after a word it belongs to ("tengo que", "más que", "para que"), and not
  // "si", "como" or "cuando" after a preposition or "y". "o" is none: it mostly joins two words ("más o menos").
  const CLAUSE_ES = new Set('y e pero sino porque pues aunque mientras cuando si que como donde entonces así luego además'.split(' '));
  const HAVE_TO = /^(?:ten(?:go|e|emos|éis|er|ido|iendo|ía\p{L}*|dr\p{L}+|ga\p{L}*)|tien(?:es|e|en)|tuv\p{L}+|hay|haya|haber|habido|había|habr(?:á|ía)|hub(?:o|iera|iese))$/u;   // every form: "tendría que"
  const BEFORE_QUE = new Set(('más menos mejor ' +
    'mayor peor lo la el los las para por sin hasta desde ya así de a en con antes después siempre es era igual mientras cada ' +
    'vez veces puede pueda ojalá manera forma modo tal tanto tanta hecho creo sé dice digo dicen parece espero quiero quiere').split(' '));
  const TENS = /^(?:treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|veinte|cien|ciento|mil)$/, HALF = /^(?:media|medio|cuarto|pico)$/;        // cincuenta y dos, las tres y media
  // A line never ends on one of these: the next word belongs to it.
  const OPEN_ES = new Set(('el la los las un una unos unas lo al del de a en con por para sin sobre entre hasta desde hacia según tras contra durante y e o u ni que si como cuando ' +
    'donde porque pero aunque mientras mi mis tu tus su sus nuestro nuestra nuestros nuestras este esta estos estas ese esa esos esas aquel aquella cada otro otra otros otras ' +
    'muy más menos tan no me te se nos os le les es son era eran está están estoy estamos soy somos eres he has ha hemos han había voy vas va vamos van puedo puedes puede podemos ' +
    'pueden quiero quieres quiere queremos quieren tengo tienes tiene tenemos tienen hay algún alguna algunos algunas ningún ninguna todo toda todos todas qué cuál cómo buen buena ' +
    'gran primer primera tercer').split(' '));
  // Of these, the ones that never end a sentence, not even before a pause. The others can: "creo que no", "eso es todo", "ya voy".
  const NEVER_LAST = new Set(('el la los las un lo al del de a en con por para sin sobre entre hasta desde hacia según tras durante y e o u ni que si cuando donde porque pero aunque ' +
    'mientras mi mis tu tus su sus nuestro nuestra nuestros nuestras cada muy tan me te se nos os le les algún ningún gran buen primer tercer').split(' '));
  // After a real pause only these still hold the sentence open. Every other word can end one: "es nuestra", "habla y no para", "encima del sobre".
  const NO_END = new Set('el la los las un lo al del de a en con por sin hasta desde hacia y e o u ni que mi mis su sus cada muy tan me te se le les algún ningún gran buen primer tercer'.split(' '));
  const LIKE_ES = /^(?:tan|tanto|tanta|tantos|tantas|tal|así|algo|alguien|hace|igual|mismo|misma|mismos|mismas|más|bien|tarde|pronto|poco|mucho)$/;        // "tanto como", "así como", "hace como"
  const lastWord = t => (/([\p{L}\p{M}]+)$/u.exec(t.trim()) || [])[1]?.toLowerCase() || '';
  const firstWord = t => (/^\s*([\p{L}\p{M}]+)/u.exec(t) || [])[1]?.toLowerCase() || '';
  // The place x in t, moved back over such words: "… para los | vecinos" -> "… | para los vecinos".
  function beforeOpen(t, x) {
    for (let w, next = ''; (w = lastWord(t.slice(0, x))) && (OPEN_ES.has(w) || next === 'que' && (HAVE_TO.test(w) || BEFORE_QUE.has(w)) || next === 'y' && TENS.test(w)); next = w) x = t.slice(0, x).trimEnd().length - w.length;
    return x;
  }
  const JOINS_ES = new Set('y e pero sino porque pues aunque mientras'.split(' '));          // fine after "no" or "todo", unlike "como" after "es"
  // after: the word behind it. "y que", "pero que" stay together.
  const clauseEs = (before, word, after = '') => CLAUSE_ES.has(word) && !(word === 'así' && after !== 'que') && !(word === 'como' && LIKE_ES.test(before)) &&
    !(/^(?:luego|entonces|además)$/.test(word) && !after) && !(word === 'y' && (TENS.test(before) || HALF.test(after))) &&
    !(word === 'que' ? BEFORE_QUE.has(before) || NEVER_LAST.has(before) || HAVE_TO.test(before) : (JOINS_ES.has(word) ? NEVER_LAST : OPEN_ES).has(before));

  function cutPoints(t, lang) {
    const punct = [], joiners = [];
    for (const m of t.matchAll(/[,;:]\s+|\s+[-–—]\s+/g)) punct.push(m.index + m[0].length);
    for (const m of t.matchAll(/\s(\p{L}+)/gu)) {
      const w = m[1].toLowerCase();
      if (lang === 'es' ? clauseEs(lastWord(t.slice(0, m.index)), w, firstWord(t.slice(m.index + m[0].length))) : JOINERS.has(w)) joiners.push(m.index + 1);
    }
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

  function splitLong(c, lang = '') {
    const t = c.t;
    if (t.length <= LONG_CHARS) return [c];
    const { punct, joiners } = cutPoints(t, lang);
    // Where a cut may go, and how much it costs (in characters of distance from the ideal spot):
    // after , ; : or a dash = 0; before a joining word = JOINER_COST; at one of the original subtitle
    // line breaks (last resort, e.g. no commas at all) = LINE_COST.
    const cands = punct.map(x => ({ x, cost: 0 }))
      .concat(joiners.map(x => ({ x, cost: JOINER_COST })))
      .concat(c.parts.slice(1).map(p => lang === 'es' ? { x: beforeOpen(t, p.a), cost: LINE_COST } : { x: p.a, cost: LINE_COST }));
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

  // A local run ending in a real stop takes precedence. For continuous ASR, limit
  // the translation window too, even when there are no measurable pauses.
  const SUBORDINATE = /^(?:dass|weil|obwohl|sobald|falls|nachdem|bevor|wenn)\s/iu;
  const CONTINUES = /(?:^|\s)(?:und|oder|dass|weil|der|die|das|ein|eine|zu|mit|für|and|the|to|of|a|de|el|la|que|y)$/iu;
  const MARKER = /^(?:\[.*\]|\(.*\)|[♪♫].*)$/u;
  function inferBoundary(cur, next, lang) {
    const gap = next.s - cur.e;
    const text = cur.t;
    const clause = lang === 'de' && SUBORDINATE.test(next.t);
    const marked = /[,;:–—-]$/u.test(text);
    const es = lang === 'es', last = es ? lastWord(text) : '', first = es ? firstWord(next.t) : '';
    const never = es && (gap >= 0.85 ? NO_END.has(last) : NEVER_LAST.has(last) || first === 'que' && HAVE_TO.test(last)), open = never || es && OPEN_ES.has(last);
    const canEnd = /[\p{L}\p{M}]$/u.test(text) && !CONTINUES.test(text) && !never;
    const complete = canEnd && /\S+\s+\S+\s+\S+/u.test(text);
    if (gap > MAX_GAP || MARKER.test(next.t)) {
      // Don't guess the last sign on a trailing joiner or number.
      if (complete && !clause) return '.';
      return 'break';
    }
    if (gap < MAX_GAP && clause && canEnd && /\S+\s+\S+/u.test(text)) return ',';
    // In continuous speech a new discourse marker is safer than a blind length cut.
    if (lang === 'de' && complete && text.length >= 35 &&
        /^(?:danach|anschließend|jetzt|dann) (?:geht|kommt|machen|sehen|geht’s|gehts|habe|bin|ist)\b/iu.test(next.t)) return '.';
    if (gap >= 0.85 && complete && !JOINERS.has(next.t.split(/\s/, 1)[0].toLowerCase())) return '.';
    // Spanish: a full line is closed before the next clause, and never right after "los" or "de" while there is still room.
    // que, y and o often go on with the same phrase (mi padre y mi madre): only after a longer line or a short pause.
    if (es && text.length >= (gap < 0.35 && /^(?:que|y|e)$/.test(first) ? 75 : 45) && canEnd && clauseEs(last, first, firstWord(next.t.trim().slice(first.length)))) return 'break';
    if ((never || open && gap < 0.35) && text.length < 190 && cur.e - cur.s < 20) return '';
    if (marked && gap >= 0.45) return 'break';
    if (text.length >= 75 && (marked || gap >= 0.35)) return 'break';
    if (text.length >= 145 || cur.e - cur.s >= 15) return 'break';
    return '';
  }

  function whole(cues, lang = '') {
    lang = String(lang || '').split('-')[0];
    const pieces = [];
    cues.forEach((c, i) => splitLine(c).forEach(p => pieces.push(Object.assign(p, { i }))));
    // Respect nearby authored punctuation even on a mostly unpunctuated track.
    const sparse = [];
    let stop = Infinity;
    for (let i = pieces.length - 1; i >= 0; i--) {
      if (pieces[i + 1] && pieces[i + 1].s - pieces[i].e > MAX_GAP) stop = Infinity;
      if (endsSentence(pieces[i].t)) stop = i;
      sparse[i] = stop - i > 3;
    }
    const out = [];
    let cur = null;
    const close = () => { if (cur) out.push(cur); cur = null; };
    pieces.forEach((p, k) => {
      if (cur && (p.s - cur.e > MAX_GAP || p.e - cur.s > MAX_SECONDS || cur.t.length + p.t.length > MAX_CHARS)) close();
      if (!cur) cur = start(p);
      else append(cur, p);
      const next = pieces[k + 1];
      if (endsSentence(p.t) || !next) close();
      // A sound cue isn't evidence of a stop. Keep internal markers in the
      // sentence, or with the following speech after a real stop. The normal
      // duration and gap limits above still apply. A trailing marker on an
      // unpunctuated track can stay separate if there's no speech after it.
      else if (sparse[k] && !MARKER.test(p.t) &&
               (!MARKER.test(next.t) || k + 2 === pieces.length || next.s - cur.e > MAX_GAP)) {
        const boundary = inferBoundary(cur, next, lang);
        if (boundary === '.' || boundary === ',') {
          cur.t += boundary;
          cur.parts[cur.parts.length - 1].b++;
        }
        if (boundary === '.' || boundary === 'break') close();
      }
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
    return merged;
  }
  // Long sentences -> clauses; then drop the bookkeeping.
  function toSentences(cues, lang = '') {
    lang = String(lang || '').split('-')[0];
    return whole(cues, lang).flatMap(c => splitLong(c, lang)).map(({ s, e, t, from, to, whole }) => whole ? { s, e, t, from, to, whole } : { s, e, t, from, to });
  }

  // around(cues, i): line i on screen is only a piece of a long sentence -> { text, from, last }: the sentence, how many of its words come before
  // the line, and its last line. null when the line is a sentence of its own (since v0.95.0).
  function around(cues, i) {
    const text = cues[i] && cues[i].whole;
    if (!text) return null;
    const tight = s => s.replace(/\s+/g, ''), all = tight(text), words = s => globalThis.LombHeard.words(s);
    let a = i;
    while (a && cues[a - 1].whole === text) a--;
    while (a <= i) {                                                       // the same sentence can come twice in a row
      let b = a, got = tight(cues[a].t);
      while (got.length < all.length && cues[b + 1] && cues[b + 1].whole === text) got += tight(cues[++b].t);
      if (got !== all) return null;
      if (i <= b) {
        const from = cues.slice(a, i).reduce((n, c) => n + words(c.t).length, 0), mine = words(cues[i].t), list = words(text);
        return mine.every((w, k) => list[from + k] === w) ? { text, from, last: b } : null;
      }
      a = b + 1;
    }
    return null;
  }

  globalThis.LombSentences = { toSentences, whole, around, endsSentence, splitLine, splitLong };
})();
