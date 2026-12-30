// Meanings one by one, most common first (since v0.68.0): tools/build_meaning_groups.js, withList and listOf in core/dict.js, meaningList in core/saved.js.
//   deno run --allow-read tools/test_bullets.js
import '../extension/core/i18n.js';
import '../extension/core/lemma_de.js';
import '../extension/core/lemma_es.js';
import '../extension/core/levels.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
import '../extension/core/reports.js';
import { build } from './build_meaning_groups.js';
const read = p => Deno.readTextFileSync(p), file = async p => JSON.parse(read(`extension/dict/${p}`));
const S = globalThis.LombSaved, I = globalThis.LombI18n;
let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`FAIL ${what}\n  got    ${JSON.stringify(got)}\n  wanted ${JSON.stringify(want)}`); } };

// ---------- the lists ----------
const LINES = ['# note', 'Band\tnoun\tm\t\tvolume', 'Band\tnoun\tn\t\ttape, ribbon | bond', 'weg\tadverb\t\tgone\tgone | away', 'weg\tadverb\t\toff\toff', 'Nix\tnoun\tm\t\tnothing'];
const E = { bandM: ['Band', 'noun', 'volume; book', [], 0, 0, 'm'], bandN: ['Band', 'noun', 'tape', [], 0, 0, 'n'], w1: ['weg', 'adverb', 'gone', []], w2: ['weg', 'adverb', 'off', []] };
const one = build(LINES, new Map([['band', [E.bandM, E.bandN]], ['weg', [E.w1, E.w2]]])), two = build(LINES, new Map([['weg', [E.w2, E.w1]], ['band', [E.bandN, E.bandM]]]));
is('entries in another order: every meaning stays with its word', two.out, one.out);
is('der Band and das Band', one.out.band.map(x => [x[2], x[4]]), [['m', 'volume'], ['n', 'tape, ribbon | bond']]);
is('a line without its word is left out and listed', one.left.length, 1);
is('two entries that look the same: neither is used', build(['weg\tadverb\t\t\tgone'], new Map([['weg', [E.w1, E.w2]]])).left.length, 1);
is('a verb has its meaning with sich where a noun has its gender', build(['ab\tverb\t\t\tto x'], new Map([['ab', [['ab', 'verb', 'x', [], 0, 0, [['y', []], 0]]]]])).left, []);
for (const lang of ['de', 'es']) {
  const dict = new Map();
  for (const { name } of Deno.readDirSync(`extension/dict/${lang}`)) if (/^\d+\.json$/.test(name)) for (const [k, v] of Object.entries(JSON.parse(read(`extension/dict/${lang}/${name}`)))) dict.set(k, v);
  const { out, left } = build(read(`tools/meanings_${lang}.tsv`).split(/\r?\n/), dict), all = Object.values(out).flat().map(x => x[4].split(' | '));
  is(lang + ': every line has its word', left, []);
  is(lang + ': the file is the built one', await file(`meanings_${lang}.json`), out);
  is(lang + ': never more than four, none empty, none twice', all.filter(l => l.length > 4 || l.some(x => !x.trim() || /[|#\t]/.test(x)) || new Set(l).size !== l.length), []);
}

// ---------- a lookup ----------
const D = globalThis.LombDict.create(file, async () => null);
const lists = async (lang, word, line) => { const r = await D.lookup(lang, word, line); return (await D.withList(lang, r.uses)).map(u => u.list); };
is('one meaning', (await lists('de', 'Feuerwehr'))[0], ['fire department, firefighters']);
is('four meanings', (await lists('de', 'abstimmen'))[0], ['to vote', 'to run something by someone', 'to adjust, to match', '(sich) to coordinate, to agree']);
is('der Band, das Band, die Band', (await lists('de', 'Band')).map(l => l[0]).sort(), ['modern music band', 'ribbon, tape, band', 'volume (of a book series)']);
is('a form has the meanings of its base word', (await lists('de', 'ging'))[0], (await lists('de', 'gehen'))[0]);
is('our own correction wins', (await lists('de', 'Platz'))[0], ['place', 'seat', 'square']);
is('a compound keeps its line', (await lists('de', 'Krämerbrücke'))[0], undefined);
is('Spanish', (await lists('es', 'piloto'))[0], ['pilot', 'race car driver', 'indicator light']);
is('Spanish, a form with pronouns', (await lists('es', 'dámelo'))[0][0], 'to give, to hand over');
is('no line for it: the dictionary, without labels', (await D.withList('de', [{ word: 'Xyz', pos: 'noun', gloss: 'a; b', senses: ['(transitive, colloquial) first thing [with auf]', 'First thing', '(dated): second thing.', '(only a note)'] }]))[0].list, ['first thing', 'second thing', '(only a note)']);
is('no definitions: the short meaning', (await D.withList('de', [{ word: 'Xyz', pos: 'noun', gloss: 'a; b', senses: [] }]))[0].list, ['a', 'b']);
is('no meaning at all', (await D.withList('de', [{ word: 'Xyz', pos: 'noun', gloss: '', senses: [] }]))[0].list, undefined);
is('"constructor" finds nothing', await D.listOf('de', 'constructor', 'x'), null);
const none = globalThis.LombDict.create(p => p.startsWith('meanings_') ? Promise.reject(new Error('missing')) : file(p), async () => null);
is('saved, without a line in the file: the dictionary', (await D.savedList('es', 'casar', (await D.lookup('es', 'casar')).uses[0].gloss)).length > 0, true);
is('saved with an older meaning: null', await D.savedList('de', 'Feuerwehr', 'something else'), null);
is('without the file: the dictionary', (await none.withList('es', (await none.lookup('es', 'casa')).uses))[0].list.length > 0, true);
// A saved word: only when its stored meaning is still today's.
const gloss = (await D.lookup('de', 'Feuerwehr')).uses[0].gloss;
is('saved word', await D.listOf('de', 'Feuerwehr', gloss), ['fire department, firefighters']);
is('saved with an older meaning: that one stays', await D.listOf('de', 'Feuerwehr', 'something else'), null);

// ---------- shown ----------
const html = (r, max) => S.bulletsHtml(r, max);
is('a phrase, a verb with sich: one line', [html({ short_gloss: 'a; b', phrase: true }), html({ short_gloss: 'a; b', self: 'sich' }), html({ short_gloss: 'a; b', base: 'sich umziehen', verb: 'umziehen' })], ['a; b', 'a; b', 'a; b']);
is('a verb in two pieces: its meanings', (html({ short_gloss: 'a; b', base: 'umziehen', verb: 'umziehen' }).match(/<li>/g) || []).length, 2);
is('as text', S.meaningText({ short_gloss: 'x', list: ['a, b', 'c'] }), 'a, b; c');
is('one meaning: no bullet', html({ short_gloss: 'x', list: ['a, b'] }), 'a, b');
is('two', html({ short_gloss: 'x', list: ['a', 'b <i>'] }), '<ul class="lomb-means"><li>a</li><li>b &lt;i&gt;</li></ul>');
is('at most two', (html({ short_gloss: 'x', list: ['a', 'b', 'c'] }, 2).match(/<li>/g) || []).length, 2);
is('a compound', html({ short_gloss: 'shop + bridge', parts: [{ word: 'A', gloss: 'shop' }, { word: 'B', gloss: 'bridge' }] }).includes('shop + bridge'), true);
I.setLang('es');
if (I.lang === 'es') {
  const r = { short_gloss: 'use', list: ['use', 'mission'], meanings: { es: { short: 'uso; misión', src: 'dict', full: 'uso, empleo; misión; entrada' } } };
  is('in the user\'s language', S.meaningList(r), ['uso, empleo', 'misión', 'entrada']);
  is('definitions in the learned language', S.meaningList({ lang: 'es', short_gloss: 'x', meanings: { es: { short: 'x', src: 'dict', full: 'sacar; quitar · obtener' } } }), ['sacar; quitar', 'obtener']);
  is('by a machine: marked once', (html({ short_gloss: 'x', meanings: { es: { short: 'uno; dos', src: 'mt' } } }).match(/lomb-literal/g) || []).length, 1);
} else { bad++; console.log('FAIL the interface language did not change'); }
// The flag says what was on the screen.
is('flag', globalThis.LombReports.shownOf({ found: true, uses: [{ pos: 'noun', gloss: 'old', list: ['a', 'b'] }] }).meaning, 'a; b');
is('flag from the small box', globalThis.LombReports.shownOf({ found: true, uses: [{ pos: 'noun', gloss: 'old', list: ['a', 'b', 'c'] }, { pos: 'verb', gloss: 'x' }] }, 2).readings.map(r => r.gloss), ['a; b', 'x']);
console.log(`${n - bad} of ${n} passed`);
if (bad) Deno.exit(1);
