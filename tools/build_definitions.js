// Builds the dictionaries for people who watch videos in their own language (extension/dict/de-de/, es-es/): German words explained
// in German, Spanish words explained in Spanish. Meanings only, like tools/build_meanings.js: forms, gender and word parts come from
// the big dictionaries, and core/dict.js looks up the base word here.
//
// Source: the entries of a language in its own Wiktionary edition, as extracted by Wiktextract and published on kaikki.org:
//   de  https://kaikki.org/dewiktionary/Deutsch/kaikki.org-dictionary-Deutsch.jsonl.gz   (316 MB)
//   es  https://kaikki.org/eswiktionary/Español/kaikki.org-dictionary-Español.jsonl.gz   (109 MB)
// Run (deno):
//   deno run --allow-read --allow-write tools/build_definitions.js de|es <file> --freq=<wordfreq file> [--report] [--show=word,…]
// Which words: those of the big dictionary, the expressions in extension/lists/, and other words among the 150,000 most common of
// wordfreq (large_de.msgpack.gz, large_es.msgpack.gz): mostly compounds, which are otherwise only split into their parts.
//
// Wiktionary does not put the most common sense first (Wein: the plant, then the drink). So the senses are ordered for each reading
// of the word in our big dictionary: first those whose English translation is the English meaning we show there (Wein "wine"; die Bank
// "bench" and die Bank "bank" are two readings), then those translated into many languages; old, regional and technical ones last.
// Corrections by hand: tools/definitions_overrides.json. Raise DICT_VERSION in core/meanings.js after a rebuild.
//
// Output: chunk files like the other dictionaries': { "<lower-case word>": [[word, pos, short, senses, gender?, english?], …] }
// senses = the fuller definitions; '' as the first one = the short meaning; 0 = there is no more than the short meaning.
// english = the English short meaning of the reading, only if two readings of the word differ in nothing else.
import { cut, ONE_WORD, readEntries, writeChunks } from './dict_common.js';
import { fold, lower, readWordfreq } from './wordfreq.js';

const [LANG, file, ...flags] = Deno.args;
const freqFile = (flags.find(a => a.startsWith('--freq=')) || '').slice(7);
if (!/^(de|es)$/.test(LANG || '') || !file || !freqFile) { console.error('usage: build_definitions.js de|es <file> --freq=<file> [--report] [--show=word,…]'); Deno.exit(1); }
const show = new Set((flags.find(a => a.startsWith('--show=')) || '--show=').slice(7).split(','));
const path = p => decodeURIComponent(new URL(p, import.meta.url).pathname).replace(/^\/(?=[A-Z]:)/i, '');
const json = p => JSON.parse(Deno.readTextFileSync(path(p)));
const POS = {
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition', conj: 'conjunction',
  intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle', contraction: 'contraction', postp: 'postposition', abbrev: 'noun',
  phrase: 'phrase', prep_phrase: 'phrase', proverb: 'phrase', adv_phrase: 'phrase',
};
const kind = pos => pos === 'noun' || pos === 'name' || pos === 'verb' ? pos : 'other';
const SENSES = 4, SENSE_CHARS = 140, SHORT_CHARS = 100, PAIR_CHARS = 80;
const GENDER = [['masculine', 'm'], ['feminine', 'f'], ['neuter', 'n']];
const genderOf = e => GENDER.filter(([t]) => (e.tags || []).includes(t)).map(x => x[1]).join('|');
const sameGender = (a, b) => !/^[mfn]/.test(a || '') || !b || a.split('|').some(x => b.split('|').includes(x));

