// Checks the Spanish word levels as the dashboard uses them (without the dictionary).
//   deno run --allow-read tools/test_levels_es.js
import '../extension/core/i18n.js';
import '../extension/core/levels.js';
const read = p => Deno.readTextFileSync(new URL(p, import.meta.url));
const text = read('../dashboard/data/levels_es.json'), data = JSON.parse(text), de = JSON.parse(read('../dashboard/data/levels_de.json'));
const L = globalThis.LombLevels.create(data, 'es'), { cardHtml } = globalThis.LombLevels;
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : '   got ' + JSON.stringify(got)}`); };
check('same bands and cutoffs as German', JSON.stringify(data.cutoffs) === JSON.stringify(de.cutoffs), data.cutoffs);
const fn = JSON.parse(read('levels_overrides_es.json')).function_words;
const notA1 = Object.entries(fn).flatMap(([b, f]) => [b, ...f.split(' ').filter(Boolean)]).filter(w => (L.find(w) || {}).group !== '1.1');
check('every function word is step 1.1', !notA1.length, notA1);
const over = JSON.parse(read('levels_overrides_es.json')), everyday = new Set([over.basic_topics, over.everyday].flatMap(t => Object.values(t)).flatMap(s => s.split(' ')).map(w => L.find(w).base));
const wrong = Object.entries(data.bases).filter(([b, x]) => !(b in fn) && !everyday.has(b) && x.group !== data.cutoffs.find(([, max]) => max == null || x.rank <= max)[0]);
check('every other group follows the cutoffs', !wrong.length, wrong.slice(0, 5));
const lost = Object.values(data.forms).filter(b => !data.bases[b]);
check('every form leads to a listed base', !lost.length, lost.slice(0, 5));
check('the extension and the dashboard have the same file', read('../extension/dict/levels_es.json') === text);
check('no level guessed from the end of a word (no compounds)', L.find('xqcasa') === null, L.find('xqcasa'));
check('accents count', L.baseOf('año') === 'año' && L.baseOf('ano') === 'ano' && L.baseOf('canción') === 'canción', [L.baseOf('año'), L.baseOf('ano')]);
check('hover card says Spanish', /in Spanish/.test(cardHtml(L.find('casa'))), cardHtml(L.find('casa')));
const g = JSON.parse(read('../dashboard/data/genders_es.json')).words;
check('genders', [g.libro, g.mano, g.estudiante, g.canciones, g.gafas, g.como].join() === 'm,f,mf,f+canción,fp,', [g.libro, g.mano, g.estudiante, g.canciones, g.gafas, g.como]);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
