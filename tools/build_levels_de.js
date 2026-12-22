// Builds the word-level list: how common every German base word is, and its tier and step (1.1 … 5.3, Rare).
//
// Input: the built dictionary (extension/dict/de, from build_dict_de.js), the wordfreq German list
//   (https://github.com/rspeer/wordfreq, wordfreq/data/large_de.msgpack.gz) and tools/levels_overrides_de.json.
// Run (deno):
//   deno run --allow-read --allow-write tools/build_levels_de.js <large_de.msgpack.gz>
// Output: dashboard/data/levels_de.json, and the same file as extension/dict/levels_de.json for the word box.
//   { version, source, license, cutoffs: [[group, last rank]…],
//     forms: { form: base },                       lower-case form -> base word (a base's own spelling is not listed)
//     bases: { base: { rank, zipf, group } },      rank 1 = most common; zipf = log10(uses per billion words)
//     none: [word…] }                              names and numbers: no level
//   core/levels.js reads it.
//
// Form -> base: the dictionary's links. A form can belong to several words (waren: sein, Ware) or be a word itself
// (habe: haben, Habe). See decide() for the rules; what they get wrong is corrected in the overrides file. Words that
// are not in the dictionary go through the rules of core/lemma_de.js (spoken forms, separable verbs, endings).
// wordfreq does not keep capital letters, so essen / Essen count as one word.
//
// Licence of the output: CC BY-SA 4.0, like both sources (wordfreq data, Wiktionary).

import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import { fold, readWordfreq } from './wordfreq.js';
import { BAND_CUTOFFS, coverage } from './level_bands.js';
import '../extension/core/heard.js';
import { applyGuards } from './level_guards.js';

const TOP_WORDS = 100000;                 // forms kept in the file: those among the most frequent wordfreq words

const ROOT = new URL('..', import.meta.url);
const DICT = new URL('extension/dict/de/', ROOT);
const [freqFile] = Deno.args;
if (!freqFile) { console.error('usage: build_levels_de.js <large_de.msgpack.gz>'); Deno.exit(1); }

const json = url => JSON.parse(Deno.readTextFileSync(url));
const over = json(new URL('tools/levels_overrides_de.json', ROOT));
const freq = await readWordfreq(freqFile);
const index = json(new URL('index.json', DICT));
const entries = new Map(), files = {};
index.chunks.forEach((_, i) => {
  const id = String(i).padStart(3, '0');
  files[`de/${id}.json`] = json(new URL(`${id}.json`, DICT));
  for (const [k, v] of Object.entries(files[`de/${id}.json`])) entries.set(k, v);
});
files['de/index.json'] = index;

// ---------- form -> possible base words ----------
const fixed = new Map(), spelled = new Map();              // by hand: form -> base; base -> its spelling
const fix = (f, b) => { fixed.set(f, b.toLowerCase()); spelled.set(b.toLowerCase(), b); };
for (const [f, b] of Object.entries(over.forms)) fix(f, b);
for (const w of over.short_words.split(' ')) for (const f of [w, w + 's']) fix(f.toLowerCase(), w);          // Lkw stays Lkw, not Lastkraftwagen
const functionWords = new Set(Object.keys(over.function_words));
for (const [b, forms] of Object.entries(over.function_words)) for (const f of [b, ...forms.split(' ').filter(Boolean)]) fix(f, b);
const asWord = new Set(over.words), noLevel = new Set([...over.no_level, ...(over.fillers || [])]);   // fillers: äh, ähm, hm …

