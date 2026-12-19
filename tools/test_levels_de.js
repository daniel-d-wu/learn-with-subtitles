// Checks the word levels on known cases, the way the extension (with the dictionary) and the dashboard (without) look them up.
//   deno run --allow-read tools/test_levels_de.js
import '../extension/core/i18n.js';
import '../extension/core/levels.js';
const read = p => Deno.readTextFileSync(new URL(p, import.meta.url));
const text = read('../dashboard/data/levels_de.json'), data = JSON.parse(text);
const L = globalThis.LombLevels.create(data);
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : '   got ' + JSON.stringify(got)}`); };
const at = (w, opts) => L.find(w, opts);

// [word, base, band]   null = no level
for (const [w, base, band] of [
  ['gehen', 'gehen', 'A1'], ['ging', 'gehen', 'A1'], ['gegangen', 'gehen', 'A1'], ["geht's", 'gehen', 'A1'], ['Haus', 'Haus', 'A1'], ['Häuser', 'Haus', 'A1'],
  ['der', 'der', 'A1'], ['dem', 'der', 'A1'], ['und', 'und', 'A1'], ['doch', 'doch', 'A1'], ['mir', 'ich', 'A1'], ['ohne', 'ohne', 'A1'],
  ['größeren', 'groß', 'A1'], ['heisst', 'heißen', 'A1'], ['Straße', 'Straße', 'A1'], ['hatten', 'haben', 'A1'], ['weiß', 'wissen', 'A1'], ['weiße', 'weiß', 'A1'],
  ['Spiel', 'Spiel', 'A1'], ['macht', 'machen', 'A1'], ['Liebe', 'Liebe', 'A1'], ['davon', 'davon', 'A1'], ['Stunden', 'Stunde', 'A1'], ['Wetter', 'Wetter', null],
  ['Berlin', null], ['Nürnberg', null], ['zwei', null], ['xyzzyq', null], ['zu Hause', null], ['', null],
]) {
  const r = at(w);
  check(`${w || '(empty)'} -> ${base || 'no level'}`, base ? r && r.base === base && r.source === 'rank' && (!band || r.band === band) : r === null, r);
}
const go = ['gehen', 'ging', 'gegangen'].map(w => { const r = at(w); return r.rank + r.group; });
check('gehen, ging, gegangen: same rank and group', new Set(go).size === 1, go);

const groups = data.cutoffs.map(x => x[0]), bridge = at('Brücke'), compound = at('Krämerbrücke');
check('Krämerbrücke: estimated from Brücke, one group up', compound && compound.source === 'compound' && compound.group === 'B1.1' && compound.base === 'Brücke' &&
  groups.indexOf(compound.group) === groups.indexOf(bridge.group) + 1, compound);
const only = at('qwrtz', { known: true });
check('in the dictionary, not in the list: C1+', only && only.group === 'C1+' && only.source === 'dictionary_only', only);
const { title, badge, cardHtml } = globalThis.LombLevels, lamp = at('Lampe');
check('hover text: ranked', /^B1\.2 · rank \d,\d{3}$/.test(title(lamp)), title(lamp));
check('hover text: estimated from a compound', title(compound) === "B1.1 · estimated from Brücke. This word isn't in our frequency list", title(compound));
check('hover text: dictionary only', title(only) === 'C1+ · estimated: not in our frequency list', title(only));
check('dashed badge for estimates only', [compound, only].every(l => badge(l).includes('lomb-lv-est')) && !badge(lamp).includes('lomb-lv-est'));
const card = l => cardHtml(l).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
check('hover card: ranked', card(lamp).startsWith('B1.2 Fairly common typically learned at: Intermediate A1 A2 B1 B2 C1+ Rank #3,695 most common How often once every 60,000 words Level B1.2 words 2,801 to 4,000 Based on'), card(lamp));
check('hover card: a form names its base word', /Base word gehen, all forms together/.test(card(at('ging'))) && !/Base word/.test(card(at('gehen'))), card(at('ging')));
check('hover card: basic words above the A1 ranks', /Level A1 basic word, always A1/.test(card(at('desto'))), card(at('desto')));
check('hover card: last level has no end', /Level C1\+ words above 8,000/.test(card(at('Joghurt'))), card(at('Joghurt')));
check('hover card: estimates say so', /Estimate .*last part, Brücke , plus one step\. Rank of Brücke #1,394/.test(card(compound)) && /Estimate .*probably rare\./.test(card(only)), [card(compound), card(only)]);
check('hover card: the user\'s own history', /You heard it 5 times in 2 videos/.test(card(Object.assign({}, lamp, { you: '5 times in 2 videos' }))));
const { noBadge } = globalThis.LombLevels;
check('no level: names and numbers', ['Berlin', 'zwei'].every(w => !L.find(w) && L.whyNone(w) === 'name'));
check('no level: not in the list', !L.find('Xqzw') && L.whyNone('Xqzw') === 'unlisted');
check('no level: "–" and the reason on hover', />–</.test(noBadge('unlisted')) && card({ none: 'unlisted' }) === '– No level not in our frequency list', card({ none: 'unlisted' }));
check('no level: names say so', card({ none: 'name', you: '3 times in 1 video' }) === '– No level Names and numbers have no level You heard it 3 times in 1 video', card({ none: 'name', you: '3 times in 1 video' }));
check('no browser tooltip on the badge', !/ title=/.test(badge(lamp)), badge(lamp));
check('no "≈" in a badge or hover text', ![lamp, compound, only].some(l => /≈/.test(badge(l))));
check('the base word from the dictionary helps', (at('xging', { base: 'gehen' }) || {}).base === 'gehen', at('xging', { base: 'gehen' }));

const fn = JSON.parse(read('levels_overrides_de.json')).function_words;
const notA1 = Object.entries(fn).flatMap(([b, f]) => [b, ...f.split(' ').filter(Boolean)]).filter(w => (at(w) || {}).group !== 'A1');
check('every function word is A1', !notA1.length, notA1);
const wrong = Object.entries(data.bases).filter(([b, x]) => !(b.toLowerCase() in fn) && x.group !== data.cutoffs.find(([, max]) => max == null || x.rank <= max)[0]);
check('every other group follows the cutoffs', !wrong.length, wrong.slice(0, 5));
const lost = Object.values(data.forms).filter(b => !data.bases[b]);
check('every form leads to a listed base', !lost.length, lost.slice(0, 5));
check('the extension and the dashboard have the same file', read('../extension/dict/levels_de.json') === text);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
