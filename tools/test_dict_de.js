// Checks the offline German dictionary and the base-word rules on known cases.
//   deno run --allow-read tools/test_dict_de.js extension/dict
import '../extension/core/i18n.js';
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
import '../extension/core/levels.js';

const dir = Deno.args[0] || 'extension/dict';
const file = async p => JSON.parse(await Deno.readTextFile(`${dir}/${p}`));
const levels = globalThis.LombLevels.create(await file('levels_de.json'));
const D = globalThis.LombDict.create(file, async () => levels);
const show = r => !r.found ? '(not found)' :
  r.uses.map(u => `${u.pos} · ${u.base ? `${u.base}${u.tag ? ` (${u.tag})` : ''}: ` : ''}${u.gloss}`).join('  |  ') + `   [${r.via}]`;

// [word, line (or ''), text the first use must contain, (optional) most uses allowed]
const CASES = [
  ['lange', '', 'long'],
  ['Hause', 'Ich bin zu Hause.', 'Haus', 1],          // mid-sentence capital: the noun only
  ['Hause', 'Hause ist es schön.', 'Haus'],
  ['ranzuhalten', 'ich versuch mich ranzuhalten', 'ranhalten'],
  ['rangehalten', '', 'ranhalten'],
  ['halte', 'Ich halte mich ran.', 'ranhalten'],
  ['ran', 'Ich halte mich ran.', 'ranhalten'],
  ['halte', 'Ich halte das Glas.', 'halten'],
  ['kommt', 'Er kommt heute mit.', 'mitkommen'],
  ['mitkommt', 'dass er mitkommt', 'mitkommen'],
  ['hab', '', 'haben'],
  ['geht\'s', '', 'gehen'],
  ['nich', '', 'nicht'],
  ['größeren', '', 'groß'],
  ['Krämerbrücke', '', 'Krämer'],
  ['Hotelzimmern', '', 'hotel room'],          // listed in Wiktionary as a word of its own
  ['Hotelfrühstück', '', 'Hotel'],              // not listed: split
  ['Urlaubsfotos', '', 'Urlaub'],               // joining -s-, plural tail
  ['Bahnhofsklo', '', 'Bahnhof'],
  ['Stadtführung', '', 'Stadt'],
  ['versuch', 'ich versuch mich ranzuhalten', '"tag":null'],   // spoken "ich versuch(e)": no "imperative" label
  ['hielt', '', 'halten'],
  ["Lehrer", "", "teacher"],                     // "agent noun of lehren: … teacher" keeps its meaning
  ["Fahrlehrer", "", "driving instructor"],
  ["aussehenden", "die gut aussehenden Autos", "aussehen"],   // participle + ending, not "Aussehen + der"
  ["reinfahren", "", "fahren"],                  // separable verb not in the dictionary
  ["Erste-Hilfe-Kurs", "", "Kurs"],
  ["Infos", "", "Info"],
  ["xyzzyq", "", null],
  ['Gabungen', '', null],                        // caption error: not "Gabon + gene"
  ['gabungen', '', null],
  ['Berlinreise', '', 'Berlin + trip'],       // a name first, a common word of 5+ letters last
  ['Krämerbrücke', '', 'shopkeeper + bridge'],
  ['Stadtführung', '', 'city tour'],
  ['Kaffeemaschinenreparatur', '', 'coffeemaker + repair'],
  ['Dorfbad', '', 'village + bath'],             // short last part, common first part
];
let ok = 0, bad = 0;

