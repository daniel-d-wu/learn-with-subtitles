// Guardrails for the word levels: what the frequency list gets wrong on its own. Used by build_levels_de.js and _es.js, and run
// alone to put a change of the overrides files into the level files without building them again (no frequency list needed):
//   deno run --allow-read --allow-write tools/level_guards.js
//
// From tools/levels_overrides_<lang>.json:
//   basic_topics  { topic: "word word …" }: everyday topics every beginner course teaches (nationalities and languages, days,
//                 family, food, colors, …). Always A1, however rare the word is in the frequency list (polnisch, lila, Suppe).
//   everyday      { topic: "word word …" }: more everyday words (Strand, Koffer, regnen). At most A2.
//   no_level      names and foreign words: no level. The list also counts English words in German and Spanish texts ("German",
//                 "First"), and the dictionary may know the same spelling as something else (German = germane). Also blocks a
//                 wrong link of a form ("me" = Mieteinnahmen).
//   own           { word: { from, forms } }: everyday words the list counted as a form of another word (Kirsche = Kirsch, flores =
//                 the word flores): their own entry, with the rank of "from".
//   unranked      words whose rank came from such a link (Mieteinnahmen): taken off the list, so they count as rare.
// A level is only ever lowered (to A1 or A2) or taken away; ranks stay as they are.
export function applyGuards(data, over) {
  const key = w => w.toLowerCase(), spelled = new Map(Object.keys(data.bases).map(b => [key(b), b]));
  const none = new Set(data.none), missing = [], moved = [], other = [], order = data.cutoffs.map(([group]) => group);
  const drop = w => {                                        // the word off the list, with the links of its forms
    const b = spelled.get(w);
    if (b) { delete data.bases[b]; spelled.delete(w); for (const [f, x] of Object.entries(data.forms)) if (x === b) delete data.forms[f]; }
    delete data.forms[w];
  };
  for (const w of (over.no_level || []).map(key)) { drop(w); none.add(w); }
  for (const w of (over.unranked || []).map(key)) drop(w);
  for (const [word, { from, forms }] of Object.entries(over.own || {})) {
    const like = data.bases[from];
    if (!like) { missing.push(from); continue; }
    if (key(word) !== key(from)) { drop(key(word)); data.bases[word] = { ...like }; spelled.set(key(word), word); }
    for (const f of forms.split(' ')) { drop(f); data.forms[f] = word; none.delete(f); }
  }
  const atMost = (topics, group) => { for (const words of Object.values(topics || {})) for (const word of words.split(' ')) {
    const w = key(word), base = Object.hasOwn(data.forms, w) ? data.forms[w] : spelled.get(w);
    if (!base) { missing.push(word); continue; }
    if (key(base) !== w) other.push(`${word}>${base}`);
    const b = data.bases[base];
    if (order.indexOf(b.group) > order.indexOf(group)) { moved.push(`${base}[${b.group}>${group}]`); b.group = group; }
  } };
  atMost(over.basic_topics, 'A1');
  atMost(over.everyday, 'A2');
  data.none = [...none].sort();
  return { missing, moved, other };
}

if (import.meta.main) {
  const ROOT = new URL('..', import.meta.url);
  for (const lang of ['de', 'es']) {
    const at = [`extension/dict/levels_${lang}.json`, `dashboard/data/levels_${lang}.json`].map(p => new URL(p, ROOT));
    const data = JSON.parse(Deno.readTextFileSync(at[0])), over = JSON.parse(Deno.readTextFileSync(new URL(`tools/levels_overrides_${lang}.json`, ROOT)));
    const r = applyGuards(data, over), out = JSON.stringify(data);
    for (const url of at) Deno.writeTextFileSync(url, out);
    console.log(`${lang}: lowered (${r.moved.length}): ${r.moved.join(' ')}\n  not in the list: ${r.missing.join(' ')}\n  through another base word: ${r.other.join(' ')}`);
  }
}
