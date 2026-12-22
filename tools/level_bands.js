// The tiers of German and Spanish words, for build_levels_de.js and build_levels_es.js (ops/pm/specs/lomb-tiers-and-exam-tag.md).
// Lomb's own scale, not an exam level: a tier says how often you will hear a word. Tier 3 has the steps 3.1 and 3.2. Change them here.
// [step, last rank of a base word]. The last one has no end: words after Tier 5 are rare and have no tier.
export const BAND_CUTOFFS = [['1.1', 300], ['1.2', 1000], ['2.1', 1500], ['2.2', 2000], ['3.1', 2800], ['3.2', 4000], ['4.1', 5700], ['4.2', 8000],
  ['5.1', 10200], ['5.2', 13200], ['5.3', 18500], ['Rare', null]];

// Share of all word uses that the base words up to each cutoff cover, counted like in the review: among the words in the level file.
export function coverage(bases) {
  const list = Object.values(bases), uses = x => 10 ** x.zipf, sum = l => l.reduce((a, x) => a + uses(x), 0), all = sum(list);
  return Object.fromEntries(BAND_CUTOFFS.filter(([, max]) => max != null).map(([group, max]) => [group, (100 * sum(list.filter(x => x.rank <= max)) / all).toFixed(1) + '%']));
}
