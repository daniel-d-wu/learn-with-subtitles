// Checks the interface texts (extension/core/i18n.js): three languages, same placeholders, every key the code uses exists,
// and no English text left in the pages.
//   deno run --allow-read tools/test_i18n.js
import '../extension/core/i18n.js';
import '../extension/core/saved.js';
import '../extension/core/levels.js';
import '../extension/core/my_level.js';
const I = globalThis.LombI18n, { STRINGS, t } = I;
const read = p => Deno.readTextFileSync(new URL('../' + p, import.meta.url));
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };

const keys = Object.keys(STRINGS), holes = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
check('every text has three languages', keys.filter(k => STRINGS[k].length !== 3 || STRINGS[k].some(x => !x)), []);
check('same placeholders in every language', keys.filter(k => k !== 'lv.above' && new Set(STRINGS[k].map(holes)).size > 1), []);
check('HTML only in "html." texts', keys.filter(k => !k.startsWith('html.') && STRINGS[k].some(x => /<\w/.test(x))), []);
check('American spelling', keys.filter(k => /colour|behaviour|grey|favour|licence|centre|[a-z]{3}ise\b(?<!exercise|otherwise|precise|turquoise)/i.test(STRINGS[k][0])), []);

// Keys in the code: t('…'), tr('…'), tn('…'), data-i18n…="…", and quoted strings that look like a key.
const files = ['extension/core/saved.js', 'extension/core/preps.js', 'extension/core/levels.js', 'extension/core/colors.js', 'extension/core/my_level.js', 'extension/core/suggest.js', 'extension/core/hunters.js', 'extension/core/my_data.js', 'extension/popup/popup.js', 'extension/popup/popup.html',
  'extension/sites/youtube/youtube.js', 'extension/dashboard_bridge.js', 'dashboard/index.html', 'dashboard/levels_page.js'];
