// Builds the prepositions verbs need (extension/dict/preps_de.json, preps_es.json, since v0.50.0): warten auf + accusative, soñar con.
//
// Input: the same Wiktionary extracts as build_dict_de.js and build_dict_es.js (German and Spanish entries of the ENGLISH Wiktionary,
//   kaikki.org). Its editors write the preposition behind a meaning, "to wait (for) [with auf (+ accusative)]",
//   or in brackets: "(+ de)", "(reflexive, with de)". Common verbs without one are added by hand: `preps` in extension/dict/fixes_<lang>.json.
// Run (deno), after the dictionaries:
//   deno run --allow-read --allow-write tools/build_preps.js de <German .jsonl.gz> extension/dict/preps_de.json
//   deno run --allow-read --allow-write tools/build_preps.js es <Spanish .jsonl.gz> extension/dict/preps_es.json
// It also writes dashboard/data/preps_<lang>.json for My Words: { words: { "warten": [["auf", "a"]] } }, only what a verb always needs, with
// the corrections by hand already in it. Run it again after changing `preps` in fixes_<lang>.json (with - for the .jsonl.gz: only that file).
//
// Output: { version, source, verbs: { "warten": [[preposition, "a" | "d" | 0, short meaning, first]] } }
//   the key is the verb as the hover box names it: "warten", "sich freuen", "acordarse"
//   a / d = accusative / dative; German only. A two-way preposition without a case in Wiktionary is left out.
//   first = 1: it belongs to the first meaning Wiktionary lists for the verb
// Wiktionary content is licensed CC BY-SA 4.0; the generated files carry the same license (see extension/dict/LICENSE.md).
import '../extension/core/gloss.js';
import '../extension/core/preps.js';
import { readEntries, shortOf } from './dict_common.js';

const [lang, input, output] = Deno.args;
if (!output || !/^(de|es)$/.test(lang)) { console.error('usage: build_preps.js de|es <kaikki .jsonl.gz> <out .json>'); Deno.exit(1); }
const ONE = { de: { für: 'a', durch: 'a', gegen: 'a', ohne: 'a', um: 'a', aus: 'd', bei: 'd', mit: 'd', nach: 'd', von: 'd', zu: 'd' }, es: { a: 0, con: 0, contra: 0, de: 0, en: 0, por: 0, sobre: 0 } }[lang];
const TWO = lang === 'de' ? new Set(['an', 'auf', 'hinter', 'in', 'neben', 'über', 'unter', 'vor', 'zwischen']) : new Set();
const OLD = new Set(['obsolete', 'archaic', 'dated', 'historical', 'rare', 'regional', 'dialectal', 'form-of', 'alt-of', 'misspelling', 'Austria', 'Switzerland', 'Latin-America', 'vulgar', 'nonstandard', 'proscribed']);
const CASE = { accusative: 'a', dative: 'd' };

// "[with accusative ‘someone’ and auf (+ accusative) ‘about something’]" -> [["auf", "a"]]. A second way after "or" counts too.
function read(text) {
  const out = [], plain = text.replace(/‘[^’]*’/g, '');
  for (const m of plain.matchAll(/(?:^\[with|\band|\bor|,|\/)\s+(\p{L}+)(?:\s+\(\+ ([^)]*)\)|\s+(accusative|dative)\b)?/gu)) {
    const [, prep, inside, bare] = m, want = CASE[bare] || CASE[(inside || '').split(' ')[0]] || null;
    if (lang === 'de' && /infinitive|clause/.test(inside || '')) continue;               // "zu (+ infinitive)": no preposition
    if (Object.hasOwn(ONE, prep)) { if (!want || !ONE[prep] || want === ONE[prep]) out.push([prep, ONE[prep]]); }
    else if (TWO.has(prep) && (want || prep === 'über')) out.push([prep, want || 'a']);          // needed by a verb, über always has the accusative
  }
  return out;
}

