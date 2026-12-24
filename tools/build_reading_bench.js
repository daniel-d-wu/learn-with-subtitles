// Builds the test set for the reading chooser (core/reading.js) from Wiktionary's own example sentences.
//
// Every example sentence in Wiktionary belongs to one meaning of one word, and marks the word in it (bold). So it says
// which reading of the word is meant in that sentence: the headword and its part of speech (and gender, for nouns).
// Most examples also have an English translation, which is not used any more (until v0.40.0 it stood in for the translated line).
//
// Input: the kaikki.org extract of the English Wiktionary for the language (the same file as tools/build_dict_de.js).
// Output: one JSON line per example: { tok, line, en, w, pos, g?, alt? }
//   tok  the word as written in the sentence    line  the sentence    en  its English translation ('' if none)
//   w    the headword    pos  its part of speech (display name, as in the dictionary)    g  gender of a noun    alt  "auf Wiedersehen"
//
//   deno run --allow-read --allow-write tools/build_reading_bench.js <kaikki .jsonl.gz> <out .jsonl> [lang code, default de]
//
// The output is derived from Wiktionary (CC BY-SA 4.0) and is only used for testing: keep it out of the repository.
const [input, output, LANG = 'de'] = Deno.args;
if (!output) { console.error('usage: build_reading_bench.js <kaikki .jsonl.gz> <out .jsonl> [lang]'); Deno.exit(1); }

const POS = {
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition',
  conj: 'conjunction', intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle',
  phrase: 'phrase', prep_phrase: 'phrase', contraction: 'contraction', postp: 'postposition',
};
const ONE_WORD = /^[\p{L}\p{M}][\p{L}\p{M}'’-]*$/u;
const GENDER = { masculine: 'm', feminine: 'f', neuter: 'n' };
const MAX_LINE = 220;                       // longer quotations are not like subtitle lines

const seen = new Set(), out = [];
let entries = 0;
const f = await Deno.open(input);
const stream = f.readable.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream());
let buf = '';
for await (const chunk of stream) {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const text = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!text.includes('bold_text_offsets')) continue;
    const e = JSON.parse(text);
    const pos = POS[e.pos];
    if (!pos || (e.lang_code && e.lang_code !== LANG) || !ONE_WORD.test(e.word || '')) continue;
    entries++;
    for (const s of e.senses || []) {
      const tags = s.tags || [];
      const g = pos === 'noun' ? tags.map(t => GENDER[t]).filter(Boolean).join('|') : '';
      const alt = [...(s.alt_of || []), ...(s.form_of || [])].map(x => x.word).find(w => / /.test(w || '')) || '';
      for (const x of s.examples || []) {
        const offs = x.bold_text_offsets || [];
        if (offs.length !== 1 || !x.text || x.text.length > MAX_LINE) continue;      // one marked word only
        const tok = x.text.slice(offs[0][0], offs[0][1]);
        if (!ONE_WORD.test(tok)) continue;
        const key = tok + '\u0001' + x.text;
        if (seen.has(key)) continue;
        seen.add(key);
        const item = { tok, line: x.text, en: x.english || x.translation || '', w: e.word, pos };
        if (g) item.g = g;
        if (alt) item.alt = alt;
        out.push(JSON.stringify(item));
      }
    }
  }
}
await Deno.writeTextFile(output, out.join('\n') + '\n');
console.log(JSON.stringify({ entries, examples: out.length, withEnglish: out.filter(l => !l.includes('"en":""')).length }));
