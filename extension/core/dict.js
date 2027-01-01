// Offline dictionary: reads extension/dict/<lang>/ (built by tools/build_dict_de.js) and answers lookups.
// Runs in the background service worker (background.js); the page scripts ask it with { type: 'dict' }.
//
// Files: index.json lists the first word of each chunk file; a lookup reads only the one chunk (~48 KB)
// that holds the word, and keeps recently read chunks in memory.
// Entry format, per lowercase word: [word, pos, short, senses] (a meaning of its own) or
// [word, pos, 0, 0, base, tag] (a form of `base`; its meaning is read from the base word's entry).
// [word, pos, short, senses, phrase, "short form" | "one word"]: short for a phrase ("Wiedersehen" = auf Wiedersehen), with
// the phrase's meaning; the reading has base = the phrase. Nouns add [6] gender and [7] "c" | "a" (see tools/build_dict_de.js).
// The readings come in the dictionary's order; core/reading.js puts them in order for the line (background.js).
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
// Spanish (built by tools/build_dict_es.js, rules in core/lemma_es.js) has no compounds. Its uses can also have:
//   orBase  the verb form belongs to a second verb too ("fui": base ser, orBase ir); that verb is the next use
//   tag     a tense, "feminine", "diminutive" …, or "from da + me + lo" for a form with pronouns attached
//   nounForm "plural" without nounBase = plural-only (las gafas); "diminutive" / "augmentative": made from nounBase
// The line decides between readings: "me acuerdo" -> acordarse, "el capital" / "la capital", "yo como" -> comer.
//
// Our own corrections, extension/dict/fixes_<lang>.json, are laid over the entries when they are read, whatever dictionary the
// entries come from: a new one can replace the chunk files and the corrections stay. Its parts (all by hand):
//   meanings { "Platz noun": "place; seat" }            the short meaning of a word and part of speech ("See noun f": of one gender)
//   readings { "mir": [entry, …] }                       entries in the format above; they replace those of the same part of speech
//   first    { "aus": "preposition" }                    the reading to list first ("verb", or "verb gehören" with its base word); the line can still choose another.
//                                                     "platten": "noun Platte": the plural before the rare noun spelled like it, everywhere in a sentence
//   reflexive { "anschauen": [0, "look at; watch"] }     the meaning with mich / with mir (0 = the dictionary's own); 0 for the whole verb:
//                                                     never as a reflexive verb ("sich schicken" = be befitting)
//   reflexiveIn { "es": { "umziehen": ["cambiarse de ropa"] } }   the same in the user's language (core/meanings.js)
//   needsSelf { "a": ["umziehen"], "d": ["vorstellen"] }    verbs that need mich / mir, or mean something else with it: underlined in Hunt mode
//   gender   { "Teil": "m" }                             the gender people mean when nothing in the line decides (core/marks.js); "": none, it varies
//   hide     { "paar": ["adjective"], "pläne": ["noun f"] }   readings nobody means today ("noun f": only that gender; "noun own": not
//                                                     the forms: "Freunde" is the plural of Freund, its own entry only says "friends")
//
// withList(lang, uses): adds list to each reading: its meanings one by one, most common first, at most 4 (since v0.68.0). They come from
// extension/dict/meanings_<lang>.json (tools/build_meaning_groups.js) if the entry still has the short meaning that file was made for, so a
// meaning we corrected wins; otherwise from the entry itself. savedList(lang, word, gloss): the same for a saved word
// with the short meaning gloss; saved with a meaning that is not there today: the entry of its kind and gender, or null when that is not clear.
// A verb with sich (se) has the lines that start with "(sich)" ("(se)"), else its own short meaning (since v0.75.0).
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
  const ALT_BASE_RANK = 8000;                  // a second verb for a form is only named if it is this common: creo = creer or crear
  const MAX_SUGGESTIONS = 2;
  const lemmaOf = lang => ({ de: g.LombLemmaDe, es: g.LombLemmaEs }[lang] || null);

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

  // The meanings of an entry one by one: its definitions without the labels in front ("(transitive)") and notes in []. short: its short meaning.
  const MAX_LIST = 4;
  function listFrom(senses, short) {
    const out = [], add = x => {
      x = String(x || '').replace(/\s*\[[^\[\]]*(\]|…?$)/g, '').replace(/^\s*(\([^()]*\)\s*[:,]?\s*)+(?=\S)/, '').replace(/\s+/g, ' ').replace(/[\s.:;,]+$/, '').trim();
      if (x) out.push(x);
    };
    (senses || []).forEach(add);
    if (!out.length) String(short || '').split(/;\s+/).forEach(add);
    return g.LombSaved.tidyAll(out, MAX_LIST, short);
  }

  // A word like "constructor" must not find what every JavaScript object inherits: the loaded files get no prototype.
  const bare = o => { if (o && typeof o === 'object' && !Array.isArray(o)) { Object.setPrototypeOf(o, null); for (const k in o) bare(o[k]); } return o; };

  function create(load, levels = async () => null) {
    const loadJson = path => load(path).then(bare);
    const index = new Map();                   // lang -> Promise(index) | null
    const fixes = new Map();                   // lang -> Promise(our corrections) | null
    const lists = new Map();                   // lang -> Promise(meanings_<lang>.json) | null
    let builtOf = null;                        // Promise(compounds_de.json), what we wrote by hand about words put together from two
    const chunks = new Map();                  // "lang/NNN" -> Promise(object), most recently used last

    function getIndex(lang) {
      if (!index.has(lang)) index.set(lang, loadJson(`${lang}/index.json`).catch(() => { index.delete(lang); return null; }));
      return index.get(lang);
    }
    // Only for the learned languages ("de"), not the pairs that hold meanings in another language ("de-es").
    function getFixes(lang) {
      if (lang.length !== 2) return null;
      if (!fixes.has(lang)) fixes.set(lang, loadJson(`fixes_${lang}.json`).catch(() => null));
      return fixes.get(lang);
    }
    function getLists(lang) {
      if (!lists.has(lang)) lists.set(lang, lang.length !== 2 ? null : loadJson(`meanings_${lang}.json`).catch(() => null));
      return lists.get(lang);
    }
    // Is this short meaning our correction of this very word? "therefore" is ours for ergo and the dictionary's for deshalb.
    const isOurs = (M, word, pos, gloss) => !!M && ['', ' m', ' f', ' n'].some(x => M[`${word} ${pos}${x}`] === gloss);
    // Its lists as sets, once. Without the file: nothing by hand, no part is refused.
    const getBuilt = () => builtOf = builtOf || loadJson('compounds_de.json').then(c => {
      const sets = {}; for (const k of ['shortFirst', 'shortLast', 'shortSmall', 'givenNames', 'placeWords', 'names', 'foreign']) sets[k] = new Set(c[k]);
      return { c, sets, never: { first: new Set(c.never.first), last: new Set(c.never.last), swiss: new Set(c.never.swiss) } };
    }).catch(() => null);
    // pos: '' for any. Only next to the short meaning the line was made for.
    async function listOf(lang, word, gloss, pos = '') {
      const all = await getLists(lang), key = String(word || '').toLowerCase(), hit = gloss && all && (all[key] || []).find(x => x[3] === gloss && (!pos || x[1] === pos));
      if (!hit) return null;
      const fx = await getFixes(lang), M = fx && fx.meanings || {};
      return M[`${hit[0]} ${hit[1]} ${hit[2]}`] || M[`${hit[0]} ${hit[1]}`] ? null : g.LombSaved.once(hit[4].split(' | ')).slice(0, MAX_LIST);
    }
    // more: what the record still knows: { gender, text, line }, its gender, the word as it was saved and the subtitle line.
    async function savedList(lang, word, gloss, more) {
      const self = selfOf(lang, word);
      if (self) return selfList(lang, self, gloss);
      const list = await listOf(lang, word, gloss);
      if (list) return list;
      const all = (await probe(lang, word)) || [], same = all.find(x => x[2] === gloss);
      if (same) return entryList(lang, same);
      const u = more ? await entryOf(lang, word, all, more, gloss) : null;
      if (u) return await stillThere(lang, u, gloss) ? null : entryList(lang, u);
      // "Wandern", saved as "gerund of wandern": no entry of its own, a form of the verb.
      if (!more || all.some(x => x[2] && (x[1] === 'noun') === !!more.gender)) return null;
      const r = await lookup(lang, more.text || word, '', false, 5), fit = r.found && r.via === 'word' ? (await withList(lang, r.uses)).filter(x => x.list && (more.gender ? x.pos === 'noun' && x.gender === more.gender : x.pos !== 'noun')) : [];
      return fit.length === 1 ? fit[0].list : null;
    }
    // The explanations our short lines leave out (since v0.88.0), for My Words: { meaning: "a mental technique to …" }, or null. They are in the dictionary's full definitions.
    async function notesOf(lang, word, list) {
      const all = list && list.length ? (await probe(lang, selfOf(lang, word) || word)) || [] : [], raws = all.flatMap(u => [...Array.isArray(u[3]) ? u[3] : [], u[2]]).filter(Boolean);
      const out = Object.fromEntries((list || []).map(x => [x, g.LombSaved.noteFor(x, raws)]).filter(x => x[1]));
      return Object.keys(out).length ? out : null;
    }
    // "bench", saved for one sentence with die Bank: still one of its meanings, so not an old one. It stays, it says which one was meant.
    const pieces = x => String(x || '').toLowerCase().replace(/\s*\([^()]*\)/g, '').split(/[,;]/).map(y => y.trim().replace(/^(to|an?|the) /, '')).filter(Boolean);
    async function stillThere(lang, u, gloss) {
      const fx = await getFixes(lang), own = isOurs(fx && fx.meanings, u[0], u[1], u[2]) ? [] : u[3] || [];         // where we corrected the dictionary, its other text no longer counts
      const have = new Set(pieces([u[2], ...own, ...await listOf(lang, u[0], u[2], u[1]) || []].join('; '))), stored = pieces(gloss);
      return stored.length > 0 && stored.every(x => have.has(x));
    }
    // Which entry a word saved with an older meaning is: the only one of its kind and gender; else the one its line means, if something in the
    // line says so (core/reading.js, why); else the only one with a line in our list; else the only one that shares a word with the old meaning. Not clear: null.
    const wordsOf = x => new Set((String(x || '').toLowerCase().match(/\p{L}{3,}/gu) || []).filter(w => !/^(the|and|for|with|something|someone|not)$/.test(w)));
    async function entryOf(lang, word, all, { gender, text, line }, gloss) {
      const own = all.filter(u => u[2] && u[1] !== 'name' && u[0].toLowerCase() === word.toLowerCase()), adjective = own.find(u => u[1] === 'adjective');
      // quiet and quietly are one word in German: the adjective.
      const fit = own.filter(u => gender ? u[1] === 'noun' && u[6] === gender : u[1] !== 'noun' && !(u[1] === 'adverb' && adjective && u[2].slice(0, 4) === adjective[2].slice(0, 4)));
      if (!gender && own.length === 1) return own[0];                                          // a noun saved before its gender was stored
      if (fit.length < 2) return fit[0] || null;
      const said = line && g.LombReading ? await lineMeans(lang, text || word, line, fit) : null;
      if (said) return said;
      const lists = await getLists(lang), listed = fit.filter(u => (lists && lists[word.toLowerCase()] || []).some(x => x[0] === u[0] && x[1] === u[1] && x[2] === (typeof u[6] === 'string' ? u[6] : '')));
      if (listed.length === 1) return listed[0];
      const old = wordsOf(gloss), alike = fit.filter(u => [...wordsOf([u[2], ...(u[3] || [])].join(' '))].some(w => old.has(w)));
      return alike.length === 1 ? alike[0] : null;
    }
    async function lineMeans(lang, word, line, fit) {
      const r = await lookup(lang, word, line, false, 5);
      if (!r.found) return null;
      const { uses, why } = g.LombReading.choose(r.uses, { lang, word, line }), hits = fit.filter(u => u[1] === uses[0].pos);
      // Something speaks for the first one, or against every other one ("Die Musik ist laut.": nothing follows, so not the preposition).
      const others = uses.map((u, i) => [u, why[i]]).slice(1).filter(([u]) => fit.some(x => x[1] === u.pos));
      return hits.length === 1 && (why[0].some(x => x !== 'not alone') || others.length && others.every(([, w]) => w.length)) ? hits[0] : null;
    }
    async function entryList(lang, u, deep) {
      const list = await listOf(lang, u[0], u[2], u[1]);
      if (list) return list;
      const fx = await getFixes(lang), made = await real(lang, listFrom(isOurs(fx && fx.meanings, u[0], u[1], u[2]) ? null : u[3], u[2]), deep);
      return made.length ? made : null;
    }
    // "nominalization of altes: something old" -> something old; only "synonym of abadía" -> the meanings of abadía.
    async function real(lang, list, deep) {
      const labels = list.map(x => g.LombSaved.labelOf(x));
      if (!labels.some(Boolean)) return list;
      const rest = list.map((x, i) => labels[i] ? labels[i].rest : x).filter(Boolean);
      if (rest.length || deep) return rest.length ? rest : list;
      const from = labels.find(Boolean).base, u = ((await probe(lang, from)) || []).find(x => x[2] && x[1] !== 'name');
      return u && await entryList(lang, u, true) || list;
    }
    // "sich bewerben" -> bewerben, "acordarse" -> acordarse; else null.
    const selfOf = (lang, base) => lang === 'de' ? (/^sich\s+(\S+)$/i.exec(base || '') || [])[1] || null : lang === 'es' && /^\S+[aeií]rse$/.test(base || '') ? base : null;
    async function selfList(lang, base, gloss) {
      const all = await getLists(lang), key = base.toLowerCase(), own = lang === 'es';
      for (const [k, only] of own ? [[key, false], [key.slice(0, -2), true]] : [[key, true]]) {
        const lines = (all && all[k] || []).filter(x => x[1] === 'verb').flatMap(x => x[4].split(' | ')).filter(x => !only || /^\((sich|se)\)/.test(x)).map(x => x.replace(/^\((sich|se)\)\s*/, ''));
        if (lines.length) return g.LombSaved.once(lines).slice(0, MAX_LIST);
      }
      // No line of ours: its short meaning, today's when the stored one is an old one and there is only one.
      const today = [...new Set(((await probe(lang, base)) || []).filter(u => u[1] === 'verb').flatMap(u => own ? [u[2]] : Array.isArray(u[6]) ? u[6].map(x => x && x[0]) : []).filter(Boolean))];
      const made = g.LombSaved.tidyAll(String(today.length === 1 && !today.includes(gloss) ? today[0] : gloss || '').split(/;\s+/), MAX_LIST);
      return made.length ? made : null;
    }
    // Compounds keep the meanings of their parts.
    async function withList(lang, uses) {
      const fx = await getFixes(lang), M = fx && fx.meanings || {};
      return Promise.all((uses || []).map(async u => {
        if (!u.gloss || u.list || (u.tag === 'compound' && u.parts)) return u;
        const self = u.pos === 'verb' && (u.self ? u.base : lang === 'es' && selfOf(lang, u.base || u.word));
        if (self) { const list = await selfList(lang, self, u.gloss); return list ? Object.assign({}, u, { list }) : u; }
        const word = String(u.base || u.word).split(' + ').pop(), ours = isOurs(M, word, u.pos, u.gloss) || isOurs(M, u.word, u.pos, u.gloss);
        const list = await listOf(lang, word, u.gloss, u.pos) || await real(lang, listFrom(ours ? null : u.senses, u.gloss));
        return list.length ? Object.assign({}, u, { list }) : u;
      }));
    }
    function corrected(list, k, fx) {
      const readings = fx.readings && fx.readings[k], hide = fx.hide && fx.hide[k], first = fx.first && fx.first[k], M = fx.meanings || {};
      let l = list || [];
      if (hide) l = l.filter(u => !hide.includes(u[1]) && !hide.includes(u[1] + ' ' + u[6]) && !(u[2] && hide.includes(u[1] + ' own')));
      if (readings) l = readings.concat(l.filter(u => !readings.some(r => r[1] === u[1])));
      // reflexive { "anschauen": [accusative, dative] }: short meanings of the verb with sich, or 0 (see build_dict_de.js, field 6).
      const self = fx.reflexive && fx.reflexive[k];
      if (self !== undefined) l = l.map(u => u[1] !== 'verb' || !u[2] || u[4] ? u : Object.assign(u.slice(), { 4: 0, 5: 0, 6: !self ? 0 : [0, 1].map(i => self[i] ? [self[i], (u[6] && u[6][i] || [0, []])[1]] : u[6] ? u[6][i] : 0) }));
      l = l.map(u => {
        const m = u[2] && !(readings && readings.includes(u)) && (M[`${u[0]} ${u[1]} ${u[6]}`] || M[`${u[0]} ${u[1]}`]);
        return m ? Object.assign(u.slice(), { 2: m }) : u;
      });
      if (first) { const [pos, base] = first.split(' '), is = u => u[1] === pos && (!base || u[4] === base); l = l.filter(is).concat(l.filter(u => !is(u))); }
      return l.length ? l : null;
    }
    async function probe(lang, key) {
      const fx = await getFixes(lang), list = await entriesOf(lang, key);
      return fx && key ? corrected(list, key.toLowerCase(), fx) : list;
    }
    async function entriesOf(lang, key) {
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
    const needsSelf = (fx, kind, verb) => !!(fx && fx.needsSelf && (fx.needsSelf[kind] || []).includes(verb));
    // [part of speech, base word] of our `first` for a word, or [].
    async function handFirst(lang, word) {
      const fx = await getFixes(lang), first = fx && fx.first && fx.first[word.toLowerCase()];
      return first ? first.split(' ') : [];
    }
    // Can a German noun that is also a plural (our `first`: "Fächer", "Boxen") only be one thing here? Its article says so: "einen Fächer", "beim
    // Boxen", or "Boxen ist gesund". -> the genders left, or null when it may be the plural: "die Fächer", "die Zahl der Fächer", "mit den Boxen".
    const ONE = { __proto__: null, das: 'n', dem: 'm n', des: 'm n', im: 'm n', am: 'm n', vom: 'm n', beim: 'm n', zum: 'm n', zur: 'f', ins: 'n', ans: 'n', aufs: 'n', 'fürs': 'n', durchs: 'n', ums: 'n', 'übers': 'n' };
    const SEVERAL = /^(paar|viele[nr]?|wenige[nr]?|beide[nr]?|mehrere[nr]?|einige[nr]?|alle[nr]?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)$/;
    async function onlyOne(shown, line, index) {
      const words = [...String(line || '').matchAll(g.LombHeard.WORD_RE)], at = words[index] && words[index][0] === shown ? index : words.findIndex(m => m[0] === shown);
      if (at < 0) return null;
      const near = i => !/[.!?…:;,–—()"„“]/.test(line.slice(words[i].index + words[i][0].length, words[i + 1].index));         // no punctuation between this word and the next
      if ((!at || !near(at - 1)) && at + 1 < words.length && near(at) && /^(ist|war|wird|wurde|macht|kann|hilft|gehört)$/.test(words[at + 1][0])) return ['m', 'f', 'n'];
      let j = at - 1;
      while (j >= 0 && j > at - 4 && near(j)) {
        const w = words[j][0].toLowerCase(), end = (w.match(/^(?:ein|kein|mein|dein|sein|ihr|unser|eur|euer|dies|jen|jed|welch|manch|solch)(e|er|es|em|en|)$/) || [])[1];
        if (ONE[w]) return ONE[w].split(' ');
        if (/^ein/.test(w) && end !== undefined || /^jed/.test(w) && end) return { '': ['m', 'n'], e: ['f'], en: ['m'], em: ['m', 'n'], er: /^jed/.test(w) ? ['m', 'f'] : ['f'], es: ['m', 'n'] }[end];
        if (end === '') return ['m', 'n'];                                                  // mein Fächer
        if (end === 'es' || end === 'em') return ['m', 'n'];
        // "den Fächer": several would be "den Fächern". "den Platten flicken" is one, "auf den Platten" several.
        if (w === 'den' || end === 'en') return /[ns]$/.test(shown) && j && near(j - 1) && /^(aus|bei|mit|nach|seit|von|zu|außer|gegenüber|an|auf|hinter|in|neben|über|unter|vor|zwischen)$/.test(words[j - 1][0].toLowerCase()) ? null : ['m'];
        // "Der Fächer ist schön", but "die Zahl der Fächer" and "wegen der Fächer".
        if (w === 'der' || /^(dies|jen|welch|manch)er$/.test(w)) {
          const to = j && near(j - 1) ? words[j - 1][0] : '', of = to && (/^(wegen|während|trotz|statt|anstatt|aufgrund|innerhalb|außerhalb|dank|bezüglich|k?eine[mnrs]?|jede[mnrs]?|welche[mnrs]?)$/i.test(to) ||
            to !== to.toLowerCase() && ((await probe('de', to)) || []).some(u => u[0] === to && /^(noun|name)$/.test(u[1])));
          return of ? null : ['m'];
        }
        if (w !== words[j][0] || w === 'die' || end !== undefined || SEVERAL.test(w) || !((await probe('de', w)) || []).some(u => u[1] === 'adjective' || u[1] === 'adverb')) return null;
        j--;
      }
      return null;
    }
    const MADE = new Set(['diminutive', 'augmentative']);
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
      if (own(u) && u[7] === 'p') return { gender: u[6], nounForm: 'plural', nounBase: null };           // las gafas
      if (MADE.has(u[5])) return { gender: u[6], nounForm: u[5], nounBase: u[4] };                         // cafecito: el café
      if (own(u)) return u[7] === 'a' ? { gender: u[6], nounForm: 'case', nounBase: articleForm(u) } : { gender: u[6] };
      const nounForm = u[7] ? 'case' : u[5] === 'plural' ? 'plural' : null;
      return nounForm ? { gender: u[6], nounForm, nounBase: base } : { gender: u[6] };
    };

    // Raw entries of the hovered word -> clean uses: case and names sorted out, forms given their base
    // word's meaning, one form per part of speech, at most MAX_USES.
    // midSentence: the word is capitalized but not at the start of a sentence, so (in German) a noun.
    // first: the readings to put first (Spanish, from the word before it).
    // one: the genders of a single thing that its article leaves ("einen Platten"), or null.
    async function expand(lang, list, shown, midSentence, first, max = MAX_USES, one = null) {
      let l = list.slice();
      const lower = shown === shown.toLowerCase();
      // "lange" (lowercase in the text): not the surname Lange or a noun "Lange".
      if (lower && l.some(u => u[0] === u[0].toLowerCase())) l = l.filter(u => u[0] === u[0].toLowerCase());
      // "zu Hause": the noun, not the verb "hause".
      if (!lower && midSentence && l.some(u => u[0] !== u[0].toLowerCase())) l = l.filter(u => u[0] !== u[0].toLowerCase());
      if (l.some(u => u[1] !== 'name')) l = l.filter(u => u[1] !== 'name');
      // Exact spelling first ("Hause" -> the noun before the verb "hause").
      l.sort((a, b) => (a[0] === shown ? 0 : 1) - (b[0] === shown ? 0 : 1));
      // Spanish "habla" is a verb form far more often than the noun: the reading the level list counts it for comes first.
      const main = lang === 'es' && await levels(lang).then(list => list && list.baseOf && list.baseOf(shown));
      if (main) { const is = u => (own(u) && !u[4] ? u[0] : u[4]) === main; l.sort((a, b) => (is(a) ? 0 : 1) - (is(b) ? 0 : 1)); }
      // Our own `first` also counts at the start of a sentence, where every word is capitalized ("Wegen des Wetters": not the noun Wege).
      let [hand, handBase] = await handFirst(lang, shown).then(h => !lower && midSentence && !(h[0] === 'noun' && h[1]) ? [] : h);
      // A plural put first gives way to an article that is for one thing: "Er liebt das Boxen" is no loudspeakers.
      const single = u => own(u) && u[1] === 'noun' && !u[4] && u[7] !== 'p' && String(u[6]).split('|').some(x => one.includes(x));
      if (handBase && one && l.some(single)) { hand = handBase = undefined; l.sort((a, b) => (single(a) ? 0 : 1) - (single(b) ? 0 : 1)); }
      if (hand) { const is = u => u[1] === hand && (!handBase || u[4] === handBase); l.sort((a, b) => (is(a) ? 0 : 1) - (is(b) ? 0 : 1)); }
      if (first) l.sort((a, b) => (first(a) ? 0 : 1) - (first(b) ? 0 : 1));
      if (lang === 'de') await commonBaseFirst(lang, l, shown);
      const orBase = lang === 'es' ? await twoVerbs(lang, l) : null;
      const out = [], ownPos = new Set(l.filter(own).map(u => u[1])), formPos = new Set();
      // "Mäuse": the plural of Maus is listed before the plural-only slang "money"; show both.
      const firstNoun = l.find(u => u[1] === 'noun');
      if (firstNoun && !own(firstNoun) && (hand === 'noun' && firstNoun[4] === handBase || l.some(u => own(u) && u[1] === 'noun' && u[6] === 'pl'))) ownPos.delete('noun');
      let nounForm = null;
      for (const u of l) {
        if (out.length >= max) break;
        if (own(u)) { out.push(Object.assign({ word: u[0], pos: u[1], gloss: u[2], senses: u[3] || [] }, u[4] ? { base: u[4], tag: u[5] || null } : {}, nounOf(u))); continue; }
        // One form per part of speech, but both genders of one base noun ("Seen": der See, die See).
        const twin = nounForm && u[1] === 'noun' && u[4] === nounForm[4] && u[6] !== nounForm[6] && !u[7] === !nounForm[7] && u[5] === nounForm[5];
        if (ownPos.has(u[1]) || (formPos.has(u[1]) && !twin && !(orBase && u === orBase.second))) continue;   // "ranhalten": its own meaning, not "form of heranhalten"
        const m = await meaningOf(lang, u[4], u[1], u[6]);
        if (!m) continue;
        formPos.add(u[1]);
        if (u[1] === 'noun') nounForm = nounForm || u;
        out.push(Object.assign({ word: u[0], pos: u[1], gloss: m.gloss, senses: m.senses, base: m.word, tag: u[5] || null }, nounOf(u, m.withArticle),
          orBase && u === orBase.first ? { orBase: orBase.second[4] } : {}));
      }
      return out;
    }
    // German: a form of several words of one kind ("hast": hasten, haben; "uns": er, du, ich, wir …). Only one is shown per part of
    // speech: the word the level list counts the form for, instead of the one Wiktionary happens to list first.
    async function commonBaseFirst(lang, l, shown) {
      const list = await levels(lang), set = (await handFirst(lang, shown))[1];
      const main = String(set || (list && list.baseOf && list.baseOf(shown)) || '').toLowerCase();
      if (!main) return;
      for (const pos of new Set(l.map(u => u[1]))) {
        const forms = l.filter(u => u[1] === pos && !own(u));
        if (forms.length < 2) continue;
        const by = forms.slice().sort((a, b) => (String(a[4]).toLowerCase() === main ? 0 : 1) - (String(b[4]).toLowerCase() === main ? 0 : 1));
        forms.map(u => l.indexOf(u)).forEach((at, i) => { l[at] = by[i]; });
      }
    }
    // Spanish: a verb form of two verbs (fui: ser, ir; creo: creer, crear). Puts the more common one first in `l`:
    // the one the level list counts the form for.
    async function twoVerbs(lang, l) {
      const forms = l.filter(u => u[1] === 'verb' && !own(u));
      if (forms.length < 2) return null;
      const list = await levels(lang), main = list && list.baseOf && list.baseOf(forms[0][0]);
      const rank = u => (list && list.rankOf(u[4])) || Infinity;
      const by = forms.slice().sort((a, b) => (a[4] === main ? 0 : 1) - (b[4] === main ? 0 : 1) || rank(a) - rank(b));
      forms.map(u => l.indexOf(u)).forEach((at, i) => { l[at] = by[i]; });
      const second = by.find(u => u[4] !== by[0][4]);
      return second && rank(second) <= ALT_BASE_RANK ? { first: by[0], second } : null;
    }

    // Verb lemmas a word can be a form of ("halte" -> ["halten"]).
    async function verbBases(lang, word, finiteOnly = false) {
      const list = (await probe(lang, word)) || [];
      return [...new Set(list.filter(u => u[1] === 'verb' &&
        (!finiteOnly || !/participle/.test(u[5] || ''))).map(u => own(u) ? u[0] : u[4]))];
    }

    // "Ich halte mich ran." Hovering "halte" (or "ran"): the particle at the end of the clause belongs to
    // the verb -> "ranhalten". Only when that verb is in the dictionary.
    // "zwei unterschiede" in captions without capitals: after a number or an article, a word that is mostly a noun is one.
    const BEFORE_NOUN = new Set(('der die das den dem ein eine einen einem einer kein keine keinen keiner zwei drei vier fünf sechs sieben acht neun zehn ' +
      'viele alle einige mehrere wenige beide paar').split(' '));
    async function nounThere(lang, word, before, after) {
      if (!BEFORE_NOUN.has(before) || after === 'ich') return false;                              // "das frage ich mich"
      const list = await levels(lang), main = list && list.baseOf && list.baseOf(word);
      return !!main && main !== main.toLowerCase();
    }
    // "Es gibt … wieder", "Morgen gibt es das wieder": there is … again, not wiedergeben. With another subject es is the object:
    // "Ich gebe es wieder", "Er gibt es wieder", "Der Film gibt es wieder". "Die Schuhe gibt es wieder" can be either: not sure, so no verb.
    function thereIs(words, v) {
      if (!words.includes('es') || !/^(gibt|gab|gäbe)$/.test(words[v])) return false;
      if (words.some(w => /^(ich|du|er|wir|ihr|man|wer)$/.test(w))) return false;
      if (words[v - 1] === 'es') return true;
      return !(words[v - 1] === 'sie' || words[v + 1] === 'sie' || v > 1 && /^(der|dieser|jeder)$/.test(words[0]));
    }
    // "von oben aus", "vom Geschmack her", "von Anfang an", "von klein auf", "von heute ab": the last word belongs to von, not to the verb.
    // It does belong to the verb in "Das hängt vom Wetter ab", "Er steht vom Stuhl auf", "Ich gehe vom Gegenteil aus".
    function ownedByVon(words, last, base) {
      const von = words[last - 2], x = words[last - 1], particle = words[last];
      if (!/^(von|vom)$/.test(von)) return false;
      if (particle === 'ab') return /^(hier|da|dort|jetzt|nun|heute|morgen|gestern|anfang|\p{L}+tag|mittwoch|\d+)$/u.test(x);
      if (particle === 'auf') return /^(klein|jung|grund|kind|kindheit)$/.test(x);
      if (particle === 'an') return /^(anfang|beginn|vornherein|nun|jetzt|heute|morgen|gestern|da|dort|hier|klein|jung|kind|kindheit|jugend|geburt|\p{L}+tag|mittwoch|\d+)$/u.test(x);      // not "Wir fangen von vorne an"
      return particle === 'aus' ? !(von === 'vom' && base === 'gehen') : particle === 'her';
    }
    const AMBIGUOUS_END = new Set('aus um mit auf an zu vor nach ein bei ab durch über unter'.split(' '));
    const NEW_CLAUSE = new Set('und oder aber denn sondern wie wann warum wieso weshalb wo wer dann'.split(' '));
    async function separated(lang, word, line, index, continues) {
      const near = await separatedNear(lang, word, line, index, continues);
      if (near || lang !== 'de' || !g.LombLemmaDe || !line || !line.includes(',')) return near;
      // The pieces are on both sides of a relative clause.
      for (const { line: short, from, to, end } of g.LombLemmaDe.withoutRelative(line)) {
        if (Number.isInteger(index) && index >= from && index <= to) continue;
        const n = to - from + 1, u = await separatedNear(lang, word, short, Number.isInteger(index) && index > to ? index - n : index, continues);
        if (!u || u.pair[0] >= from || u.pair[1] < from || !(await verbForms(end)).some(f => f.form === 'finite' || f.form === 'infinitive')) continue;
        return { ...u, pair: u.pair.map(i => i < from ? i : i + n) };
      }
      return null;
    }
    async function separatedNear(lang, word, line, index, continues) {
      const L = g.LombLemmaDe;
      if (lang !== 'de' || !L || !line) return null;
      const clause = L.verbClause(line, word, index);
      if (!clause) return null;
      const { at, first, last, words, tokens } = clause;
      const particle = words[last];
      if (tokens[last][0] !== particle && line !== line.toUpperCase()) return null;                      // "auf den Weg": the noun
      // "quer durch", "auf und ab", "hin und her": the word belongs there, not to the verb.
      if (particle === 'durch' && words[last - 1] === 'quer' || words[last + 1] === 'und' && /^(her|ab|zu|wieder)$/.test(words[last + 2]) && /^(hin|auf|ab)$/.test(particle)) return null;
      if (continues && last === words.length - 1 && AMBIGUOUS_END.has(particle)) return null;
      // Resolve both directions identically. Skip a
      // capitalized mid-clause noun. Avoid guessing when two verbs could fit.
      // Automatic subtitles have no commas, so a line can hold two clauses: "passt es dir oder wann fängst du damit an". from: where the clause
      // of a word starts, as far as that can be told.
      const from = i => { while (i > first && !NEW_CLAUSE.has(words[i])) i--; return i; };
      const found = [];
      for (let i = first; i < last; i++) {
        if (i > first && /^\p{Lu}/u.test(tokens[i][0])) continue;
        // "Dann geht's zurück": geht + es.
        const short = /['’]s$/.test(words[i]) || /^g(eht|ing)s$/.test(words[i]), verbWord = short ? words[i].replace(/['’]?s$/, '') : words[i];
        if (/^(ich|du|er|sie|es|wir|ihr|das|der|die|und|oder|aber|nicht|auch|den|dem|ein|eine)$/.test(words[i])) continue;
        // "morgen gleich an", "Das ist halt … hoch": hardly ever a verb; "Halt … hoch!" is one.
        if (g.LombReflexive?.NO_VERB.has(words[i]) && !(words[i] === 'halt' && i === first)) continue;
        if (await nounThere(lang, words[i], words[i - 1], words[i + 1])) continue;
        // "Reise hin?", "Rede ab": the rest of a sentence that began in the line before, and mostly a noun.
        if (i === first && i + 1 === last && /e$/.test(words[i]) && ((await probe(lang, tokens[i][0][0].toUpperCase() + words[i].slice(1))) || []).some(u => u[1] === 'noun')) continue;
        for (const base of await verbBases(lang, verbWord, true)) {
          // Infinitives can also be plural finite forms (wir halten ... aus).
          // Before a coordinator they cannot take a particle from the next clause.
          if (base === words[i] && (/^(und|oder|aber|sondern)$/.test(words[i + 1]) || words[i - 1] === 'zu')) continue;      // "Ich bringe was zu essen mit"
          const start = from(i), mine = words.slice(start, last);
          if (base === 'langen' && /^(her|hin)$/.test(particle) && /^lange?$/.test(words[i])) continue;      // "lange her": the adverb
          if (base === 'gehen' && particle === 'um' && (short || mine.includes('es'))) continue;
          if (base === 'geben' && (short || particle === 'wieder' && thereIs(mine, i - start))) continue;
          if (!L.goesWith(particle, base, mine) || last - 2 > first && ownedByVon(words, last, base)) continue;
          const m = await meaningOf(lang, particle + base, 'verb');
          if (!m || m.pos !== 'verb' || m.word !== particle + base) continue;
          // The form on screen ("zog … an": past); the present has no name.
          const form = ((await probe(lang, verbWord)) || []).find(u => !own(u) && u[1] === 'verb' && u[4] === base);
          found.push({ word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: m.word, tag: (form && form[5]) || null, pair: [i, last], verb: base });
          break;
        }
      }
      // "Wir sprechen das laut aus": laut is mostly no form of lauten, so only sprechen is left. A noun (stelle: Stelle) says nothing here.
      if (found.length > 1) {
        const list = await levels(lang), main = f => list && list.baseOf && list.baseOf(words[f.pair[0]]);
        for (const f of found.slice()) if (main(f) && main(f) === main(f).toLowerCase() && main(f) !== f.verb) found.splice(found.indexOf(f), 1);
      }
      // Two clauses, a verb in each: the last piece belongs to the verb of the last one. An infinitive may be a noun there ("bringe trinken und
      // essen mit"), so then it isn't clear.
      if (found.length > 1) {
        const start = from(found[found.length - 1].pair[0]), later = found.filter(f => f.pair[0] >= start);
        if (start > first && later.length === 1 && (later[0].verb !== words[later[0].pair[0]] || /^(wir|sie)$/.test(words[later[0].pair[0] - 1]) || /^(wir|sie)$/.test(words[later[0].pair[0] + 1]))) found.splice(0, found.length, later[0]);
      }
      if (found.length !== 1 || !found[0].pair.includes(at)) return null;
      const { verb, ...match } = found[0];
      return match;
    }

    // Forms that the level list counts for another kind of word ("meine") are not taken for verbs; adj: for an adjective.
    async function verbForms(shown) {
      const list = await levels('de');
      const w = shown.toLowerCase(), main = list && list.baseOf && list.baseOf(w);
      // A small letter: no noun ("ich stelle" is not die Stelle).
      const l = ((await probe('de', w)) || []).filter(u => u[0] === w || u[0] === shown), v = l.filter(u => u[1] === 'verb');
      const baseOf = u => own(u) ? u[0] : u[4], other = v.length && l.length > v.length && main && main === main.toLowerCase() && !v.some(u => baseOf(u) === main), adj = other && l.every(u => /^(verb|adjective|adverb)$/.test(u[1]));
      if (other && !adj) return [];
      const out = v.map(u => ({ base: baseOf(u), form: own(u) ? 'infinitive' : u[5] === 'past participle' ? 'participle' : u[5] === 'zu-infinitive' ? 'zu' : u[5] === 'present participle' ? '' : 'finite', tag: own(u) ? 'infinitive' : u[5] || null }));
      out.sort((a, b) => (a.base === main ? 0 : 1) - (b.base === main ? 0 : 1));
      if (!l.length) for (const u of (await separable('de', w)) || []) out.push({ base: u.base, form: u.tag === 'zu-infinitive' ? 'zu' : u.tag ? 'participle' : 'finite', tag: u.tag || null });
      return out.filter(x => x.form).map(x => Object.assign(x, { adj }));
    }

    // "Ich ziehe mich schnell um." Hovering any of the three: sich umziehen, with its reflexive meaning (core/reflexive.js).
    async function reflexive(lang, word, line, index, continues) {
      const R = g.LombReflexive;
      if (lang !== 'de' || !R || !line) return null;
      const list = await levels(lang);
      const entry = async base => ((await probe(lang, base)) || []).find(u => own(u) && u[0] === base && u[1] === 'verb') || null;
      const hit = await R.de(line, word, index, continues, {
        verbs: async (shown, before, after) => await nounThere(lang, shown.toLowerCase(), before, after) ? [] : verbForms(shown),
        async reflexive(base) { const u = await entry(base); return u && Array.isArray(u[6]) ? u[6] : null; },
        exists: async base => !!(await entry(base)),
        unclear: particle => AMBIGUOUS_END.has(particle),
      });
      if (!hit) return null;
      const [a, d] = (await entry(hit.base))[6], both = hit.kind === 'a' ? [a] : hit.kind === 'd' ? [d] : [a, d].filter((x, i, l) => x && (!i || !l[0] || l[0][0] !== x[0]));
      const fx = await getFixes(lang), mine = {};
      for (const [to, all] of Object.entries((fx && fx.reflexiveIn) || {})) {
        const m = all[hit.base] && (hit.kind === 'a' ? [all[hit.base][0]] : hit.kind === 'd' ? [all[hit.base][1]] : all[hit.base]).filter(Boolean);
        if (m && m.length) mine[to] = [...new Set(m)].join('; ');
      }
      const gloss = both.length > 1 ? [...new Set(both.map(x => x[0].split('; ')[0]).concat(both[0][0].split('; ')))].slice(0, 2).join('; ') : both[0][0];
      const kinds = ['a', 'd'].filter((k, i) => (!hit.kind || k === hit.kind) && [a, d][i]);
      return { word, pos: 'verb', gloss, senses: both.flatMap(x => x[1]).slice(0, 3), base: hit.base, self: 'sich', selfIn: mine, tag: hit.tag, pair: hit.pair, needsSelf: kinds.every(k => needsSelf(fx, k, hit.base)) };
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
          if (m) return [{ word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: `${prefix} + ${m.word}`, tag: null, parts: [{ word: prefix, gloss: '', full: '' }, await part(m.word, m)] }];
        }
      }
      return null;
    }

    // ---------- Spanish ----------
    // "me acuerdo", "se fue": the pronoun right before the verb points back at its subject, and the dictionary has the
    // verb with -se -> acordarse, irse.
    async function pronominal(lang, word, before) {
      const E = g.LombLemmaEs, list = await levels(lang), hits = [];
      for (const u of (await probe(lang, word)) || []) {
        if (own(u) || u[1] !== 'verb' || !E.isReflexive(before, u[6])) continue;
        const m = await withSe(lang, u[4]);
        if (m) hits.push({ rank: (list && list.rankOf(u[4])) || Infinity, use: { word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: m.word, tag: u[5] || null } });
      }
      return hits.length ? hits.sort((a, b) => (a.use.base === 'irse' ? -1 : b.use.base === 'irse' ? 1 : a.rank - b.rank))[0].use : null;
    }
    // "me quiero duchar", "se lo comió", and hovering the pronoun itself (core/reflexive.js): all pieces.
    async function linked(lang, word, line, index) {
      const list = await levels(lang);
      const hit = line && g.LombReflexive && await g.LombReflexive.es(line, word, index, {
        async verbs(w) {
          return ((await probe(lang, w)) || []).filter(u => u[1] === 'verb').map(u => own(u) ? { base: u[0], form: 'infinitive', tag: 'infinitive' }
            : { base: u[4], form: u[5] === 'gerund' ? 'gerund' : u[5] === 'past participle' ? 'participle' : 'finite', persons: u[6], tag: u[5] || null, rank: (list && list.rankOf(u[4])) || Infinity });
        },
        withSe: verb => withSe(lang, verb),
      });
      return hit ? { word, pos: 'verb', gloss: hit.verb.gloss, senses: hit.verb.senses, base: hit.verb.word, tag: hit.tag, pair: hit.pair, needsSelf: needsSelf(await getFixes(lang), 'a', hit.verb.word.slice(0, -2)) } : null;
    }
    const withSe = async (lang, verb) => {
      const u = ((await probe(lang, verb + 'se')) || []).find(x => own(x) && x[1] === 'verb');
      return u ? { word: u[0], gloss: u[2], senses: u[3] || [] } : null;
    };
    // "dámelo" -> da + me + lo, a form of dar.
    async function attachedPronouns(lang, word) {
      const E = g.LombLemmaEs;
      for (const { verbs, pronouns } of E.attached(word)) for (const v of verbs) {
        const l = ((await probe(lang, v)) || []).filter(u => u[1] === 'verb');
        const infinitive = l.find(u => own(u) && /[aeií]r$/.test(v));
        const f = infinitive || l.filter(u => !own(u) && E.TAKES_PRONOUNS.has(u[5])).sort((a, b) => (a[4] === 'ir' ? -1 : b[4] === 'ir' ? 1 : 0))[0];
        if (!f) continue;
        const base = infinitive ? f[0] : f[4];
        // "yéndose", "siéntate": the meaning of irse, sentarse.
        const self = pronouns.length === 1 && (pronouns[0] === 'se' || (pronouns[0] === 'te' && !infinitive && f[5] !== 'gerund'));
        const m = (self && await withSe(lang, base)) || await meaningOf(lang, base, 'verb');
        if (m) return [{ word, pos: 'verb', gloss: m.gloss, senses: m.senses, base: m.word, tag: `from ${[v, ...pronouns].join(' + ')}` }];
      }
      return null;
    }
    // Spellings tried by rule -> the readings of the first that is a word. kinds = parts of speech it may be.
    async function knownAs(lang, spelling, kinds) {
      return (await expand(lang, (await probe(lang, spelling)) || [], spelling)).filter(u => kinds.has(u.pos) && !u.base);
    }
    const NOUN_ADJ = new Set(['noun', 'adjective']), ADJ = new Set(['adjective']);
    async function spanishRules(lang, word) {
      const E = g.LombLemmaEs, list = await levels(lang), as = (x, more) => Object.assign({}, x, { word, base: x.word }, more);
      const verb = await attachedPronouns(lang, word);
      if (verb) return { uses: verb, via: 'pronouns' };
      for (const b of E.singulars(word)) {
        const u = await knownAs(lang, b, NOUN_ADJ);
        if (u.length) return { uses: u.map(x => as(x, Object.assign({ tag: 'plural' }, x.gender ? { nounForm: 'plural', nounBase: x.word } : {}))), via: 'ending' };
      }
      for (const { base, tag } of E.masculines(word)) {
        const u = await knownAs(lang, base, ADJ);
        if (u.length) return { uses: [as(u[0], { tag })], via: 'ending' };
      }
      for (const { bases, tag } of E.built(word)) for (const b of bases) {
        if (!list || !list.rankOf(b)) continue;
        const u = await knownAs(lang, b, tag === 'superlative' ? ADJ : NOUN_ADJ);
        if (!u.length) continue;
        const noun = u[0].gender && !/s$/.test(word) ? { nounForm: tag, nounBase: u[0].word } : { gender: undefined };
        return { uses: [as(u[0], Object.assign({ tag }, noun))], via: 'ending' };
      }
      // A missing accent: the spelling with one, the most common word if there are several.
      const right = (await Promise.all(E.accented(word).map(async w => ({ w, l: await probe(lang, w) })))).filter(x => x.l);
      right.sort((a, b) => ((list && list.rankOf(a.w)) || Infinity) - ((list && list.rankOf(b.w)) || Infinity));
      return right.length ? { uses: await expand(lang, right[0].l, right[0].w), via: 'accent' } : null;
    }
    // Which readings come first, from the word before: "la capital", "el capital", "yo como".
    function likely(word, before) {
      const E = g.LombLemmaEs;
      if (E.BEFORE_VERB.has(before)) return u => u[1] === 'verb';
      const gender = E.ARTICLES.m.has(before) ? (E.elWithF(word) ? 'f' : 'm') : E.ARTICLES.f.has(before) ? 'f' : null;
      return gender && (u => u[1] === 'noun' && String(u[6] || '').split('|').includes(gender));
    }

    // One part of a split word: { word, gloss, full }. gloss = its first meaning, at most three words, without notes in brackets ("exam"); '' when it
    // has none that short. Since v0.84.0 from our own lines (meanings_de.json) like the word by itself; what a part means only as a part ("Haupt-":
    // main) comes from compounds_de.json, by its spelling in the word. side: 'first' or 'last', written: that spelling. full = its first two meanings.
    const brief = x => { const p = phraseOf(x).replace(/^(an?|the) /, ''); return p.split(' ').length > 3 ? '' : p; };
    async function part(word, u, side, written = '', head = '') {
      const built = side && await getBuilt(), key = String(written).toLowerCase(), at = String(word).toLowerCase(), by = built ? built.c[side] : {};
      // "-backen" in the file is the cheeks (Hamsterbacken): a noun there says nothing about a verb or an adjective (selbstgebacken).
      const fits = ([w]) => side !== 'last' || !w || (w[0] !== w[0].toLowerCase()) === (u.pos === 'noun' || u.pos === 'name');
      const pair = side === 'last' && built && Object.hasOwn(built.c.pairs, at) ? built.c.pairs[at] : null;
      const hit = pair && (pair[2].includes(head) || pair[2].includes(head.replace(/s$/, ''))) ? pair : [key, side === 'first' ? head : '', `${word} ${u.gender}`, at].map(k => Object.hasOwn(by, k) && by[k]).find(x => x && fits(x));
      if (hit) return Object.assign({ word: hit[0] || word, gloss: hit[1], full: hit[1] }, hit === pair && pair[3] ? { gender: pair[3] } : {});
      const list = await listOf('de', word, u.gloss, u.pos) || [], all = list.length ? list : [u.gloss, ...u.senses || []];
      return { word, gloss: all.filter(x => !/…$/.test(x || '')).map(brief).find(Boolean) || '', full: list.slice(0, 2).join('; ') || (u.senses || []).slice(0, 2).join('; ') || u.gloss || '' };
    }
    const partsGloss = parts => parts.map(p => p.gloss || p.word).join(' + ');
    const CONTENT = new Set(['noun', 'verb', 'adjective', 'adverb']);
    const FUNCTION = new Set(['article', 'determiner', 'pronoun', 'conjunction', 'interjection', 'particle']);
    const cap1 = s => s[0].toUpperCase() + s.slice(1);

    // Compound nouns: longest known last part, then a known first part. "Krämerbrücke" -> Krämer + Brücke.
    // The last part must be a content word (a 3-letter one a noun: "Bahnhofs-klo", not "aussehen-der"), and it decides what the
    // word is: a noun only if the word is capitalized. "hellblau" may be split, "vestehen" is not "fest + Ehe".
    // why.maybe: a split was refused only by the lists of compounds_de.json, so the word may be a real one (a saved word stays as it is).
    async function compound(lang, word, why = {}) {
      const L = g.LombLemmaDe, list = await levels(lang);
      const rank = u => (list && list.rankOf(u.base || u.word)) || Infinity;
      const believable = (h, t, tail) => !list ||
        ((h.pos !== 'name' || (tail.length >= SPLIT_RULES.nameTailLetters && rank(t) <= SPLIT_RULES.nameTailRank)) && t.pos !== 'name' &&
        (tail.length > SPLIT_RULES.shortTail || rank(h) <= SPLIT_RULES.shortTailHeadRank));
      const noun = word[0] !== word[0].toLowerCase(), built = await getBuilt(), sets = built && built.sets;
      const name = [{ word, pos: 'name', gloss: 'name', senses: [] }], splits = L.compoundSplits(word);
      if (built && sets.foreign.has(word.toLowerCase())) { why.maybe = true; return null; }
      if (built && noun) {
        if (sets.names.has(word.toLowerCase())) return name;
        const place = splits.find(x => sets.placeWords.has(x.tail) && word.toLowerCase().length - x.tail.length === x.head.length && sets.givenNames.has(x.head));      // Marienplatz, not Marienkäfer
        if (place) return name;
        // "Blumenberg", "Winterbach": on -berg, -bach, -mann and a few more only the listed ones are things.
        const end = splits.find(x => Object.hasOwn(built.c.nameEnds, x.tail) && word.toLowerCase().length - x.tail.length === x.head.length);
        if (end && !built.c.nameNot.some(x => word.toLowerCase().endsWith(x)) && !splits.some(x => x.tail === end.tail && built.c.nameEnds[end.tail].includes(x.head)) && !Object.hasOwn(built.c.words, word.toLowerCase())) return name;
      }
      // "Lehrerinnen": several of a Lehrerin, not teaching and grooves.
      if (noun && /[a-zäöüß]innen$/.test(word)) {
        const one = await lookup(lang, word.slice(0, -3), '', true), u = one.found && one.uses.find(u => u.pos === 'noun' && u.gender === 'f');
        if (u) return [Object.assign({}, u, { word, base: u.word, tag: u.parts ? 'compound' : 'plural', nounForm: 'plural', nounBase: u.word })];
      }
      const whole = built && Object.hasOwn(built.c.words, word.toLowerCase()) ? word.toLowerCase() : null;
      if (whole && (built.c.words[whole][0] === word)) return [ownWord(word, built.c.words[whole])];
      for (const { head, tail } of splits) {
        // "Gabungen" is not Gabon and gene, "Landesamt" no velvet (since v0.84.0).
        const refused = built && (Object.hasOwn(built.c.only, tail) && !built.c.only[tail].includes(head) || built.never.first.has(head) || built.never.last.has(tail) || head.length <= 3 && !sets.shortFirst.has(head) || tail.length <= 3 && !sets[noun ? 'shortLast' : 'shortSmall'].has(tail));
        if (refused && why.maybe) continue;
        const raw = (await probe(lang, tail)) || [], ends = await expand(lang, raw, cap1(tail));
        const tl = ends.filter(u => CONTENT.has(u.pos) && (u.pos === 'noun') === noun && (tail.length > 3 || noun));
        if (!tl.length || (!noun && tl.every(u => u.pos === 'verb') && ends.some(u => u.pos === 'noun'))) continue;      // "tischlampe": not a form of "lampen"
        const hl = (await expand(lang, (await probe(lang, head)) || [], cap1(head))).filter(u => !FUNCTION.has(u.pos));
        if (!hl.length || !believable(hl[0], tl[0], tail)) continue;
        if (refused) { why.maybe = true; continue; }
        const last = await lastWords(tl, raw), start = word.slice(0, word.length - tail.length);
        // One of our own words, or a form of one ("Fahrverbote").
        const mine = built && last.map(u => [u, start + String(u.nounBase || u.base || u.word).toLowerCase()]).find(([, w]) => Object.hasOwn(built.c.words, w.toLowerCase()));
        if (mine) {
          const [base, kind, text] = built.c.words[mine[1].toLowerCase()];
          return [kind === 'm' && mine[0].gender === 'f' && /in$/.test(word) ? ownWord(word, [word, 'f', text]) : ownWord(word, [base, kind, text], mine[0])];      // Sportlehrerin
        }
        return Promise.all(last.map(async u => {
          const parts = [await part(hl[0].base || hl[0].word, hl[0], 'first', start, head), await part(u.base || u.word, u, 'last', tail, head)];
          const { gender } = parts[1]; delete parts[1].gender;                                  // die Coverband
          return Object.assign({ word, pos: u.pos, gloss: partsGloss(parts), senses: [], parts, tag: 'compound' }, gender ? { gender } :
            /ende(r|n|s|m)?$/.test(tail) && /ender$/.test(parts[1].word) ? {} : tailGender(u, b => start + b.toLowerCase()));      // Bahnreisende: men and women
        }));
      }
      return null;
    }
    // selbst- before a participle or an adjective, with any ending: "selbstgestrichenes", "etwas Selbstgepflanztes" = self + paint, plant. An adjective.
    async function withSelbst(lang, word) {
      const x = word.toLowerCase();
      if (!/^selbst\p{L}{4}/u.test(x)) return null;
      for (const w of [x, ...g.LombLemmaDe.stems(x)]) {
        const rest = w.slice(6), all = rest.length > 3 && await probe(lang, rest);
        // "verdient" is a form of verdienen without a note: participle and "er verdient" in one.
        const fits = u => u[0] === rest && (u[1] === 'adjective' && own(u) || u[1] === 'verb' && !own(u) && (/participle/.test(u[5] || '') || !u[5] && /(t|en)$/.test(rest)));
        if (!all || !all.some(fits)) continue;
        const u = (await compound(lang, w) || [])[0];
        if (u && u.pos !== 'noun') return [Object.assign(u, { word, pos: 'adjective' }, w === x ? {} : { base: w })];
      }
      return null;
    }
    // A common word of this kind with a meaning of its own (compounds_de.json, words). form: its last part, when the word is written as a form of it.
    function ownWord(word, [base, kind, meanings], form) {
      const senses = meanings.split(' | '), noun = /^(m|f|n|pl)$/.test(kind), use = { word, pos: noun ? 'noun' : kind, gloss: senses[0], senses, list: senses };
      if (word === base) return Object.assign(use, noun ? { gender: kind } : {});
      const plural = form && form.nounForm === 'plural';
      return Object.assign(use, { base, tag: plural ? 'plural' : null }, noun ? { gender: kind, nounForm: plural ? 'plural' : 'case', nounBase: base } : {});
    }
    // A compound noun has the gender of its last word ("Krämerbrücke": die, like Brücke). Some last words are two words: die Leiter (ladder),
    // der Leiter (manager). heads_de.json (tools/build_heads_de.js) knows which one the known compounds have: "-kunde" is die, for certain.
    // "-leiter" is mostly der, not always: then both are given, the likelier first, and the article decides, or nothing (core/marks.js).
    let heads = null;
    // others: the genders a sure answer leaves out, for a clear article that says otherwise. raw: all entries of the last word.
    async function lastWords(list, raw = []) {
      // "-leitern": expand gives one word for a form, the ladders. The managers too.
      if (list[0].pos === 'noun' && list[0].base) for (const u of raw) if (u[1] === 'noun' && !own(u) && u[4] === list[0].base && u[6] && !list.some(x => x.gender === u[6])) list = list.concat(await expand('de', [u], u[0]));
      const nouns = list.filter(u => u.pos === 'noun' && u.gender && u.gender !== 'pl'), genders = new Set(nouns.flatMap(u => u.gender.split('|')));
      if (list[0].pos !== 'noun' || !nouns.includes(list[0]) || genders.size < 2) return [list[0]];
      const all = await (heads = heads || Promise.resolve(loadJson('heads_de.json')).catch(() => { heads = null; return null; }));
      const key = String(nouns[0].nounBase || nouns[0].base || nouns[0].word).toLowerCase(), says = all && Object.hasOwn(all, key) ? all[key] : '', likely = says[0], sure = says.length === 1;
      const has = u => u.gender.split('|').includes(likely), first = nouns.find(has);
      if (sure && first) return [Object.assign({}, first, { gender: likely, others: [...genders].filter(x => x !== likely) })];
      const seen = new Set();
      return (first ? [first, ...nouns.filter(u => u !== first)] : nouns).filter(u => { const fresh = u.gender.split('|').some(x => !seen.has(x)); for (const x of u.gender.split('|')) seen.add(x); return fresh; });
    }
    function tailGender(u, whole) {
      if (u.pos !== 'noun' || !u.gender) return {};
      const out = { gender: u.gender };
      if (u.others) out.others = u.others;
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
      let lastUse = null, others = [];
      for (const [i, p] of pieces.entries()) {
        // Inner parts lowercase first ("Erste-Hilfe-Kurs": erste = first, not the noun Erste); nouns still match.
        let r = i < pieces.length - 1 ? await lookup(lang, p.toLowerCase(), '', true) : { found: false };
        if (!r.found) r = await lookup(lang, p, '', true);
        const last = r.found && i === pieces.length - 1 ? await lastWords(r.uses) : null, u = lastUse = last ? last[0] : r.found ? r.uses[0] : null;
        if (last) others = last.slice(1);
        if (!u) parts.push({ word: p, gloss: '', full: '' });
        else if (u.tag === 'compound') parts.push(...u.parts);               // a part that is a compound itself
        else parts.push(await part(u.parts ? p : u.base || u.word, u, i < pieces.length - 1 ? 'first' : 'last', p, pieces[0].toLowerCase()));
      }
      if (!parts.some(p => p.gloss)) return null;
      const whole = (all, u) => Object.assign({ word, pos: 'noun', gloss: partsGloss(all), senses: [], parts: all, tag: 'compound' },
        u ? tailGender(u, b => word.slice(0, word.lastIndexOf('-') + 1) + b) : {});
      return [whole(parts, lastUse), ...await Promise.all(others.map(async u => whole([...parts.slice(0, -1), await part(u.base || u.word, u, 'last')], u)))];
    }

    // inner: a part of a hyphenated word (no hyphen rule again), or "base": only the base word is wanted, so a word is not split into its
    // parts, which reads many files. max: how many readings at most (more for the reading
    // chooser, core/reading.js, which puts them in order for the line and keeps MAX_USES).
    async function lookup(lang, word, line, inner, max = MAX_USES, index, continues = false) {
      const idx = await getIndex(lang);
      if (!idx) return { available: false };
      const shown = String(word || '').replace(/^[-'’"„“]+|[-'’"“”]+$/g, '').replace(/^(?:\p{L}{1,5}\.\s*)+$/u, m => m.replace(/\s+/g, ''));   // "z. B." = "z.B."
      if (!shown) return { available: true, found: false };
      // Capitalized after other words in its sentence ("ich bin zu Hause"), not at a sentence start.
      const own = line && Number.isInteger(index) ? [...String(line).matchAll(g.LombHeard.WORD_RE)][index] : null;              // the same word can stand in it twice
      const at = own && own[0].includes(shown) ? own.index - 1 : line ? String(line).search(new RegExp(`(^|[^\\p{L}])${shown.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u')) : -1;
      const midSentence = at > 0 && !/(^|[.!?…:"„“–—-])\s*$/.test(String(line).slice(0, at + 1));
      const before = lang === 'es' && line ? g.LombLemmaEs.wordBefore(line, shown, index) : '';
      let uses = await expand(lang, (await probe(lang, shown)) || [], shown, midSentence, before ? likely(shown, before) : null, max,
        lang === 'de' && line && (await handFirst(lang, shown))[1] ? await onlyOne(shown, line, index) : null), via = uses.length ? 'word' : null;
      const sep = await separated(lang, shown, line, index, continues);
      if (sep) { uses = [sep].concat(uses.filter(u => u.base !== sep.base)).slice(0, max); via = 'separated'; }
      const refl = await reflexive(lang, shown, line, index, continues);
      // wehren is only used with sich: its own line would say the same again.
      if (refl) { uses = [refl].concat(uses.filter(u => !(u.pos === 'verb' && (u.base || u.word) === refl.base && u.gloss === refl.gloss))).slice(0, max); via = 'reflexive'; }
      if (lang === 'es') {
        const both = await linked(lang, shown, line, index);
        if (both) return { available: true, found: true, word: shown, uses: [both].concat(uses.filter(u => u.base !== both.base)).slice(0, max), via: 'pronominal' };
        const self = before && await pronominal(lang, shown, before);
        if (self) return { available: true, found: true, word: shown, uses: [self].concat(uses.filter(u => u.pos !== 'verb')).slice(0, max), via: 'pronominal' };
        // Also for a spelling that is only a name ("dia"), unless it is written like one.
        const onlyName = uses.length && shown === shown.toLowerCase() && uses.every(u => u.pos === 'name');
        const r = uses.length && !onlyName ? null : await spanishRules(lang, shown);
        if (r) ({ uses, via } = r);
      }
      const L = lang === 'de' && g.LombLemmaDe, why = {};
      if (!uses.length && L) {
        for (const s of L.spoken(shown)) {
          const u = await expand(lang, (await probe(lang, s.word)) || [], s.word);
          if (u.length) { uses = u.map(x => Object.assign(x, asForm(x), { word: shown, base: x.base || x.word })); via = s.via; break; }
        }
      }
      // Swiss spelling, and before 1996: "Bussgeld" is Bußgeld (since v0.84.0).
      if (!uses.length && L && /ss/.test(shown) && !((await getBuilt())?.never.swiss.has(shown.toLowerCase()))) for (const m of shown.matchAll(/ss/g)) {
        const w = shown.slice(0, m.index) + 'ß' + shown.slice(m.index + 2), u = await expand(lang, (await probe(lang, w)) || [], w);
        if (u.length) { uses = u.map(x => Object.assign(x, asForm(x), { word: shown, base: x.base || x.word })); via = 'spelling'; break; }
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
      if (!uses.length && L && inner !== 'base') {
        const lower = shown === shown.toLowerCase();
        const u = lower && await withSelbst(lang, shown) || await compound(lang, shown, why) || !lower && await withSelbst(lang, shown);
        if (u) { uses = u; via = 'compound'; }
      }
      return Object.assign({ available: true, found: uses.length > 0, word: shown, uses, via }, !uses.length && why.maybe ? { maybe: true } : {});
    }

    // Words the captions may have meant: known words one small change away (the language's rules in core/lemma_*.js).
    async function suggest(lang, word) {
      const L = lemmaOf(lang), list = await levels(lang);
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

    // All verbs of a line that come in several pieces: [{ base, at: [word indexes], mark }], for Hunt mode (core/marks.js). mark: to be
    // underlined, not "Ich wasche mich", where the verb means the same without its pronoun (needsSelf in the fixes).
    async function pairsOf(lang, line, continues) {
      const words = [...String(line).matchAll(g.LombHeard.WORD_RE)].map(m => m[0]), out = [], seen = new Set();
      const add = (u, mark) => { const key = u && u.pair.join(); if (u && !seen.has(key)) { seen.add(key); out.push({ base: (u.self ? u.self + ' ' : '') + u.base, at: u.pair, mark }); } };
      if (words.length < 2) return out;
      for (const [i, w] of words.entries()) {
        const x = w.toLowerCase();
        if (lang === 'es' && /^(me|te|se|nos|os)$/.test(x)) { const u = await linked(lang, w, line, i); add(u, !!u && u.needsSelf); }
        if (lang === 'de' && /^(mich|dich|sich|uns|euch|mir|dir)$/.test(x)) { const u = await reflexive(lang, w, line, i, continues); add(u, !!u && u.needsSelf); }
      }
      if (lang === 'de') for (const [i, w] of words.entries()) if (i && g.LombLemmaDe.endsClause(w.toLowerCase())) {
        const u = await separated(lang, w, line, i, continues);
        // "Sie möchte sofort weg" is no verb in two pieces; "habe … vor", "habe … dabei" and "habe eine Jacke an" are.
        const base = u && u.base.slice(w.length);
        if (!u || /^(wollen|können|müssen|sollen|dürfen|mögen|werden)$/.test(base) || base === 'haben' && (!/^(vor|dabei|an|frei|teil)$/.test(w.toLowerCase()) || w === 'an' && u.pair[0] === i - 1)) continue;      // "was ich getan habe an …"
        if ( !out.some(p => p.mark && u.pair.every(j => p.at.includes(j)))) add(u, true);        // "ziehe mich um" already has both
      }
      return out;
    }

    // The prepositions a verb needs (preps_<lang>.json, tools/build_preps.js): [[preposition, "a" | "d" | 0, meaning, 1 = its first meaning]].
    let preps = {};
    async function prepsOf(lang, verb) {
      if (lang !== 'de' && lang !== 'es') return [];
      const fx = await getFixes(lang), mine = fx && fx.preps;
      if (mine && Object.hasOwn(mine, verb)) return mine[verb].map(([p, c, m, first = 1]) => [p, c, m, first]);
      const all = await (preps[lang] = preps[lang] || Promise.resolve(loadJson(`preps_${lang}.json`)).catch(() => { delete preps[lang]; return null; }));
      return all && Object.hasOwn(all.verbs, verb) ? all.verbs[verb] : [];
    }

    return { lookup, probe, suggest, withList, listOf, savedList, notesOf, pairsOf, prepsOf, verbForms, fixes: getFixes };
  }

  g.LombDict = { listFrom, create, SPLIT_RULES, MAX_USES };
})(typeof globalThis !== 'undefined' ? globalThis : self);