const used = new Set(), families = [...new Set(keys.map(k => k.split('.')[0]))].join('|');
for (const f of files) {
  const src = read(f);
  for (const m of src.matchAll(new RegExp(`['"]((?:html\\.)?(?:${families})\\.[\\w.+ -]*\\w\\+?)['"]`, 'g'))) used.add(m[1]);
  for (const m of src.matchAll(/data-i18n(?:-\w+)?="([^"]+)"/g)) used.add(m[1]);
}
const known = k => k in STRINGS || `${k}.one` in STRINGS;
check('every key in the code exists', [...used].filter(k => !known(k)), []);
// Keys put together at run time: 'pos.' + …, 'case.' + …, 'tag.' + …, 'csv.' + …, 'tier.' / 'freq.' + tier, 'rep.' + reason, 'look.' + look, 'color.' + color, 'concept.' + id, 'd.repWhere.' + where.
const csv = [...read('dashboard/index.html').matchAll(/rows = \[\[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => 'csv.' + x[1]));
check('every CSV column has a name', csv.filter(k => !(k in STRINGS)), []);
const built = /^(pos|case|tag|csv|rep|tier|freq|look|color|concept|d\.repWhere)\./;
check('no unused texts', keys.filter(k => !built.test(k) && !used.has(k) && !used.has(k.replace(/\.(one|other)$/, '')) && !['yourLang', 'undo', 'deleted', 'deleteTip', 'unknownLang'].includes(k)), []);

// What a German or Spanish speaker sees.
const { formNote, meaningHtml, nounHtml } = globalThis.LombSaved, { cardHtml, title } = globalThis.LombLevels;
const ging = { text: 'ging', base: 'gehen', form_tag: 'past' }, haus = { text: 'Häuser', gender: 'n', noun_form: 'plural', noun_base: 'Haus' };
const fange = { text: 'fange', base: 'anfangen', form_tag: 'with “an”' }, level = { group: '3.2', band: '3', base: 'Lampe', rank: 3695, zipf: 4.23, source: 'rank', from: 2801, to: 4000 };
const seen = lang => { I.setLang(lang); return [formNote(ging), formNote(haus), formNote(fange), formNote({ text: 'gehst', base: 'gehen' }), title(level),
  meaningHtml({ parts: [{ word: 'a', gloss: 'x' }, { word: 'b', gloss: 'y' }] }).replace(/<[^>]+>/g, ''), cardHtml(level).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').split(/ (Rank|Rang|Puesto) /)[0].trim(),
  I.num(1234), I.num(12345.6), I.date('2026-12-19'), I.langName('de-DE'), I.langName(''), I.tn('d.times', 1), I.tn('d.times', 1200), I.pos('Noun'), I.pos('suffix')]; };
check('English', seen('en'), ['past of gehen', 'pl. of das Haus', 'form of anfangen (with “an”)', 'form of gehen', 'Conversational · rank 3,695', 'x + y literal',
  'Conversational', '1,234', '12,346', '2026-12-19', 'German', 'Unknown language', '1 time', '1,200 times', 'noun', 'suffix']);
check('Deutsch', seen('de'), ['Präteritum von gehen', 'Pl. von „das Haus“', 'Form von anfangen (mit „an“)', 'Form von gehen', 'Gespräche · Rang 3.695', 'x + y wörtlich',
  'Gespräche', '1.234', '12.346', '19.12.2026', 'Deutsch', 'Unbekannte Sprache', '1-mal', '1.200-mal', 'Substantiv', 'suffix']);
check('Español', seen('es'), ['pasado de gehen', 'pl. de das Haus', 'forma de anfangen (con «an»)', 'forma de gehen', 'Conversacional · puesto 3695', 'x + y literal',
  'Conversacional', '1234', '12.346', '19/12/2026', 'Alemán', 'Idioma desconocido', '1 vez', '1200 veces', 'sustantivo', 'suffix']);
const short = lang => { I.setLang(lang); return ['2026-12-03', '2025-01-31', ''].map(x => I.shortDate(x, new Date('2026-12-31T12:00:00Z'))); };
check('short days, the year only when it is another one', [short('en'), short('de'), short('es')], [['Dec 3', 'Jan 31, 2025', ''], ['3. Dez.', '31. Jan. 2025', ''], ['3 dic', '31 ene 2025', '']]);
check('a noun is colored the same in every language', nounHtml('Haus', { gender: 'n' }), '<span class="lomb-g lomb-g-n">das Haus</span>');

// The hover box says what "pl." means at a noun that is only a plural; the lists, and normal plurals, stay as they were.
for (const [lang, want] of [['en', 'only plural, no der/die/das'], ['de', 'nur Plural, kein der/die/das'], ['es', 'solo plural, sin der/die/das']]) {
  I.setLang(lang);
  const text = (...x) => nounHtml(...x).replace(/<[^>]+>/g, '');
  for (const w of ['Leute', 'Eltern', 'Ferien']) check(`${w} in the box, ${lang}`, text(w, { gender: 'pl' }, true, true), `die ${w} ${want}`);
  check('Kinder in the box, ' + lang, text('Kinder', { gender: 'n', noun_form: 'plural', noun_base: 'Kind' }, true, true), 'die Kinder');
  check('in a list, ' + lang, text('Leute', { gender: 'pl' }, true), 'die Leute ' + t('form.pl'));
}
I.setLang('en');

// The user's language from stored settings and the browser.
for (const [name, s, browser, want] of [['chosen', { nativeLang: 'es' }, 'de', 'es'], ['old second line', { secondLang: 'en' }, 'de', 'en'], ['old second line, dropped language', { secondLang: 'fr' }, 'es-MX', 'es'],
  ['nothing stored', undefined, 'de-AT', 'de'], ['browser language we do not have', {}, 'fr', 'en']]) check(`your language: ${name}`, I.nativeOf(s, browser), want);
I.setLang('xx'); check('unknown language: English', t('undo'), 'Undo');
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