const isOwn = u => !!u[2], isName = u => u[1] === 'name';
const usesOf = k => (entries.get(k) || []).filter(u => !isName(u));
// Other short forms (DT = Dachterrasse, KM = Kaltmiete) get no level: in a subtitle they rarely mean the long word.
for (const [k, uses] of entries) {
  if (fixed.has(k) || uses.some(u => u[1] === 'verb' || (isOwn(u) && !isName(u)))) continue;
  if (uses.some(u => !isName(u) && u[4] && u[4].length > k.length + 2 && u[1] !== 'adverb' && (/\p{Lu}.*\p{Lu}/u.test(u[0]) || (k.length <= 3 && u[4].length >= 6)))) noLevel.add(k);
}
const ownPos = k => new Set(usesOf(k).filter(isOwn).map(u => u[1]));
const ownWord = k => ownPos.call(null, k).size > 0;
const nameFirst = k => {                                   // listed first as a name or a number
  if (fixed.has(k) || asWord.has(k)) return false;
  const first = (entries.get(k) || [])[0];
  return noLevel.has(k) || [...k].length === 1 || (!!first && (isName(first) || first[1] === 'numeral'));
};
// The words k is a form of: base -> { pos: Set, tag }. Links are followed to a word with a meaning of its own.
function linksOf(k, depth = 0) {
  const out = new Map();
  for (const u of usesOf(k)) {
    if (isOwn(u) || !u[4] || u[1] === 'numeral') continue;
    const b = u[4].toLowerCase();
    if (b === k || !entries.has(b)) continue;
    const ends = ownWord(b) ? [b] : depth < 3 ? [...linksOf(b, depth + 1).keys()] : [];
    for (const e of ends) if (e !== k && !(nameFirst(e) && !fixed.has(e))) {
      const x = out.get(e) || out.set(e, { pos: new Set(), tag: 0 }).get(e);
      x.pos.add(u[1]); x.tag = x.tag || u[5] || 0;
    }
  }
  return out;
}
const links = new Map();
for (const k of entries.keys()) links.set(k, linksOf(k));
const byFold = new Map();                                  // wordfreq spelling -> keys (weiss: weiß, weiss)
const addFold = k => { const f = fold(k), l = byFold.get(f) || byFold.set(f, []).get(f); if (!l.includes(k)) l.push(k); };
for (const k of entries.keys()) addFold(k);
for (const k of fixed.keys()) addFold(k);

