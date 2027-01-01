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
  ['gehen', 'gehen', '1'], ['ging', 'gehen', '1'], ['gegangen', 'gehen', '1'], ["geht's", 'gehen', '1'], ['Haus', 'Haus', '1'], ['Häuser', 'Haus', '1'],
  ['der', 'der', '1'], ['dem', 'der', '1'], ['und', 'und', '1'], ['doch', 'doch', '1'], ['mir', 'ich', '1'], ['ohne', 'ohne', '1'],
  ['größeren', 'groß', '1'], ['heisst', 'heißen', '1'], ['Straße', 'Straße', '1'], ['hatten', 'haben', '1'], ['weiß', 'wissen', '1'], ['weiße', 'weiß', '1'],
  ['Spiel', 'Spiel', '1'], ['macht', 'machen', '1'], ['Liebe', 'Liebe', '1'], ['davon', 'davon', '1'], ['Stunden', 'Stunde', '1'], ['Wetter', 'Wetter', null],
  ['Berlin', null], ['Nürnberg', null], ['zwei', null], ['xyzzyq', null], ['zu Hause', null], ['', null],
]) {
  const r = at(w);
  check(`${w || '(empty)'} -> ${base || 'no level'}`, base ? r && r.base === base && r.source === 'rank' && (!band || r.band === band) : r === null, r);
}
const go = ['gehen', 'ging', 'gegangen'].map(w => { const r = at(w); return r.rank + r.group; });
check('gehen, ging, gegangen: same rank and group', new Set(go).size === 1, go);

const groups = data.cutoffs.map(x => x[0]), bridge = at('Brücke'), compound = at('Krämerbrücke');
check('Krämerbrücke: estimated from Brücke, the start of the next tier', compound && compound.source === 'compound' && compound.group === '3.1' && compound.base === 'Brücke' &&
  bridge.group === '2.1', compound);
