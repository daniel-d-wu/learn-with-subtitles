// The guardrails of the word levels (tools/level_guards.js): everyday words never above A1 or A2, English words without a level.
//   deno run --allow-read tools/test_level_guards.js
import '../extension/core/i18n.js';
import '../extension/core/levels.js';
import { applyGuards } from './level_guards.js';
const read = p => JSON.parse(Deno.readTextFileSync(new URL(p, import.meta.url)));
const { create, cardHtml } = globalThis.LombLevels, text = l => cardHtml(l).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : '   got ' + JSON.stringify(got)}`); };
const words = topics => Object.values(topics).flatMap(s => s.split(' '));

for (const lang of ['de', 'es']) {
  const data = read(`../extension/dict/levels_${lang}.json`), over = read(`levels_overrides_${lang}.json`), L = create(data, lang);
  const above = (topics, allowed) => words(topics).filter(w => { const l = L.find(w); return !l || l.source !== 'rank' || !allowed.includes(l.group); });
  check(`${lang}: basic topics are A1`, !above(over.basic_topics, ['A1']).length, above(over.basic_topics, ['A1']));
  check(`${lang}: everyday words are A2 at most`, !above(over.everyday, ['A1', 'A2']).length, above(over.everyday, ['A1', 'A2']));
  const both = words(over.everyday).filter(w => words(over.basic_topics).includes(w));
  check(`${lang}: no word in both lists`, !both.length, both);
  const levelled = over.no_level.filter(w => L.find(w));
  check(`${lang}: foreign words and names have no level`, !levelled.length, levelled);
  const again = applyGuards(structuredClone(data), over);
  check(`${lang}: every listed word is in the level file, and running it again changes nothing`, !again.missing.length &&
    JSON.stringify((() => { const d = structuredClone(data); applyGuards(d, over); return [d.bases, d.forms, d.none].map(x => Object.entries(x).sort()); })()) === JSON.stringify([data.bases, data.forms, data.none].map(x => Object.entries(x).sort())), again.missing);
}

const de = create(read('../extension/dict/levels_de.json'), 'de'), es = create(read('../extension/dict/levels_es.json'), 'es');
const g = (L, w) => (L.find(w) || {}).group || null;
for (const [L, w, want] of [[de, 'polnisch', 'A1'], [de, 'polnische', 'A1'], [de, 'Mittag', 'A1'], [de, 'Suppe', 'A1'], [de, 'Strand', 'A2'], [de, 'Kirschen', 'A2'], [de, 'Tabletten', 'A2'],
  [de, 'German', null], [de, 'First', null], [de, 'me', null], [de, 'Brücke', 'A2'], [es, 'polaco', 'A1'], [es, 'playa', 'A2'], [es, 'flores', 'A2'], [es, 'like', null], [es, 'friend', null]])
  check(`${w}: ${want || 'no level'}`, g(L, w) === want, g(L, w));
// Real words that look English keep their level.
for (const w of ['Rock', 'Fee', 'Last', 'Wand', 'Stock', 'Hut', 'Handy', 'also', 'bald', 'Computer', 'Baby']) check(`${w} keeps a level`, !!g(de, w), g(de, w));
for (const w of ['pan', 'red', 'sin', 'once', 'actual', 'cesar', 'pie']) check(`${w} keeps a level`, !!g(es, w), g(es, w));
const strand = de.find('Strand'), pol = de.find('polnisch');
check('the rank stays, the word sorts with its level', pol.rank > 2000 && pol.sort === 1000 && strand.rank > 2000 && strand.sort === 2000, [pol, strand]);
check('the card says why', /Level A1 everyday word, always A1/.test(text(pol)) && /Level A2 everyday word, always A2/.test(text(strand)), [text(pol), text(strand)]);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
