// Word reports (core/reports.js, since v0.29.0): the record kept for a flagged word, and its line in the popup's export.
// Run: deno run --allow-read tools/test_reports.js
import '../extension/core/i18n.js';
import '../extension/core/lemma_es.js';
import '../extension/core/saved.js';
import '../extension/core/reports.js';
const R = globalThis.LombReports;
let ok = 0, bad = 0;
const check = (name, cond, got) => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); } };
const now = new Date('2026-12-21T18:00:00Z');

// make: a clean report from what a page sent
const res = { found: true, level: { group: '3.2' }, uses: [
  { word: 'buchen', pos: 'adjective', gloss: 'beech', base: null },
  { word: 'buchen', pos: 'verb', gloss: 'book', base: 'buchen', local: { short: 'reservieren' } }] };
const shown = R.shownOf(res);
check('shownOf: readings in order', shown.readings.map(r => r.pos + ':' + r.gloss).join(',') === 'adjective:beech,verb:book', shown.readings);
check('shownOf: meaning and level', shown.meaning === 'beech' && shown.level === '3.2' && !shown.missing, shown);
check('shownOf: the meaning in the user\'s language kept', shown.readings[1].local === 'reservieren', shown.readings[1]);
check('shownOf: not found', R.shownOf({ found: false }).missing === true, R.shownOf({ found: false }));
const live = R.shownOf({ found: true, term: 'gehen', groups: [{ pos: 'verb', defs: [{ text: 'to go' }] }] });
check('shownOf: live Wiktionary answer', live.meaning === 'to go' && live.readings[0].pos === 'verb', live);
const rep = R.make({ lang: 'de', word: ' buchen ', where: 'box', line: 'keinen Flug buchen, keinen Hotel buchen', at_word: 2, shown,
  vid: 'xma-U0r1GsM', title: 'Reise', t: 81.23456, note: 'should be book' }, now, 'rep-000001');
check('make: fields', rep.id === 'rep-000001' && rep.word === 'buchen' && rep.lang === 'de' && rep.at === now.toISOString() && rep.t === 81.235 && rep.sent === null, rep);
check('make: shown kept', rep.shown.readings.length === 2 && rep.shown.level === '3.2', rep.shown);
check('make: bad language', R.make({ lang: 'German', word: 'x' }) === null, null);
check('make: no word', R.make({ lang: 'de', word: '  ' }) === null, null);
check('make: odd where becomes box', R.make({ lang: 'de', word: 'x', where: 'elsewhere' }, now, 'rep-000002').where === 'box', null);
const odd = R.make({ lang: 'de', word: 'x', vid: 'javascript:alert(1)', line: 'y'.repeat(5000), note: 'n'.repeat(5000), shown: { readings: 'no' } }, now, 'rep-000003');
check('make: odd values cleaned', odd.vid === null && odd.line.length === 600 && odd.note.length === 1000 && odd.shown.readings.length === 0, [odd.vid, odd.line.length, odd.note.length]);
check('make: Undo keeps the id and sent date', R.make(Object.assign({}, rep, { sent: '2026-12-21T19:00:00Z' }), now).id === 'rep-000001' &&
  R.make(Object.assign({}, rep, { sent: '2026-12-21T19:00:00Z' }), now).sent === '2026-12-21T19:00:00Z', null);
check('make: a new id when none', /^[\w-]{6,}$/.test(R.make({ lang: 'de', word: 'x' }, now).id), null);

// the map
let map = R.add({}, rep);
map = R.add(map, R.make({ lang: 'es', word: 'banco', where: 'suggested' }, new Date('2026-12-21T19:00:00Z'), 'rep-000004'));
check('list: newest first', R.list(map).map(r => r.id).join() === 'rep-000004,rep-000001', R.list(map).map(r => r.id));
map = R.setNote(map, 'rep-000004', 'here it is the bench');
check('setNote', map['rep-000004'].note === 'here it is the bench', map['rep-000004']);
check('setNote: unknown id changes nothing', R.setNote(map, 'nope-0000', 'x') === map, null);
map = R.markSent(map, ['rep-000001'], '2026-12-21T20:00:00Z');
check('markSent', map['rep-000001'].sent === '2026-12-21T20:00:00Z' && !map['rep-000004'].sent, map);
check('markSent: a second time keeps the first date', R.markSent(map, ['rep-000001'], '2027-01-01T00:00:00Z')['rep-000001'].sent === '2026-12-21T20:00:00Z', null);
check('remove', !R.remove(map, 'rep-000004')['rep-000004'] && Object.keys(map).length === 2, null);
let big = {};
for (let i = 0; i < R.MAX + 5; i++) big = R.add(big, R.make({ lang: 'de', word: 'w' + i }, new Date(Date.UTC(2026, 0, 1, 0, 0, i)), 'rep-' + String(i).padStart(6, '0')));
check('add: at most MAX, the oldest go', Object.keys(big).length === R.MAX && !big['rep-000000'] && !!big['rep-' + String(R.MAX + 4).padStart(6, '0')], Object.keys(big).length);

