// The guardrails of the word levels (tools/level_guards.js): everyday words never above Tier 1, 2 or 3, English words without a level.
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
  check(`${lang}: basic topics are Tier 1`, !above(over.basic_topics, ['1.1', '1.2']).length, above(over.basic_topics, ['1.1', '1.2']));
  check(`${lang}: everyday words are Tier 2 at most`, !above(over.everyday, ['1.1', '1.2', '2.1', '2.2']).length, above(over.everyday, ['1.1', '1.2', '2.1', '2.2']));
  const simple = words(over.simple || {}), high = simple.filter(w => !(+(L.find(w, { noun: /^[A-ZÄÖÜ]/.test(w) }) || {}).band <= 3));
  check(`${lang}: simple words are Tier 3 at most`, !high.length && (lang === 'es' || simple.length === 299), high);
  const all = [over.basic_topics, over.everyday, over.simple || {}].flatMap(x => [...new Set(words(x))]), both = all.filter((w, i) => all.indexOf(w) !== i);
  check(`${lang}: no word in two lists`, !both.length, both);
  const order = data.cutoffs.map(([s]) => s), harder = Object.entries(data.bases).filter(([, x]) => order.indexOf(x.group) > data.cutoffs.findIndex(([, max]) => max == null || x.rank <= max)).map(([b]) => b);
  check(`${lang}: no word is harder than its rank says`, !harder.length, harder.slice(0, 5));
  const levelled = over.no_level.filter(w => L.find(w));
  check(`${lang}: foreign words and names have no level`, !levelled.length, levelled);
  const again = applyGuards(structuredClone(data), over);
  check(`${lang}: every listed word is in the level file, and running it again changes nothing`, !again.missing.length &&
    JSON.stringify((() => { const d = structuredClone(data); applyGuards(d, over); return [d.bases, d.forms, d.none].map(x => Object.entries(x).sort()); })()) === JSON.stringify([data.bases, data.forms, data.none].map(x => Object.entries(x).sort())), again.missing);
}

const de = create(read('../extension/dict/levels_de.json'), 'de'), es = create(read('../extension/dict/levels_es.json'), 'es');
const g = (L, w) => (L.find(w) || {}).group || null;
for (const [L, w, want] of [[de, 'polnisch', '1.2'], [de, 'polnische', '1.2'], [de, 'Mittag', '1.2'], [de, 'Suppe', '1.2'], [de, 'Strand', '2.2'], [de, 'Kirschen', '2.2'], [de, 'Tabletten', '2.2'], [de, 'Zahnpasta', '2.2'], [de, 'Einzelzimmer', '2.2'], [de, 'Igel', '3.2'], [de, 'Besen', '3.2'], [de, 'Fundbüro', 'Rare'],
  [de, 'German', null], [de, 'First', null], [de, 'me', null], [de, 'Brücke', '2.1'], [es, 'polaco', '1.2'], [es, 'playa', '2.1'], [es, 'flores', '2.2'], [es, 'like', null], [es, 'friend', null]])
  check(`${w}: ${want || 'no level'}`, g(L, w) === want, g(L, w));
// Words that only look like a compound get no estimate from the wrong part; real compounds keep theirs.
for (const w of ['scheckig', 'opponieren', 'laminieren', 'dreizeilig', 'mehrteilig', 'Rüdesheimer', 'umklappen', 'dreizeilige', 'mehrteiligen', 'scheckige']) check(`${w}: not from its end`, de.find(w, { known: true })?.source !== 'compound', de.find(w, { known: true }));
for (const [w, base] of [['mittrainieren', 'trainieren'], ['Plastikeimer', 'Eimer'], ['Schneebesen', 'Besen'], ['achteckig', 'eckig'], ['achteckige', 'eckig'], ['Milcheimer', 'Eimer'], ['Wascheimer', 'Eimer'], ['brandeilig', 'eilig']]) check(`${w}: from ${base}`, de.find(w, { known: true })?.base === base, de.find(w, { known: true }));
check('opponiere: not from Niere', de.find('opponiere', { known: true, base: 'opponieren' })?.source !== 'compound');
// Real words that look English keep their level.
for (const w of ['Rock', 'Fee', 'Last', 'Wand', 'Stock', 'Hut', 'Handy', 'also', 'bald', 'Computer', 'Baby']) check(`${w} keeps a level`, !!g(de, w), g(de, w));
for (const w of ['pan', 'red', 'sin', 'once', 'actual', 'cesar', 'pie']) check(`${w} keeps a level`, !!g(es, w), g(es, w));
const strand = de.find('Strand'), pol = de.find('polnisch');
check('the rank stays, the word sorts with its level', pol.rank > 2000 && pol.sort === 1000 && strand.rank > 2000 && strand.sort === 2000, [pol, strand]);
check('the card says why', /Range everyday word, always “Essential”/.test(text(pol)) && /Range everyday word, always “Everyday”/.test(text(strand)), [text(pol), text(strand)]);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