// ---------- the text of a definition ----------
const LABEL = /^(?:(?:(?:in)?transitiv|reflexiv|unpersönlich|adverbiell|attributiv|prädikativ|ohne Plural|kein Plural|Plural|veraltet|veraltend|umgangssprachlich|allgemein|meist(?: im)? Plural|übertragen|auch übertragen|figurativ|bildlich|salopp|gehoben|bildungssprachlich)(?:, | oder | und |: ))*(?:(?:in)?transitiv|reflexiv|adverbiell|veraltet|umgangssprachlich|allgemein|übertragen|auch übertragen|figurativ|bildlich|salopp|gehoben|bildungssprachlich|ohne Plural|kein Plural|meist Plural): /i;
// "[1]" in a definition stands for the word itself in its sense 1 ("Provinz mit [1] als Hauptstadt"), or only points at that sense
// ("der unter [1] beschriebenen Pflanze", "des Adelstitels [1]"): then it goes.
const ITSELF = /(?<![\p{L}])(von|mit|aus|in|zu|für|durch|an|auf|um|nach|bei|mittels|das|der|dem|den|die)\s+\[\d[^\]]*\](?!\s*(?:beschrieben|genannt|erwähnt|angegeben|aufgeführt|definiert))/giu;
function clean(text, word) {
  text = String(text || '').replace(/\s*\^\([^)]*→[^)]*\)/g, '').replace(/\^\((\[[^\]]*\])\)/g, '$1');
  if (LANG === 'de' && word) text = text.replace(ITSELF, (m, before) => `${before} ${word}`);
  let x = text.replace(/(?:\s*\b(?:unter|in|von|aus|nach|gemäß|bei|wie|siehe))?\s*\[\d[^\]]*\]\s*(?:beschriebene[nrms]?|genannte[nrms]?|erwähnte[nrms]?)?/g, ' ')
    .replace(/[₀-₎⁰¹²³⁴-⁹]+/g, '').replace(/\(\s*\)/g, '').replace(/‚([^‘’]*)[‘’]/g, '„$1“').replace(/\s+([,;.:)])/g, '$1').replace(/\s+/g, ' ').trim()
    .replace(LABEL, '').replace(/[\s.:;,]+$/, '');
  if (LANG === 'es') x = x.replace(/^\p{Lu}(?=\p{Ll}|\s)/u, c => c.toLowerCase());
  return x;
}
// A definition in at most n characters, cut where it still reads well: before a ";", without brackets, before a later comma.
function shorten(text, n) {
  let x = text;
  if (x.length > n) x = x.replace(/\s*\([^()]*\)/g, '').trim();
  if (x.length > n && x.includes(';')) x = x.slice(0, x.indexOf(';'));
  if (x.length > n && /\p{Ll}{3}\. \p{Lu}/u.test(x)) x = x.slice(0, x.search(/(?<=\p{Ll}{3})\. \p{Lu}/u));       // the first sentence
  if (x.length <= n) return x;
  const part = x.slice(0, n + 1), comma = part.lastIndexOf(',');
  return comma >= 40 ? x.slice(0, comma) + ' …' : cut(x, n).replace(/(?<=\S)…$/, ' …');
}

// ---------- the edition's entries ----------
const numbers = index => String(index || '').replace(/(\d+)[a-z]?\s*[–-]\s*(\d+)[a-z]?/g, (m, a, b) => +b - +a < 30 ? Array.from({ length: +b - +a + 1 }, (_, i) => +a + i).join(',') : a)
  .split(/[^\d]+/).filter(Boolean).map(Number);
const plain = s => String(s || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/^\s*(to|the|a|an)\s+/, '').replace(/\s+/g, ' ').trim();
const WEAK = { archaic: 5, obsolete: 5, outdated: 4, dated: 3, historical: 2.5, rare: 4, regional: 2, dialectal: 4, vulgar: 3, slang: 2, figurative: 0.7, derogatory: 1.5, colloquial: 0.4,
  'Swiss Standard German': 4, 'Austrian German': 3, linguistics: 2, grammar: 1.5, astrology: 3, nautical: 3, heraldry: 4, medicine: 1, chemistry: 1.5, mathematics: 1.5, 'short-form': 1 };
const NOT_A_MEANING = LANG === 'de'
  ? /^(?:(?:Nominativ|Genitiv|Dativ|Akkusativ|Plural|Singular|Partizip|Komparativ|Superlativ|Imperativ|Infinitiv|\d\. Person)\b.*\b(?:des|der|von)\b|deutschsprachiger? (?:Nachname|Familienname)|(?:Nebenform|Alternative Schreibweise|Alte Schreibweise|Schreibvariante|veraltete Schreibweise)\b)/i
  : /^(?:grafía (?:alternativa|obsoleta|antigua)|variante de|forma (?:del|plural)|apellido|plural de)\b/i;
const words = new Map();       // lower-case word -> [{ word, pos, gender, senses: [{ text, n, tags, en:Set, count, order }] }]
let entries = 0;
const big = new Map();
{ const idx = json(`../extension/dict/${LANG}/index.json`);
  for (let i = 0; i < idx.chunks.length; i++) for (const [k, list] of Object.entries(json(`../extension/dict/${LANG}/${String(i).padStart(3, '0')}.json`))) big.set(k, list); }
