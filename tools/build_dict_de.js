// Builds Lomb's offline German–English dictionary (extension/dict/de/) from Wiktionary data.
//
// Input: the German entries of the ENGLISH Wiktionary, as extracted by Wiktextract and published on kaikki.org:
//   https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz   (~100 MB, not kept in the repo)
// Run (deno):
//   deno run --allow-read --allow-write tools/build_dict_de.js <path to .jsonl.gz> extension/dict/de dashboard/data/genders_de.json <large_de.msgpack.gz>
// The last two arguments are optional: the small gender list for the dashboard (see the end of this file), and
// the wordfreq list it is limited to (https://github.com/rspeer/wordfreq, wordfreq/data/large_de.msgpack.gz).
//
// Output (all JSON):
//   index.json     { version, source, built, chunks: [first key of each chunk], counts }
//   NNN.json       { "<lowercase word>": [use, ...], ... }  one chunk of the alphabetically sorted keys
// A use is an array (short keys keep the files small):
//   meaning of its own:  [word, pos, short, senses]          senses = up to 3 fuller definitions (for "More")
//   form of a base word: [word, pos, 0, 0, base, tag]        tag = "past participle", "plural", … or 0
//   short for a phrase:  [word, pos, short, senses, phrase, "short form" | "one word"]   "Wiedersehen" (interjection) = short for
//                        "auf Wiedersehen", with the phrase's meaning (Wiktionary only says "alternative form of auf Wiedersehen")
// A verb used with sich has one more field (a meaning of its own then has 0, 0 in fields 4 and 5):
//   [6] [accusative, dative]: its reflexive meanings, whatever their place in Wiktionary's list, each [short, senses] or 0.
//       "ich stelle mich vor" = introduce oneself, "ich stelle mir das vor" = imagine. Read by core/reflexive.js.
// Nouns have two more fields (a meaning of its own then has 0, 0 in fields 4 and 5):
//   [6] gender: "m" | "f" | "n" | "pl" (plural-only) | "m|n" (variants with the same meaning) | 0 (not given).
//       A form carries its base noun's gender. Nouns whose gender depends on the meaning (der See / die See)
//       have one entry per gender.
//   [7] "c" = a case form that takes no nominative article ("Hauses", "Häusern"), "a" = adjectival noun in its
//       strong form ("Angestellter": with the article it is "der Angestellte"). Left out otherwise.
// A form's meaning is read from its base word's entry at lookup time (see core/dict.js).
//
// Wiktionary content is licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/);
// the generated files carry the same licence (see extension/dict/LICENSE.md).

import '../extension/core/gloss.js';
import { fold, readWordfreq } from './wordfreq.js';
const { isSense } = globalThis.LombGloss;

const [input, outDir, gendersFile, freqFile] = Deno.args;
if (!input || !outDir) { console.error('usage: build_dict_de.js <kaikki German .jsonl.gz> <out dir> [genders_de.json [large_de.msgpack.gz]]'); Deno.exit(1); }

