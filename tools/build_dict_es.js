// Builds Lomb's offline Spanish–English dictionary (extension/dict/es/) from Wiktionary data.
//
// Input: the Spanish entries of the ENGLISH Wiktionary, as extracted by Wiktextract and published on kaikki.org:
//   https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl.gz   (~100 MB, not kept in the repo)
//   and the wordfreq list (https://github.com/rspeer/wordfreq, wordfreq/data/large_es.msgpack.gz).
// Run (deno):
//   deno run --allow-read --allow-write tools/build_dict_es.js <.jsonl.gz> <large_es.msgpack.gz> extension/dict/es dashboard/data/genders_es.json
//
// The files look like the German ones (see build_dict_de.js). What is different:
//   meaning of its own:  [word, pos, short, senses]   verbs with reflexive senses also get an entry of their own: "acordarse"
//   diminutive etc. with a meaning: [word, pos, short, senses, base, "diminutive" | "augmentative" | "superlative"]
//   form of a verb:      [word, "verb", 0, 0, base, tense, persons]     "fui": ["fui", "verb", 0, 0, "ir", "preterite", "1s"]
//   form of an adjective: tag "feminine", "feminine plural" or "plural"
//   nouns: [6] gender "m" | "f" | "m|f" (both, same meaning: estudiante); [7] "p" = plural-only (gafas)
// Forms are kept only when they are among the 100,000 most frequent wordfreq words: every Spanish verb has about 60 forms and
// hundreds more with pronouns (dámelo). The rest goes through the rules in core/lemma_es.js; so do all forms with attached
// pronouns, which are never stored.
//
// Wiktionary content is licensed CC BY-SA 4.0; the generated files carry the same license (see extension/dict/LICENSE.md).
import { cut, ONE_WORD, readEntries, shortOf, writeChunks } from './dict_common.js';
import { lower, readWordfreq } from './wordfreq.js';

const [input, freqFile, outDir, gendersFile] = Deno.args;
if (!gendersFile) { console.error('usage: build_dict_es.js <kaikki Spanish .jsonl.gz> <large_es.msgpack.gz> <out dir> <genders_es.json>'); Deno.exit(1); }
const TOP_WORDS = 100000, SENSE_MAX = 3, SENSE_CHARS = 110;
const SOURCE = 'English Wiktionary via Wiktextract (kaikki.org), dump 2026-10-01';
const POS = {
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition',
  conj: 'conjunction', intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle',
  phrase: 'phrase', prep_phrase: 'phrase', proverb: 'proverb', contraction: 'contraction',
};
const freq = await readWordfreq(freqFile);
const inTop = w => { const f = freq.get(lower(w)); return !!f && f.n <= TOP_WORDS; };

// ---------- gender ----------
// "m" | "f" | "m|f", and whether the noun is plural-only. es-noun says "m", "f", "mfbysense", "m,f<q:rare>", "f-p" …
function genderOf(e) {
  const h = (e.head_templates || [])[0] || {}, a = h.args || {};
  const spec = String(h.name === 'es-noun' ? a['1'] || '' : [a.g, a.g2].filter(Boolean).join(',')).replace(/<[^<>]*(?:<<[^<>]*>>[^<>]*)*>+/g, '*');
  const parts = spec.split(',').map(x => x.trim()).filter(Boolean);
  const main = parts.filter(x => !x.includes('*'));                       // "m,f<q:uncommon>": m
  const found = new Set();
  for (const p of main.length ? main : parts) {
    if (/^(mf|gneut)/.test(p)) { found.add('m'); found.add('f'); } else if (/^[mf]/.test(p)) found.add(p[0]);
  }
  if (!found.size) for (const t of (e.senses || []).flatMap(s => s.tags || [])) if (t === 'masculine' || t === 'feminine') found.add(t[0]);
  const plural = /-p\b/.test(spec) || (e.senses || []).some(s => (s.tags || []).includes('plural-only'));
  return { g: ['m', 'f'].filter(x => found.has(x)).join('|') || 0, plural };
}

// ---------- verb forms ----------
const BOTH = 'present or preterite';
const TENSES = ['gerund', 'past participle', BOTH, 'present', 'preterite', 'imperfect', 'future', 'conditional', 'subjunctive',
  'imperfect subjunctive', 'future subjunctive', 'imperative'];          // the first one that fits is shown: habla = present, not imperative
