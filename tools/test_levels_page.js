// The page "How word levels work" (dashboard/levels_page.js): numbers, texts in three languages, exam labels only for those who have them.
//   deno run --allow-read tools/test_levels_page.js
import '../extension/core/i18n.js';
import '../dashboard/levels_page.js';
import { BAND_CUTOFFS } from './level_bands.js';
const I = globalThis.LombI18n, P = globalThis.LombLevelsPage;
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; if (!pass) console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); };
const last = Object.fromEntries(BAND_CUTOFFS.filter(([step, n]) => n && step !== '1.1').map(([step, n]) => [step === '1.2' ? '1' : step, n]));
check('the last rank of each sub-level', JSON.stringify(Object.entries(last).sort()) === JSON.stringify(Object.entries(P.TOP).sort()), P.TOP);
for (const l of ['de', 'es']) check(l + ': five shares, rising', P.COVERAGE[l].length === 5 && P.COVERAGE[l].every((p, i, a) => p <= 100 && (!i || p > a[i - 1])), P.COVERAGE[l]);
for (const [k, v] of Object.entries(P.TEXTS)) check(k + ': three languages', v.length === 3 && v.every(Boolean), v.length);
for (const lang of ['en', 'de', 'es']) {
  I.setLang(lang);
  const page = P.html({ learning: 'de', mine: '3.2', yours: 'YOURS' }), bare = P.html({ learning: 'de' }), exam = P.examHtml();
  check(lang + ': the names on the words', [1, 2, 3, 4, 5].every(n => page.includes(`<b>${n} ${I.t('freq.' + n)}</b>`)), null);
  check(lang + ': no text missing', !/undefined|\{\w+\}/.test(page + exam), null);
  check(lang + ': one level is marked as yours', page.split(' mine"').length === 2 && /mine"[^]*?<b>3\.2<\/b>/.test(page) && !bare.includes(' mine"') && page.includes('YOURS') && !bare.includes('your-level'), null);
  check(lang + ': a row for each sub-level, none for 1.1', [...page.matchAll(/lad-sub"><b>([\d.]+)</g)].map(m => m[1]).join(' ') === '1 2.1 2.2 3.1 3.2 4.1 4.2 5.1 5.2 5.3', null);
  check(lang + ': exam labels only on their own page, with their source and the three rules', !/goethe|A1/i.test(page) && /Goethe-Institut/.test(exam) && /A1/.test(exam) && exam.split('<li>').length === 7 && !/ladder|1,000/.test(exam), null);
}
I.setLang('en');
check('the range of 3.2', P.html({ learning: 'de' }).includes('2,801 to 4,000') && P.html({ learning: 'de' }).includes('>1 to 1,000'), null);
check('Spanish coverage', P.html({ learning: 'es' }).includes('99.7%') && !P.html({ learning: 'de' }).includes('99.7%'), null);
check('unknown language: German', P.html({ learning: 'fr' }) === P.html({ learning: 'de' }), null);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
