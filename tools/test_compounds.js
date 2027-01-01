// German words put together from two parts (core/dict.js, compound) and what we wrote by hand about them (dict/compounds_de.json), since v0.84.0.
//   deno run -A tools/test_compounds.js
for (const f of ['i18n', 'heard', 'saved', 'lemma_de', 'lemma_es', 'reflexive', 'preps', 'levels', 'dict']) await import(`../extension/core/${f}.js`);
const files = {}, load = p => files[p] ??= Deno.readTextFile(new URL(`../extension/dict/${p}`, import.meta.url)).then(JSON.parse);
const L = globalThis.LombLevels.create(await load('levels_de.json'), 'de'), D = globalThis.LombDict.create(load, async () => L), C = await load('compounds_de.json');
let ok = 0, bad = 0;
const check = (what, pass, got) => { pass ? ok++ : bad++; if (!pass) console.log('FAIL', what, got === undefined ? '' : JSON.stringify(got)); };
const first = async (w, line = '') => { const r = await D.lookup('de', w, line); return r.found ? r.uses[0] : null; };

// [word, meaning, gender ('' = none), base]
for (const [w, want, gender, base] of [
  ['Fleischgericht', 'meat dish', 'n'], ['Nudelgerichte', 'pasta dish', 'n', 'Nudelgericht'], ['Gemüsegericht', 'vegetables + dish', 'n'], ['Bezirksgericht', 'district court', 'n'], ['Seegericht', 'lake + dish', 'n'],
  ['Kartoffelklöße', 'potato dumpling', 'm', 'Kartoffelkloß'], ['Grundidee', 'basic idea', 'f'], ['Hauptmotiv', 'main + motive', 'n'], ['Seeblick', 'lake + view, look', 'm'], ['Teeladen', 'tea + store', 'm'],
  ['Fahrverbote', 'driving ban', 'n', 'Fahrverbot'], ['Bahnreisende', 'railroad + traveler', ''], ['Projektleiterinnen', 'project + manager', 'f', 'Projektleiterin'], ['Sportlehrerin', 'gym teacher', 'f'], ['Sportlehrerinnen', 'gym teacher', 'f', 'Sportlehrerin'],
  ['Lehrerinnen', 'teach', 'f', 'Lehrerin'], ['Balkonrinnen', 'balcony + gutter', 'f'], ['Coverband', 'cover + band', 'f'], ['Seniorenalter', 'age', 'n'], ['Sicherheitsberater', 'security + consultant', 'm'],
  // Swiss spelling, and before 1996
  ['Bussgeld', 'fine', 'n', 'Bußgeld'], ['Fussgängerzone', 'pedestrian zone', 'f', 'Fußgängerzone'], ['Grossmutter', 'grandmother', 'f'], ['schiesst', 'shoot', '', 'schießen'], ['weisst', 'know', '', 'wissen'], ['äussert', 'utter', '', 'äußern'],
  // Names are not taken apart
  ['Karlsplatz', 'name', ''], ['Gartenbank', 'garden + bench', 'f'], ['Steinbänke', 'stone + bench', 'f'], ['Staatsbank', 'state + bank', 'f'], ['Kammergericht', 'chamber + court', 'n'], ['Bandkollege', 'band + coworker', 'm'], ['Winterbach', 'name', ''], ['Blumenberg', 'name', ''], ['Oberstdorf', 'name', ''], ['Kaufland', 'name', ''], ['Kartoffelberg', 'potato + mountain', 'm'], ['Marienkäfer', 'ladybird', 'm'],
]) {
  const u = await first(w); check(w, u && u.gloss.includes(want) && (u.gender || '') === gender && (base === undefined || (u.nounBase || u.base) === base), u && [u.gloss, u.gender, u.base]);
}
for (const w of ['Gabungen', 'gabungen', 'nothing', 'Questions']) check(`${w} is not taken apart`, !await first(w), await first(w));

