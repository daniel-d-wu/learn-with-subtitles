// Builds Lomb's offline German–English dictionary (extension/dict/de/) from Wiktionary data.
//
// Input: the German entries of the ENGLISH Wiktionary, as extracted by Wiktextract and published on kaikki.org:
//   https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz   (~100 MB, not kept in the repo)
// Run (deno):
//   deno run --allow-read --allow-write tools/build_dict_de.js <path to .jsonl.gz> extension/dict/de
//
// Output (all JSON):
//   index.json     { version, source, built, chunks: [first key of each chunk], counts }
//   NNN.json       { "<lowercase word>": [use, ...], ... }  one chunk of the alphabetically sorted keys
// A use is an array (short keys keep the files small):
//   meaning of its own:  [word, pos, short, senses]          senses = up to 3 fuller definitions (for "More")
//   form of a base word: [word, pos, 0, 0, base, tag]        tag = "past participle", "plural", … or 0
// A form's meaning is read from its base word's entry at lookup time (see core/dict.js).
//
// Wiktionary content is licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/);
// the generated files carry the same licence (see extension/dict/LICENSE.md).

import '../extension/core/gloss.js';
const { isSense } = globalThis.LombGloss;

const [input, outDir] = Deno.args;
if (!input || !outDir) { console.error('usage: build_dict_de.js <kaikki German .jsonl.gz> <out dir>'); Deno.exit(1); }