function tenseOf(tags) {
  const t = new Set(tags || []);
  if (t.has('gerund')) return 'gerund';
  if (t.has('participle')) return 'past participle';
  if (t.has('subjunctive')) return t.has('imperfect') ? 'imperfect subjunctive' : t.has('future') ? 'future subjunctive' : 'subjunctive';
  if (t.has('present') && t.has('preterite')) return BOTH;                 // "first-person plural present/preterite": hablamos
  return ['imperative', 'preterite', 'imperfect', 'future', 'conditional', 'present'].find(x => t.has(x)) || 0;
}
function personsOf(tags) {
  const t = new Set(tags || []), n = t.has('plural') ? 'p' : 's';
  return [['first-person', 1], ['second-person', 2], ['third-person', 3]].filter(([x]) => t.has(x)).map(([, p]) => p + n);
}

// ---------- read ----------
const entries = new Map();                 // key -> uses (own meanings), forms are added at the end
const links = new Map();                   // form -> Map("pos|base" -> { word, pos, base, readings: [tags], gender })
const listOf = k => entries.get(k) || entries.set(k, []).get(k);
const casual = new Set();                  // noun entries that are only slang or regional: el mano (buddy) beside la mano (hand)
const CASUAL = /slang|colloquial|informal|familiar|vulgar|Mexico|Argentina|Chile|Colombia|Venezuela|Peru|Caribbean|Central-America|Latin-America|Spain|Cuba|regional/;
function addOwn(word, pos, texts, fulls, extra = [], isCasual) {
  const short = shortOf(texts);
  if (!short) return;
  const senses = [...new Set(fulls)].slice(0, SENSE_MAX).map(s => cut(s, SENSE_CHARS));
  const list = listOf(word.toLowerCase()), same = list.find(u => u[0] === word && u[1] === pos && (pos !== 'noun' || u[6] === extra[2]));
  // A second entry for the same word (papa = pope; papa = dad): its first meaning goes behind "More".
  if (same) { if (!same[3].includes(senses[0])) same[3] = [...same[3].slice(0, SENSE_MAX - 1), senses[0]]; return; }
  const use = [word, pos, short, senses, ...extra];
  if (isCasual) casual.add(use);
  list.push(use);
}
function addForm(word, pos, base, tags, gender, extra) {
  if (!ONE_WORD.test(word) || !ONE_WORD.test(base) || word === base) return;
  const k = word.toLowerCase();
  if (!inTop(k)) return;
  const m = links.get(k) || links.set(k, new Map()).get(k), id = `${word}|${pos}|${base}|${gender || ''}`;
  const x = m.get(id) || m.set(id, { word, pos, base, gender, readings: [], extra }).get(id);
  x.readings.push(tags || []);
}
const OLD = s => (s.tags || []).some(t => t === 'archaic' || t === 'obsolete');
const WORD_BUILDING = [['diminutive', /diminutive/], ['augmentative', /augmentative/], ['superlative', /superlative/]];
let lines = 0;
for await (const e of readEntries(input)) {
  lines++;
  const pos = POS[e.pos];
  if (!pos || !e.word || !ONE_WORD.test(e.word)) continue;
  let senses = (e.senses || []).filter(s => s.glosses && s.glosses.length && !(s.tags || []).includes('misspelling'));
  if (senses.some(s => !OLD(s))) senses = senses.filter(s => !OLD(s));
  const noun = pos === 'noun' ? genderOf(e) : null, nounExtra = noun ? [0, 0, noun.g, noun.plural ? 'p' : 0] : [];
  const own = [], reflexive = [];
  for (const s of senses) {
    const last = s.glosses[s.glosses.length - 1], full = (s.raw_glosses || s.glosses).slice(-1)[0], tags = s.tags || [];
    const target = (s.form_of || s.alt_of || [])[0];
    if (!target && !tags.some(t => t === 'form-of' || t === 'alt-of')) {
      if (last && last.trim()) (pos === 'verb' && tags.some(t => t === 'reflexive' || t === 'pronominal') ? reflexive : own).push({ text: last, full });
      continue;
    }
    if (!target || !target.word) continue;
    const line = s.glosses.join(' ');
    if (/combined with/.test(line)) continue;                             // dámelo, acordarse: by rule
    // "diminutive of café; small coffee", "superlative degree of rápido: very fast": a meaning, and what it is made from.
    const built = WORD_BUILDING.find(([, re]) => re.test(line.split(/\bof\b/)[0]));
    const meaning = built && (line.match(/\bof\s+[^:;]+?[:;]\s*(.+)$/) || [])[1];
    if (built && ONE_WORD.test(target.word)) {
      if (meaning) addOwn(e.word, pos, [meaning], [meaning], [target.word, built[0], ...(noun ? [noun.g, 0] : [])]);
      else addForm(e.word, pos, target.word, [built[0]], noun && noun.g);
      continue;
    }
    addForm(e.word, pos, target.word, s.alt_of ? OLD(s) ? ['variant', 'old'] : ['variant'] : tags, noun && noun.g);      // sólo: variant of solo
  }
  // "quejarse" style entries already end in -se; "acordar" (to agree; reflexive: to remember) gives two entries.
  const t = list => list.map(s => s.text), full = list => list.map(s => s.full);
  if (reflexive.length && !/se$/.test(e.word)) {
    addOwn(e.word + 'se', 'verb', t(reflexive), full(reflexive));
    if (own.length) addOwn(e.word, pos, t(own), full(own)); else addOwn(e.word, pos, t(reflexive), full(reflexive));
  } else if (own.length + reflexive.length) addOwn(e.word, pos, t(own.concat(reflexive)), full(own.concat(reflexive)), nounExtra, noun && senses.every(s => (s.tags || []).some(x => CASUAL.test(x))));
  // Plurals and feminine forms from the headword line and the tables (verb forms have pages of their own).
  if (own.length && (pos === 'noun' || pos === 'adjective')) for (const x of e.forms || []) {
    const tags = x.tags || [];
    if (!x.form || !tags.some(y => y === 'plural' || y === 'feminine') || tags.some(y => /table|template|alternative|diminutive|augmentative|canonical|error/.test(y))) continue;
    if (pos === 'noun' && (!tags.includes('plural') || tags.includes('masculine') || tags.includes('feminine'))) continue;   // niña also lists "niños"
    addForm(x.form, pos, e.word, tags, noun && noun.g);
  }
}

