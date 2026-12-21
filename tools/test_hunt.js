// Hunt mode (ops/pm/specs/hunt-mode.md, since v0.27.0): which level groups are highlighted for each level.
//   deno run --allow-read tools/test_hunt.js
import '../extension/core/i18n.js';
import '../extension/core/levels.js';
const L = globalThis.LombLevels;
let ok = 0, bad = 0;
const check = (name, cond, got) => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The spec's table: your level's groups + the first sub-band of the next main level (A1: A2 only).
const TABLE = { A1: ['A2'], A2: ['A2', 'B1.1'], B1: ['B1.1', 'B1.2', 'B2.1'], B2: ['B2.1', 'B2.2', 'C1.1'], C1: ['C1.1', 'C1.2', 'C1.3'] };
for (const [level, want] of Object.entries(TABLE)) check('level ' + level, same(L.huntGroups(level), want), L.huntGroups(level));
// A sub-band narrows it: from there up to the first sub-band of the next level.
const SUB = { 'B1.1': ['B1.1', 'B1.2', 'B2.1'], 'B1.2': ['B1.2', 'B2.1'], 'B2.2': ['B2.2', 'C1.1'], 'C1.2': ['C1.2', 'C1.3'], 'C1.3': ['C1.3'] };
for (const [level, want] of Object.entries(SUB)) check('sub-band ' + level, same(L.huntGroups(level), want), L.huntGroups(level));
// No level, "estimate" (no estimate yet), Rare or nonsense: nothing.
for (const x of [null, undefined, '', 'estimate', 'Rare', 'B3', 'b1']) check('nothing for ' + JSON.stringify(x), same(L.huntGroups(x), []), L.huntGroups(x));
check('Rare is never hunted', !Object.keys(TABLE).some(l => L.huntGroups(l).includes('Rare')), null);
check('known words: none yet', L.isKnownForHunt('Haus', 'de') === false, L.isKnownForHunt('Haus', 'de'));     // until setKnown (core/suggest.js)

// The groups match the level files (both languages).
for (const lang of ['de', 'es']) {
  const data = JSON.parse(Deno.readTextFileSync(new URL(`../extension/dict/levels_${lang}.json`, import.meta.url)));
  const groups = data.cutoffs.map(([g]) => g).filter(g => g !== 'Rare');
  const all = new Set(Object.keys(TABLE).flatMap(l => L.huntGroups(l)).concat('A1'));
  check(lang + ': every group of the file is known', groups.every(g => all.has(g)) && groups.length === 9, groups);
  // A B1 learner: a B1.1, a B1.2 and a B2.1 word are hunted; an A2, a B2.2 and a Rare word are not; nor names.
  const list = L.create(data, lang), hunted = L.huntGroups('B1');
  const sample = g => Object.entries(data.bases).find(([, b]) => b.group === g)[0];
  for (const g of ['B1.1', 'B1.2', 'B2.1']) { const w = sample(g); check(`${lang} B1: ${w} (${g}) hunted`, hunted.includes(list.find(w).group), list.find(w)); }
  for (const g of ['A2', 'B2.2', 'Rare']) { const w = sample(g); check(`${lang} B1: ${w} (${g}) not hunted`, !hunted.includes(list.find(w).group), list.find(w)); }
  const name = (data.none || [])[0];
  check(`${lang}: a name or number (${name}) has no level`, !name || list.find(name) === null, list.find(name));
}
// A form counts through its base word: "ging" has the level of "gehen".
{
  const data = JSON.parse(Deno.readTextFileSync(new URL('../extension/dict/levels_de.json', import.meta.url)));
  const list = L.create(data, 'de');
  check('a form counts through its base', list.find('ging') && list.find('ging').group === list.find('gehen').group, [list.find('ging'), list.find('gehen')]);
}
// The card of a hunt word says so; other cards don't.
const card = L.cardHtml({ group: 'B2.1', band: 'B2', base: 'Ruhm', rank: 5000, source: 'rank', lang: 'de', hunt: true });
check('card: hunt line', /Hunt word: in your range \(B2\.1\)/.test(card), card.slice(-300));
check('card: no hunt line otherwise', !/Hunt word/.test(L.cardHtml({ group: 'B2.1', band: 'B2', base: 'Ruhm', rank: 5000, source: 'rank', lang: 'de' })), null);
check('badge carries the hunt mark', /&quot;hunt&quot;:true/.test(L.badge({ group: 'B2.1', band: 'B2', base: 'Ruhm', rank: 5000, source: 'rank', lang: 'de', hunt: true })), null);

console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
