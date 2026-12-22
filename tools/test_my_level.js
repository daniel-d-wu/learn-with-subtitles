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
check('one tier per language', [map, M.myLevelFor('de')], [{ de: '3', es: 'estimate' }, '3']);
check('"estimate": no level yet, and a line that says so', [M.choiceFor('es'), M.estimateLevel('es'), M.myLevelFor('es'), /Coming soon/.test(M.infoText('es')), M.infoText('de')], ['estimate', null, null, true, '']);
check('the dropdown reads "Estimating…" once chosen', [/selected>Estimating…/.test(M.optionsHtml('es')), /Estimating/.test(M.optionsHtml('de')), /"3" selected>Follow clear everyday speech</.test(M.optionsHtml('de'))], [true, false, true]);
check('back to "not chosen" leaves the other language alone', M.withChoice(map, 'de', null), { es: 'estimate' });
check('unknown levels and languages are dropped', [M.clean({ de: '6', es: '2', fr: '3', x: 1 }), M.withChoice(map, 'de', '3.2'), M.clean(null)], [{ es: '2' }, { es: 'estimate' }, {}]);
check('languages to ask about', [M.languages('en', null), M.languages('en', 'es'), M.languages('de', 'de'), M.languages('de', null), M.languages('es', null), M.languages('en', 'fr')], [['de', 'es'], ['es', 'de'], ['de', 'es'], ['es'], ['de'], ['de', 'es']]);
check('first-run question: five tiers and the estimate', [...M.buttonsHtml().matchAll(/data-level="(\w+)"/g)].map(m => m[1]), ['1', '2', '3', '4', '5', 'estimate']);
check('first-run question: what you can follow, then the label', plain(M.buttonsHtml()).startsWith('|Get the gist of an easy video |Very common|Follow simple everyday topics |Common|'), true);
check('a level chosen before v0.30.0 becomes its tier', ['A1', 'A2', 'B1', 'B2', 'C1', 'estimate'].map(x => M.clean({ de: x }).de), ['1', '2', '3', '4', '5', 'estimate']);
const title = (lang, langs, l) => { I.setLang(lang); const x = plain(M.titleHtml(langs, l, 'learn')); I.setLang('en'); return x; };
check('title', [title('en', ['de'], 'de'), title('de', ['es'], 'es'), title('es', ['de'], 'de'), title('en', ['de', 'es'], 'es')], ['Your tier in German', 'Deine Stufe in Spanisch', 'Tu nivel de alemán', 'Your tier in |German|Spanish|']);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