// ---------- forms ----------
const ownUses = (w, pos) => (entries.get(w.toLowerCase()) || []).filter(u => u[2] && (!pos || u[1] === pos));
// A form whose base is only a form itself: "hablada" -> hablado -> hablar (past participle).
function endBase(base, pos, depth = 0) {
  if (ownUses(base, pos).length) return { base };
  for (const x of (links.get(base.toLowerCase()) || new Map()).values()) {
    if (x.pos !== pos || depth > 2) continue;
    const r = endBase(x.base, pos, depth + 1);
    if (r) return { base: r.base, via: x };
  }
  return ownUses(base).length ? { base } : null;
}
const counts = { entries: 0, forms: 0, dropped: 0, verbForms: 0, nouns: 0, nounsWithGender: 0, bothGenders: 0, byMeaning: 0, pluralOnly: 0 };
for (const [k, m] of links) {
  const list = [], current = x => !x.readings.every(r => r.includes('old'));
  for (const x of m.values()) {
    if (!current(x) && (ownUses(k).length || [...m.values()].some(current))) continue;      // fe = faith, not an old spelling of "hice"
    const end = endBase(x.base, x.pos);
    if (!end || end.base.toLowerCase() === k) { counts.dropped++; continue; }
    const usable = x.readings.filter(t => !t.includes('with-voseo') && !t.includes('archaic') && !t.includes('obsolete'));
    const readings = usable.length ? usable : x.readings;
    if (x.pos === 'verb') {
      if (end.via) { list.push([x.word, 'verb', 0, 0, end.base, 'past participle']); continue; }
      const by = new Map();
      for (const r of readings) { const tense = tenseOf(r); if (tense) by.set(tense, [...(by.get(tense) || []), ...personsOf(r)]); }
      const tense = TENSES.find(y => by.has(y)), persons = [...new Set(by.get(tense) || [])].sort().join('');
      list.push([x.word, 'verb', 0, 0, end.base, tense || (readings.some(r => r.includes('variant')) ? 'variant' : 0), ...(persons ? [persons] : [])]);
      counts.verbForms++;
    } else {
      const all = new Set(readings.flat()), each = t => readings.every(r => r.includes(t)), built = WORD_BUILDING.find(([t]) => all.has(t));
      const plural = all.has('plural'), feminine = each('feminine') && !each('masculine');
      if (x.pos === 'noun') list.push([x.word, 'noun', 0, 0, end.base, built ? built[0] : all.has('variant') ? 'variant' : plural ? 'plural' : feminine ? 'feminine' : 0, x.gender || 0]);
      else list.push([x.word, x.pos, 0, 0, end.base, built ? built[0] : all.has('variant') ? 'variant' : feminine ? (plural ? 'feminine plural' : 'feminine') : plural ? 'plural' : 0]);
    }
  }
  if (!list.length) continue;
  const at = listOf(k);
  for (const u of list) {
    if (u[1] === 'noun' && !u[6]) { const b = ownUses(u[4], 'noun')[0]; u[6] = (b && b[6]) || 0; }
    const same = at.find(v => v[0] === u[0] && v[1] === u[1] && v[4] === u[4] && !v[2] && (u[1] !== 'noun' || v[6] === u[6]));
    if (same) { if (!same[5]) same[5] = u[5]; continue; }
    if (at.some(v => v[0] === u[0] && v[1] === u[1] && v[2] && v[4] === u[4])) continue;      // "mesita" has a meaning of its own
    at.push(u); counts.forms++;
  }
}
// Own meanings first, then forms; names last.
const RANK = { name: 1 };
for (const [k, list] of entries) {
  if (!list.length) { entries.delete(k); continue; }
  list.sort((a, b) => (a[2] ? 0 : 1) - (b[2] ? 0 : 1) || (RANK[a[1]] || 0) - (RANK[b[1]] || 0));
  // The same definition under both genders: one noun ("el/la mar"). Only the same short line (el capital = money,
  // la capital = city): the short lines say which is which.
  for (const u of list) if (u[1] === 'noun' && u[2] && /^[mf]$/.test(u[6] || '')) {
    const twin = list.find(v => v !== u && v[1] === 'noun' && v[0] === u[0] && v[2] === u[2] && /^[mf]$/.test(v[6] || '') && v[6] !== u[6]);
    if (!twin) continue;
    if (twin[3][0] === u[3][0]) { u[6] = 'm|f'; twin[2] = null; } else for (const x of [u, twin]) x[2] = cut(x[3][0], 48);
  }
  const keep = list.filter(u => u[2] !== null);
  for (const u of keep) {
    if (u[2]) counts.entries++;
    if (u[1] === 'noun' && u[2]) { counts.nouns++; if (u[6]) counts.nounsWithGender++; if (u[6] === 'm|f') counts.bothGenders++; if (u[7]) counts.pluralOnly++; }
    while (u.length > 4 && !u[u.length - 1]) u.pop();
  }
  if (new Set(keep.filter(u => u[1] === 'noun' && u[2]).map(u => u[6])).size > 1) counts.byMeaning++;
  entries.set(k, keep);
}
const out = writeChunks(outDir, entries, { version: 3, lang: 'es', source: SOURCE, counts });
console.log(JSON.stringify({ lines, ...out }));

