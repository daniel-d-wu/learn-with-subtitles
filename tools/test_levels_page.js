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
  check(lang + ': exam labels only on their own page, with their source and the three rules', !/goethe|A1/i.test(page) && /Goethe-Institut/.test(exam) && /B1/.test(exam) && exam.split('<li>').length === 5 && !/ladder|1,000/.test(exam), null);
  check(lang + ': no labels yet: no example, no box about a rare word', !/ex-words|ex-rare|Haus/.test(exam), null);
}
I.setLang('en');
// The five words: the row follows the data, and what the data does not bear out is left out. Invented labels.
const Q = { Haus: 'Q1', Tür: 'Q2', Haustür: 'Q2 est', bestellen: 'Q1', Bestellung: 'Q1 est', Arzt: 'Q1', Ärztin: 'Q1 est', Schlüssel: 'Q1', Bein: 'Q1', Fundbüro: 'Q1' };
const of = more => w => { const x = { ...Q, ...more }[w]; return x ? { level: x.slice(0, 2), est: x.endsWith('est') } : null; }, words = more => [...P.examHtml({ tagOf: of(more) }).matchAll(/data-exam="([^"]+)"/g)].map(m => m[1]).join();
const plain = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), row = w => P.examHtml({ tagOf: of() }).split(`data-exam="${w}">`)[1].split('data-exam=')[0].split('</section>')[0], stage = w => plain(row(w).replace(/<div $/, ''));
const same = (name, got, want) => check(name, got === want, got);
same('all five', words(), 'Haus,Haustür,Bestellung,Ärztin,Schlüsselbein');
same('two words in one', stage('Haustür'), 'Haustür Q2 est. front door Haus house Q1 + Tür door Q2 Two words in one. The harder one decides.');
check('the harder part has the edge', /Tür<\/span><small>door<\/small><span class="tag exam win">Q2/.test(row('Haustür')) && row('Haustür').split(' win').length === 2, null);
same('on the list', stage('Haus'), 'Haus Q1 house It’s on the official Q1 list. That’s all.');
same('no label', stage('Schlüsselbein'), 'Schlüsselbein No label collarbone Schlüssel key Q1 + Bein leg Q1 Key + leg? No, it means collarbone. You can’t guess that, so it gets no label.');
same('a part without a label: left out', words({ Tür: '' }), 'Haus,Bestellung,Ärztin,Schlüsselbein');
same('on a list itself, or another label than its verb: left out', words({ Haustür: 'Q2', Bestellung: 'Q2 est' }), 'Haus,Ärztin,Schlüsselbein');
same('a label after all: left out', words({ Schlüsselbein: 'Q1 est' }), 'Haus,Haustür,Bestellung,Ärztin');
const rare = (level, more) => P.examHtml({ tagOf: of(more), rare: level, badge: 'BADGE' }).includes('ex-rare');
check('the rare word: only while it is rare and on a list', rare({ band: 'Rare' }) && !rare({ band: '5' }) && !rare(null) && !rare({ band: 'Rare' }, { Fundbüro: 'Q1 est' }), null);
I.setLang('de');
check('German: no translations', !P.examHtml({ tagOf: of(), rare: { band: 'Rare' } }).includes('<small>'), null);
I.setLang('en');
check('the range of 3.2', P.html({ learning: 'de' }).includes('2,801 to 4,000') && P.html({ learning: 'de' }).includes('>1 to 1,000'), null);
check('words adjusted by hand: the names of three levels', P.html().includes('<i>Suppe</i> is Essential, <i>Zahnpasta</i> is Everyday and <i>Igel</i> is Conversational.'), null);
check('Spanish coverage', P.html({ learning: 'es' }).includes('99.7%') && !P.html({ learning: 'de' }).includes('99.7%'), null);
check('unknown language: German', P.html({ learning: 'fr' }) === P.html({ learning: 'de' }), null);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
