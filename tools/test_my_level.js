// Checks the "Your tier" setting (extension/core/my_level.js).
//   deno run --allow-read tools/test_my_level.js
import '../extension/core/i18n.js';
import '../extension/core/my_level.js';
const I = globalThis.LombI18n, M = globalThis.LombMyLevel;
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };
const plain = h => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
M.set(undefined);
check('nothing stored: not chosen', [M.choiceFor('de'), M.myLevelFor('de'), M.infoText('de')], [null, null, '']);
let map = M.withChoice(undefined, 'de', '3'); map = M.withChoice(map, 'es', 'estimate'); M.set(map);
check('one level per language', [map, M.myLevelFor('de')], [{ de: '3.1', es: 'estimate' }, '3.1']);
check('"estimate": no level yet, and a line that says so', [M.choiceFor('es'), M.estimateLevel('es'), M.myLevelFor('es'), /Coming soon/.test(M.infoText('es')), M.infoText('de')], ['estimate', null, null, true, '']);
check('the dropdown reads "Estimating…" once chosen', [/selected>Estimating…/.test(M.optionsHtml('es')), /Estimating/.test(M.optionsHtml('de')), /label="3 Conversational · Follow everyday conversations"><option value="3.1" selected>3.1 more common words</.test(M.optionsHtml('de'))], [true, false, true]);
check('back to "not chosen" leaves the other language alone', M.withChoice(map, 'de', null), { es: 'estimate' });
check('unknown levels and languages are dropped', [M.clean({ de: '6', es: '2', fr: '3', x: 1 }), M.withChoice(map, 'de', '3.3'), M.clean(null)], [{ es: '2.1' }, { es: 'estimate' }, {}]);
check('languages to ask about', [M.languages('en', null), M.languages('en', 'es'), M.languages('de', 'de'), M.languages('de', null), M.languages('es', null), M.languages('en', 'fr')], [['de', 'es'], ['es', 'de'], ['de', 'es'], ['es'], ['de'], ['de', 'es']]);
check('first-run question: five tiers and the estimate', [...M.buttonsHtml().matchAll(/data-level="(\w+)"/g)].map(m => m[1]), ['1', '2', '3', '4', '5', 'estimate']);
check('first-run question: what you can follow, then the label', plain(M.buttonsHtml()).startsWith('|Recognize familiar words |Essential|Understand basic sentences |Everyday|'), true);
check('a level chosen before v0.30.0 becomes its tier', ['A1', 'A2', 'B1', 'B2', 'C1', 'estimate'].map(x => M.clean({ de: x }).de), ['1', '2.1', '3.1', '4.1', '5.1', 'estimate']);
check('a whole level (before v0.59.0) becomes its first sub-level', ['1', '2', '3', '4', '5', '1.2', '3.2', '5.3', '2.3'].map(x => M.clean({ es: x }).es), ['1', '2.1', '3.1', '4.1', '5.1', '1', '3.2', '5.3', undefined]);
check('the user picks 2.1 to 5.3, and 1', M.STEPS, ['1', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '5.1', '5.2', '5.3']);
check('the sub-levels in words', [['en', '5.2'], ['de', '2.1'], ['es', '4.2']].map(([l, s]) => { I.setLang(l); const x = M.nameOf(s) + ', ' + M.sayStep(s); I.setLang('en'); return x; }), ['5.2 Proficient, in between', '2.1 Alltag, häufigere Wörter', '4.2 Fluida, palabras menos frecuentes']);
{
  const html = x => { M.set({ de: x }); return M.chooserHtml('de', s => 'note ' + s); }, on = h => [...h.matchAll(/data-level="([\d.]+)" aria-pressed="(\w+)"/g)].map(m => m[1] + m[2]).join();
  check('Settings: only the chosen level is open', [on(html('3.2')), on(html('5.1')), on(html('1')), on(html(undefined))], ['3.1false,3.2true', '5.1true,5.2false,5.3false', '', '']);
  check('Settings: its row is the checked one, with its sentence', [/value="3" checked/.test(html('3.2')), html('3.2').includes('note 3.2'), (html('3.2').match(/checked/g) || []).length, html(undefined).includes('checked')], [true, true, 1, false]);
  check('Settings: the estimate', [/Estimating…/.test(html('estimate')), /data-level="estimate"/.test(html('1'))], [true, true]);
}
const title = (lang, langs, l) => { I.setLang(lang); const x = plain(M.titleHtml(langs, l, 'learn')); I.setLang('en'); return x; };
check('title', [title('en', ['de'], 'de'), title('de', ['es'], 'es'), title('es', ['de'], 'de'), title('en', ['de', 'es'], 'es')], ['Your level in German', 'Deine Stufe in Spanisch', 'Tu nivel de alemán', 'Your level in |German|Spanish|']);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
