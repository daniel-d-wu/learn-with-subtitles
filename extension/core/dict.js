// Offline dictionary: reads extension/dict/<lang>/ (built by tools/build_dict_de.js) and answers lookups.
// Runs in the background service worker (background.js); the page scripts ask it with { type: 'dict' }.
//
// Files: index.json lists the first word of each chunk file; a lookup reads only the one chunk (~48 KB)
// that holds the word, and keeps recently read chunks in memory.
// Entry format, per lowercase word: [word, pos, short, senses] (a meaning of its own) or
// [word, pos, 0, 0, base, tag] (a form of `base`; its meaning is read from the base word's entry).
// Nouns add [6] gender and [7] "c" | "a" (see tools/build_dict_de.js).
//
// lookup(lang, word, line) -> { found, word, uses: [use], via } or { available: false } (no dictionary)
//   use = { word, pos, gloss, senses, base?, tag?, parts?, gender?, nounForm?, nounBase? }
//   at most MAX_USES, cleanest first. Nouns: gender "m" | "f" | "n" | "m|n" | "pl"; nounForm "plural", or "case"
//   for a form that takes no nominative article ("Hauses"); nounBase = the base noun to show with its article.
//   parts = [{ word, gloss, full }]: the word was only found by splitting it. Compounds (tag "compound"): gloss is the
//   parts' meanings ("shopkeeper + bridge"). Separable verbs (base "rein + fahren"): gloss is the verb's meaning.
// When the word as written is not in the dictionary, the rules in core/lemma_de.js are tried in order
// (spoken forms, separable verbs, endings, compounds); `via` says which one matched.
// A compound split must pass SPLIT_RULES, so that a caption error ("gabungen") does not become "Gabon + gene".
//
// suggest(lang, word) -> "Did you mean…?" for a word that was not found: at most 2 of [{ word, gloss }], most common first.
// levels(lang) -> Promise of the word levels (core/levels.js) or null: both rules use its frequency ranks.
(function (g) {
  'use strict';

  const MAX_USES = 3;
  const MAX_CHUNKS = 48;                       // ~2.3 MB of parsed chunks kept in memory

  // When a compound split is believable. Ranks are base-word ranks (1 = most common word).
  const SPLIT_RULES = {
    nameTailLetters: 5, nameTailRank: 10000,   // a name may only come first, before a common word of 5+ letters: "Berlin-reise"
    shortTail: 3, shortTailHeadRank: 20000,    // a last part this short needs a common first part: "Bahnhofs-klo", not "Gabun-gen"
  };
  const MAX_SUGGESTIONS = 2;

  // First phrase of a full definition, without notes in brackets (as in tools/build_dict_de.js).
  function phraseOf(def) {
    let x = String(def || '').replace(/^\s*as an? [^:]{1,40}:\s*/i, '');
    x = x.replace(/\s*[(\[][^()\[\]]*…$/, '');            // a long definition can be cut inside a note
    for (let i = 0; i < 3; i++) x = x.replace(/\[[^\[\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ');
    for (let p of x.split(/[;,]/)) {
      p = p.replace(/\s+/g, ' ').trim().replace(/^to\s+(?=\S)/i, '').replace(/^[\s.:–-]+|[\s.:–-]+$/g, '');
      if (p) return p;
    }
    return '';
  }

  function create(loadJson, levels = async () => null) {
    const index = new Map();                   // lang -> Promise(index) | null
    const chunks = new Map();                  // "lang/NNN" -> Promise(object), most recently used last

    function getIndex(lang) {
      if (!index.has(lang)) index.set(lang, loadJson(`${lang}/index.json`).catch(() => { index.delete(lang); return null; }));
      return index.get(lang);
    }
    async function probe(lang, key) {
      const idx = await getIndex(lang);
      if (!idx || !key) return null;
      const k = key.toLowerCase();
      let lo = 0, hi = idx.chunks.length - 1, at = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (idx.chunks[m] <= k) { at = m; lo = m + 1; } else hi = m - 1; }
      if (at < 0) return null;
      const id = `${lang}/${String(at).padStart(3, '0')}`;
      let p = chunks.get(id);
      if (p) chunks.delete(id);                // move to the end (most recently used)
      else p = loadJson(`${id}.json`).catch(() => { chunks.delete(id); return {}; });   // not remembered: the next lookup tries again
      chunks.set(id, p);
      if (chunks.size > MAX_CHUNKS) chunks.delete(chunks.keys().next().value);
      return (await p)[k] || null;
    }

    const own = u => !!u[2];
    // A word's own meanings (optionally of one part of speech) -> { word, pos, gloss, senses } or null.
    // gender: which of several nouns spelled the same ("Bände" -> der Band = volume, not das Band = tape).
    async function meaningOf(lang, word, pos, gender) {
      const list = (await probe(lang, word)) || [];
      const pick = (gender && list.find(u => own(u) && u[0] === word && u[1] === pos && u[6] === gender)) ||
        list.find(u => own(u) && u[0] === word && (!pos || u[1] === pos)) ||
        list.find(u => own(u) && (!pos || u[1] === pos)) || list.find(own);
      return pick ? { word: pick[0], pos: pick[1], gloss: pick[2], senses: pick[3] || [], withArticle: articleForm(pick) } : null;
    }
    // "Angestellter" (adjectival noun) takes its article as "der Angestellte".
    const articleForm = u => u[7] === 'a' ? u[0].slice(0, -1) : u[0];
    // Gender fields of a use. base = the base noun's form that takes the article (for forms).
    const nounOf = (u, base) => {
      if (u[1] !== 'noun' || !u[6]) return {};
      if (own(u)) return u[7] === 'a' ? { gender: u[6], nounForm: 'case', nounBase: articleForm(u) } : { gender: u[6] };
      const nounForm = u[7] ? 'case' : u[5] === 'plural' ? 'plural' : null;
      return nounForm ? { gender: u[6], nounForm, nounBase: base } : { gender: u[6] };
    };

    // Raw entries of the hovered word -> clean uses: case and names sorted out, forms given their base
    // word's meaning, one form per part of speech, at most MAX_USES.
    // midSentence: the word is capitalized but not at the start of a sentence, so (in German) a noun.
    async function expand(lang, list, shown, midSentence) {
      let l = list.slice();
      const lower = shown === shown.toLowerCase();
      // "lange" (lowercase in the text): not the surname Lange or a noun "Lange".
      if (lower && l.some(u => u[0] === u[0].toLowerCase())) l = l.filter(u => u[0] === u[0].toLowerCase());
      // "zu Hause": the noun, not the verb "hause".
      if (!lower && midSentence && l.some(u => u[0] !== u[0].toLowerCase())) l = l.filter(u => u[0] !== u[0].toLowerCase());
      if (l.some(u => u[1] !== 'name')) l = l.filter(u => u[1] !== 'name');
      // Exact spelling first ("Hause" -> the noun before the verb "hause").
      l.sort((a, b) => (a[0] === shown ? 0 : 1) - (b[0] === shown ? 0 : 1));
      const out = [], ownPos = new Set(l.filter(own).map(u => u[1])), formPos = new Set();
      // "Mäuse": the plural of Maus is listed before the plural-only slang "money"; show both.
      const firstNoun = l.find(u => u[1] === 'noun');
      if (firstNoun && !own(firstNoun) && l.some(u => own(u) && u[1] === 'noun' && u[6] === 'pl')) ownPos.delete('noun');
      let nounForm = null;
      for (const u of l) {
        if (out.length >= MAX_USES) break;
        if (own(u)) { out.push(Object.assign({ word: u[0], pos: u[1], gloss: u[2], senses: u[3] || [] }, nounOf(u))); continue; }
        // One form per part of speech, but both genders of one base noun ("Seen": der See, die See).
        const twin = nounForm && u[1] === 'noun' && u[4] === nounForm[4] && u[6] !== nounForm[6] && !u[7] === !nounForm[7] && u[5] === nounForm[5];
        if (ownPos.has(u[1]) || (formPos.has(u[1]) && !twin)) continue;   // "ranhalten": its own meaning, not "form of heranhalten"
        const m = await meaningOf(lang, u[4], u[1], u[6]);
        if (!m) continue;
        formPos.add(u[1]);
        if (u[1] === 'noun') nounForm = nounForm || u;
        out.push(Object.assign({ word: u[0], pos: u[1], gloss: m.gloss, senses: m.senses, base: m.word, tag: u[5] || null }, nounOf(u, m.withArticle)));
      }
      return out;
    }

    // Verb lemmas a word can be a form of ("halte" -> ["halten"]).
    async function verbBases(lang, word) {
      const list = (await probe(lang, word)) || [];
      return [...new Set(list.filter(u => u[1] === 'verb').map(u => own(u) ? u[0] : u[4]))];
    }

    // "Ich halte mich ran." Hovering "halte" (or "ran"): the particle at the end of the clause belongs to
    // the verb -> "ranhalten". Only when that verb is in the dictionary.
    async function separated(lang, word, line) {
      const L = g.LombLemmaDe;
      if (lang !== 'de' || !L || !line) return null;
      const clause = L.clauseOf(line, word);
      const last = clause[clause.length - 1], w = word.toLowerCase();
      if (!last || !L.PARTICLES.has(last) || clause.length < 2) return null;
      const verbs = w === last ? clause.slice(0, -1) : [w];
      for (const v of verbs) {
        for (const base of await verbBases(lang, v)) {
          const m = await meaningOf(lang, last + base, 'verb');
          if (m) return { word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: m.word, tag: `with “${last}”` };
        }
      }
      return null;
    }

    // Separable verbs: "ranzuhalten", "rangehalten", "mitkommt" (also ran- as heran-).
    async function separable(lang, word) {
      const L = g.LombLemmaDe;
      for (const { prefix, rest } of L.splitPrefix(word)) {
        const prefixes = [prefix].concat(L.CLIPPED[prefix] ? [L.CLIPPED[prefix]] : []);
        const tries = [];
        if (rest.startsWith('zu') && rest.length > 4) tries.push({ bases: [rest.slice(2)], tag: 'zu-infinitive' });
        tries.push({ bases: await verbBases(lang, rest), tag: rest.startsWith('ge') ? 'past participle' : null });
        for (const t of tries) for (const p of prefixes) for (const b of t.bases) {
          const m = await meaningOf(lang, p + b, 'verb');
          if (m) return [{ word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: m.word, tag: t.tag }];
        }
      }
      return null;
    }

    // A separable verb the dictionary does not list ("reinfahren"): prefix + the verb's meaning,
    // shown as "go at speed", with "rein + fahren" under the word. Lowercase words only (German verbs are lowercase).
    async function separableLoose(lang, word) {
      const L = g.LombLemmaDe;
      if (word !== word.toLowerCase()) return null;
      for (const { prefix, rest } of L.splitPrefix(word)) {
        if (!L.PARTICLES.has(prefix)) continue;
        const bases = rest.startsWith('zu') && rest.length > 4 ? [rest.slice(2)] : await verbBases(lang, rest);
        for (const b of bases) {
          const m = await meaningOf(lang, b, 'verb');
          if (m) return [{ word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: `${prefix} + ${m.word}`, tag: null, parts: [{ word: prefix, gloss: '', full: '' }, part(m.word, m)] }];
        }
      }
      return null;
    }

    // One part of a split word. gloss = its first meaning phrase, whole ("exam"): the short line (u.gloss) may be
    // cut with "…", then the phrase is read from the full definitions. full = its first two definitions.
    function part(word, u) {
      let gloss = String(u.gloss || '').split(/[;,]\s*/)[0].trim();
      if (gloss.endsWith('…')) gloss = (u.senses || []).map(phraseOf).find(p => p.startsWith(gloss.slice(0, -1))) || gloss;
      return { word, gloss, full: (u.senses || []).slice(0, 2).join('; ') || u.gloss || '' };
    }
    const partsGloss = parts => parts.map(p => p.gloss || p.word).join(' + ');
    const CONTENT = new Set(['noun', 'verb', 'adjective', 'adverb']);
    const FUNCTION = new Set(['article', 'determiner', 'pronoun', 'conjunction', 'interjection', 'particle']);
    const cap1 = s => s[0].toUpperCase() + s.slice(1);

    // Compound nouns: longest known last part, then a known first part. "Krämerbrücke" -> Krämer + Brücke.
    // The last part must be a content word (a 3-letter one a noun: "Bahnhofs-klo", not "aussehen-der").
    async function compound(lang, word) {
      const L = g.LombLemmaDe, list = await levels(lang);
      const rank = u => (list && list.rankOf(u.base || u.word)) || Infinity;
      const believable = (h, t, tail) => !list ||
        ((h.pos !== 'name' || (tail.length >= SPLIT_RULES.nameTailLetters && rank(t) <= SPLIT_RULES.nameTailRank)) && t.pos !== 'name' &&
        (tail.length > SPLIT_RULES.shortTail || rank(h) <= SPLIT_RULES.shortTailHeadRank));
      const noun = word[0] !== word[0].toLowerCase();
      for (const { head, tail } of L.compoundSplits(word)) {
        const tl = (await expand(lang, (await probe(lang, tail)) || [], cap1(tail)))
          .filter(u => CONTENT.has(u.pos) && (!noun || u.pos === 'noun') && (tail.length > 3 || u.pos === 'noun'));
        if (!tl.length) continue;
        const hl = (await expand(lang, (await probe(lang, head)) || [], cap1(head))).filter(u => !FUNCTION.has(u.pos));
        if (!hl.length || !believable(hl[0], tl[0], tail)) continue;
        const parts = [hl[0], tl[0]].map(u => part(u.base || u.word, u));
        // A compound noun has the gender of its last part ("Krämerbrücke": die, like Brücke).
        return [Object.assign({ word, pos: tl[0].pos, gloss: partsGloss(parts), senses: [], parts, tag: 'compound' },
          tailGender(tl[0], b => word.slice(0, word.length - tail.length) + b.toLowerCase()))];
      }
      return null;
    }
    function tailGender(u, whole) {
      if (u.pos !== 'noun' || !u.gender) return {};
      const out = { gender: u.gender };
      if (u.nounForm) { out.nounForm = u.nounForm; out.nounBase = whole(u.nounBase || u.word); }
      return out;
    }
    // A noun found by dropping an ending or a spoken spelling ("Infos" -> Info) is a form we can't name:
    // no article on the word itself, only on its base.
    const asForm = u => u.pos === 'noun' && u.gender ? { nounForm: 'case', nounBase: u.nounBase || u.word } : {};

    // Hyphenated words ("Erste-Hilfe-Kurs", "Social-Media-Plattformen"): each part looked up on its own.
    async function hyphenated(lang, word) {
      const pieces = word.split('-').filter(Boolean);
      if (pieces.length < 2) return null;
      const parts = [];
      let lastUse = null;
      for (const [i, p] of pieces.entries()) {
        // Inner parts lowercase first ("Erste-Hilfe-Kurs": erste = first, not the noun Erste); nouns still match.
        let r = i < pieces.length - 1 ? await lookup(lang, p.toLowerCase(), '', true) : { found: false };
        if (!r.found) r = await lookup(lang, p, '', true);
        const u = lastUse = r.found ? r.uses[0] : null;
        if (!u) parts.push({ word: p, gloss: '', full: '' });
        else if (u.tag === 'compound') parts.push(...u.parts);               // a part that is a compound itself
        else parts.push(part(u.parts ? p : u.base || u.word, u));
      }
      if (!parts.some(p => p.gloss)) return null;
      return [Object.assign({ word, pos: 'noun', gloss: partsGloss(parts), senses: [], parts, tag: 'compound' },
        lastUse ? tailGender(lastUse, b => word.slice(0, word.lastIndexOf('-') + 1) + b) : {})];
    }

    // inner: a part of a hyphenated word (no hyphen rule again).
    async function lookup(lang, word, line, inner) {
      const idx = await getIndex(lang);
      if (!idx) return { available: false };
      const shown = String(word || '').replace(/^[-'’"„“]+|[-'’"“”]+$/g, '');
      if (!shown) return { available: true, found: false };
      // Capitalized after other words in its sentence ("ich bin zu Hause"), not at a sentence start.
      const at = line ? String(line).search(new RegExp(`(^|[^\\p{L}])${shown.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u')) : -1;
      const midSentence = at > 0 && !/(^|[.!?…:"„“–—-])\s*$/.test(String(line).slice(0, at + 1));
      let uses = await expand(lang, (await probe(lang, shown)) || [], shown, midSentence), via = uses.length ? 'word' : null;
      const sep = await separated(lang, shown, line);
      if (sep) { uses = [sep].concat(uses.filter(u => u.base !== sep.base)).slice(0, MAX_USES); via = 'separated'; }
      const L = lang === 'de' && g.LombLemmaDe;
      if (!uses.length && L) {
        for (const s of L.spoken(shown)) {
          const u = await expand(lang, (await probe(lang, s.word)) || [], s.word);
          if (u.length) { uses = u.map(x => Object.assign(x, asForm(x), { word: shown, base: x.base || x.word })); via = s.via; break; }
        }
      }
      if (!uses.length && L) { const u = await separable(lang, shown); if (u) { uses = u; via = 'separable verb'; } }
      if (!uses.length && L) {
        // "aussehenden" -> "aussehend" (present participle of aussehen): stems may be forms too.
        for (const s of L.stems(shown)) {
          const u = await expand(lang, (await probe(lang, s)) || [], s);
          if (u.length) { uses = u.slice(0, 1).map(x => Object.assign(x, asForm(x), { word: shown, base: x.base || x.word })); via = 'ending'; break; }
        }
      }
      if (!uses.length && L) { const u = await separableLoose(lang, shown); if (u) { uses = u; via = 'separable verb'; } }
      if (!uses.length && L && !inner && shown.includes('-')) { const u = await hyphenated(lang, shown); if (u) { uses = u; via = 'compound'; } }
      if (!uses.length && L) { const u = await compound(lang, shown); if (u) { uses = u; via = 'compound'; } }
      return { available: true, found: uses.length > 0, word: shown, uses, via };
    }

    // Words the captions may have meant: known words one small change away (the language's rules in core/lemma_*.js).
    async function suggest(lang, word) {
      const L = lang === 'de' ? g.LombLemmaDe : null, list = await levels(lang);
      const shown = String(word || '').replace(/^[-'’"„“]+|[-'’"“”]+$/g, '');
      if (!L || !list || shown.length < 3 || /\s/.test(shown)) return [];
      const out = [], seen = new Set();
      for (const c of list.rankedOf(L.similar(shown))) {
        if (seen.has(c.base)) continue;        // one form per base word: not both "Begabung" and "Begabungen"
        let w = c.word, r = await lookup(lang, w, '');
        if (shown[0] !== shown[0].toLowerCase() && w === w.toLowerCase()) {      // "Vorfaht": the noun Vorfahrt, not the verb form "vorfahrt"
          const n = await lookup(lang, cap1(w), '');
          if (n.found && n.uses[0].pos === 'noun' && n.uses[0].word === cap1(w)) { w = cap1(w); r = n; }
        }
        if (!r.found || !r.uses[0].gloss) continue;
        seen.add(c.base);
        out.push({ word: w, gloss: r.uses[0].gloss });
        if (out.length === MAX_SUGGESTIONS) break;
      }
      return out;
    }

    return { lookup, probe, suggest };
  }

  g.LombDict = { create, SPLIT_RULES };
})(typeof globalThis !== 'undefined' ? globalThis : self);
