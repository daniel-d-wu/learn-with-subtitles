// The marks of Hunt mode that need more than a word's level (since v0.45.0): the gender of nouns, the pieces of a verb, and the
// base words behind ★ for saved words. Runs in the background; the page asks for the lines of a video (sites/youtube/youtube.js).
// Nothing is guessed: a word that may not be a noun, or a gender the words around it speak against, gets no color.
//
// create(dict, levels).line(lang, text, continues) -> Promise of
//   { g: [[word index, "m" | "f" | "n" | "x"]], v: [[word index, …]], p: [{ base, at: [word index, …] }] }
//   g  nouns and their article, in the hover box's colors (x = only plural)        v  pieces to underline, one list per verb
//   p  every verb in several pieces with its base word ("sich umziehen"), also those that are not underlined: for ★
//   k  the words of each kind of verb: s split, r reflexive, p with its preposition, and since v0.76.0 c Konjunktiv II, w passive, b both at once
// create(…).chains(lang, text, continues) -> the chains of a line, see core/chains.js (since v0.76.0)
// create(…).bases(lang, words) -> { "ging": "gehen" }: the base word of each word, "tat#n" for the noun, as in the levels message
// create(…).patterns(lang, text, continues) -> [[kinds, base, [word index, …]]]: what the filter Pattern on My Words finds (since v0.48.0)
//   kinds  "p" a verb with its preposition, base = "warten auf" (since v0.50.0)
//          "r" a reflexive verb · "s" a split verb · "rs" both · "a" / "d" accusative / dative after a preposition, base = the noun
// create(…).preps(lang, text, continues) -> the verbs of a line with their preposition, see core/preps.js
// create(…).verbs(lang, words) -> { "acuerdo": ["acordar"] }: every verb each word can be a form of (My Words, since v0.47.0)
(function (g) {
  'use strict';
  const set = s => new Set(s.split(' '));
  const lc = s => s.toLowerCase();

  // ---------- German: which genders fit after an article or another determiner ----------
  const FITS = { __proto__: null, der: 'm f pl', die: 'f pl', das: 'n', dem: 'm n', den: 'm pl', des: 'm n', zur: 'f' };
  for (const w of ['im', 'am', 'vom', 'beim', 'zum']) FITS[w] = 'm n';
  for (const w of ['ins', 'ans', 'aufs', 'fürs', 'durchs', 'ums', 'übers']) FITS[w] = 'n';
  const EIN = { '': 'm n', e: 'f pl', en: 'm pl', em: 'm n', er: 'f pl', es: 'm n' }, DIES = { er: 'm f pl', e: 'f pl', es: 'n', en: 'm pl', em: 'm n' };
  for (const [stem, base] of [['ein'], ['kein'], ['mein'], ['dein'], ['sein'], ['ihr'], ['unser'], ['eur', 'euer']]) for (const [end, fits] of Object.entries(EIN)) FITS[end ? stem + end : base || stem] = fits;
  for (const stem of ['dies', 'jen', 'jed', 'welch', 'manch', 'solch']) for (const [end, fits] of Object.entries(DIES)) FITS[stem + end] = fits;
  delete FITS.ihr;                                      // "ihr Leute": you
  const DE_ARTICLE = set('der die das dem den des ein eine einen einem einer eines kein keine keinen keinem keiner keines');
  const TITLE = set('herr herrn frau familie doktor dr. dr prof. professor');         // "Frau Klein": a name
  // Prepositions with one case, and the ones where the article decides (wo? dative, wohin? accusative).
  const ACC = set('für durch gegen ohne um bis'), DAT = set('aus bei mit nach seit von zu außer'), BOTH = set('an auf hinter in neben über unter vor zwischen');
  const SMALL = new Set([...ACC, ...DAT, ...BOTH, 'wie', 'als', 'und', 'oder', 'nicht', 'ein']);       // no adjective: the noun after it belongs elsewhere
  const JOINED = { __proto__: null, im: 'd', am: 'd', vom: 'd', beim: 'd', zum: 'd', zur: 'd', ins: 'a', ans: 'a', aufs: 'a', 'fürs': 'a', durchs: 'a', ums: 'a', 'übers': 'a' };
  // An article's ending -> [case, genders]; "den" is the accusative of der or a dative plural.
  const CASES = { die: [['a', 'f pl']], der: [['d', 'f']], das: [['a', 'n']], dem: [['d', 'm n']], den: [['a', 'm'], ['d', 'pl']] };
  const caseOf = w => {
    if (Object.hasOwn(CASES, w)) return CASES[w];
    const m = w.match(/^(ein|kein|mein|dein|sein|ihr|unser|euer|eur|dies|jed|jen|welch|manch|solch)(e|er|es|em|en)?$/);
    if (!m || !m[2] && /^(dies|jed|jen|welch|manch|solch)$/.test(m[1])) return null;
    return m[2] ? CASES[{ e: 'die', er: 'der', es: 'das', em: 'dem', en: 'den' }[m[2]]] : [['a', 'n']];
  };
  const PLURAL_LIKE = /(er|en|el|chen|lein|e|s)$/;      // der Lehrer, die Lehrer: many plurals look like the singular

  // ---------- Spanish ----------
  const ES_FITS = { __proto__: null, el: 'm', un: 'm', al: 'm', del: 'm', los: 'mp', unos: 'mp', la: 'f', una: 'f', las: 'fp', unas: 'fp' };
  const ES_ARTICLE = set('el la los las un una unos unas');

  function create(dict, levels = async () => null) {
    const chainer = g.LombChains && g.LombHelpers ? g.LombChains.create(dict, g.LombHelpers.create(dict)) : null;
    const chains = async (lang, text, continues) => chainer ? chainer.find(lang, text, continues) : [];
    const known = new Map();                            // "de|Haus|1" -> the noun readings of a word
    const remember = (key, make) => {
      if (!known.has(key)) { if (known.size > 6000) known.clear(); known.set(key, make().catch(() => { known.delete(key); return null; })); }
      return known.get(key);
    };

    // The noun readings of a German word, or null if it may be something else. sure: capitalized inside its sentence.
    const deNouns = (word, sure) => remember(`de|${word}|${sure ? 1 : 0}`, async () => {
      const [r, raw, fx, list] = await Promise.all([dict.lookup('de', word, sure ? 'x ' + word : '', false, 5), dict.probe('de', word), dict.fixes('de'), levels('de')]);
      const main = fx && fx.gender && Object.hasOwn(fx.gender, word) ? fx.gender[word] : null;      // der Teil rather than das Teil, by hand
      if (!r.found || !r.uses.length || r.uses[0].pos !== 'noun' || r.uses.some(u => u.pos === 'pronoun') || !sure && r.uses.some(u => u.pos !== 'noun')) return null;
      if (!sure && (raw || []).some(u => u[0] === lc(u[0]))) return null;
      const all = r.uses.filter(u => u.pos === 'noun' && u.gender).map(u => ({
        base: lc(u.base && u.tag !== 'compound' ? u.base : u.word || word), genders: u.gender.split('|').concat(u.others || []), plural: u.nounForm === 'plural' || u.gender === 'pl', bent: u.nounForm === 'case', many: u.nounForm === 'case' && u.tag === 'plural', own: !u.base || u.tag === 'compound' }));
      // "Die Fachbereichsleiter": one ladder or several managers. Der and das words on -er, -el, -en are the same in the plural.
      if (r.via === 'compound' && r.uses.length > 1) for (const c of all.filter(c => c.own && !c.plural && !c.bent && /e[rln]$/.test(word) && !c.genders.includes('f'))) all.push({ base: c.base, genders: c.genders, plural: true, bent: false, own: true, same: true });
      if (!all.length && main) all.push({ base: lc(word), genders: [main], plural: true, bent: false, own: true });
      const first = fx && fx.first && Object.hasOwn(fx.first, lc(word)) ? fx.first[lc(word)] : '';
      if (/^noun ./.test(first)) for (const c of all) if (c.plural && 'noun ' + c.base === lc(first)) c.usual = true;          // the dictionary puts the plural first (core/dict.js)
      // "das Schöne", "die Kranke", "Groß und Klein": made from an adjective, any gender.
      const adjective = (raw || []).some(u => u[1] === 'adjective' && u[0] === lc(u[0])), counted = list && list.find(word, { noun: true });
      if (adjective && !main && (new Set((all.some(c => c.usual) ? all.filter(c => c.usual) : all).flatMap(c => c.genders)).size > 1 || counted && counted.base === lc(counted.base))) return null;
      // "Zwecke": counted as the plural of der Zweck, not as die Zwecke, a rare word of its own.
      const usual = list && list.find(word, { noun: true });
      if (usual && usual.form && usual.source === 'rank' && all.length && all.every(c => c.own && !c.plural) && !(raw || []).some(u => u[1] === 'verb' && u[0] === lc(word) && !u[4])) {      // das Kegeln
        for (const u of raw || []) if (u[1] === 'noun' && u[4] === usual.base && u[5] === 'plural' && u[6]) all.push({ genders: u[6].split('|'), plural: true, bent: false, own: false, usual: true });
      }
      // Without an article a rare word is mostly a name or a caption error: "Verst", "Rossmann".
      const parts = r.via === 'compound' && r.uses[0].parts, rare = parts ? parts.some(p => p.word.length < 4 || p.word === 'Mann') : !!list && !list.rankOf(word) && !list.rankOf(r.uses[0].base || word);
      // A compound like "Pflanzenkunde": die, as the known ones on -kunde, unless a clear article says otherwise (core/dict.js lastWords).
      return { all, main: main || r.uses[0].others && r.uses[0].gender || main, rare, short: rare && word.length < 6 };
    });
    // The one gender that is left, or null.
    function deGender(nouns, fits, one) {                         // one: after eine, einen, einer, so no plural
      // "einen" is no plural, and after "den" the managers would be "den Leitern".
      const from = nouns.all.filter(c => !c.same || fits && !one && !(fits === 'm pl' && /[rl]$/.test(c.base)));
      let left = from;
      if (fits) {
        const ok = new Set(fits.split(' ')), cut = (c, all) => c.plural ? (ok.has('pl') ? c.genders : []) : all && ok.has('pl') ? c.genders : c.genders.filter(x => ok.has(x));
        const by = all => from.map(c => Object.assign({}, c, { genders: cut(c, c.bent || all) })).filter(c => c.genders.length);
        left = by(false);
        if (!left.length) left = by(true);
      }
      if (!left.length || nouns.short || (nouns.rare || nouns.main === '') && !fits) return null;
      if (left.some(c => c.genders.includes(nouns.main))) return nouns.main;
      if (!one && left.some(c => c.usual)) left = left.filter(c => c.usual);
      if (left.some(c => c.own && !c.plural)) left = left.filter(c => c.own);
      if (new Set(left.map(c => c.genders[0])).size > 1) return null;                  // der See, die See
      return left[0].genders[0] === 'pl' ? 'x' : left[0].genders[0];
    }

    async function germanGenders(text, t, near) {
      const out = [], words = t.map(x => x.word);
      if (text === text.toUpperCase()) return out;
      for (let i = 0; i < t.length; i++) {
        if (t[i].noun === false || !/^\p{Lu}[\p{L}-]+$/u.test(words[i]) || i && near(i - 1) && TITLE.has(lc(words[i - 1]))) continue;
        const nouns = await deNouns(words[i], t[i].noun === true);
        if (!nouns) continue;
        // Back over the adjectives to the article: "in der sehr kleinen Küche".
        let art = -1;
        for (let j = i - 1; j >= Math.max(0, i - 4) && near(j); j--) {
          const w = lc(words[j]);
          if (Object.hasOwn(FITS, w)) { art = j; break; }
          if (words[j] !== w || !((await dict.probe('de', w)) || []).some(u => /^(adjective|adverb|numeral)$/.test(u[1]))) break;
        }
        const x = deGender(nouns, art < 0 ? null : FITS[lc(words[art])], art >= 0 && /^eine[nr]?$/i.test(words[art]));
        if (!x) continue;
        // "…, die Kinder haben": after a comma it may stand for a noun before it.
        const relative = art > 0 && !near(art - 1) && /^(der|die|das|dem|den)$/.test(words[art]);
        if (art >= 0 && !relative && DE_ARTICLE.has(lc(words[art]))) out.push([art, x]);
        out.push([i, x]);
      }
      return out;
    }

    // "auf den Tisch", "mit der kleinen Schwester", "im Haus": the preposition, the article and the noun they belong to.
    async function germanCases(text, t, near, taken) {
      const out = [], words = t.map(x => x.word);
      if (text === text.toUpperCase()) return out;
      for (let i = 0; i < t.length - 1; i++) {
        const p = lc(words[i]), joined = Object.hasOwn(JOINED, p) ? JOINED[p] : null, only = ACC.has(p) ? 'a' : DAT.has(p) ? 'd' : null;
        if (!joined && !only && !BOTH.has(p) || taken.has(i) || t[i].noun === true || !near(i)) continue;
        const art = joined ? null : caseOf(lc(words[i + 1]));
        if (!joined && !art && !only || art && t[i + 1].noun === true) continue;
        // "was für ein Buch" says nothing about the case; "bis die Kinder schlafen", "um den Koffer zu packen" are no prepositions.
        if (p === 'für' && words.slice(0, i).some(w => lc(w) === 'was') && (lc(words[i - 1]) === 'was' || art && /^ein/i.test(words[i + 1])) || p === 'bis' && art) continue;
        if (p === 'um' && (!i || !near(i - 1) || !art && lc(words[i + 1]) !== 'uhr' && !/uhr/i.test(words[i + 2] || '') || words.slice(i + 2).some((w, n, rest) => w === 'zu' && /^\p{Ll}+n$/u.test(rest[n + 1] || 'n') || /^\p{Ll}+zu\p{Ll}+n$/u.test(w)))) continue;
        let k = i + (art ? 2 : 1);
        while (k < t.length && k <= i + 4 && near(k - 1) && words[k] === lc(words[k]) && !SMALL.has(words[k]) && !caseOf(words[k]) && ((await dict.probe('de', words[k])) || []).some(u => /^(adjective|adverb|numeral)$/.test(u[1]))) k++;
        if (k >= t.length || !near(k - 1) || t[k].noun !== true || !/^\p{Lu}[\p{L}-]+$/u.test(words[k])) continue;
        const nouns = await deNouns(words[k], true);
        if (!nouns || nouns.short) continue;
        // The readings of the noun that go with the preposition and the article.
        const can = [];
        for (const [c, fits] of joined ? [[joined, FITS[p]]] : art || [[only, 'm f n pl']]) {
          if (only && c !== only) continue;
          for (const f of fits.split(' ')) for (const n of nouns.all) {
            const same = !n.plural && !n.many && n.own && PLURAL_LIKE.test(words[k]);     // die Lehrer: the plural looks like the singular; many: den Lehrern
            if (f === 'pl' ? c === 'a' ? n.plural || n.genders.includes('pl') || same : n.many || (n.plural || n.genders.includes('pl')) && /[ns]$/.test(words[k])
              : !n.plural && !n.many && n.genders.includes(f)) can.push([c, n.base, f, n.many]);
          }
        }
        if (!can.length || new Set(can.map(x => x[0])).size > 1) continue;
        // "an den Studenten": one or many, so either case. "in den Bergen" can only be the dative.
        if (!only && !joined && lc(words[i + 1]).endsWith('en') && can.every(x => x[2] === 'pl' && !x[3]) && nouns.all.some(n => n.genders.includes('m'))) continue;
        out.push([can[0][0], can[0][1], art ? [i, i + 1, k] : [i, k]]);
      }
      return out;
    }

    // Spanish nouns have no capital: sure after an article they fit, or when the word is nothing but a noun.
    const esNouns = (word, before) => remember(`es|${word}|${before}`, async () => {
      const line = before ? before + ' ' + word : '', [r, list, raw] = await Promise.all([dict.lookup('es', word, line, false, 5), levels('es'), dict.probe('es', word)]);
      if (!r.found) return null;
      const uses = before ? g.LombReading.choose(r.uses, { lang: 'es', word, line, at: 1, keep: 5 }).uses : r.uses, u = uses[0];
      if (u.pos !== 'noun') return { adjective: /^(adjective|numeral)$/.test(u.pos) };
      const others = (raw || []).filter(x => x[1] !== 'noun' && x[1] !== 'name');
      if (word !== lc(word) && (raw || []).some(x => x[1] === 'name') || others.some(x => /^(numeral|preposition|conjunction|pronoun|determiner|article|contraction)$/.test(x[1])) || list && !list.rankOf(word) && !list.rankOf(u.base || word) && !before) return { adjective: others.some(x => /^(adjective|numeral)$/.test(x[1])) };
      if (!u.gender || !before && (others.length || uses.some(x => x.pos !== 'noun'))) return { adjective: false };
      // "la ama": more often the verb.
      const main = list && list.baseOf(word);
      if (others.some(x => x[1] === 'verb') && main && main !== (u.base || u.word) && others.some(x => (x[4] || x[0]) === main)) return { adjective: false };
      return { genders: u.gender.split('|'), plural: u.nounForm === 'plural', adjective: others.some(x => x[1] === 'adjective') };
    });
    async function spanishGenders(text, t, near) {
      const out = [], done = new Set(), words = t.map(x => lc(x.word));
      for (let a = 0; a < words.length; a++) {
        const fits = Object.hasOwn(ES_FITS, words[a]) ? ES_FITS[words[a]] : null;
        if (!fits) continue;
        let hit = null;
        for (let i = a + 1; i <= a + 3 && i < words.length && near(i - 1); i++) {
          const n = await esNouns(words[i], words[a]);
          if (!n) break;
          if (n.genders) {
            const el = g.LombLemmaEs.elWithF(words[i]) && fits === 'm', x = n.genders.find(y => y === fits[0]) || (el && n.genders.includes('f') ? 'f' : null);
            const more = i + 1 < words.length && near(i) && n.adjective ? await esNouns(words[i + 1], words[a]) : null;      // "el mejor amigo"
            if (!(more && more.genders && more.genders.includes(fits[0]) && !more.adjective)) { if (x) hit = { i, x }; break; }
          } else if (!n.adjective) break;
        }
        if (!hit) continue;
        if (ES_ARTICLE.has(words[a])) out.push([a, hit.x]);
        out.push([hit.i, hit.x]); done.add(hit.i); done.add(a);
      }
      for (let i = 0; i < words.length; i++) {
        if (done.has(i) || t[i].noun === true || words[i].length < 3 || Object.hasOwn(ES_FITS, words[i])) continue;
        const n = await esNouns(words[i], '');
        if (n && n.genders && n.genders.length === 1) out.push([i, n.genders[0]]);
      }
      return out;
    }

    async function preps(lang, text, continues, pairs) {
      if (!g.LombPreps) return [];
      const t = g.LombHeard.tokens(text), at = [...text.matchAll(g.LombHeard.WORD_RE)], near = i => /^\s+$/.test(text.slice(at[i].index + at[i][0].length, at[i + 1].index));
      pairs = pairs || await dict.pairsOf(lang, text, continues);
      return g.LombPreps.find(lang, text, continues, { dict, pairs, cases: lang === 'de' ? await germanCases(text, t, near, new Set(pairs.flatMap(p => p.at))) : [] });
    }
    // What kind of verb in several pieces: r = with its own pronoun, s = split, both for "ziehe mich um".
    const isSelf = (lang, base) => lang === 'es' ? /[aeií]rse$/.test(base) : base.startsWith('sich ');
    // Split = two pieces or more without the pronoun. "sich freuen" in "Er will sich freuen" is one.
    const PRONOUN = /^(mich|dich|sich|uns|euch|mir|dir)$/, pieces = (t, at) => at.filter(i => !PRONOUN.test(lc(t[i].word)));
    const isSplit = (lang, t, at) => lang === 'de' && pieces(t, at).length > 1;
    // only = 'verbs': just p, for an opened word on My Words, which needs it for thousands of lines (since v0.57.3).
    async function line(lang, text, continues, only) {
      if (only === 'verbs') return { g: [], v: [], p: (await dict.pairsOf(lang, text, continues)).map(p => ({ base: p.base, at: p.at })) };
      const t = g.LombHeard.tokens(text), at = [...text.matchAll(g.LombHeard.WORD_RE)];
      const near = i => /^\s+$/.test(text.slice(at[i].index + at[i][0].length, at[i + 1].index));      // nothing but a space after word i
      const [genders, pairs, linked] = await Promise.all([lang === 'de' ? germanGenders(text, t, near) : lang === 'es' ? spanishGenders(text, t, near) : [], dict.pairsOf(lang, text, continues), chains(lang, text, continues)]);
      // "warte auf", and "verlasse mich auf" as one: a list that is part of a longer one goes.
      const marked = pairs.filter(p => p.mark), needs = await preps(lang, text, continues, pairs), v = marked.map(p => p.at).concat(needs.map(p => p.at));
      // k: the same words by concept (core/hunters.js): s split verbs (without the pronoun), r reflexive verbs, p verbs with their preposition.
      const k = { s: [], r: [], p: needs.flatMap(p => p.at) };
      for (const p of marked) {
        const base = lc(p.base), self = isSelf(lang, base);
        if (self) k.r.push(...p.at);
        if (!self || isSplit(lang, t, p.at)) k.s.push(...(self ? pieces(t, p.at) : p.at));
      }
      for (const c of linked) (k[c.kind] = k[c.kind] || []).push(...c.at);
      return { g: genders, v: v.filter((a, i) => !v.some((b, j) => j !== i && b.length > a.length && a.every(x => b.includes(x)))), k, p: pairs.map(p => ({ base: p.base, at: p.at })) };
    }

    async function patterns(lang, text, continues) {
      const t = g.LombHeard.tokens(text), at = [...text.matchAll(g.LombHeard.WORD_RE)], near = i => /^\s+$/.test(text.slice(at[i].index + at[i][0].length, at[i + 1].index));
      const pairs = await dict.pairsOf(lang, text, continues), out = [];
      for (const p of pairs) {
        const base = lc(p.base), self = isSelf(lang, base);
        const kinds = (self ? 'r' : '') + (isSplit(lang, t, p.at) ? 's' : '');
        if (kinds) out.push([kinds, base, p.at]);
      }
      for (const p of await preps(lang, text, continues, pairs)) out.push(['p', p.base + ' ' + p.prep, p.at]);
      if (lang === 'de') out.push(...await germanCases(text, t, near, new Set(pairs.flatMap(p => p.at))));
      return out;
    }

    async function bases(lang, words) {
      const list = await levels(lang), out = {};
      for (const key of words) {
        const w = key.replace(/#[nl]$/, ''), l = list && list.find(w, { noun: /#n$/.test(key) ? true : /#l$/.test(key) ? false : undefined });
        let base = l && l.source === 'rank' ? l.base : null;
        // "meint" is only a form of the verb meinen, though the list counts it for mein (my), which has the form "meinen" too.
        if (base && lang === 'de' && lc(base) !== w) {
          const raw = (await dict.probe(lang, w)) || [], is = raw.length && raw.every(u => u[1] === 'verb' && u[4]) ? raw.map(u => lc(u[4])) : null;
          if (is && !is.includes(lc(base)) && is.some(b => (list.find(b) || {}).base === base) && !((await dict.probe(lang, lc(base))) || []).some(u => u[1] === 'verb' && !u[4])) base = is[0];
        }
        if (!base) { const r = await dict.lookup(lang, w, '', 'base'); base = r.found ? r.uses[0].base || r.uses[0].word : null; }
        if (base && lc(base) !== w) out[key] = lc(base);
      }
      return out;
    }
    // Every verb a form can belong to: "acuerdo" is a noun first, but also acordar.
    async function verbs(lang, words) {
      const out = {};
      for (const w of words) {
        const got = [...new Set(((await dict.probe(lang, w)) || []).filter(u => u[1] === 'verb').map(u => lc(u[4] || u[0])))].filter(b => b !== w);
        if (got.length) out[w] = got;
      }
      return out;
    }
    // Sound labels ("[lacht laut]", core/heard.js) are left out before anything is looked for, so that they neither get a mark nor stand
    // between the pieces of a verb. Then every word gets the number back that it has in the whole line.
    const without = find => async (lang, text, ...more) => {
      const all = g.LombHeard.tokens(text), said = [...all.keys()].filter(i => !all[i].sound);
      if (said.length === all.length) return find(x => x, lang, text, ...more);
      const plain = g.LombHeard.unlabeled(text);
      return find(i => said[i], lang, g.LombHeard.words(plain).length === said.length ? plain : '', ...more);
    };
    return {
      bases, verbs,
      line: without(async (no, ...args) => {
        const m = await line(...args), at = list => list.map(no), pairs = m.p.map(p => ({ base: p.base, at: at(p.at) }));
        return Object.assign({ g: m.g.map(([i, x]) => [no(i), x]), v: m.v.map(at), p: pairs }, m.k ? { k: Object.fromEntries(Object.entries(m.k).map(([c, l]) => [c, at(l)])) } : {});
      }),
      patterns: without(async (no, ...args) => (await patterns(...args)).map(([kind, name, l]) => [kind, name, l.map(no)])),
      chains: without(async (no, ...args) => (await chains(...args)).map(c => Object.assign({}, c, { at: c.at.map(no), i: no(c.i), main: no(c.main), ...(c.also >= 0 ? { also: no(c.also) } : {}) }))),
      preps: without(async (no, ...args) => (await preps(...args)).map(p => Object.assign({}, p, { at: p.at.map(no), i: no(p.i) }))),
    };
  }
  // The patterns of a whole video, kept as p:<video, language, kind of its track> (background.js). PATTERNS: raise it when the rules change.
  g.LombMarks = { create, PATTERNS: 11 };
})(typeof globalThis !== 'undefined' ? globalThis : self);