const freq = await readWordfreq(freqFile), norm = LANG === 'de' ? fold : lower;
const common = w => (freq.get(norm(w)) || { n: Infinity }).n <= 150000;
const expressions = new Set(Object.keys(json(`../extension/lists/${LANG}.json`).entries));
for await (const e of readEntries(file)) {
  const pos = POS[e.pos], word = e.word || '', key = word.toLowerCase();
  if (!pos || !(ONE_WORD.test(word) ? big.has(key) || (pos !== 'name' && word.length > 5 && common(word)) : expressions.has(word))) continue;
  const senses = new Map();
  for (const s of e.senses || []) {
    if (!s.glosses || !s.glosses.length || s.form_of || s.alt_of) continue;
    const text = clean(s.glosses[0], word);                        // 1a, 1b: the sense they belong to
    if (!text || NOT_A_MEANING.test(text)) continue;
    const n = numbers(s.sense_index)[0] || 0, have = senses.get(text);
    if (have) continue;
    senses.set(text, { text, n, tags: [...(s.tags || []), ...(s.topics || [])], refs: /\[\d/.test(s.glosses[0]), en: new Set(), count: 0, order: senses.size });
  }
  if (!senses.size) continue;
  entries++;
  const at = n => [...senses.values()].filter(s => s.n === n);
  for (const x of e.translations || []) {
    const of = numbers(x.sense_index);
    if (of.length > 6) continue;                                     // "make" for 12 senses of hacer says nothing
    for (const n of of) for (const s of at(n)) { if (!e.counts) s.count++; if ((x.lang_code || x.code) === 'en' && x.word) s.en.add(plain(x.word)); }
  }
  for (const [i, c] of Object.entries(e.counts || {})) for (const n of numbers(i).slice(0, 6)) for (const s of at(n)) s.count += c;       // a file cut down beforehand
  words.set(key, [...(words.get(key) || []), { word: e.word, pos, gender: genderOf(e), senses: [...senses.values()] }]);
}

// ---------- the order of the senses, for one reading of the big dictionary ----------
function ranked(list, english, englishSenses) {
  const main = String(english || '').split('; ').map(plain).filter(Boolean), more = (englishSenses || []).flatMap(s => s.split(/[;,]/)).map(plain).filter(Boolean);
  const all = list.flatMap((e, i) => e.senses.map(s => Object.assign({}, s, { entry: i }))), most = Math.max(1, ...all.map(s => s.count));
  // Several senses may have the same English word (Haus 1 and 2 "house"): it counts less the later it comes.
  for (const s of all) {
    const hit = main.findIndex(m => s.en.has(m));
    s.score = (hit === 0 ? 4 : hit > 0 ? 2.8 : more.some(m => s.en.has(m)) ? 1.5 : 0) + 3 * s.count / most + (LANG === 'es' ? 4 : 2) / (1 + s.order) - s.entry * 0.2 -
      s.tags.reduce((a, t) => Math.max(a, WEAK[t] || 0), 0) - (s.refs ? 0.6 : 0) - (s.text.length > 160 ? 0.5 : 0);
  }
  return all.sort((a, b) => b.score - a.score);
}
// The fuller senses. '' first = the same as the short meaning; 0 = the short meaning says it all.
function listOf(texts, short) {
  const all = texts.slice(0, SENSES).map(t => cut(t, SENSE_CHARS));
  return all[0] !== short ? all : all.length === 1 ? 0 : ['', ...all.slice(1)];
}
function row(word, pos, gender, senses) {
  const texts = [...new Set(senses.map(s => s.text))], a = shorten(texts[0], SHORT_CHARS), b = texts[1] && shorten(texts[1], SHORT_CHARS);
  // A second sense if both are short, and if it is about as likely as the first.
  const two = b && !b.endsWith('…') && a.length + b.length <= PAIR_CHARS && senses[1].score > senses[0].score - 3;
  const out = [word, pos, two ? `${a}; ${b}` : a, listOf(texts, two ? '' : a)];
  if (gender) out[4] = gender;
  return out;
}

// "erklärt" (adjective), "Medien", "unido": no definition of their own, but the word they are a form of has one.
const FORM = LANG === 'de' ? { 'past participle': 'Partizip II von', 'present participle': 'Partizip I von', plural: 'Plural von' }
  : { 'past participle': 'participio de', plural: 'plural de', feminine: 'femenino de', 'feminine plural': 'femenino plural de' };
function throughBase(key, u) {
  for (const f of big.get(key)) {
    // "erklärt" is listed as a form of erklären without saying which; as an adjective it is the participle.
    const form = FORM[f[5]] || (LANG === 'de' && !f[5] && u[1] === 'adjective' && f[1] === 'verb' ? FORM['past participle'] : '');
    if (f[2] || !f[4] || !form || !(kind(f[1]) === kind(u[1]) || (u[1] === 'adjective' && f[1] === 'verb'))) continue;
    const list = (words.get(String(f[4]).toLowerCase()) || []).filter(e => e.word === f[4] && kind(e.pos) === kind(f[1]));
    const english = (big.get(String(f[4]).toLowerCase()) || []).find(x => x[2] && x[0] === f[4] && kind(x[1]) === kind(f[1]));
    if (!list.length) continue;
    const r = row(u[0], u[1], /^[mfn]/.test(u[6] || '') ? u[6] : '', ranked(list, english && english[2], english && english[3]));
    const lead = `${form} ${f[4]}: `;
    if (r[3] && r[3][0] === '') r[3][0] = r[2];
    r[2] = lead + r[2];
    return r;
  }
  return null;
}

const SMALL = ['adverb', 'pronoun', 'preposition', 'conjunction', 'determiner', 'particle', 'numeral', 'article', 'interjection'];
// "a meaning | a further sense | …": the first two make the short meaning if they fit in it.
function corrected(r, text) {
  const all = text.split(' | '), two = all.length > 1 && all[0].length + all[1].length <= PAIR_CHARS;
  r[2] = two ? `${all[0]}; ${all[1]}` : all[0];
  r[3] = two ? all : listOf(all, all[0]);
  return r;
}
const overrides = json('definitions_overrides.json')[LANG] || {}, used = new Set(), out = new Map();
for (const key of new Set([...big.keys(), ...words.keys()])) {
  const list = words.get(key) || [], rows = [], seen = new Set();
  const readings = (big.get(key) || []).filter(u => u[2]), known = big.has(key);
  for (const u of readings) {
    const gender = /^[mfn]/.test(u[6] || '') ? u[6] : '';
    const same = e => e.word === u[0] && kind(e.pos) === kind(u[1]) && sameGender(gender, e.gender);
    let from = list.filter(e => same(e) && e.pos === u[1]);
    if (!from.length) from = list.filter(same);
    const formed = from.length ? null : throughBase(key, u);
    if (formed) rows.push([formed, u[2]]);
    if (from.length) rows.push([row(u[0], u[1], gender, ranked(from, u[2], u[3])), u[2]]);
    from.forEach(e => seen.add(e));
  }
  // Words the big dictionary only has as a form of another one (muy: mucho), but which have a meaning of their own here.
  for (const e of list) if (!seen.has(e) && (!known || kind(e.pos) === 'other') && !rows.some(([r]) => r[0] === e.word && r[1] === e.pos)) rows.push([row(e.word, e.pos, known ? '' : e.gender, ranked([e], '', [])), '']);
  for (const [r] of rows) {
    const ids = [`${r[0]} ${r[1]}${r[4] ? ' ' + r[4] : ''}`, `${r[0]} ${r[1]}`];
    // A small word whose entry here has no such part of speech (nur as a conjunction): the correction for its other one.
    if (kind(r[1]) === 'other' && !list.some(e => e.word === r[0] && e.pos === r[1])) ids.push(...SMALL.map(pos => `${r[0]} ${pos}`));
    const id = ids.find(x => overrides[x]);
    if (id) { corrected(r, overrides[id]); used.add(id); }
  }
  const done = [];
  for (const [r, english] of rows) {
    const twin = rows.some(([x, en]) => x !== r && x[0] === r[0] && x[1] === r[1] && (x[4] || '') === (r[4] || '') && en !== english);
    if (twin) { r[4] = r[4] || ''; r[5] = english; }
    if (show.has(r[0])) console.log(JSON.stringify(r));
    done.push(r);
  }
  if (done.length) out.set(key, done);
}
// Corrections for words the edition has no definition of.
for (const [id, text] of Object.entries(overrides)) {
  if (used.has(id) || id.startsWith('_')) continue;
  const [word, pos, gender] = id.split(' '), key = word.toLowerCase();
  if (!big.has(key)) { console.log('override not used:', id); continue; }
  out.set(key, [...(out.get(key) || []), corrected(gender ? [word, pos, 0, 0, gender] : [word, pos, 0, 0], text)]);
}
const counts = writeChunks(path(`../extension/dict/${LANG}-${LANG}`), out, {
  lang: LANG, to: LANG, source: `Wiktionary (${LANG}.wiktionary.org) via kaikki.org`, counts: { entries: [...out.values()].reduce((a, l) => a + l.length, 0) } });
console.log(JSON.stringify(counts));

// Share of the most common base words that have a definition (--report).
if (flags.includes('--report')) {
  const bases = Object.entries(json(`../extension/dict/levels_${LANG}.json`).bases).sort((a, b) => a[1].rank - b[1].rank).map(x => x[0]);
  const has = w => out.has(w.toLowerCase());
  for (const n of [500, 1000, 2000, 5000, 10000, 20000]) console.log(`top ${n}: ${(100 * bases.slice(0, n).filter(has).length / n).toFixed(1)}%`);
  console.log('missing in the top 5,000:', bases.slice(0, 5000).filter(w => !has(w)).slice(0, 150).join(', '));
}
