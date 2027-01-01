// Meanings one by one, most common first (since v0.68.0): tools/build_meaning_groups.js, withList and listOf in core/dict.js, meaningList in core/saved.js.
//   deno run --allow-read tools/test_bullets.js
import '../extension/core/i18n.js';
import '../extension/core/lemma_de.js';
import '../extension/core/lemma_es.js';
import '../extension/core/heard.js';
import '../extension/core/reflexive.js';
import '../extension/core/levels.js';
import '../extension/core/gloss.js';
import '../extension/core/reading.js';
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
  // die Kranke is also the plural and der Kranke with "der": its first line may not be only the woman (since v0.82.0).
  if (lang === 'de') {
    const kinds = w => dict.get(w) || [], both = x => kinds(x[0].toLowerCase()).some(u => u[0] === x[0] && u[1] === 'noun' && u[6] === 'm') && kinds(x[0].toLowerCase().replace(/e$/, '')).some(u => u[1] === 'adjective');
    const wrong = list => list.filter(x => x[1] === 'noun' && x[2] === 'f' && /e$/.test(x[0]) && both(x) && /\b(woman|female|girl|lady)\b/.test(x[4].split(' | ')[0]) && !/\b(person|people)\b/.test(x[4].split(' | ')[0])).map(x => x[0]);
    is('die Kranke is not only a woman', wrong(Object.values(out).flat()), []);
    is('the check finds one', wrong([['Kranke', 'noun', 'f', '', 'sick woman'], ['Kranke', 'noun', 'f', '', 'sick person'], ['Autorin', 'noun', 'f', '', 'female author']]), ['Kranke']);
  }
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
is('level 5', [(await lists('de', 'Gleichgesinnte'))[0][0], (await lists('es', 'mordida'))[0], (await lists('es', 'llavero'))[0]],
  ['like-minded person, kindred spirit', ['bite', 'bribe (Mexico)'], ['keychain, key ring', 'key holder, key rack']]);
is('Spanish, a form with pronouns', (await lists('es', 'dámelo'))[0][0], 'to give, to hand over');
is('no line for it: the dictionary, without labels', (await D.withList('de', [{ word: 'Xyz', pos: 'noun', gloss: 'a; b', senses: ['(transitive, colloquial) first thing [with auf]', 'First thing', '(dated): second thing.', '(only a note)'] }]))[0].list, ['first thing', 'second thing']);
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