// reasons, and finding a word's reports again (the flag that is on)
check('make: reason kept, an odd one dropped', R.make({ lang: 'de', word: 'x', reason: 'not_word' }).reason === 'not_word' && R.make({ lang: 'de', word: 'x', reason: 'bad' }).reason === null, null);
check('reasons: no definition is one, second in the row', R.REASONS.join() === 'definition,no_definition,not_word,other' && R.setReason(map, 'rep-000001', 'no_definition')['rep-000001'].reason === 'no_definition', R.REASONS);
check('setReason, and taken back', R.setReason(map, 'rep-000001', 'definition')['rep-000001'].reason === 'definition' && R.setReason(map, 'rep-000001', null)['rep-000001'].reason === null, null);
check('setReason: unknown id changes nothing', R.setReason(map, 'nope-0000', 'other') === map, null);
check('ofWord: capitals do not matter, the language does', R.ofWord(map, 'de', 'Buchen').length === 1 && R.ofWord(map, 'es', 'buchen').length === 0, null);
check('inLine: this word in this line of this video', R.inLine(map, 'de', 'buchen', 'xma-U0r1GsM', rep.line).id === 'rep-000001' && !R.inLine(map, 'de', 'buchen', 'xma-U0r1GsM', 'another line') && !R.inLine(map, 'de', 'buchen', 'other', rep.line), null);
check('inLine: a flag set on My Words is not the box\'s', !R.inLine(map, 'es', 'banco', null, ''), null);

// a whole subtitle line (since v0.33.0)
const said = R.make({ lang: 'de', word: '', where: 'line', line: 'Das ist mir Wurst.', trans: 'That is sausage to me.', by: 'lomb', native: 'en', before: 'Und?', after: '', kind: 'asr', joined: true, reason: 'literal', vid: 'v1' }, now, 'rep-line01');
check('line: kept with its translation and the lines around it', said && said.word === '' && said.trans === 'That is sausage to me.' && said.by === 'lomb' && said.before === 'Und?' && said.joined === true && said.reason === 'literal', said);
check('line: without a line, none', R.make({ lang: 'de', where: 'line', line: ' ' }) === null, null);
check('line: a word\'s reason does not fit, and the other way round', R.make({ lang: 'de', where: 'line', line: 'x', reason: 'not_word' }).reason === null && R.make({ lang: 'de', word: 'x', reason: 'literal' }).reason === null, null);
const withLine = R.add({}, said);
check('line: found again, and not as a word', R.ofLine(withLine, 'de', 'v1', 'Das ist mir Wurst.') === said && !R.ofLine(withLine, 'de', 'v2', 'Das ist mir Wurst.') && R.ofWord(withLine, 'de', 'Wurst').length === 0, null);
check('line: setReason', R.setReason(withLine, 'rep-line01', 'caption')['rep-line01'].reason === 'caption' && R.setReason(withLine, 'rep-line01', 'definition')['rep-line01'].reason === null, null);

// the lines of the export file
const lines = R.lines(map);
check('lines: every report, newest first, marked as reports', lines.length === 2 && lines[0].id === 'rep-000004' && lines.every(r => r.rec === 'report') && !map['rep-000004'].rec, lines);
check('lines: none', R.lines(undefined).length === 0, null);

// shownOfFields: a My Words row or card
const f = R.shownOfFields({ text: 'Mittag', lang: 'de', short_gloss: 'noon', gloss: 'noon; midday', gender: 'm|n' }, '3.2');
check('shownOfFields', f.meaning === 'noon' && f.gender === 'm|n' && f.level === '3.2' && !f.missing, f);
check('shownOfFields: no meaning', R.shownOfFields({}, null).missing === true, R.shownOfFields({}, null));

console.log(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