// The file: every entry is of use and in the same form.
const short = x => x.split(',')[0].split(' ').length <= 3 && !/[()|…]/.test(x) && x === x.trim() && x;
for (const side of ['first', 'last']) for (const [k, [word, gloss]] of Object.entries(C[side])) {
  check(`${side} ${k}: at most three words`, short(gloss) && typeof word === 'string', gloss);
  check(`${side} ${k}: not refused as well`, !C.never[side].includes(k));
  if (k.length <= 3) check(`${side} ${k}: on the list of short parts`, [...C.shortFirst, ...C.shortLast, ...C.shortSmall].includes(k));
}
for (const [k, [word, kind, text]] of Object.entries(C.words)) {
  const all = text.split(' | ');
  check(`${k}: written like the word`, k === word.toLowerCase() && word[0] !== word[0].toLowerCase());
  check(`${k}: gender or part of speech`, /^(m|f|n|pl|noun|adverb)$/.test(kind), kind);
  check(`${k}: meanings`, all.length <= 4 && all.every(x => x && x === x.trim() && x.length <= 70 && !/[…|+]/.test(x)) && globalThis.LombSaved.once(all).length === all.length, text);
  const r = await D.lookup('de', word, ''); check(`${k}: this is what the box shows`, r.found && r.via === 'compound' && r.uses[0].gloss === all[0] && !r.uses[0].parts, r.via);
}
for (const n of C.names) { const w = n[0].toUpperCase() + n.slice(1); check(`${w}: a name has no level`, !L.find(w)); }
check('nothing is a name and a word', C.names.every(n => !Object.hasOwn(C.words, n)));

// The 6,000 most common nouns, each as a last part and as a first one: no meaning longer than three words, no gross and no velvet.
const data = await load('levels_de.json'); let n = 0;
const nouns = Object.entries(data.bases).filter(([w]) => w.length > 3 && w[0] !== w[0].toLowerCase()).sort((a, b) => a[1].rank - b[1].rank).slice(0, 6000).map(([w]) => w);
for (const w of nouns.flatMap(x => ['Lieblings' + x.toLowerCase(), 'Arbeits' + x.toLowerCase(), x + 'gruppe'])) {
  if (/samt|gros(gruppe)?$|^samtg/i.test(w) || ((await D.probe('de', w)) || []).length) continue;
  const r = await D.lookup('de', w, ''); if (!r.found || r.via !== 'compound') continue;
  n++;
  for (const u of r.uses) for (const p of u.parts || []) if (p.gloss.split(',')[0].split(' ').length > 3 || /^(a gross|gross|velvet|psalter|groove|rhinestone|Gheg)$/.test(p.gloss)) check(`${w}: ${p.word}`, false, p.gloss);
}
check('put-together words looked at', n > 12000, n);

// selbst- before a participle or an adjective, with every ending (since v0.85.0); before a plain verb form it is no word.
for (const [w, gloss, base] of [['selbstgestrichen', 'self + paint'], ['selbstgestrichene', 'self + paint', 'selbstgestrichen'], ['selbstgepflanztem', 'self + plant', 'selbstgepflanzt'], ['Selbstgepflanztes', 'self + plant', 'selbstgepflanzt'],
  // A noun among the word ends ("-backen": cheeks, "-kosten": costs) says nothing about a verb.
  ['selbstgebackene', 'self + bake', 'selbstgebacken'], ['selbstgebacken', 'self + bake'], ['selbstgekosteter', 'self + cost', 'selbstgekostet'], ['selbstgespielten', 'self + play', 'selbstgespielt'], ['selbstgegessenes', 'self + eat', 'selbstgegessen'], ['Hamsterbacken', 'hamster + cheek'],
  ['selbstgesponnene', 'self + spin', 'selbstgesponnen'], ['selbstgefällten', 'self + cut down', 'selbstgefällt'], ['selbstgezeichnetes', 'self + draw', 'selbstgezeichnet'], ['selbstgelernter', 'self + learn', 'selbstgelernt'],
  ['selbstgemachtes', 'self-made', 'selbstgemacht'], ['selbstkritisches', 'self-critical', 'selbstkritisch'], ['Selbstbedienung', 'self-service']]) {
  const r = await D.lookup('de', w, ''), u = r.found && r.uses[0];
  check(w, u && u.gloss.startsWith(gloss) && (u.base || undefined) === base && u.pos === (/Selbstbedienung|Hamster/.test(w) ? 'noun' : 'adjective'), JSON.stringify(u));
}
for (const w of ['selbstgehen', 'selbstgeh', 'selbstgut']) check(w + ' is not found', !(await D.lookup('de', w, '')).found);
console.log(`${ok} ok, ${bad} failed (${n} put-together words)`);
if (bad) Deno.exit(1);
