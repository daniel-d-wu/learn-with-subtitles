// Builds the Spanish word-level list, like build_levels_de.js: how common every base word is, and its level group.
//
// Input: the built dictionary (extension/dict/es, from build_dict_es.js), the wordfreq Spanish list
//   (https://github.com/rspeer/wordfreq, wordfreq/data/large_es.msgpack.gz) and tools/levels_overrides_es.json.
// Run (deno):
//   deno run --allow-read --allow-write tools/build_levels_es.js <large_es.msgpack.gz> [--review]
// Output: dashboard/data/levels_es.json, and the same file as extension/dict/levels_es.json (format: see build_levels_de.js).
//
// Form -> base: the dictionary's links, then the rules of core/lemma_es.js. Differences to German:
//   a form of several verbs counts for all of them, in proportion to how common they are otherwise: fui for ir and ser;
//   a word that is a noun and a verb form (trabajo, vino) is the noun, unless its plural is too rare for that;
//   diminutives and superlatives count for the word they are made from, "-se" verbs for the verb without -se.
// Accents count (año / ano), only capital letters are folded.
//
// License of the output: CC BY-SA 4.0, like both sources (wordfreq data, Wiktionary).
import '../extension/core/lemma_es.js';
import '../extension/core/dict.js';
import { lower as fold, readWordfreq } from './wordfreq.js';
import { BAND_CUTOFFS, coverage } from './level_bands.js';
import { applyGuards } from './level_guards.js';

const TOP_WORDS = 100000;
const PLURAL_VERB = 8;                    // "preguntas" is the plural noun, unless the verb is this much more common
const NOUN_PLURAL = 10;                   // a noun's singular is at most this much more common than its plural; above, the verb takes it
const ROOT = new URL('..', import.meta.url), DICT = new URL('extension/dict/es/', ROOT);
const [freqFile] = Deno.args;
if (!freqFile) { console.error('usage: build_levels_es.js <large_es.msgpack.gz>'); Deno.exit(1); }

const json = url => JSON.parse(Deno.readTextFileSync(url));
const over = json(new URL('tools/levels_overrides_es.json', ROOT));
const freq = await readWordfreq(freqFile);
const index = json(new URL('index.json', DICT)), files = { 'es/index.json': index }, entries = new Map();
index.chunks.forEach((_, i) => {
  const id = String(i).padStart(3, '0');
  files[`es/${id}.json`] = json(new URL(`${id}.json`, DICT));
  for (const [k, v] of Object.entries(files[`es/${id}.json`])) entries.set(k, v);
});

// ---------- form -> possible base words ----------
const fixed = new Map();                                   // by hand: form -> base
for (const [f, b] of Object.entries(over.forms)) fixed.set(f, b);
const functionWords = new Set(Object.keys(over.function_words));
for (const [b, forms] of Object.entries(over.function_words)) for (const f of [b, ...forms.split(' ').filter(Boolean)]) fixed.set(f, b);
const noLevel = new Set([...over.no_level, ...(over.fillers || [])]), asWord = new Set(over.words);   // fillers: mm, ehm …

const isName = u => u[1] === 'name', usesOf = k => (entries.get(k) || []).filter(u => !isName(u));
const isOwn = u => !!u[2] && !u[4];                        // cafecito (made from café) is not a base word
const ownPos = k => new Set(usesOf(k).filter(isOwn).map(u => u[1]));
const isNone = k => !fixed.has(k) && !asWord.has(k) && !byRule.has(k) && (noLevel.has(k) || [...k].length === 1 || !usesOf(k).length || usesOf(k).every(u => u[1] === 'numeral'));
const byRule = new Map();                                  // words without an entry -> base, see below
// The words k is a form of: base -> Set of parts of speech.
function linksOf(k, depth = 0) {
  const out = new Map();
  for (const u of usesOf(k)) {
    if (isOwn(u) || !u[4] || (u[5] === 'variant' && ownPos(k).size)) continue;
    const b = u[4].toLowerCase();
    if (b === k || !entries.has(b)) continue;
    for (const e of ownPos(b).size ? [b] : depth < 3 ? [...linksOf(b, depth + 1).keys()] : []) if (e !== k && !isNone(e)) (out.get(e) || out.set(e, new Set()).get(e)).add(u[1]);
  }
  if (/[aeií]rse$/.test(k) && ownPos(k.slice(0, -2)).has('verb')) out.set(k.slice(0, -2), new Set(['verb']));
  return out;
}
// Words that are not in the dictionary, by rule (dámelo, cancion, jovencito).
const dict = globalThis.LombDict.create(async p => files[p] || Promise.reject(new Error('no file')),
  async () => ({ rankOf: w => (entries.has(w) && ownPos(w).size && (freq.get(w) || {}).n) || null }));