// Nouns: [word, line, expected "gender[/form]" of the noun readings in order, what the first one shows]
const { nounFields, nounParts } = globalThis.LombSaved;
const NOUNS = [
  ['Tisch', '', 'm', 'der Tisch'],
  ['Lampe', '', 'f', 'die Lampe'],
  ['Haus', '', 'n', 'das Haus'],
  ['Häuser', '', 'n/plural', 'die Häuser (pl. of das Haus)'],
  ['Leute', '', 'pl', 'die Leute (pl.)'],
  ['See', '', 'm f', 'der See'],                         // lake, sea
  ['Leiter', '', 'f m', 'die Leiter'],                   // ladder, leader
  ['Joghurt', '', 'm|n', 'der/das Joghurt'],
  ['Meter', '', 'm', 'der Meter'],                       // "das Meter" is dated
  ['Bände', '', 'm/plural', 'die Bände (pl. of der Band)'],
  ['Bänder', '', 'n/plural', 'die Bänder (pl. of das Band)'],
  ['Mäuse', '', 'f/plural pl', 'die Mäuse (pl. of die Maus)'],
  ['Tische', '', 'm/plural', 'die Tische (pl. of der Tisch)'],
  ['Häusern', 'in den Häusern', 'n/case', 'Häusern (form of das Haus)'],    // not "die Häusern"
  ['Hause', 'Ich bin zu Hause.', 'n/case', 'Hause (form of das Haus)'],
  ['Angestellter', '', 'm/case', 'Angestellter (form of der Angestellte)'], // not "der Angestellter"
  ['Lämpchen', '', 'n', 'das Lämpchen'],
  ['Lehrerin', '', 'f', 'die Lehrerin'],
  ['Krämerbrücke', '', 'f', 'die Krämerbrücke'],         // compound: gender of the last part
  ['Urlaubsfotos', '', 'n/plural m/plural', 'die Urlaubsfotos (pl. of das Urlaubsfoto)'],
  ['Erste-Hilfe-Kurs', '', 'm', 'der Erste-Hilfe-Kurs'],
  ['Essen', 'Das Essen ist fertig.', 'n', 'das Essen'],
  ['essen', 'Wir wollen essen.', '', 'essen'],           // the verb
  ['lange', 'Das dauert lange.', '', 'lange'],
];
for (const [w, line, want, shows] of NOUNS) {
  const r = await D.lookup('de', w, line);
  const got = (r.uses || []).filter(u => u.gender).map(u => u.gender + (u.nounForm ? '/' + u.nounForm : '')).join(' ');
  const p = nounParts(nounFields(r.uses && r.uses[0]));
  const text = (p.article ? p.article + ' ' : '') + w + (p.note ? ` (${p.note})` : '');
  const pass = got === want && text === shows;
  pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} noun ${w.padEnd(16)} ${got.padEnd(14)} ${text}${pass ? '' : `   (wanted ${want} | ${shows})`}`);
}
for (const [w, line, want, most] of CASES) {
  const t0 = performance.now();
  const r = await D.lookup('de', w, line);
  const ms = (performance.now() - t0).toFixed(1);
  const first = r.found ? JSON.stringify(r.uses[0]) : '';
  const pass = want === null ? !r.found : r.found && first.includes(want) && (!most || r.uses.length <= most);
  pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${w.padEnd(14)} ${ms.padStart(6)} ms  ${show(r)}`);
}
// A compound whose last word is two words gives both, the likelier first (heads_de.json, tools/build_heads_de.js); one if the known ones agree.
for (const [word, want] of [['Fachbereichsleiter', 'm department + manager, f department + ladder'], ['Fachbereichsleitern', 'm department + manager, f department + ladder'], ['Krämerbrücke', 'f shopkeeper + bridge'], ['Vergnügungssteuer', /^f [^,]+$/]]) {
  const got = (await D.lookup('de', word, '', false, 5)).uses.map(u => u.gender + ' ' + u.gloss).join(', '), pass = want instanceof RegExp ? want.test(got) : got === want;
  pass ? ok++ : bad++;
  if (!pass) console.log('FAIL', word, 'got', got);
}
// A compound's last part decides what it is: a lowercase word cannot end in a noun.
for (const [w, want] of [['vestehen', ''], ['gabungen', ''], ['tischlampe', ''], ['Tischlampe', 'noun'], ['giftgrün', 'adjective'], ['eiskalt', 'adjective'], ['hellblau', 'adjective'], ['knallrot', 'adjective'], ['zuckersüß', 'adjective']]) {
  const r = await D.lookup('de', w, ''), got = r.found ? r.uses[0].pos : '', pass = got === want;
  pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${w.padEnd(14)} ${got || 'not found'} ${r.found ? r.via + ' ' + (r.uses[0].parts || []).map(p => p.word).join(' + ') : ''}`);
}
// "Did you mean…?" for words that were not found: at most 2, most common first.
for (const [w, want] of [
  ['Gabungen', 'Begabungen (talent)'], ['gabungen', 'Begabungen (talent)'],            // a prefix the captions lost
  ['Strase', 'Straße (street; carriageway) | Strafe (punishment; penalty)'],           // ß; one letter
  ['vestehen', 'verstehen'],                                                           // not "fest + Ehe"
  ['Vorfaht', 'Vorfahrt'], ['Schuhle', 'Schule'], ['xyzzyq', ''],
]) {
  const got = (await D.suggest('de', w)).map(s => `${s.word} (${s.gloss})`).join(' | ');
  const pass = want ? got.startsWith(want) : got === '';
  pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} did you mean: ${w.padEnd(12)} ${got || '(nothing)'}`);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