// Words that are not in the dictionary, by rule.
const dict = globalThis.LombDict.create(async p => files[p] || Promise.reject(new Error('no file')));
let unknown = 0;
const byRule = [];
for (const [w, { n }] of freq) {
  if (byFold.has(w) || n > TOP_WORDS || !/^\p{L}[\p{L}’'-]*$/u.test(w)) continue;
  const r = noLevel.has(w) ? {} : await dict.lookup('de', w, ''), u = r.found && r.uses[0];
  const ok = u && u.base && !/[ +]/.test(u.base) && (r.via === 'contraction' || (r.via === 'separable verb' && w.length > 5) ||
    (r.via === 'spoken form' && (globalThis.LombLemmaDe.SPOKEN[w] || (w.length > 3 && u.pos === 'verb'))) ||
    (r.via === 'ending' && w.length > 6 && /e[nmrs]?$/.test(w) && (u.pos === 'adjective' || /participle/.test(u.tag || ''))));
  const b = ok && u.base.toLowerCase();
  if (!b || !entries.has(b) || nameFirst(b)) { unknown++; continue; }
  byRule.push([w, b]); fixed.set(w, fixed.get(b) || b); byFold.set(w, [w]);
}

// ---------- choose one base per form ----------
const words = [...byFold.keys()].filter(w => freq.has(w));
const keyFreq = k => (freq.get(fold(k)) || { freq: 0 }).freq;
// Verb forms that show a verb is really used (stundet, gestundet for stunden).
const verbUse = new Map();
for (const w of words) for (const k of byFold.get(w)) {
  if (ownPos(k).has('noun') || fixed.has(k)) continue;
  const all = [...links.get(k) || []], verbs = all.filter(([, x]) => x.pos.has('verb'));
  if (all.some(([, x]) => x.pos.size > 1 || !x.pos.has('verb'))) continue;      // schöne: not a sign of the verb schönen
  for (const [b] of verbs) verbUse.set(b, (verbUse.get(b) || 0) + keyFreq(k) / verbs.length);
}
let mass = new Map(), credit = new Map();                  // base -> summed frequency; wordfreq spelling -> base
const CLOSED = ['adverb', 'preposition', 'postposition', 'conjunction', 'pronoun', 'determiner', 'particle', 'interjection', 'article', 'contraction'];
function decide(k) {
  if (fixed.has(k)) return fixed.get(k);
  const f = keyFreq(k), w = fold(k), own = ownPos(k);
  const rest = b => (mass.get(b) || 0) - (credit.get(w) === b ? f : 0);
  const others = [...links.get(k) || []].sort((a, b) => rest(b[0]) - rest(a[0]) || (a[0] < b[0] ? -1 : 1));
  const best = p => others.find(([, x]) => x.pos.has(p));
  if (noLevel.has(k) || [...k].length === 1) return null;
  if (nameFirst(k)) {                                      // Bayern, but hatten (a village) = haben
    const sib = byFold.get(w).find(x => x !== k && !nameFirst(x));
    return sib ? decide(sib) : others.length && rest(others[0][0]) > 2 * f ? others[0][0] : null;
  }
  if (!own.size) {
    const a = best('adjective');                           // deutschen = deutsch, not die Deutsche
    return !others.length ? null : a && rest(a[0]) > 0.5 * rest(others[0][0]) ? a[0] : others[0][0];
  }
  if (!others.length || CLOSED.some(p => own.has(p))) return k;          // davon, rechts, weiter
  if (own.has('verb')) {                                   // spielen, but stunden = Stunde: no other verb forms in use
    const other = others.find(([, x]) => !x.pos.has('verb'));
    return !other || (verbUse.get(k) || 0) >= 0.2 * f ? k : other[0];
  }
  const verb = best('verb');
  if (own.has('adjective')) return verb && (verb[1].tag || /t$/.test(k)) && rest(verb[0]) > 1.5 * (f + rest(k)) ? verb[0] : k;   // gefunden = finden, bekannt
  const adj = best('adjective');
  if (adj && rest(adj[0]) > 1.5 * (f + rest(k))) return adj[0];           // der Kleine = klein, but Wetter, Liebe
  if (verb) {
    // macht (mach + t) is mostly the verb; sage, stand often are; Bericht, Versuch (the bare stem) hardly ever.
    const [v, x] = verb, stem = v.replace(/e?n$/, '');
    const factor = k === stem + 't' ? 1.5 : /past/.test(x.tag || '') || /e$/.test(k) ? 4 : 30;
    if (rest(v) > factor * (f + rest(k))) return v;
  }
  const noun = others.find(([, x]) => x.pos.has('noun') && x.tag === 'plural');         // die Freunde = Freund; Autorin stays
  return noun && rest(noun[0]) > (/e$/.test(k) ? 1.5 : 1) * (f + rest(k)) ? noun[0] : k;
}
let chosen = new Map(), moves = 0, round = 0;
do {
  chosen = new Map();
  for (const w of words) for (const k of byFold.get(w)) { const b = decide(k); if (b) chosen.set(k, b); }
  const end = k => { for (let i = 0; i < 4; i++) { const b = chosen.get(k); if (!b || b === k || fixed.has(k) && i) return k; k = b; } return k; };
  for (const [k, b] of [...chosen]) if (b !== k && !fixed.has(k)) chosen.set(k, end(b));
  const next = new Map(), sum = new Map();
  moves = 0;
  for (const w of words) {
    const b = byFold.get(w).map(k => chosen.get(k)).filter(Boolean).sort((x, y) => (mass.get(y) || 0) - (mass.get(x) || 0))[0];
    if (credit.get(w) !== b) moves++;
    if (b) { next.set(w, b); sum.set(b, (sum.get(b) || 0) + freq.get(w).freq); }
  }
  credit = next; mass = sum;
} while (moves && ++round < 15);

// ---------- nouns that share their spelling with another word ----------
// The list ignores capitals: "Tat" (deed) and "tat" (did) are one word there, and only one base word can win above. Here the noun
// gets its share of the uses (tools/noun_shares_de.json) and its own base word. Adjectives used as nouns (das Gute) stay with the
// adjective, except the words in noun_not_adjective (Reifen, Taube).
const seenAs = json(new URL('tools/noun_shares_de.json', ROOT)).forms, notAdjective = new Set(over.noun_not_adjective.toLowerCase().split(' '));
const PREFIX = /^(ab|an|auf|aus|bei|durch|ein|fest|her|hin|nach|teil|über|um|unter|vor|weg|zu|zusammen)/;
const notNoun = new Set(over.not_noun.split(' ')), plain = s => s.normalize('NFD').replace(/\p{M}/gu, '');
const nouns = new Map(), lower = new Map();               // form -> base, see core/levels.js
const extra = new Map(), add = (b, f) => extra.set(b, (extra.get(b) || 0) + f);
for (const w of words) for (const k of byFold.get(w)) {
  const b = chosen.get(k), uses = usesOf(k);
  if (!b || b === k || ownPos(b).has('noun') && !ownPos(b).has('verb') && !ownPos(b).has('adjective')) continue;
  if (!notAdjective.has(k) && (links.get(k)?.get(b)?.pos.has('adjective') || uses.some(u => u[1] === 'adjective' && !isOwn(u)))) continue;
  const noun = ownPos(k).has('noun') ? k : [...links.get(k) || []].filter(([, x]) => x.pos.has('noun')).map(([n]) => n).find(n => ownPos(n).has('noun'));
  if (!noun || noun === b || notNoun.has(k) || nameFirst(noun) && !fixed.has(noun)) continue;
  if (noun !== k && (plain(noun).slice(0, 2) !== plain(k).slice(0, 2) || noun.length > k.length + 2)) continue;      // "is" = Intensivstation
  const [up, low] = seenAs[k] || [0, 0], tag = links.get(k)?.get(b)?.tag || '';
  const joined = PREFIX.test(k) && PREFIX.test(b) && k.replace(PREFIX, '').length > 2 && !/participle/.test(tag) && (!/^ge|t$/.test(k.replace(PREFIX, '')) || /fahrt$/.test(k));      // "zutaten" as a verb form hardly exists
  const share = up + low >= 3 ? (up + 0.5) / (up + low + 1) : joined ? 0.95 : /past/.test(tag) ? 0.3 : 0.5;
  const main = byFold.get(w)[0] === k ? freq.get(w).freq : 0;
  add(noun, share * main); add(b, -share * main);
  if (share >= 0.75) { chosen.set(k, noun); lower.set(k, b); } else nouns.set(k, noun);
}
for (const [b, f] of extra) mass.set(b, Math.max((mass.get(b) || 0) + f, 1e-12));

// ---------- rank and group ----------
const label = b => {
  if (spelled.has(b)) return spelled.get(b);
  const own = usesOf(b).filter(isOwn), verb = own.find(u => u[1] === 'verb');
  return ((verb && (verbUse.get(b) || 0) >= 0.2 * keyFreq(b) && verb) || own[0] || [b])[0];
};
const own = b => (freq.get(fold(b)) || { n: Infinity }).n;
const ranked = [...mass].sort((a, b) => b[1] - a[1] || own(a[0]) - own(b[0]) || a[0].localeCompare(b[0]));
const groupOf = (b, rank) => functionWords.has(b) ? BAND_CUTOFFS[0][0] : BAND_CUTOFFS.find(([, max]) => max == null || rank <= max)[0];
const info = new Map(ranked.map(([b, m], i) => [b, { rank: i + 1, zipf: Math.round((Math.log10(m) + 9) * 100) / 100, group: groupOf(b, i + 1) }]));

const forms = {}, bases = {}, none = [];
const inTop = k => { const f = freq.get(fold(k)); return !!f && f.n <= TOP_WORDS; };
for (const k of [...new Set([...entries.keys(), ...chosen.keys(), ...fixed.keys()])].sort()) {
  const name = nameFirst(k) && !chosen.get(k);
  if (name) none.push(k);                                  // all of them: a rare name must not look like a compound
  if (name || !(inTop(k) || fixed.has(k))) continue;
  let b = chosen.get(k) || fixed.get(k);
  if (!info.has(b)) b = credit.get(fold(k));                // its uses were counted for another spelling (Maße / Masse)
  if (!b) continue;
  bases[label(b)] = info.get(b);
  if (k !== b) forms[k] = label(b);
}
// form -> the base word's spelling, for the forms and base words in the file.
const labels = map => Object.fromEntries([...map].filter(([k, b]) => inTop(k) && info.has(b)).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, b]) => { bases[label(b)] = info.get(b); return [k, label(b)]; }));
// Weg / weg, Leben / leben: one base word (one rank), but the noun is shown with its capital.
const nounLabels = {};
for (const k of new Set([...Object.keys(forms), ...Object.keys(bases).map(b => b.toLowerCase())])) {
  const b = (forms[k] || k).toLowerCase(), u = !nouns.has(k) && inTop(k) && usesOf(b).find(u => isOwn(u) && u[1] === 'noun');
  if (u && info.has(b) && label(b) !== u[0] && u[0].toLowerCase() === b && (k === b || usesOf(k).some(x => x[1] === 'noun' && (x[4] || '').toLowerCase() === b) && !usesOf(k).some(x => x[1] === 'adjective'))) nounLabels[k] = u[0];      // not der Alte = Alt
}
// Spellings with "ss" for "ß" (Swiss subtitles, capitals): heisst.
for (const w of words) if (!entries.has(w) && !forms[w] && inTop(w) && credit.get(w) && w !== credit.get(w)) forms[w] = label(credit.get(w));