const CHUNK_BYTES = 48 * 1024;            // target size of one chunk file
const SENSE_MAX = 3, SENSE_CHARS = 110;
const POS = {                              // kaikki part-of-speech codes we keep, and their display names
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition',
  conj: 'conjunction', intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle',
  phrase: 'phrase', prep_phrase: 'phrase', proverb: 'proverb', contraction: 'contraction', postp: 'postposition',
};
const ONE_WORD = /^[\p{L}\p{M}][\p{L}\p{M}'’-]*$/u;
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';

// Tag shown for a form of a base word. Only the ones a learner needs; case, gender, person are left out.
function tagOf(tags, pos) {
  const t = new Set(tags || []);
  if (t.has('participle') && (t.has('past') || t.has('perfect'))) return 'past participle';
  if (t.has('zu') || t.has('zu-infinitive')) return 'zu-infinitive';
  if (t.has('participle') && t.has('present')) return 'present participle';
  if (t.has('superlative')) return 'superlative';
  if (t.has('comparative')) return 'comparative';
  if ((t.has('past') || t.has('preterite')) && !t.has('subjunctive-ii')) return 'past';
  // No imperative / subjunctive / case / person tags: grammar detail, and often wrong for spoken forms
  // ("ich versuch" is listed only as the imperative of versuchen).
  if (pos === 'noun' && t.has('plural')) return 'plural';
  return 0;
}
// Same from a form-of definition line ("past participle of mitnehmen", "inflection of lang: …").
function tagOfLine(gloss, tags, pos) {
  const head = String(gloss || '').toLowerCase().split(/\bof\b/)[0];
  const t = [...(tags || [])];
  if (/past participle/.test(head)) t.push('participle', 'past');
  if (/zu-infinitive/.test(head)) t.push('zu');
  if (/comparative/.test(head)) t.push('comparative');
  if (/superlative/.test(head)) t.push('superlative');
  if (/preterite|past tense/.test(head)) t.push('past');
  if (/plural/.test(head) && !/\b(strong|weak|mixed)\b|person/.test(head)) t.push('plural');
  return tagOf(t, pos);
}
// Short meaning line: the first phrase of the first two different senses ("Person" -> "person; individual").
// Like LombGloss.shortGloss, but without its grammar-word filter: that filter is for live Wiktionary's tag
// lines; here Wiktextract has already separated grammar lines, and "person", "future", "first" are meanings.
const USAGE_NOTE = /^\s*(forms|used|indicates|expresses|denotes|introduces|marks)\b/i;
function phraseOf(t) {
  let x = String(t || '').replace(/^\s*as an? [^:]{1,40}:\s*/i, '');
  for (let i = 0; i < 3; i++) x = x.replace(/\[[^\[\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ');
  for (let p of x.split(/[;,]/)) {
    p = p.replace(/\s+/g, ' ').trim().replace(/^to\s+(?=\S)/i, '').replace(/^[\s.:–-]+|[\s.:–-]+$/g, '');
    if (p) return p;
  }
  return '';
}
function shortOf(texts) {
  const meanings = texts.filter(t => !USAGE_NOTE.test(t));
  const parts = [];
  for (const t of meanings.length ? meanings : texts) {
    const p = phraseOf(t);
    if (p && !parts.some(x => x.toLowerCase() === p.toLowerCase())) parts.push(p);
    if (parts.length === 2) break;
  }
  return cut(parts.join('; '), 48);
}

// Table entries that are not words: template names, table notes, auxiliaries ("haben"/"sein").
const SKIP_FORM_TAGS = new Set(['table-tags', 'inflection-template', 'class', 'auxiliary', 'romanization', 'multiword-construction']);

const entries = new Map();                 // key -> uses
const add = (word, use) => {
  const k = word.toLowerCase();
  let list = entries.get(k);
  if (!list) entries.set(k, list = []);
  const same = list.find(u => u[0] === use[0] && u[1] === use[1] && (u[4] || 0) === (use[4] || 0));
  if (same) {                              // e.g. a form listed in several table cells ("halte": ich halte, halte!)
    if (use[2] && !same[2]) Object.assign(same, use);
    else if (!use[2] && !same[2] && same[5] !== use[5]) {
      // Different tags in different cells ("gehalten": past participle; "hielte": past and subjunctive):
      // a plain form (no tag) wins, since it is the more common reading; otherwise keep the first.
      same[5] = !same[5] || !use[5] ? 0 : same[5];
    }
    return;
  }
  list.push(use);
};

let lines = 0, kept = 0, tableForms = 0;
const f = await Deno.open(input);
const stream = f.readable.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream());
let buf = '';
for await (const chunk of stream) {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!line) continue;
    lines++;
    const e = JSON.parse(line);
    const pos = POS[e.pos];
    if (!pos || !e.word || !ONE_WORD.test(e.word)) continue;
    let senses = (e.senses || []).filter(s => s.glosses && s.glosses.length);
    // Archaic / obsolete senses only when there is nothing else ("Hause" is not shown as archaic "Hausen").
    const OLD = s => (s.tags || []).some(t => t === 'archaic' || t === 'obsolete');
    if (senses.some(s => !OLD(s))) senses = senses.filter(s => !OLD(s));
    // Meanings of its own: not "form of" / "alternative form of" lines, except that such a line may carry a
    // meaning after a colon or semicolon ("agent noun of lehren: one who teaches, teacher" -> Lehrer = teacher;
    // "agent noun of fahren; driver"). Grammar after the colon ("inflection of lang: strong … singular") is no meaning.
    const own = [];
    for (const s of senses) {
      const last = s.glosses[s.glosses.length - 1];
      if (!(s.tags || []).some(t => t === 'form-of' || t === 'alt-of')) {
        // Wiktextract already marks grammar lines (form-of); every other gloss is a meaning, even one that
        // is a grammar word in English ("erste" = first, "Fall" = case, "Zukunft" = future).
        if (last && last.trim()) own.push({ text: last, full: (s.raw_glosses || s.glosses).slice(-1)[0] });
        continue;
      }
      // Only for word-building lines (agent noun, diminutive, …), not inflections ("inflection of mitkommen:
      // third-person singular dependent present" is grammar, not a meaning).
      const all = s.glosses.join(' ');
      const head = all.split(/\bof\b/)[0];
      const INFLECTION = /inflection|singular|plural|person|participle|tense|present|past|preterite|imperative|subjunctive|comparative|superlative|genitive|dative|accusative|nominative|infinitive|form|spelling/i;
      const m = !INFLECTION.test(head) && all.match(/\bof\s+[^:;]+?[:;]\s*(.+)$/);
      if (m && isSense(m[1])) own.push({ text: m[1], full: m[1] });
    }
    if (own.length) {
      const texts = own.map(s => s.text);
      const full = [...new Set(own.map(s => s.full))].slice(0, SENSE_MAX).map(s => cut(s, SENSE_CHARS));
      const short = shortOf(texts);
      if (short) { add(e.word, [e.word, pos, short, full]); kept++; }
    } else {
      // Only a form of another word ("Hause" = dative singular of Haus): point to it.
      for (const s of senses) {
        const target = (s.form_of || s.alt_of || [])[0];
        if (!target || !target.word || !ONE_WORD.test(target.word) || target.word === e.word) continue;
        add(e.word, [e.word, pos, 0, 0, target.word, tagOfLine(s.glosses[0], s.tags, pos)]);
        kept++;
      }
    }
    // Forms from the base word's conjugation / declension table ("rangehalten", "ranzuhalten").
    if (own.length) for (const x of e.forms || []) {
      const form = x.form;
      if (!form || form === e.word || !ONE_WORD.test(form) || (x.tags || []).some(t => SKIP_FORM_TAGS.has(t))) continue;
      add(form, [form, pos, 0, 0, e.word, tagOf(x.tags, pos)]);
      tableForms++;
    }
  }
}

// Within a key: own meanings first, then forms; nouns before names (Krämer the shopkeeper before Krämer the surname).
const RANK = { name: 1 };
for (const list of entries.values()) list.sort((a, b) => (a[2] ? 0 : 1) - (b[2] ? 0 : 1) || (RANK[a[1]] || 0) - (RANK[b[1]] || 0));

// Drop forms whose base word has no meaning in the dictionary (nothing to show).
let dropped = 0;
for (const [k, list] of entries) {
  const keep = list.filter(u => u[2] || (entries.get(String(u[4]).toLowerCase()) || []).some(b => b[2]));
  dropped += list.length - keep.length;
  if (keep.length) entries.set(k, keep); else entries.delete(k);
}

// Write sorted chunks + index.
const keys = [...entries.keys()].sort();
await Deno.mkdir(outDir, { recursive: true });
for (const old of Deno.readDirSync(outDir)) if (/^\d+\.json$|^index\.json$/.test(old.name)) Deno.removeSync(`${outDir}/${old.name}`);
const chunks = [];
let cur = {}, size = 0, total = 0;
const flush = () => {
  if (!size) return;
  const name = String(chunks.length).padStart(3, '0') + '.json';
  const text = JSON.stringify(cur);
  Deno.writeTextFileSync(`${outDir}/${name}`, text);
  total += text.length;
  chunks.push(Object.keys(cur)[0]);
  cur = {}; size = 0;
};
for (const k of keys) {
  const v = entries.get(k);
  cur[k] = v;
  size += k.length + JSON.stringify(v).length + 4;
  if (size >= CHUNK_BYTES) flush();
}
flush();
const counts = { keys: keys.length, entries: kept, tableForms, droppedForms: dropped, chunks: chunks.length, bytes: total };
Deno.writeTextFileSync(`${outDir}/index.json`, JSON.stringify({
  version: 1, lang: 'de', source: 'English Wiktionary via Wiktextract (kaikki.org), dump 2026-10-01',
  license: 'CC BY-SA 4.0', built: new Date().toISOString().slice(0, 10), chunks, counts,
}));
console.log(JSON.stringify({ lines, ...counts }));
