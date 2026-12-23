// The page "How word levels work" (dashboard/levels_page.js): numbers, texts in three languages, exam labels only for those who have them.
//   deno run --allow-read tools/test_levels_page.js
import '../extension/core/i18n.js';
import '../dashboard/levels_page.js';
import { BAND_CUTOFFS } from './level_bands.js';
const I = globalThis.LombI18n, P = globalThis.LombLevelsPage;
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; if (!pass) console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); };
const last = {}; for (const [step, n] of BAND_CUTOFFS) if (n) last[step[0]] = n;
check('the last rank of each level', JSON.stringify(Object.values(last)) === JSON.stringify(P.TOP), P.TOP);
for (const l of ['de', 'es']) check(l + ': five shares, rising', P.COVERAGE[l].length === 5 && P.COVERAGE[l].every((p, i, a) => p <= 100 && (!i || p > a[i - 1])), P.COVERAGE[l]);
for (const [k, v] of Object.entries(P.TEXTS)) check(k + ': three languages', v.length === 3 && v.every(Boolean), v.length);
for (const lang of ['en', 'de', 'es']) {
  I.setLang(lang);
  const page = P.html({ learning: 'de', mine: '3' }), exam = P.html({ learning: 'de', exam: true });
  check(lang + ': the names on the words', [1, 2, 3, 4, 5].every(n => page.includes(`<b>${I.t('freq.' + n)}</b>`)), null);
  check(lang + ': no text missing', !/undefined|\{\w+\}/.test(page + exam), null);
  check(lang + ': one level is marked as yours', page.split('class="mine"').length === 2 && !exam.includes('class="mine"'), null);
  check(lang + ': no steps like 1.1', !/>\d\.\d</.test(page), null);
  check(lang + ': exam labels only with the exam list, with their source', !/goethe|A1/i.test(page) && /Goethe-Institut/.test(exam) && /A1/.test(exam), null);
}
I.setLang('en');
check('Spanish coverage', P.html({ learning: 'es' }).includes('99.7%') && !P.html({ learning: 'de' }).includes('99.7%'), null);
check('unknown language: German', P.html({ learning: 'fr' }) === P.html({ learning: 'de' }), null);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
