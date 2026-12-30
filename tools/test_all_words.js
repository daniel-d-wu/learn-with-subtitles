// Every word of level 1 to 5, German and Spanish, through the code that shows its meanings (since v0.76.0): none without a meaning, none that only
// says "synonym of …", none cut off, no long explanation in brackets. A bug somebody finds in one word becomes a rule here, so that it is
// looked for in all of them. deno run --allow-read tools/test_all_words.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'levels', 'gloss', 'reading', 'dict', 'saved']) await import(new URL(`../extension/core/${f}.js`, import.meta.url).href);
const files = {}, load = p => files[p] ??= Deno.readTextFile(new URL('../extension/dict/' + p, import.meta.url)).then(JSON.parse);
const D = LombDict.create(load, async () => null), S = LombSaved;
const GRAMMAR = /^(\(.*?\) ?)?(an? )?(gerund|agent noun|verbal noun|nominali[sz]ation|inflection|(past|present) participle|plural|genitive|dative|form(?= of (?!address))|diminutive|female equivalent|feminine( equivalent)?|synonym|alternative (form|spelling)|obsolete (form|spelling)|misspelling|abbreviation|initialism|ellipsis|clipping|superlative|comparative) of\b/i;
const open = x => (x.match(/\(/g) || []).length !== (x.match(/\)/g) || []).length;
const RULES = {
  'no meaning': list => !list.length,
  'grammar instead of a meaning': list => list.some(x => GRAMMAR.test(x)),
  'cut off': list => list.some(x => /…$/.test(x) || open(x)),
  // Our own lists (dict/meanings_*.json) may have a short hint: "channel (TV or online)".
  'an explanation in brackets': (list, ours) => list.some(x => !ours.has(x) && /\((?:[^)]*\s){2,}/.test(x)),
};
let bad = 0, words = 0;
// The rules find what they are for.
for (const [rule, list] of [['no meaning', []], ['grammar instead of a meaning', ['Synonym of befreien']], ['cut off', ['to go, to …']], ['cut off', ['ball (a round']], ['an explanation in brackets', ['ball (a round thing to throw)']]])
  if (!RULES[rule](list, new Set())) { bad++; console.log('FAIL the rule finds nothing:', rule); }
for (const lang of ['de', 'es']) {
  const found = {}, ours = new Set(Object.values(await load(`meanings_${lang}.json`)).flat().flatMap(x => String(Array.isArray(x) ? x[4] : '').split(' | ')));
  for (const [w, b] of Object.entries((await load(`levels_${lang}.json`)).bases)) {
    if (b.group === 'Rare') continue;
    words++;
    const r = await D.lookup(lang, w, ''), u = r.found && r.uses ? (await D.withList(lang, r.uses))[0] : null;
    const list = u ? (S.meaningList(Object.assign({}, u, { text: w, lang, short_gloss: u.gloss })) || [u.gloss]).filter(Boolean) : [];
    for (const [rule, is] of Object.entries(RULES)) if (is(list, ours)) (found[rule] ??= []).push(`${w} = ${list.join(' • ')}`);
  }
  for (const [rule, l] of Object.entries(found)) { bad += l.length; console.log(`FAIL ${lang}, ${rule}: ${l.length}\n  ${l.slice(0, 12).join('\n  ')}`); }
}
console.log(`${words} words, ${bad} failed`);
if (bad || words < 30000) Deno.exit(1);