const CHUNK_BYTES = 48 * 1024;            // target size of one chunk file
const SENSE_MAX = 3, SENSE_CHARS = 110;
const POS = {                              // kaikki part-of-speech codes we keep, and their display names
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition',
  conj: 'conjunction', intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle',
  phrase: 'phrase', prep_phrase: 'phrase', proverb: 'proverb', contraction: 'contraction', postp: 'postposition',
};
const ONE_WORD = /^[\p{L}\p{M}][\p{L}\p{M}'’-]*$/u;
const DOTTED = /^(?:\p{L}{1,5}\.\s?)+$/u;          // abbreviations: "z. B.", "usw.", "Dr." (kept without inner spaces)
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

// ---- noun gender ----
// Split at `sep` outside brackets: "m[Germany]:n[Austria, Switzerland],s" -> ["m[Germany]:n[Austria, Switzerland]", "s"].
function splitTop(str, sep) {
  const out = ['']; let depth = 0;
  for (const c of str) {
    if ('[<('.includes(c)) depth++;
    if (']>)'.includes(c)) depth--;
    if (c === sep && depth <= 0) out.push(''); else out[out.length - 1] += c;
  }
  return out;
}
// Genders marked like this are left out when the noun has another one ("der Meter", dated: "das Meter").
const MINOR = /rare|uncommon|dated|archaic|obsolete|formerly|nonstandard|proscribed|regional|when meaning/i;
const joinGenders = list => ['m', 'f', 'n'].filter(g => list.includes(g)).join('|');
// { g: "m" | "f" | "n" | "m|n" | "pl" | 0, adj: adjectival noun } from the entry's headword line.
function genderOf(e) {
  const h = (e.head_templates || [])[0] || {}, a = h.args || {};
  if (h.name === 'de-noun') {
    let spec = String(a['1'] || '');
    const adj = /^p?\+/.test(spec);
    if (/^p\+?(?![a-z])|^[mfn]p(?![a-z])/.test(spec)) return { g: 'pl', adj };
    if (/^(langname|toponym)/.test(spec)) return { g: 'n', adj };
    if (adj) { const m = String(h.expansion || '').match(/^\S+\s+([mfn])\b/); return { g: m ? m[1] : 0, adj }; }
    let alts;
    if (spec.startsWith('(')) alts = [...spec.matchAll(/<([^<>]*)>/g)].map(m => m[1]);   // "((<m,s,en>,<m.weak>))"
    else { if (spec.startsWith('<')) spec = spec.slice(1); alts = splitTop(splitTop(spec, ',')[0], ':'); }
    let found = alts.map(x => ({ g: (x.match(/^\s*([mfn])(?![a-z])/) || [])[1], minor: MINOR.test((x.match(/\[([^\]]*)\]/) || [])[1] || '') })).filter(x => x.g);
    if (found.some(x => !x.minor)) found = found.filter(x => !x.minor);
    if (found.length) return { g: joinGenders(found.map(x => x.g)), adj };
  }
  const head = [a.g, a.g2].map(x => String(x || '').match(/^([mfn])(-|$)/)).filter(Boolean).map(m => m[1]);
  if (head.length) return { g: joinGenders(head), adj: false };
  const tags = new Set((e.senses || []).flatMap(x => x.tags || []));
  if (tags.has('plural-only')) return { g: 'pl', adj: false };
  const one = [['masculine', 'm'], ['feminine', 'f'], ['neuter', 'n']].filter(([t]) => tags.has(t)).map(x => x[1]);
  return { g: one.length === 1 ? one[0] : 0, adj: false };
}
// Last two fields of a noun form, from its grammar tags; base = gender of the base noun.
const CASES = ['nominative', 'genitive', 'dative', 'accusative'];
function formGender(tags, base, adj) {
  const t = new Set(tags || []), has = x => t.has(x);
  const number = has('singular') || has('plural'), cases = CASES.some(has);
  if (!number && !cases) {                   // a word of its own gender: Lämpchen (Lampe), Lehrerin (Lehrer)
    if (has('diminutive')) return ['n', 0];
    if (has('feminine') && !has('masculine') && !has('neuter')) return ['f', 0];
    if (has('masculine') && !has('feminine') && !has('neuter')) return ['m', 0];
    return [base, 0];
  }
  const old = has('archaic') || has('obsolete') || has('dated');
  // Takes the nominative article: "die Häuser", "der Angestellte", "die Angestellten"; not "Häusern" or
  // the endings an adjectival noun has without an article ("Angestellte kommen").
  const nominative = has('nominative') || !cases;
  const strong = has('weak') ? false : adj || has('strong') || has('mixed');
  return [base, nominative && !old && !(strong && (has('nominative') || adj)) ? 0 : 'c'];
}
const formRank = u => u[7] ? 1 : u[5] === 'plural' ? 3 : 2;