const only = at('qwrtz', { known: true });
check('in the dictionary, not in the list: Rare', only && only.group === 'Rare' && only.source === 'dictionary_only', only);
const { title, badge, cardHtml } = globalThis.LombLevels, lamp = at('Unglück');
check('hover text: ranked', /^Conversational · rank \d,\d{3}$/.test(title(lamp)), title(lamp));
check('hover text: estimated from a compound', title(compound) === "Conversational · estimated from Brücke. This word isn't in our frequency list", title(compound));
check('hover text: dictionary only', title(only) === 'Rare · estimated: not in our frequency list', title(only));
check('dashed badge for estimates only', [compound, only].every(l => badge(l).includes('lomb-lv-est')) && !badge(lamp).includes('lomb-lv-est'));
const card = l => cardHtml(l).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
check('hover card: ranked', card(lamp).startsWith('Conversational Rank #' + lamp.rank.toLocaleString('en') + ' most common How often once every 60,000 words Range words 2,001 to 4,000 Based on'), card(lamp));
check('hover card: a form names its base word', /Base word gehen, all forms together/.test(card(at('ging'))) && !/Base word/.test(card(at('gehen'))), card(at('ging')));
check('hover card: basic words above the first ranks', /Range everyday word, always “Essential”/.test(card(at('desto'))), card(at('desto')));
// The steps above Tier 4: a word of each rank.
// The first word from this rank on whose level wasn't made easier by hand.
const byRank = Object.entries(data.bases).filter(([, x]) => x.group === data.cutoffs.find(([, max]) => max == null || x.rank <= max)[0]).sort((a, b) => a[1].rank - b[1].rank);
const atRank = n => at(byRank.find(([, x]) => x.rank >= n)[0]), shown = l => badge(l).replace(/<[^>]+>/g, '');
for (const [n, group, text] of [[8000, '4.2', 'Fluent'], [8001, '5.1', 'Proficient'], [9000, '5.1', 'Proficient'], [12000, '5.2', 'Proficient'], [15000, '5.3', 'Proficient'], [18500, '5.3', 'Proficient'], [20000, 'Rare', 'Rare']]) {
  const l = atRank(n); check(`rank ${n}: badge ${text}, hover ${group}`, l.group === group && shown(l) === text && card(l).startsWith(text + ' ') && card(l).includes('Range words '), [l, card(l)]);
}
const rare = atRank(20000);
check('hover card: rare', /^Rare Even native speakers may not know this word\. Don't worry about it\. Rank #/.test(card(rare)) && /Range words above 18,500/.test(card(rare)) && !/lomb-lvtip-scale/.test(cardHtml(rare)), card(rare));
check('rare badges are gray, others not', badge(rare).includes('lomb-lv-rare') && !badge(atRank(15000)).includes('lomb-lv-rare'));
const step = L.find('xyz' + atRank(16000).base.toLowerCase());
check('a compound of a 5.3 word is an estimate: Rare', step && step.source === 'compound' && step.group === 'Rare' && badge(step).includes('lomb-lv-est'), step);
check('nothing says C1+', !/C1\+/.test(text + read('../extension/core/i18n.js') + read('../extension/core/levels.js') + read('../dashboard/index.html') + read('../dashboard/notes/word-levels.html') + read('../README.md')));
check('hover card: estimates say so', card(compound).includes('last part, Brücke , and put it a little higher. Rank of Brücke #' + bridge.rank.toLocaleString('en')) && /Estimate/.test(card(compound)) && /Estimate .*probably rare\./.test(card(only)), [card(compound), card(only)]);
check('hover card: the user\'s own history', /You heard it 5 times in 2 videos/.test(card(Object.assign({}, lamp, { you: '5 times in 2 videos' }))));
const { noBadge } = globalThis.LombLevels;
check('no level: names and numbers', ['Berlin', 'zwei'].every(w => !L.find(w) && L.whyNone(w) === 'name'));
check('no level: not in the list', !L.find('Xqzw') && L.whyNone('Xqzw') === 'unlisted');
check('no level: "–" and the reason on hover', />–</.test(noBadge('unlisted')) && card({ none: 'unlisted' }) === '– Unranked not in our frequency list', card({ none: 'unlisted' }));
check('no level: names say so', card({ none: 'name', you: '3 times in 1 video' }) === '– Unranked Names, numbers and foreign words have no word level You heard it 3 times in 1 video', card({ none: 'name', you: '3 times in 1 video' }));
check('no browser tooltip on the badge', !/ title=/.test(badge(lamp)), badge(lamp));
check('no "≈" in a badge or hover text', ![lamp, compound, only].some(l => /≈/.test(badge(l))));
check('the base word from the dictionary helps', (at('xging', { base: 'gehen' }) || {}).base === 'gehen', at('xging', { base: 'gehen' }));

const fn = JSON.parse(read('levels_overrides_de.json')).function_words;
const notA1 = Object.entries(fn).flatMap(([b, f]) => [b, ...f.split(' ').filter(Boolean)]).filter(w => (at(w) || {}).group !== '1.1');
check('every function word is step 1.1', !notA1.length, notA1);
const over = JSON.parse(read('levels_overrides_de.json')), everyday = new Set([over.basic_topics, over.everyday, over.simple].flatMap(t => Object.values(t)).flatMap(s => s.split(' ')).flatMap(w => [at(w).base, at(w, { noun: /^[A-ZÄÖÜ]/.test(w) }).base]));
const wrong = Object.entries(data.bases).filter(([b, x]) => !(b.toLowerCase() in fn) && !everyday.has(b) && x.group !== data.cutoffs.find(([, max]) => max == null || x.rank <= max)[0]);
check('every other group follows the cutoffs', !wrong.length, wrong.slice(0, 5));
const lost = Object.values(data.forms).filter(b => !data.bases[b]);
check('every form leads to a listed base', !lost.length, lost.slice(0, 5));
check('the extension and the dashboard have the same file', read('../extension/dict/levels_de.json') === text);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
