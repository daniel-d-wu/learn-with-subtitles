// Checks the export file and what "Clear viewings" deletes (extension/core/my_data.js). Made-up records.
//   deno run --allow-read tools/test_my_data.js
import '../extension/core/i18n.js';
import '../extension/core/my_level.js';
import '../extension/core/levels.js';
import '../extension/core/reports.js';
import '../extension/core/suggest.js';
import '../extension/core/my_data.js';
const M = globalThis.LombMyData;
let ok = 0, bad = 0;
const is = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('FAIL', what, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)); } };
const x = { rec: 'exposure', content_id: 'youtube:a', watched_on: '2026-02-03' }, t1 = { rec: 'track', content_id: 'youtube:a', n: 1 }, gone = { rec: 'track', content_id: 'youtube:z' };
const l = { rec: 'lookup', word: 'Suppe' }, s = { rec: 'saved', text: 'Garten', saved_on: '2026-01-02' }, known = { word: 'Haus', lang: 'de' };
const report = { id: 'r1', at: '2026-03-04T10:00:00Z', lang: 'de', word: 'Hotel' };
const all = { settings: { mode: 'hunt' }, 's:de:garten': s, 't:1': t1, 'x:1': x, 't:2': gone, 'l:1': l, known: { 'de|haus': known }, later: { 'de|berg': { at: '2026-01-01', level: '2' } }, reports: { r1: report }, flagInbox: { on: true } };
const f = M.file(all), lines = f.text.trimEnd().split('\n').map(r => JSON.parse(r));
is('viewings, their subtitles, lookups, saved, answers, flags, in this order', lines, [x, t1, l, s, { rec: 'known', ...known }, { rec: 'later', lang: 'de', word: 'berg', at: '2026-01-01', level: '2' }, { rec: 'report', ...report }]);
is('the name has the first and the last day', f.name, 'lomb_input_2026-01-02_2026-02-03.jsonl');
is('counts and flags', [f.counts, f.reports], [{ views: 1, tracks: 1, lookups: 1, saved: 1 }, ['r1']]);
is('ends with a new line', f.text.endsWith('}\n'), true);
is('only flags: their day', M.file({ reports: all.reports }).name, 'lomb_input_2026-03-04_2026-03-04.jsonl');
is('nothing to export', [M.file({}), M.file({ settings: {}, 't:1': t1, 'l:1': l, known: all.known })], [null, null]);
is('Clear: viewings and lookups only', M.viewings(all), ['x:1', 'l:1']);
is('the question, signed in or not', [undefined, { on: false }, { on: true }].map(sync => M.clearAsk(sync).includes('Only on this computer')), [false, false, true]);
console.log(ok + ' passed, ' + bad + ' failed');
if (bad) Deno.exit(1);
