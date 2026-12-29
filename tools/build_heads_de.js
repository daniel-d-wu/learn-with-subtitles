// Which gender do compounds have whose last word has several? "Leiter" is die (ladder) or der (manager), "Kunde" der (customer) or die
// (lore). Counted over the compounds the dictionary knows, for those it doesn't (core/dict.js compound). No list by hand.
//   "f"  = at least 5 known compounds and 95 % of them agree: Heilkunde, Erdkunde … -> die
//   "m?" = only the most frequent one (at least 3 compounds): it is shown first, but no color without an article
// Reads extension/dict/de/*.json, writes extension/dict/heads_de.json. Run after build_dict_de.js:
//   deno run --allow-read --allow-write tools/build_heads_de.js
const DICT = new URL('../extension/dict/', import.meta.url), MIN = 5, AGREE = .95, LIKELY = 3;
const words = new Set(), nouns = new Map();                    // "leiter" -> Set { f, m }
for (const f of Deno.readDirSync(new URL('de/', DICT))) {
  for (const [key, uses] of Object.entries(JSON.parse(Deno.readTextFileSync(new URL('de/' + f.name, DICT))))) {
    if (!Array.isArray(uses)) continue;
    words.add(key);
    for (const [word, pos, , , base, , gender] of uses) if (pos === 'noun' && gender && !base && word[0] !== word[0].toLowerCase()) {
      if (!nouns.has(key)) nouns.set(key, new Set());
      for (const x of gender.split('|')) nouns.get(key).add(x);
    }
  }
}
const known = part => part.length > 2 && words.has(part);
const heads = new Map();                                       // "leiter" -> { all: 30, f: 9, m: 21 }
for (const [word, genders] of nouns) {
  if (genders.has('pl') || !/^\p{Ll}+$/u.test(word)) continue;
  // The longest last word that is a noun, after a first part that is a word too, with or without its joining letters.
  for (let i = 3; i <= word.length - 3; i++) {
    const last = word.slice(i), first = word.slice(0, i);
    if (!nouns.has(last) || ![first, first.replace(/e?s$/, ''), first.replace(/e?n$/, '')].some(known)) continue;
    if (nouns.get(last).size > 1) {
      const c = heads.get(last) || heads.set(last, { all: 0 }).get(last);
      c.all++;
      for (const x of genders) c[x] = (c[x] || 0) + 1;         // Oberkiefer, der or das: counts, but not for die
    }
    break;
  }
}
const out = {};
for (const [last, { all, ...count }] of [...heads].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
  const [[gender, n], second] = Object.entries(count).sort((a, b) => b[1] - a[1]);
  if (all >= MIN && n / all >= AGREE) out[last] = gender;
  else if (all >= LIKELY && (!second || n > second[1])) out[last] = gender + '?';
}
Deno.writeTextFileSync(new URL('heads_de.json', DICT), '{\n' + Object.entries(out).map(([k, v]) => `"${k}":"${v}"`).join(',\n') + '\n}\n');
console.log(Object.keys(out).length + ' last words, ' + Object.values(out).filter(v => v.length === 1).length + ' of them sure');