// ---------- meanings, cleaned up (since v0.75.0) ----------
const dicts = (words, lines = {}) => globalThis.LombDict.create(async p => /^meanings_/.test(p) ? lines : /^(de|es)\/\d+\.json$/.test(p) ? words : file(p).catch(() => ({})), async () => null);
// Verbs with sich (se): the lines with that label, without it; the plain verb keeps all.
const selves = async (lang, word) => (await D.withList(lang, (await D.lookup(lang, word)).uses)).filter(u => u.pos === 'verb').map(u => u.list);
is('bewerben keeps every line', (await selves('de', 'bewerben'))[0], ['(sich) to apply', 'to advertise, to promote']);
is('sich bewerben has its own', await D.savedList('de', 'sich bewerben', 'apply'), ['to apply']);
is('sich bewerben, saved with an older meaning', await D.savedList('de', 'sich bewerben', 'something older'), ['to apply']);
is('sich bewerben in a line', (await D.withList('de', (await D.lookup('de', 'bewerbe', 'Ich bewerbe mich morgen.', false, 5)).uses))[0].list, ['to apply']);
is('no line with sich: its short meaning, one by one', await D.savedList('de', 'sich xyzen', 'a; b (of the four), c'), ['a', 'b, c']);
is('… saved with an older one: today\'s', await D.savedList('de', 'sich erkälten', 'older'), await D.savedList('de', 'sich erkälten', 'catch a cold'));
is('acercarse has the lines with (se)', (await D.savedList('es', 'acercarse', 'x')).some(x => /^\(/.test(x)), false);
is('abonarse, only a line of abonar', await D.savedList('es', 'abonarse', 'x'), (await selves('es', 'abonar'))[0].filter(x => x.startsWith('(se)')).map(x => x.slice(5)));
is('… and in a line', (await D.withList('es', (await D.lookup('es', 'acerco', 'Me acerco a la casa.', false, 5)).uses))[0].list, await D.savedList('es', 'acercarse', 'x'));
// Saved with a meaning that is not there today.
const old = (lang, word, gloss, gender = '', line = '') => D.savedList(lang, word, gloss, { gender, text: word, line });
is('only one entry of its kind: today\'s meanings', await old('de', 'leise', 'an older one'), await D.savedList('de', 'leise', (await D.lookup('de', 'leise')).uses[0].gloss));
is('the gender decides', [await old('de', 'Leiter', 'older', 'f'), (await old('de', 'Leiter', 'older', 'm'))[0]], [['ladder'], 'leader, director, manager']);
is('a noun saved without its gender, the only entry', await old('de', 'Feuerwehr', 'older'), ['fire department, firefighters']);
is('a gender the word does not have: the old one stays', await old('de', 'Leiter', 'older', 'n'), null);
is('a word of the old meaning decides', await old('de', 'laut', 'according to somebody'), ['according to']);
is('saved before we corrected its meaning: the correction', await old('de', 'Person', 'person; someone who is not proper company', 'f'), ['person']);
is('one of today\'s meanings is not an old one: it stays', [await old('de', 'Bank', 'bench', 'f'), await old('de', 'leise', 'quiet; faint'), await old('es', 'banco', 'bench', 'm')], [null, null, null]);
{
  const Y = dicts({ frob: [['frob', 'pronoun', 'any', ['any, every']], ['frob', 'adjective', 'red', ['red']], ['frob', 'adverb', 'soon', ['soon']]] }, { frob: [['frob', 'adjective', '', 'red', 'red, reddish | glowing']] });
  is('several fit: the one in our list', await Y.savedList('de', 'frob', 'any, every', { gender: '', text: 'frob', line: '' }), ['red, reddish', 'glowing']);
}
is('its line decides', await old('de', 'laut', 'older', '', 'Die Musik ist laut.'), ['loud, noisy']);
is('not clear: the old one stays', await old('de', 'laut', 'older'), null);
// No explanations, nothing cut off, at most four.
is('an explanation goes, a word or two stay', ['answer (a reply given in writing to a question)', 'to kick (a ball)', 'to hang (clothes) (up)'].map(S.tidy), ['answer', 'to kick (a ball)', 'to hang (clothes) (up)']);
is('cut off: the last part goes', S.tidy('to bring, to carry, to fetch from some far…'), 'to bring, to carry');
is('cut off inside brackets', S.tidy('to win, to beat (a rival or an enemy…'), 'to win, to beat');
is('one part only, cut off: without the broken end', S.tidyAll(['a kind of bread made of the…']), ['a kind of bread made']);
is('a comma in brackets does not part them', S.tidy('to serve (food, drinks), to wait'), 'to serve (food, drinks), to wait');
is('at most four', S.tidy('a, b, c, d, e, f'), 'a, b, c, d');
is('none twice', S.tidyAll(['walk', 'Walk (going on foot somewhere)', 'stroll']), ['walk', 'stroll']);
for (const lang of ['de', 'es']) {
  const cut = [];
  for (const { name } of Deno.readDirSync(`extension/dict/${lang}`)) if (/^\d+\.json$/.test(name)) for (const v of Object.values(JSON.parse(read(`extension/dict/${lang}/${name}`)))) for (const u of v)
    if (u[2]) { const l = globalThis.LombDict.listFrom(u[3], u[2]); if (!l.length || l.some(x => x.endsWith('…') || x.length > 110)) cut.push(u[0]); }
  is(lang + ': the whole dictionary, nothing cut off', cut.slice(0, 5), []);
}
// "gerund of …" is no meaning.
is('what is a label', ['gerund of fraben', 'agent noun of fraben', 'inflection of fraben:', 'synonym of Frab (“a thing”)', 'nominalization of frab: something frab', 'a form of child care', 'edge of town'].map(x => { const l = S.labelOf(x); return l && [l.tag, l.base, l.rest]; }),
  [['gerund', 'fraben', ''], ['agent noun', 'fraben', ''], ['inflection', 'fraben', ''], ['synonym', 'Frab', ''], ['nominalization', 'frab', 'something frab'], null, null]);
const X = dicts({ fraber: [['Fraber', 'noun', 'agent noun of fraben', ['agent noun of fraben'], 0, 0, 'm']], fraben: [['fraben', 'verb', 'frab; stir', ['to frab', 'to stir']]], frabes: [['Frabes', 'noun', 'nominalization of frab: something frab', ['nominalization of frab: something frab'], 0, 0, 'n']],
  frabung: [['Frabung', 'noun', 'agent noun of fraben', ['agent noun of fraben', 'spoon'], 0, 0, 'f']] });
is('the meanings of the word it comes from', await X.savedList('de', 'Fraber', 'agent noun of fraben'), ['to frab', 'to stir']);
is('a real meaning goes first', [await X.savedList('de', 'Frabung', 'agent noun of fraben'), await X.savedList('de', 'Frabes', 'nominalization of frab: something frab')], [['spoon'], ['something frab']]);
is('saved as a gerund, a form today', await old('de', 'Wandern', 'gerund of wandern', 'n'), ['to hike, to go trekking', 'to wander, to migrate, to move spontaneously, to end up (somewhere)']);
for (const [lang, want] of [['en', 'gerund of <b>fraben</b>'], ['de', 'Gerundium von <b>fraben</b>'], ['es', 'gerundio de <b>fraben</b>']]) { I.setLang(lang); is(lang + ': the label, small behind the word', S.formNoteBold({ text: 'Fraben', short_gloss: 'gerund of fraben' }).replace(/<\/?div[^>]*>/g, ''), want); }
I.setLang('en');
is('no label for a real meaning', S.formNoteBold({ text: 'Frab', short_gloss: 'spoon' }), '');
// What the page asks for.
is('what is asked for a saved word', S.listKey({ text: 'ziehe mich um', base: 'sich umziehen', short_gloss: 'x', occurrences: [{ cue_text: 'Ich  ziehe\nmich um.' }] }), ['sich umziehen', 'x', '', 'ziehe mich um', 'Ich ziehe mich um.']);

// ---------- shown ----------
const html = (r, max) => S.bulletsHtml(r, max);
is('a phrase: one line', html({ short_gloss: 'a; b', phrase: true }), 'a; b');
is('a verb with sich: bullets, as every word', [{ self: 'sich' }, { base: 'sich umziehen', verb: 'umziehen' }, { base: 'acordarse', verb: 'acordar' }].map(x => (html({ short_gloss: 'a; b', ...x }).match(/<li>/g) || []).length), [2, 2, 2]);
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
// ---------- an opened word on My Words (since v0.88.0) ----------
is('the explanation a short line leaves out', S.noteFor('stadium', ['(informal) stadium (a venue for sporting events)']), 'a venue for sporting events');
is('only of the same meaning', S.noteFor('stadium', ['sports hall (a large hall for indoor sports)']), '');
is('the first definition with this meaning decides', S.noteFor('bus', ['bus (vehicle)', 'bus (on a computer mainboard)']), '');
is('a short one stays in the line, no sign', S.noteFor('court (law)', ['court (law)']), '');
is('a cut one says nothing', S.noteFor('stadium', ['stadium (a venue for sporting …)']), '');
I.setLang('en');
is('one meaning has a dot too', S.meaningsHtml({ text: 'x', lang: 'de', short_gloss: 'fire department' }), '<ul class="lomb-means"><li>fire department</li></ul>');
is('the sign, with safe text', S.meaningsHtml({ text: 'x', lang: 'de', short_gloss: 'x' , list: ['tip', 'top'] }, { top: 'a "very" <b>high</b> place' }), '<ul class="lomb-means"><li>tip</li><li>top <button type="button" class="mean-note" data-note="a &quot;very&quot; &lt;b&gt;high&lt;/b&gt; place" aria-label="Explanation: a &quot;very&quot; &lt;b&gt;high&lt;/b&gt; place">i</button></li></ul>');
console.log(`${n - bad} of ${n} passed`);
if (bad) Deno.exit(1);