const data = {
  version: 1, source: 'wordfreq (Robyn Speer), large German list, snapshot to about 2021; base words from English Wiktionary via kaikki.org',
  license: 'CC BY-SA 4.0', cutoffs: BAND_CUTOFFS, forms, bases, none, nouns: Object.assign(nounLabels, labels(nouns)), lower: labels(lower),
};
applyGuards(data, over);                                   // everyday words at most Tier 1/2, foreign words without a level
const out = JSON.stringify(data);
Deno.writeTextFileSync(new URL('dashboard/data/levels_de.json', ROOT), out);
Deno.writeTextFileSync(new URL('extension/dict/levels_de.json', ROOT), out);

const perGroup = {};
for (const { group } of info.values()) perGroup[group] = (perGroup[group] || 0) + 1;
console.log(JSON.stringify({ basesRanked: info.size, basesInFile: Object.keys(bases).length, forms: Object.keys(forms).length, none: none.length,
  bytes: new TextEncoder().encode(out).length, byRule: byRule.length, unknownInTop: unknown, unsettled: moves, perGroup, coverage: coverage(bases) }));
console.log('top 20:', ranked.slice(0, 20).map(([b]) => label(b)).join(', '));
if (Deno.args.includes('--review')) {
  const at = (a, b) => ranked.slice(a, b).map(([x]) => label(x)).join(' ');
  console.log('\n1-400:', at(0, 400), '\n\n950-1050:', at(950, 1050), '\n\n2780-2850:', at(2780, 2850), '\n\n7950-8030:', at(7950, 8030));
  console.log('\nby rule:', byRule.slice(0, 130).map(x => x.join('>')).join(' '));
  const byN = list => list.sort((a, b) => keyFreq(b[0]) - keyFreq(a[0]));
  const moved = byN([...chosen].filter(([k, b]) => ownWord(k) && b !== k && !fixed.has(k)));
  console.log('\nown words counted elsewhere:', moved.slice(0, 420).map(([k, b]) => `${k}>${b}`).join(' '));
  const kept = byN([...chosen].filter(([k, b]) => b === k && !fixed.has(k) && ownPos(k).size === 1 && ownPos(k).has('noun') && [...links.get(k).values()].some(x => x.pos.has('verb'))));
  console.log('\nnouns that are also verb forms, kept:', kept.slice(0, 250).map(x => x[0]).join(' '));
  console.log('\nalso a name, rank up to 8000:', ranked.slice(0, 8000).filter(([b]) => (entries.get(b) || []).some(u => isName(u) && isOwn(u))).map(([b]) => label(b)).join(' '));
  console.log('\nno level:', none.sort((a, b) => freq.get(fold(a)).n - freq.get(fold(b)).n).slice(0, 250).join(' '));
}
