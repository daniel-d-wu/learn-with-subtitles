// How often a German spelling is the noun and how often another word: "Tat" (deed) or "tat" (did). The frequency list
// (wordfreq) ignores capitals, so tools/build_levels_de.js splits such a word's uses with these counts.
//   deno run --allow-read --allow-write tools/build_noun_shares.js <examples .jsonl from build_reading_bench.js>
// Output: tools/noun_shares_de.json { forms: { tat: [19, 10] } } = capital inside a sentence, lower case. Sentence starts say
// nothing and are left out, and so is the word a sentence was written to show (rare meanings have examples too).
// Counts from Wiktionary's example sentences (CC BY-SA 4.0); the sentences themselves stay out of the repository.
import '../extension/core/heard.js';
const ROOT = new URL('..', import.meta.url), [input] = Deno.args;
if (!input) { console.error('usage: build_noun_shares.js <examples .jsonl>'); Deno.exit(1); }
const json = p => JSON.parse(Deno.readTextFileSync(new URL(p, ROOT)));
const both = new Set();                                    // spellings that are a noun and something else
json('extension/dict/de/index.json').chunks.forEach((_, i) => {
  for (const [k, uses] of Object.entries(json(`extension/dict/de/${String(i).padStart(3, '0')}.json`))) {
    const pos = new Set(uses.map(u => u[1]));
    if (pos.has('noun') && [...pos].some(p => p !== 'noun' && p !== 'name')) both.add(k);
  }
});
const n = new Map();
for (const row of Deno.readTextFileSync(input).split('\n')) {
  if (!row) continue;
  const { line, tok } = JSON.parse(row), skip = tok.toLowerCase();
  for (const { word, noun } of globalThis.LombHeard.tokens(line)) {
    const k = word.toLowerCase();
    if (noun == null || k === skip || !both.has(k)) continue;
    const x = n.get(k) || n.set(k, [0, 0]).get(k);
    x[noun ? 0 : 1]++;
  }
}
const forms = Object.fromEntries([...n].sort((a, b) => a[0] < b[0] ? -1 : 1));
Deno.writeTextFileSync(new URL('tools/noun_shares_de.json', ROOT), JSON.stringify({ source: 'Counted in the example sentences of the English Wiktionary (CC BY-SA 4.0)', forms }).replace(/\],/g, '],\n') + '\n');
console.log(n.size, 'forms');
