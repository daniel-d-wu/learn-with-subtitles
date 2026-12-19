// Builds a small dictionary of meanings in the user's language (extension/dict/de-es/, es-de/): German words with Spanish
// meanings, Spanish words with German meanings. Meanings only: forms, gender and word parts come from the big dictionaries
// (German–English, Spanish–English), and core/dict.js looks up the base word here.
//
// Input: the entries of another Wiktionary edition, as extracted by Wiktextract and published on kaikki.org:
//   https://kaikki.org/eswiktionary/Alemán/kaikki.org-dictionary-Alemán.jsonl.gz       (German words, Spanish meanings)
//   https://kaikki.org/dewiktionary/Spanisch/kaikki.org-dictionary-Spanisch.jsonl.gz   (Spanish words, German meanings)
// Run (deno), once per pair:
//   deno run --allow-read --allow-write tools/build_meanings.js <.jsonl.gz> de-es|es-de [--report]
//   --report also prints the share of the 5,000 most common base words it covers, and 20 random meanings.
//
// Output: chunk files like the big dictionaries': { "<lower-case word>": [[word, pos, short, senses, gender?], …] }
// gender ("m", "f", "n", "m|f") keeps nouns apart that are spelled the same: der See (lago), die See (mar).
// Wiktionary content is licensed CC BY-SA 4.0; the generated files carry the same license (see extension/dict/LICENSE.md).
import { cut, ONE_WORD, readEntries, shortOf, writeChunks } from './dict_common.js';

const [input, pair, report] = Deno.args;
const SOURCES = { 'de-es': 'Spanish Wiktionary via Wiktextract (kaikki.org), dump 2026-12-01', 'es-de': 'German Wiktionary via Wiktextract (kaikki.org), dump 2026-12-01' };
if (!SOURCES[pair]) { console.error('usage: build_meanings.js <.jsonl.gz> de-es|es-de [--report]'); Deno.exit(1); }
const POS = {
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition', conj: 'conjunction',
  intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle', phrase: 'phrase', prep_phrase: 'phrase',
  proverb: 'proverb', contraction: 'contraction', postp: 'postposition', unknown: 'phrase',
};
const SENSE_MAX = 3, SENSE_CHARS = 110;
// Grammar lines that the extraction does not mark: "Forma del plural de …", "3. Person Singular Indikativ … des Verbs ser".
const GRAMMAR = /^(forma |plural de |(primera|segunda|tercera) persona|participio |gerundio |femenino de |grafía |variante de )|\b(des Verbs|des Substantivs|des Adjektivs)\b|^(Plural|Partizip|Gerundium|\d\. Person)\b/i;
// "acordarse + sich besinnen, sich erinnern", "Wasser n", "Casa.": without labels, gender letters and the final stop.
const tidy = s => String(s || '').replace(/^\S+ \+ /, '').replace(/(^|[,;] )(?:der|die|das) (?=\p{Lu}[\p{L}-]*(?:$|[,;]))/gu, '$1').replace(/\s+(?:n|m|f|mf|Pl\.?)(?=$|[,;])/g, '').replace(/[₀-₉]+/g, '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
const GENDER = [['masculine', 'm'], ['feminine', 'f'], ['neuter', 'n']];
const genderOf = e => GENDER.filter(([t]) => (e.tags || []).includes(t)).map(x => x[1]).join('|');
const lowerFirst = s => pair === 'de-es' && /^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s;      // "Caminar": Spanish editions start definitions with a capital

const entries = new Map();
let read = 0;
for await (const e of readEntries(input)) {
  read++;
  const pos = POS[e.pos];
  if (!pos || !e.word || (!ONE_WORD.test(e.word) && pos !== 'phrase')) continue;
  const defs = [];
  for (const s of e.senses || []) {
    const t = tidy((s.glosses || []).slice(-1)[0]);
    if (!t || s.form_of || s.alt_of || (s.tags || []).some(x => /form-of|alt-of|obsolete|archaic/.test(x)) || GRAMMAR.test(t)) continue;
    const d = e.pos === 'name' ? t : lowerFirst(t);
    if (!defs.includes(d)) defs.push(d);
  }
  let short = shortOf(defs.map(d => d.replace(/^\p{L}+:\s+/u, '')));
  if (!short) continue;
  if (e.pos !== 'name') short = lowerFirst(short);               // "(gastronomía) Cebollino": the capital came after the note
  const k = e.word.toLowerCase(), list = entries.get(k) || entries.set(k, []).get(k);
  const gender = pos === 'noun' ? genderOf(e) : '', alike = list.filter(u => u[0] === e.word && u[1] === pos);
  const twin = alike.find(u => u[4] && gender && u[4] !== gender && u[2] === short);          // el / la dentista: one meaning, both genders
  if (twin) twin[4] = [...new Set((twin[4] + '|' + gender).split('|'))].join('|');
  else if (!alike.some(u => !gender || !u[4] || u[4].split('|').includes(gender))) list.push([e.word, pos, short, defs.slice(0, SENSE_MAX).map(d => cut(d, SENSE_CHARS)), ...(gender ? [gender] : [])]);
}
const out = new URL(`../extension/dict/${pair}/`, import.meta.url).pathname.replace(/^\/(?=[A-Z]:)/i, '');
const counts = writeChunks(decodeURIComponent(out), entries, { version: 1, lang: pair.split('-')[0], meanings: pair.split('-')[1], source: SOURCES[pair], counts: { entries: [...entries.values()].flat().length } });
console.log(JSON.stringify({ pair, read, ...counts }));

if (report === '--report') {
  const levels = JSON.parse(Deno.readTextFileSync(new URL(`../extension/dict/levels_${pair.split('-')[0]}.json`, import.meta.url)));
  const top = Object.entries(levels.bases).sort((a, b) => a[1].rank - b[1].rank).slice(0, 5000).map(x => x[0]);
  const has = w => entries.has(w.toLowerCase()), share = list => `${list.filter(has).length} of ${list.length} (${Math.round(100 * list.filter(has).length / list.length)}%)`;
  for (const n of [500, 1000, 2000, 5000]) console.log(`top ${n}:`, share(top.slice(0, n)));
  console.log('missing among the top 500:', top.slice(0, 500).filter(w => !has(w)).slice(0, 60).join(' '));
  const pick = [...entries.values()].flat().filter(u => u[1] !== 'name').sort(() => Math.random() - 0.5).slice(0, 20);
  console.log('20 random meanings:\n' + pick.map(u => `  ${u[0]} (${u[1]}): ${u[2]}`).join('\n'));
}
