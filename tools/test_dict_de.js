// Checks the offline German dictionary and the base-word rules on known cases.
//   deno run --allow-read tools/test_dict_de.js extension/dict
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';

const dir = Deno.args[0] || 'extension/dict';
const D = globalThis.LombDict.create(async p => JSON.parse(await Deno.readTextFile(`${dir}/${p}`)));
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
  ["Fahrlehrer", "", "Lehrer"],
  ["aussehenden", "die gut aussehenden Autos", "aussehen"],   // participle + ending, not "Aussehen + der"
  ["reinfahren", "", "fahren"],                  // separable verb not in the dictionary
  ["Erste-Hilfe-Kurs", "", "Kurs"],
  ["Infos", "", "Info"],
  ["xyzzyq", "", null],
];
let ok = 0, bad = 0;
for (const [w, line, want, most] of CASES) {
  const t0 = performance.now();
  const r = await D.lookup('de', w, line);
  const ms = (performance.now() - t0).toFixed(1);
  const first = r.found ? JSON.stringify(r.uses[0]) : '';
  const pass = want === null ? !r.found : r.found && first.includes(want) && (!most || r.uses.length <= most);
  pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${w.padEnd(14)} ${ms.padStart(6)} ms  ${show(r)}`);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
