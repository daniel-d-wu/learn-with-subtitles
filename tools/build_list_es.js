// Builds the list of Spanish expressions that Lomb underlines (extension/lists/es.json): entry titles only, no meanings, from
// two English Wiktionary categories. Same format as lists/de.json.
//   deno run --allow-net=en.wiktionary.org --allow-read --allow-write tools/build_list_es.js
const CATEGORIES = [['Spanish idioms', 'idiom'], ['Spanish prepositional phrases', 'phrase']];
// Common expressions that Wiktionary files under another category (adverbs).
const EXTRA = { 'a menudo': ['phrase'] };
const lists = {}, entries = Object.assign({}, EXTRA);
for (const [cat, tag] of CATEGORIES) {
  let cont = '', n = 0;
  do {
    const r = await fetch('https://en.wiktionary.org/w/api.php?action=query&list=categorymembers&cmnamespace=0&cmlimit=500&format=json' +
      `&cmtitle=${encodeURIComponent('Category:' + cat)}${cont && '&cmcontinue=' + encodeURIComponent(cont)}`, { headers: { 'Api-User-Agent': 'dictionary-list-builder/1.0' } });
    if (!r.ok) throw new Error(`${cat}: ${r.status}`);
    const j = await r.json();
    for (const { title } of j.query.categorymembers) { n++; (entries[title] = entries[title] || []).includes(tag) || entries[title].push(tag); }
    cont = (j.continue && j.continue.cmcontinue) || '';
  } while (cont);
  lists[cat] = n;
}
const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b, 'es')));
Deno.writeTextFileSync(new URL('../extension/lists/es.json', import.meta.url),
  JSON.stringify({ v: 3, lang: 'es', source: 'en.wiktionary.org categories', fetched_at: new Date().toISOString(), lists, entries: sorted }));
console.log(JSON.stringify(lists), Object.keys(sorted).length, 'different');