// "(+ de)", "(intransitive, with von, of a text)", "(often with auf (“to”) + accusative)". The preposition has to end its part of the brackets.
function readLoose(text) {
  const out = [];
  for (const m of text.matchAll(/\(((?:[^()]|\([^()]*\))*)\)/g)) for (const part of m[1].replace(/\([^()]*\)/g, ' ').replace(/["“”]/g, '').split(/[,;]/)) {
    const x = part.trim().match(/^(?:(?:intransitive|transitive|reflexive|often|also|used|usually|pronominal|mostly|chiefly)\s+)*(?:with|followed by(?: preposition| the preposition)?|\+)\s+(\p{L}+)(?:\s+or\s+\+?\s*(\p{L}+))?(?:\s*\+?\s*(accusative|dative))?$/u);
    if (x) for (const prep of [x[1], x[2]].filter(Boolean)) {
      if (Object.hasOwn(ONE, prep)) out.push([prep, ONE[prep]]); else if (TWO.has(prep) && (x[3] || prep === 'über')) out.push([prep, x[3] ? CASE[x[3]] : 'a']);
    }
  }
  return out;
}

const verbs = new Map(), seen = new Set();
let meanings = 0;
if (input !== '-') for await (const e of readEntries(input)) {
  if (e.pos !== 'verb' || !/^\p{Ll}[\p{Ll}-]*$/u.test(e.word || '')) continue;
  for (const s of e.senses || []) {
    const tags = s.tags || [], text = (s.glosses || []).slice(-1)[0];
    if (!text || tags.includes('form-of') || tags.includes('alt-of')) continue;
    const self = lang === 'es' ? /[aeií]rse$/.test(e.word) || tags.includes('reflexive') || tags.includes('pronominal') : tags.includes('reflexive');
    const key = lang === 'es' ? (self && !/se$/.test(e.word) ? e.word + 'se' : e.word) : (self ? 'sich ' : '') + e.word;
    const first = !seen.has(key);
    seen.add(key);
    if (tags.some(t => OLD.has(t))) continue;
    const exact = (s.info_templates || []).filter(t => t.name === '+obj').flatMap(t => read(t.expansion || ''));
    for (const [prep, c] of exact.length ? exact : readLoose((s.raw_glosses || s.glosses).slice(-1)[0])) {
      const list = verbs.get(key) || verbs.set(key, []).get(key), short = shortOf([text]), same = list.find(x => x[0] === prep && x[1] === c);
      meanings++;
      if (same) { if (first) same[3] = 1; } else list.push([prep, c, short, first ? 1 : 0]);
    }
  }
}
const bare = f => JSON.parse(Deno.readTextFileSync(f).replace(/^\uFEFF/, ''));
const sorted = input === '-' ? bare(output).verbs : Object.fromEntries([...verbs].sort(([a], [b]) => a < b ? -1 : 1));
const mine = Object.fromEntries(Object.entries(bare(`extension/dict/fixes_${lang}.json`).preps || {}).map(([v, l]) => [v, l.map(([p, c, m, first = 1]) => [p, c, m, first])]));
const always = Object.entries(Object.assign({}, sorted, mine)).map(([v, l]) => [v, globalThis.LombPreps.needs(l)]).filter(x => x[1].length).sort(([a], [b]) => a < b ? -1 : 1);
Deno.writeTextFileSync(`dashboard/data/preps_${lang}.json`, JSON.stringify({ version: 1, source: 'English Wiktionary via Wiktextract (kaikki.org), CC BY-SA 4.0; corrections by hand', words: Object.fromEntries(always) }) + '\n');
if (input === '-') Deno.exit();
Deno.writeTextFileSync(output, JSON.stringify({ version: 1, source: 'English Wiktionary via Wiktextract (kaikki.org), CC BY-SA 4.0', verbs: sorted }) + '\n');
console.log(`${lang}: ${verbs.size} verbs, ${[...verbs.values()].flat().length} pairs from ${meanings} meanings, ${Math.round(Deno.statSync(output).size / 1024)} KB`);