const entries = new Map();                 // key -> uses
const add = (word, use) => {
  const k = word.toLowerCase();
  let list = entries.get(k);
  if (!list) entries.set(k, list = []);
  const noun = use[1] === 'noun';
  // Nouns: one entry per gender (der See = lake, die See = sea); one without gender only if there is no other.
  const same = list.find(u => u[0] === use[0] && u[1] === use[1] && (u[4] || 0) === (use[4] || 0) && !!u[2] === !!use[2] &&
    (!noun || u[6] === use[6] || !use[6]));
  if (same && noun) {
    // A form in several table cells: "die Häuser" (nominative plural) wins over a plain or a case form.
    if (!use[2] && formRank(use) > formRank(same)) { same[5] = use[5]; same[7] = use[7]; }
    return;
  }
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

const casual = new Set();                  // own noun entries that are only slang / informal
// Words that are short for a phrase ("Wiedersehen" for "auf Wiedersehen", "Mahlzeit", "LG" for "liebe Grüße"), and the
// meanings of phrases. Wiktionary gives such a word no meaning of its own, only "alternative form of <phrase>"; it gets the
// phrase's meaning, once the whole file has been read. Not for nouns (their rows have gender fields in those places).
const SHORT_TAGS = new Set(['alt-of', 'abbreviation', 'ellipsis', 'clipping', 'initialism', 'acronym', 'contraction']);
const shortFor = s => (s.tags || []).some(t => SHORT_TAGS.has(t)) && ([...(s.alt_of || []), ...(s.form_of || [])].find(x => x && / /.test(x.word || '')) || {}).word;
const phrases = new Map(), pending = [];
function notePhrase(e, pos) {
  const k = e.word.toLowerCase();
  if (phrases.has(k)) return;
  const texts = (e.senses || []).filter(s => s.glosses && s.glosses.length && !(s.tags || []).some(t => t === 'form-of' || t === 'alt-of')).map(s => s.glosses[s.glosses.length - 1]);
  const short = texts.length ? shortOf(texts) : '';
  if (short) phrases.set(k, { short, full: [...new Set(texts)].slice(0, SENSE_MAX).map(t => cut(t, SENSE_CHARS)), pos });
}
// ---- reflexive verbs ----
// Wiktionary marks them in the label before a meaning: "(reflexive)", "(transitive, dative reflexive)", "(transitive, reflexive)".
const reflexives = new Map();              // verb -> { a: [sense], d: [sense] }, over all entries of that spelling
const SELDOM = new Set(['dated', 'regional', 'Austria', 'Bavaria', 'Switzerland', 'vulgar', 'military', 'law', 'medicine', 'sports', 'computing', 'Internet', 'literary', 'formal', 'historical', 'rare', 'uncommon', 'dialectal']);
function noteReflexive(word, senses) {
  for (const s of senses) {
    const tags = s.tags || [];
    if (!tags.includes('reflexive') || tags.some(t => t === 'form-of' || t === 'alt-of')) continue;
    const text = s.glosses[s.glosses.length - 1], full = (s.raw_glosses || s.glosses).slice(-1)[0];
    if (!phraseOf(text)) continue;         // only a note: "[with adjective or present participle]"
    const label = (/^\s*\(([^)]*)\)/.exec(full) || [])[1] || '', both = /\btransitive\b/.test(label) && !/\bor\b|often|also/.test(label);
    const dative = tags.includes('dative') || /dative/.test(label), sense = { text, full, seldom: tags.some(t => SELDOM.has(t)) };
    const r = reflexives.get(word) || reflexives.set(word, { a: [], d: [] }).get(word);
    // "(transitive, reflexive)" leaves the case open: sich (dat.) etwas merken, sich (acc.) treffen.
    if (!dative || !label.includes('dative') && both) r.a.push(sense);
    if (dative || both) r.d.push(sense);
  }
}
// One meaning: its first two phrases ("trust; rely on"). Several: the first phrase of two of them, like shortOf.
function shortReflexive(texts) {
  if (new Set(texts).size > 1) return shortOf(texts);
  let x = texts[0];
  for (let i = 0; i < 3; i++) x = x.replace(/\[[^\[\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ');
  return shortOf(x.split(/[;,]/).filter(p => /\p{L}{2}/u.test(p) && !/^\s*etc\b/.test(p)));
}
function reflexiveField(word) {
  const r = reflexives.get(word), of = list => {
    const l = list.filter(x => !x.seldom).concat(list.filter(x => x.seldom)), short = l.length ? shortReflexive(l.map(x => x.text)) : '';
    return short ? [short, [...new Set(l.map(x => x.full))].slice(0, SENSE_MAX).map(t => cut(t, SENSE_CHARS))] : 0;
  };
  const field = r ? [of(r.a), of(r.d)] : [0, 0];
  return field[0] || field[1] ? field : null;
}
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
    if (e.word && DOTTED.test(e.word)) e.word = e.word.replace(/\.\s+/g, '.');   // "z. B." -> "z.B.", as core/dict.js looks it up
    const pos = POS[e.pos];
    if (pos && e.word && / /.test(e.word)) { notePhrase(e, pos); continue; }
    if (!pos || !e.word || !(ONE_WORD.test(e.word) || DOTTED.test(e.word))) continue;
    let senses = (e.senses || []).filter(s => s.glosses && s.glosses.length);
    // Archaic / obsolete senses only when there is nothing else ("Hause" is not shown as archaic "Hausen").
    const OLD = s => (s.tags || []).some(t => t === 'archaic' || t === 'obsolete');
    if (senses.some(s => !OLD(s))) senses = senses.filter(s => !OLD(s));
    // Meanings of its own: not "form of" / "alternative form of" lines, except that such a line may carry a
    // meaning after a colon or semicolon ("agent noun of lehren: one who teaches, teacher" -> Lehrer = teacher;
    // "agent noun of fahren; driver"). Grammar after the colon ("inflection of lang: strong … singular") is no meaning.
    const noun = pos === 'noun' ? genderOf(e) : null;
    if (pos === 'verb') noteReflexive(e.word, senses);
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
      else if (pos !== 'noun' && shortFor(s)) pending.push({ word: e.word, pos, phrase: shortFor(s), gloss: s.glosses[s.glosses.length - 1] });   // no meaning of its own on that line
    }
    if (own.length) {
      const texts = own.map(s => s.text);
      const full = [...new Set(own.map(s => s.full))].slice(0, SENSE_MAX).map(s => cut(s, SENSE_CHARS));
      const short = shortOf(texts);
      if (short && !noun) { add(e.word, [e.word, pos, short, full]); kept++; }
      if (short && noun) {
        const use = [e.word, pos, short, full, 0, 0, noun.g, noun.adj && /^[mn]$/.test(noun.g) && /[rs]$/.test(e.word) ? 'a' : 0];
        // Only slang or informal: "Mäuse" = money must not hide the plural of Maus.
        if (senses.every(s => (s.tags || []).some(t => t === 'slang' || t === 'informal' || t === 'colloquial'))) casual.add(use);
        add(e.word, use); kept++;
      }
    } else {
      // Only a form of another word ("Hause" = dative singular of Haus): point to it.
      for (const s of senses) {
        const phrase = pos !== 'noun' && shortFor(s);
        if (phrase) pending.push({ word: e.word, pos, phrase, gloss: s.glosses[s.glosses.length - 1] });        // and still a form of a single word, if the line names one
        const target = (s.form_of || s.alt_of || [])[0];
        if (!target || !target.word || !ONE_WORD.test(target.word) || target.word === e.word) continue;
        const use = [e.word, pos, 0, 0, target.word, tagOfLine(s.glosses[0], s.tags, pos)];
        if (noun) use.push(...formGender(s.tags, noun.g === 'pl' ? 0 : noun.g, noun.adj));
        add(e.word, use);
        kept++;
      }
    }
    // Forms from the base word's conjugation / declension table ("rangehalten", "ranzuhalten").
    if (own.length && !e.word.includes('.')) for (const x of e.forms || []) {     // not for abbreviations ("c." listed "Capitel")
      const form = x.form;
      if (!form || form === e.word || !ONE_WORD.test(form) || (x.tags || []).some(t => SKIP_FORM_TAGS.has(t))) continue;
      const use = [form, pos, 0, 0, e.word, tagOf(x.tags, pos)];
      if (noun) use.push(...formGender(x.tags, noun.g, noun.adj));
      add(form, use);
      tableForms++;
    }
  }
}

let shortForms = 0;
for (const p of pending) {
  let m = phrases.get(p.phrase.toLowerCase());
  // Abbreviations with dots, whose long form has no entry: "u. a." = "unter anderen or unter anderem" (one of them), or
  // the meaning the line gives itself: "o. ä." = "abbreviation of oder ähnlich (“or similar”)".
  if (!m && p.word.includes('.')) {
    const one = p.phrase.split(/ or /).find(x => phrases.has(x.toLowerCase()));
    const said = /\(“([^”]+)”\)/.exec(p.gloss || '');
    if (one) { m = phrases.get(one.toLowerCase()); p.phrase = one; }
    else if (said) m = { short: said[1], full: [said[1]] };
  }
  if (!m) continue;                        // "tschüss which was deprecated …": not a phrase that has an entry
  // A name only if the word has no meaning yet (BRD, EU), not a second one (Deutschland = "German Reich", Gladbach = "a city").
  if (p.pos === 'name' && (entries.get(p.word.toLowerCase()) || []).some(u => u[2])) continue;
  // "bitteschön" is "bitte schön" written as one word; "Wiedersehen" is short for "auf Wiedersehen".
  const joined = p.word.toLowerCase() === p.phrase.toLowerCase().replace(/[\s-]+/g, '');
  add(p.word, [p.word, p.pos, m.short, m.full, p.phrase, joined ? 'one word' : 'short form']);
  shortForms++; kept++;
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

// Nouns: gender of forms that only a "form of" page gave (their base noun's), duplicates, variants.
const isNoun = u => u[1] === 'noun';
const ownNouns = w => (entries.get(String(w).toLowerCase()) || []).filter(u => isNoun(u) && u[2] && u[0] === w);
const nounCounts = { own: 0, ownWithGender: 0, forms: 0, formsWithGender: 0, byMeaning: 0, variants: 0, pluralOnly: 0 };
for (const [k, list] of entries) {
  let l = list;
  for (const u of l) if (isNoun(u) && !u[2] && !u[6]) {
    const known = l.find(x => x !== u && isNoun(x) && !x[2] && x[0] === u[0] && x[4] === u[4] && x[6]);
    if (known) { if (formRank(u) > formRank(known)) { known[5] = u[5]; known[7] = u[7]; } u.drop = true; continue; }
    u[6] = (ownNouns(u[4])[0] || [])[6] || 0;
  }
  // Same meaning line under two genders = variants of one noun ("der/das Joghurt").
  for (const u of l) if (isNoun(u) && u[2] && u[6] && u[6] !== 'pl' && !u.drop) {
    const twins = l.filter(x => x !== u && isNoun(x) && x[0] === u[0] && x[2] === u[2] && x[6] && x[6] !== 'pl' && !x.drop);
    for (const x of twins) { u[6] = joinGenders([...u[6].split('|'), ...x[6].split('|')]); x.drop = true; }
  }
  l = l.filter(u => !u.drop);
  // "Mäuse": plural of Maus before the slang "money".
  const at = l.findIndex(u => isNoun(u) && casual.has(u) && u[6] === 'pl');
  const pl = at < 0 ? -1 : l.findIndex(u => isNoun(u) && !u[2] && formRank(u) === 3 && ownNouns(u[4]).length);
  if (pl > at) l.splice(at, 0, l.splice(pl, 1)[0]);
  entries.set(k, l);
}
for (const list of entries.values()) {
  const own = list.filter(u => isNoun(u) && u[2]);
  nounCounts.own += own.length;
  for (const u of own) {
    if (u[6]) nounCounts.ownWithGender++;
    if (u[6] === 'pl') nounCounts.pluralOnly++;
    if (String(u[6]).includes('|')) nounCounts.variants++;
  }
  if (new Set(own.map(u => u[0] + u[6])).size > new Set(own.map(u => u[0])).size) nounCounts.byMeaning++;
  for (const u of list) if (isNoun(u)) {
    if (!u[2]) { nounCounts.forms++; if (u[6]) nounCounts.formsWithGender++; }
    if (!u[7]) u.length = 7;                // "c" / "a" only where needed
  }
}

// Abbreviations with one dot ("usw.", "bzw.", "ca."): the page cannot tell that dot from the end of a sentence, so it
// looks them up without it. Also filed there, unless that spelling is a word of its own. Only small words (usw, bzw, ca, ggf,
// inkl, jmd): not nouns ("path." = Pathologie, "mi." = Mittwoch, but "path" and "mi" in a line are English or Italian), and
// not adjectives and names: they are
// mostly language names from word histories ("air." = altirisch), and "air" in a line is English.
const NO_ALIAS = new Set(['noun', 'adjective', 'name']);
let dotAliases = 0;
for (const k of [...entries.keys()]) if (/^\p{L}+\.$/u.test(k) && !entries.has(k.slice(0, -1))) {
  const list = entries.get(k).filter(u => !NO_ALIAS.has(u[1]));
  if (list.length) { entries.set(k.slice(0, -1), list); dotAliases++; }
}
const dotted = [...entries.keys()].filter(k => k.includes('.')).length;

// Write sorted chunks + index.
const keys = [...entries.keys()].sort();
let reflexiveVerbs = 0;
function addReflexive(list) {
  for (const word of new Set(list.map(x => x[0]))) {
    const u = list.find(x => x[0] === word && x[1] === 'verb' && x[2]), field = u && !u[4] && reflexiveField(word);
    if (field) { u[4] = u[5] = 0; u[6] = field; reflexiveVerbs++; }
  }
}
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
  addReflexive(v);                         // after the size, so that the words stay in the same chunk files as before
  if (size >= CHUNK_BYTES) flush();
}
flush();
const counts = { keys: keys.length, entries: kept, shortForms, dotted, dotAliases, tableForms, droppedForms: dropped, reflexiveVerbs, chunks: chunks.length, bytes: total, nouns: nounCounts };
Deno.writeTextFileSync(`${outDir}/index.json`, JSON.stringify({
  version: 2, lang: 'de', source: 'English Wiktionary via Wiktextract (kaikki.org), dump 2026-10-01',
  license: 'CC BY-SA 4.0', built: new Date().toISOString().slice(0, 10), chunks, counts,
}));
console.log(JSON.stringify({ lines, ...counts }));

// Gender list for the dashboard ("All words" tab), which has no dictionary. { "<lowercase form>": code }:
//   genders as letters m f n, or p (plural-only); "mf" = more than one ("der/die See")
//   then, for a form: "+<base>" plural ("häuser": "n+Haus"), "-<base>" other case form ("hauses": "n-Haus"),
//   "=<base>" the word is an adjectival noun and <base> is its form with the article ("angestellter": "m=Angestellte")
//   then "?" when the same letters are also a word that is not a noun ("essen": "n?").
const TOP_WORDS = 100000;
// The most frequent words of a wordfreq list: msgpack, [header, [words of the top frequency], [next], …].
async function topWords(path, max) {                  // wordfreq spelling: "strasse" for Straße, see fold()
  return new Set([...(await readWordfreq(path)).keys()].slice(0, max));
}
if (gendersFile) {
  const top = freqFile ? await topWords(freqFile, TOP_WORDS) : null;
  const words = {};
  const letters = list => ['m', 'f', 'n'].filter(g => list.some(x => String(x).split('|').includes(g))).join('') || (list.includes('pl') ? 'p' : '');
  for (const k of keys) {
    const nouns = entries.get(k).filter(u => isNoun(u) && u[6]);
    if (!nouns.length || (top && !top.has(fold(k)))) continue;
    const first = nouns[0];
    const alike = nouns.filter(u => !!u[2] === !!first[2] && u[0] === first[0] && u[4] === first[4]);
    let code = letters(alike.map(u => u[6]));
    const adjBase = w => (ownNouns(w).find(u => u[7] === 'a') ? w.slice(0, -1) : w);
    if (first[7] === 'a') code += '=' + first[0].slice(0, -1);
    else if (!first[2] && first[7] === 'c') code += '-' + adjBase(first[4]);
    else if (!first[2] && first[5] === 'plural') code += '+' + adjBase(first[4]);
    if (entries.get(k).some(u => u[0] === u[0].toLowerCase())) code += '?';
    words[k] = code;
  }
  const text = JSON.stringify({ version: 1, lang: 'de', source: 'English Wiktionary via Wiktextract (kaikki.org), dump 2026-10-01',
    license: 'CC BY-SA 4.0', words });
  await Deno.mkdir(gendersFile.replace(/[\\/][^\\/]*$/, ''), { recursive: true });
  Deno.writeTextFileSync(gendersFile, text);
  console.log('genders file:', Object.keys(words).length, 'forms,', new TextEncoder().encode(text).length, 'bytes');
}
