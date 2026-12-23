// Tiers and exam tags (ops/pm/specs/lomb-tiers-and-exam-tag.md, since v0.30.0): no exam levels left in the interface, and the tag line.
// The tags here are invented; the real file is private and never needed for a test.
//   deno run --allow-read tools/test_tiers.js
import '../extension/core/i18n.js';
import '../extension/core/levels.js';
import '../extension/core/exam.js';
const I = globalThis.LombI18n, L = globalThis.LombLevels, X = globalThis.LombExam, read = p => Deno.readTextFileSync(new URL('../' + p, import.meta.url));
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; if (!pass) console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); };
// 1. No A1 … C1 in any text of the interface, the notes page, or the pages themselves (comments may name the old levels).
const EXAM = /\b(A1|A2|B1|B2|C1)(\.\d)?\b/, code = s => s.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '').split(/\r?\n/).map(l => l.replace(/(^|\s)\/\/.*$/, '')).join('\n');
for (const p of ['extension/core/i18n.js', 'extension/popup/popup.html', 'extension/popup/popup.js', 'extension/sites/youtube/youtube.js', 'extension/background.js', 'dashboard/index.html', 'dashboard/notes/word-levels.html', 'README.md']) {
  const hits = code(read(p)).split('\n').filter(l => EXAM.test(l)); check(p + ': no exam levels', !hits.length, hits.map(l => l.trim().slice(0, 120)));
}
for (const p of ['extension/core/i18n.js', 'extension/popup/popup.html', 'dashboard/index.html', 'dashboard/notes/word-levels.html']) check(p + ' does not name the exam', !/goethe/i.test(read(p)), null);
for (const l of ['de', 'es']) check(l + ': the level file has steps only', !EXAM.test(read(`extension/dict/levels_${l}.json`)), null);
// the notes page has the table of tools/level_bands.js in three languages
const { BAND_CUTOFFS } = await import('./level_bands.js');
for (const a of read('dashboard/notes/word-levels.html').split('<article ').slice(1)) check('notes ' + a.slice(6, 8) + ': every step with its last rank', BAND_CUTOFFS.filter(([, n]) => n).every(([g, n]) => new RegExp(`<td>${g.replace('.', '\\.')}</td><td>[\\d.,]+–${String(n).replace(/(\d)(\d{3})$/, '$1[.,]$2')}</td>`).test(a)), null);
// words instead of numbers (Dan, since v0.31.0)
for (const p of ['extension/core/i18n.js', 'dashboard/index.html', 'dashboard/notes/word-levels.html']) { const hits = code(read(p)).split('\n').filter(l => /\b(Tier|Stufe|nivel|Nivel) [1-5]\b/.test(l)); check(p + ': no tier numbers', !hits.length, hits.map(l => l.trim().slice(0, 100))); }
// 2. exam tags
const T = X.create({ tags: { Quaxel: ['A1', 'main'], quaxel: ['A2', 'main'], Plimpe: ['B1', 'rule'], Zorf: ['A2', 'derived'] } });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
check('exact spelling', same(T.tagOf('Quaxel'), { level: 'A1', est: false }) && same(T.tagOf('quaxel'), { level: 'A2', est: false }), [T.tagOf('Quaxel'), T.tagOf('quaxel')]);
check('capitals ignored when one key matches', same(T.tagOf('zorf'), { level: 'A2', est: false }), T.tagOf('zorf'));
check('not when two do', T.tagOf('QUAXEL') === null, T.tagOf('QUAXEL'));
check('from our rule: estimated', same(T.tagOf('Plimpe'), { level: 'B1', est: true }), T.tagOf('Plimpe'));
check('no tag', T.tagOf('Blarg') === null && T.tagOf('') === null && T.tagOf(null) === null && T.tagOf('constructor') === null, null);
const lv = { group: '3.1', band: '3', base: 'Quaxel', rank: 2500, source: 'rank', from: 2001, to: 2800, lang: 'de' }, text = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
check('card: the tier, then the exam line', /^ ?Conversational Exam word · A1 Rank /.test(text(L.cardHtml({ ...lv, exam: { level: 'A1', est: false } }))), text(L.cardHtml({ ...lv, exam: { level: 'A1' } })));
check('card: estimated', /Exam word · B1 \(estimated\)/.test(text(L.cardHtml({ ...lv, exam: { level: 'B1', est: true } }))), null);
check('card: no tag, no line', !/Exam/.test(L.cardHtml(lv)), null);
check('label next to the badge in the word box', text(L.examBadge({ ...lv, exam: { level: 'A1', est: false } })).trim() === 'Exam word · A1' && L.examBadge(lv) === '' && L.examBadge(null) === '', null);
check('badge: a word, no number', text(L.badge({ ...lv, exam: { level: 'A1' } })).trim() === 'Conversational', text(L.badge(lv)));
for (const [l, want] of [['de', 'Prüfungswort · A1 (geschätzt)'], ['es', 'Palabra de examen · A1 (estimado)']]) { I.setLang(l); check(l + ': exam line', text(L.cardHtml({ ...lv, exam: { level: 'A1', est: true } })).includes(want), null); } I.setLang('en');
// 3. the spelling a tag is looked up with: der Arm, arm
const list = L.create({ cutoffs: [['1.1', 5], ['Rare', null]], bases: { quaxel: { group: '1.1', rank: 1 } }, forms: { quaxels: 'quaxel' }, none: [], nouns: { quaxel: 'Quaxel', quaxels: 'Quaxel' } }, 'de');
check('look: noun, other word', list.find('Quaxel', { noun: true }).look === 'Quaxel' && list.find('quaxel', { noun: false }).look === 'quaxel' && list.find('Quaxels', { noun: true }).look === 'Quaxel', [list.find('Quaxel', { noun: true }), list.find('quaxel', { noun: false })]);
check('stored labels from before v0.30.0', ['B1.2', 'A1', 'C1.3', '3.2', 'Rare'].map(L.fromOld).join() === '3.2,1,5.3,3.2,Rare', null);
// 4. the private file can't be committed
check('.gitignore has the exam tags', /^exam_tags_\*\.json$/m.test(read('.gitignore')), null);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
