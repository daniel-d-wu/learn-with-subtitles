// Hunt mode (ops/pm/specs/hunt-mode.md, since v0.27.0): which steps are highlighted for each tier.
//   deno run --allow-read tools/test_hunt.js
import '../extension/core/i18n.js';
import '../extension/core/levels.js';
const L = globalThis.LombLevels;
let ok = 0, bad = 0;
const check = (name, cond, got) => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Only your own tier's steps (Dan, since v0.31.0); Tier 1 without its first step, the 300 most frequent words.
const TABLE = { 1: ['1.2'], 2: ['2.1', '2.2'], 3: ['3.1', '3.2'], 4: ['4.1', '4.2'], 5: ['5.1', '5.2', '5.3'] };
for (const [level, want] of Object.entries(TABLE)) check('tier ' + level, same(L.huntGroups(level), want), L.huntGroups(level));
// A step narrows it: from there up to the end of the tier.
const SUB = { '3.1': ['3.1', '3.2'], '3.2': ['3.2'], '4.2': ['4.2'], '5.2': ['5.2', '5.3'], '5.3': ['5.3'] };
for (const [level, want] of Object.entries(SUB)) check('sub-band ' + level, same(L.huntGroups(level), want), L.huntGroups(level));
// No level, "estimate" (no estimate yet), Rare or nonsense: nothing.
for (const x of [null, undefined, '', 'estimate', 'Rare', '6', '0', 'B1']) check('nothing for ' + JSON.stringify(x), same(L.huntGroups(x), []), L.huntGroups(x));
check('Rare is never hunted', !Object.keys(TABLE).some(l => L.huntGroups(l).includes('Rare')), null);
check('known words: none yet', L.isKnownForHunt('Haus', 'de') === false, L.isKnownForHunt('Haus', 'de'));     // until setKnown (core/suggest.js)

// The groups match the level files (both languages).
for (const lang of ['de', 'es']) {
  const data = JSON.parse(Deno.readTextFileSync(new URL(`../extension/dict/levels_${lang}.json`, import.meta.url)));
  const groups = data.cutoffs.map(([g]) => g).filter(g => g !== 'Rare');
  const all = new Set(Object.keys(TABLE).flatMap(l => L.huntGroups(l)).concat('1.1'));
  check(lang + ': every group of the file is known', groups.every(g => all.has(g)) && groups.length === 11, groups);
  // A Tier 3 learner: a 3.1 and a 3.2 word are hunted; a 2.2, a 4.1 and a Rare word are not; nor names.
  const list = L.create(data, lang), hunted = L.huntGroups('3');
  const sample = g => Object.entries(data.bases).find(([, b]) => b.group === g)[0];
  for (const g of ['3.1', '3.2']) { const w = sample(g); check(`${lang} Tier 3: ${w} (${g}) hunted`, hunted.includes(list.find(w).group), list.find(w)); }
  for (const g of ['2.2', '4.1', 'Rare']) { const w = sample(g); check(`${lang} Tier 3: ${w} (${g}) not hunted`, !hunted.includes(list.find(w).group), list.find(w)); }
  const name = (data.none || [])[0];
  check(`${lang}: a name or number (${name}) has no level`, !name || list.find(name) === null, list.find(name));
}
// A form counts through its base word: "ging" has the level of "gehen".
{
  const data = JSON.parse(Deno.readTextFileSync(new URL('../extension/dict/levels_de.json', import.meta.url)));
  const list = L.create(data, 'de');
  // Tier 1 (check 3 of the spec): teuer and anfangen are highlighted, machen and haben are not.
  const t1 = L.huntGroups('1');
  check('Tier 1: teuer, anfangen, not machen, haben', ['teuer', 'anfangen'].every(w => t1.includes(list.find(w).group)) && !['machen', 'haben', 'und'].some(w => t1.includes(list.find(w).group)), ['teuer', 'anfangen', 'machen', 'haben'].map(w => list.find(w).group));
  check('a form counts through its base', list.find('ging') && list.find('ging').group === list.find('gehen').group, [list.find('ging'), list.find('gehen')]);
}
// The card of a hunt word says so; other cards don't.
const card = L.cardHtml({ group: '4.1', band: '4', base: 'Ruhm', rank: 5000, source: 'rank', lang: 'de', hunt: true });
check('card: hunt line', /Hunt word: at a level you hunt</.test(card), card.slice(-300));
check('card: no hunt line otherwise', !/Hunt word/.test(L.cardHtml({ group: '4.1', band: '4', base: 'Ruhm', rank: 5000, source: 'rank', lang: 'de' })), null);
check('badge carries the hunt mark', /&quot;hunt&quot;:true/.test(L.badge({ group: '4.1', band: '4', base: 'Ruhm', rank: 5000, source: 'rank', lang: 'de', hunt: true })), null);

console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
