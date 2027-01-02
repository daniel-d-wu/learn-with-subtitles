// Spanish word-shape rules for finding a word's dictionary entry when the word as written has none.
// Pure text helpers (no dictionary access, no DOM), like core/lemma_de.js; core/dict.js tries the guesses in this order:
//   pronouns:    dámelo -> da + me + lo (dar), vámonos -> vamos + nos (ir), diciéndole -> diciendo + le (decir)
//   plurals:     canciones -> canción, luces -> luz, jóvenes -> joven; feminine bonitas -> bonito
//   small, big:  cafecito -> café, rapidísimo -> rápido (only if that word is in the level list, checked in dict.js)
//   accents:     cancion -> canción. Only for a spelling that is no word itself, so esta / está, si / sí stay apart.
//   similar:     what a caption error may stand for; see suggest() in core/dict.js
// Also: which article "el agua" takes, and which pronoun makes a verb reflexive ("me acuerdo" -> acordarse).
(function (g) {
  'use strict';

  const VOWELS = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };
  const plain = s => s.replace(/[áéíóú]/g, c => 'aeiou'['áéíóú'.indexOf(c)]);
  // The word with one accent, on each vowel in turn, the last vowel first ("cancion" -> canción, cancíon, cáncion).
  function accented(word) {
    const w = plain(word.toLowerCase()), out = [];
    for (let i = w.length - 1; i >= 0; i--) if (VOWELS[w[i]]) out.push(w.slice(0, i) + VOWELS[w[i]] + w.slice(i + 1));
    return out;
  }

  // ---------- attached pronouns ----------
  const PRONOUNS = ['me', 'te', 'se', 'nos', 'os', 'les', 'los', 'las', 'le', 'lo', 'la'];
  // Verb forms a word can be made of, with the pronouns behind: [{ verbs: [spellings to try], pronouns }], one pronoun first.
  function attached(word) {
    const w = word.toLowerCase(), out = [];
    const cutOne = (s, rest) => PRONOUNS.filter(p => s.endsWith(p) && s.length - p.length >= 2).map(p => ({ verb: s.slice(0, -p.length), pronouns: [p, ...rest] }));
    const one = cutOne(w, []), two = one.flatMap(x => cutOne(x.verb, x.pronouns)).filter(x => /^(me|te|se|nos|os)$/.test(x.pronouns[0]));
    for (const { verb, pronouns } of [...one, ...two]) {
      const v = plain(verb), verbs = [verb, v];
      if (pronouns[0] === 'nos' && /mo$/.test(v)) verbs.push(v + 's');                  // vámonos: vamos
      if (pronouns[0] === 'os' && /[aei]$/.test(v)) verbs.push(v + 'd');                // sentaos: sentad
      if (pronouns[0] === 'se' && /mo$/.test(v)) verbs.push(v + 's');                   // digámoselo
      out.push({ verbs: [...new Set([...verbs, ...accented(v)])], pronouns });           // estarlo, but also "está" + te
    }
    return out;
  }
  // Pronouns can only follow these (and an infinitive).
  const TAKES_PRONOUNS = new Set(['gerund', 'imperative', 'present', 'subjunctive', 'present or preterite']);

  // ---------- nouns and adjectives ----------
  // Base words of a plural, most likely first: -ces -> -z, -es, -s; the accent may come or go (canciones: canción, jóvenes: joven).
  function singulars(word) {
    const w = word.toLowerCase(), out = [];
    if (w.length < 4 || !w.endsWith('s')) return out;
    if (w.endsWith('ces')) out.push(w.slice(0, -3) + 'z');
    if (w.endsWith('es')) { const s = w.slice(0, -2); out.push(s, plain(s), s.replace(/([aeio])([ns])$/, (m, v, c) => VOWELS[v] + c)); }
    out.push(w.slice(0, -1));
    return [...new Set(out)];
  }
  // "bonita" -> bonito, "habladora" -> hablador. -> [{ base, tag }]
  function masculines(word) {
    const w = word.toLowerCase(), m = w.match(/^(.{2,})a(s?)$/);
    if (!m) return [];
    const tag = m[2] ? 'feminine plural' : 'feminine';
    return [m[1] + 'o', m[1], m[1].replace(/([aeio])([ns])$/, (x, v, c) => VOWELS[v] + c)].map(base => ({ base, tag }));
  }
  // Diminutives, augmentatives, superlatives. -> [{ bases, tag }]
  const SPELL = [[/qu$/, 'c'], [/gu$/, 'g'], [/c$/, 'z'], [/bil$/, 'ble']];             // poquito, larguito, vocecita, amabilísimo
  const SUFFIXES = [
    [/(?:ec|c)it[oa]s?$/, 'diminutive'], [/(?:ec|c)ill[oa]s?$/, 'diminutive'], [/it[oa]s?$/, 'diminutive'], [/ill[oa]s?$/, 'diminutive'],
    [/azos?$/, 'augmentative'], [/ot[ea]s?$/, 'augmentative'], [/[ií]sim[oa]s?$/, 'superlative'],
  ];
  function built(word) {
    const w = word.toLowerCase(), out = [];
    for (const [re, tag] of SUFFIXES) {
      const m = w.match(re);
      if (!m || m.index < 2) continue;
      const stem = plain(w.slice(0, m.index)), end = /as?$/.test(m[0]) ? ['a', 'o'] : ['o', 'a'];
      const stems = [stem, ...SPELL.filter(([x]) => x.test(stem)).map(([x, y]) => stem.replace(x, y))];
      const bases = stems.flatMap(s => [...(s.endsWith('ble') ? [s] : []), s + end[0], s + 'e', s, s + end[1]]);
      out.push({ bases: [...new Set(bases.flatMap(b => [b, ...accented(b)]))], tag });
    }
    return out;
  }

  // ---------- articles ----------
  // Feminine nouns that start with a stressed a take "el" in the singular: el agua, el águila, el hambre.
  const LA = new Set(['a', 'hache', 'alfa', 'árabe']);                                   // la a, la hache …
  const DIPHTHONG = /[iuü][aeoáéó]|[aeoáéó][iuy](?![íú])|[iu][iu]/g;
  function elWithF(word) {
    const w = String(word || '').toLowerCase();
    if (LA.has(w) || /\s/.test(w)) return false;
    if (/^h?á/.test(w)) return true;
    if (!/^h?a/.test(w) || /[áéíóú]/.test(w)) return false;
    const syllables = (w.replace(/qu|gu(?=[ei])/g, 'k').replace(DIPHTHONG, 'a').match(/[aeiouü]/g) || []).length;
    return /[aeiouns]$/.test(w) ? syllables === 2 : syllables === 1;
  }

  // ---------- the word in its line ----------
  const REFLEXIVE = { __proto__: null, me: '1s', te: '2s', se: '3', nos: '1p', os: '2p' };
  const BEFORE_VERB = new Set('me te se nos os le les lo no yo tú él ella ellos ellas usted ustedes nosotros nosotras vosotros'.split(' '));
  const ARTICLES = { m: new Set('el un del al este ese aquel los unos estos esos nuestro buen gran'.split(' ')), f: new Set('la una esta esa aquella las unas estas esas nuestra'.split(' ')) };
  // The word before `word` in its line (nothing but a space between them), lower case, or ''.
  // index: which word of the line it is; the same word can stand in it twice.
  function wordBefore(line, word, index) {
    const own = Number.isInteger(index) ? [...String(line || '').matchAll(g.LombHeard.WORD_RE)][index] : null;
    if (own && own[0].toLowerCase().includes(word.toLowerCase())) return (line.slice(0, own.index).toLowerCase().match(/([\p{L}]+)\s+$/u) || [])[1] || '';
    const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = String(line || '').toLowerCase().match(new RegExp(`([\\p{L}]+)\\s+${esc.toLowerCase()}(?![\\p{L}])`, 'u'));
    return m ? m[1] : '';
  }
  // Does the pronoun before a verb form point back at its subject? "me acuerdo" (1s) yes, "me dijo" (3s) no.
  const isReflexive = (pronoun, persons) => !!REFLEXIVE[pronoun] && String(persons || '').includes(REFLEXIVE[pronoun]);

  // ---------- caption errors ----------
  const LETTERS = 'abcdefghijklmnñopqrstuvwxyzáéíóú';
  const SWAPS = [['n', 'ñ'], ['b', 'v'], ['ll', 'y'], ['c', 's'], ['s', 'z'], ['c', 'z'], ['g', 'j'], ['qu', 'k']];
  function similar(word) {
    const w = word.toLowerCase(), out = new Set(accented(w));
    out.add(plain(w));
    for (let i = 0; i <= w.length; i++) {
      const a = w.slice(0, i), b = w.slice(i);
      for (const c of LETTERS) { out.add(a + c + b); if (b) out.add(a + c + b.slice(1)); }
      if (b) out.add(a + b.slice(1));
      if (b.length > 1) out.add(a + b[1] + b[0] + b.slice(2));
      for (const [x, y] of SWAPS) for (const [from, to] of [[x, y], [y, x]]) if (b.startsWith(from)) out.add(a + to + b.slice(from.length));
    }
    if (/^[aeiou]/.test(w)) out.add('h' + w);                                           // a silent h, left out
    out.delete(w);
    return [...out];
  }

  g.LombLemmaEs = { accented, attached, TAKES_PRONOUNS, singulars, masculines, built, elWithF, wordBefore, isReflexive, BEFORE_VERB, ARTICLES, similar, plain };
})(typeof globalThis !== 'undefined' ? globalThis : self);