// ---------- genders for the dashboard ("All words" tab), which has no dictionary ----------
// { "<form>": code }: "m", "f", "mf" (el/la estudiante, or el capital / la capital); "p" after it = plural-only ("fp": gafas);
// then "+<base>" for a plural ("f+canción"); then "?" when the word is first of all another kind of word ("como?", "bonito?").
const CLOSED = new Set(['verb', 'pronoun', 'preposition', 'conjunction', 'determiner', 'article', 'adverb', 'contraction', 'numeral']);
const words = {};
for (const k of [...entries.keys()].sort()) {
  const list = entries.get(k), nouns = list.filter(u => u[1] === 'noun' && u[6]);
  if (!nouns.length || !inTop(k)) continue;
  const first = nouns[0], alike = nouns.filter(u => !!u[2] === !!first[2] && u[4] === first[4] && (u === first || casual.has(first) || !casual.has(u)));
  let code = ['m', 'f'].filter(g => alike.some(u => u[6].split('|').includes(g))).join('');
  if (first[7] === 'p') code += 'p';
  if (!first[2] && first[5] === 'plural') code += '+' + first[4];
  const others = list.filter(u => u[1] !== 'noun' && u[1] !== 'name');
  if (others.some(u => u[2] && CLOSED.has(u[1])) || (list[0][1] !== 'noun' && list[0][1] !== 'name') || (!first[2] && others.length)) code += '?';
  words[k] = code;
}
const text = JSON.stringify({ version: 1, lang: 'es', source: SOURCE, license: 'CC BY-SA 4.0', words });
Deno.writeTextFileSync(gendersFile, text);
console.log('genders file:', Object.keys(words).length, 'forms,', new TextEncoder().encode(text).length, 'bytes');
