// The level groups of German and Spanish words, for build_levels_de.js and build_levels_es.js. Change the levels here.
// [group, last rank of a base word]. The last group has no end. Above B2.2, the ends are where you know 97%, 98% and 99% of the words
// you hear in German (ops/pm/reviews/level-cutoffs.md); words after that are rare and have no level.
export const BAND_CUTOFFS = [['A1', 1000], ['A2', 2000], ['B1.1', 2800], ['B1.2', 4000], ['B2.1', 5700], ['B2.2', 8000],
  ['C1.1', 10200], ['C1.2', 13200], ['C1.3', 18500], ['Rare', null]];

// Share of all word uses that the base words up to each cutoff cover, counted like in the review: among the words in the level file.
export function coverage(bases) {
  const list = Object.values(bases), uses = x => 10 ** x.zipf, sum = l => l.reduce((a, x) => a + uses(x), 0), all = sum(list);
  return Object.fromEntries(BAND_CUTOFFS.filter(([, max]) => max != null).map(([group, max]) => [group, (100 * sum(list.filter(x => x.rank <= max)) / all).toFixed(1) + '%']));
}