let unknown = 0;
for (const [w, { n }] of freq) {
  if (n > TOP_WORDS) break;
  if ((entries.has(w) && usesOf(w).length) || fixed.has(w) || noLevel.has(w) || w.length < 4 || !/^\p{L}[\p{L}’'-]*$/u.test(w)) continue;
  const r = await dict.lookup('es', w, ''), u = r.found && r.uses[0], b = u && (u.base || u.word).toLowerCase();
  if (!b || u.pos === 'name' || !entries.has(b) || isNone(b)) { unknown++; continue; }
  byRule.set(w, b);
}

// ---------- the base words of each form, with shares ----------
const words = [...freq.keys()].filter(w => entries.has(w) || fixed.has(w) || byRule.has(w));
const f = w => (freq.get(w) || { freq: 0 }).freq;
const CLOSED = ['adverb', 'preposition', 'conjunction', 'pronoun', 'determiner', 'particle', 'article', 'contraction'];
let mass = new Map(), shares = new Map();                  // base -> summed frequency; word -> [[base, share]]
function decide(k) {
  if (fixed.has(k)) return [[fixed.get(k), 1]];
  if (byRule.has(k)) { const b = byRule.get(k); return ownPos(b).size ? [[b, 1]] : decide(b); }
  if (isNone(k)) return [];
  const own = ownPos(k), links = linksOf(k), mine = new Map(shares.get(k) || []);
  const rest = b => (mass.get(b) || 0) - f(k) * (mine.get(b) || 0);       // without this word's own uses
  const split = list => {                                  // fui: ir and ser, by their other forms
    const sum = list.reduce((a, b) => a + rest(b), 0);
    return list.map(b => [b, sum ? rest(b) / sum : 1 / list.length]).filter(([, s]) => s >= 0.02).sort((a, b) => b[1] - a[1]);
  };
  const all = [...links.keys()], verbs = all.filter(b => links.get(b).has('verb'));
  // preguntas, resultados: the noun's plural before the verb's forms.
  const nouns = all.filter(b => [...links.get(b)].some(p => p !== 'verb')), top = list => Math.max(0, ...list.map(rest));
  const pick = () => nouns.length && verbs.length && top(verbs) <= PLURAL_VERB * top(nouns) ? nouns : all;
  if (!own.size) return all.length ? split(pick()) : [];
  if (/se$/.test(k) && own.has('verb') && all.length) return split(verbs);               // acordarse: acordar
  if (asWord.has(k) || !all.length || CLOSED.some(p => own.has(p)) || own.has('verb')) return [[k, 1]];
  if (own.size === 1 && own.has('interjection')) return all.length ? split(pick()) : [[k, 1]];   // vaya, mira, oye
  const best = all.slice().sort((a, b) => rest(b) - rest(a))[0];
  if (verbs.length) {
    const v = verbs.slice().sort((a, b) => rest(b) - rest(a))[0];
    return rest(v) > 1.5 * (f(k) + rest(k)) && f(k) > NOUN_PLURAL * rest(k) ? split(verbs) : [[k, 1]];
  }
  return rest(best) > f(k) + rest(k) ? split([best]) : [[k, 1]];                          // padres: padre
}
let round = 0, moves;
do {
  moves = 0;
  const next = new Map(), sum = new Map();
  for (const w of words) {
    const s = decide(w);
    if ((s[0] || [])[0] !== ((shares.get(w) || [])[0] || [])[0]) moves++;
    next.set(w, s);
    for (const [b, share] of s) sum.set(b, (sum.get(b) || 0) + f(w) * share);
  }
  shares = next; mass = sum;
} while (moves && ++round < 20);

// ---------- rank and group ----------
const ranked = [...mass].filter(([b, m]) => m > 0 && (ownPos(b).size || fixed.has(b))).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const groupOf = (b, rank) => functionWords.has(b) ? BAND_CUTOFFS[0][0] : BAND_CUTOFFS.find(([, max]) => max == null || rank <= max)[0];
const info = new Map(ranked.map(([b, m], i) => [b, { rank: i + 1, zipf: Math.round((Math.log10(m) + 9) * 100) / 100, group: groupOf(b, i + 1) }]));
const forms = {}, bases = {}, none = [];
for (const k of [...new Set([...entries.keys(), ...byRule.keys(), ...fixed.keys()])].sort()) {
  if (!byRule.has(k) && isNone(k)) { none.push(k); continue; }
  if (!((freq.get(k) || {}).n <= TOP_WORDS || fixed.has(k))) continue;
  const s = (shares.get(k) || decide(k)).filter(([b]) => info.has(b));
  if (!s.length) continue;
  const b = s[0][0];                       // a form of two verbs (fui): the more common one, also in the word box
  bases[b] = info.get(b);
  if (k !== b) forms[k] = b;
}
const data = {
  version: 1, lang: 'es', source: 'wordfreq (Robyn Speer), large Spanish list, snapshot to about 2021; base words from English Wiktionary via kaikki.org',
  license: 'CC BY-SA 4.0', cutoffs: BAND_CUTOFFS, forms, bases, none,
};
applyGuards(data, over);                                   // everyday words at most Tier 1/2, foreign words without a level
const out = JSON.stringify(data);
Deno.writeTextFileSync(new URL('dashboard/data/levels_es.json', ROOT), out);
Deno.writeTextFileSync(new URL('extension/dict/levels_es.json', ROOT), out);

const perGroup = {};
for (const { group } of info.values()) perGroup[group] = (perGroup[group] || 0) + 1;
console.log(JSON.stringify({ basesRanked: info.size, basesInFile: Object.keys(bases).length, forms: Object.keys(forms).length, none: none.length,
  bytes: new TextEncoder().encode(out).length, byRule: byRule.size, unknownInTop: unknown, unsettled: moves, perGroup, coverage: coverage(bases) }));
if (Deno.args.includes('--review')) {
  const at = (a, b) => ranked.slice(a, b).map(x => x[0]).join(' ');
  console.log('\n1-300:', at(0, 300), '\n\n950-1050:', at(950, 1050), '\n\n1950-2020:', at(1950, 2020), '\n\n3950-4020:', at(3950, 4020), '\n\n7950-8020:', at(7950, 8020));
  const byN = list => list.sort((a, b) => f(b[0]) - f(a[0]));
  console.log('\nby rule:', [...byRule].slice(0, 150).map(x => x.join('>')).join(' '));
  console.log('\nown words counted elsewhere:', byN([...shares].filter(([k, s]) => ownPos(k).size && s.length && s[0][0] !== k && !fixed.has(k))).slice(0, 200).map(([k, s]) => `${k}>${s[0][0]}`).join(' '));
  console.log('\nnouns that are also verb forms, kept:', byN([...shares].filter(([k, s]) => s.length && s[0][0] === k && ownPos(k).size === 1 && ownPos(k).has('noun') && [...linksOf(k).values()].some(x => x.has('verb')))).slice(0, 200).map(x => x[0]).join(' '));
  console.log('\nno level:', none.filter(k => freq.has(k)).sort((a, b) => freq.get(a).n - freq.get(b).n).slice(0, 200).join(' '));
  console.log('\nsplit:', byN([...shares].filter(([, s]) => s.length > 1)).slice(0, 80).map(([k, s]) => `${k}=${s.map(([b, x]) => b + ':' + x.toFixed(2)).join('/')}`).join(' '));
}
