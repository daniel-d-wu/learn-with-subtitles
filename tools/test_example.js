// The example words of My Words (dashboard/data/example_de.json, dashboard/example.js): invented, complete in three languages, days moved.
//   deno run --allow-read tools/test_example.js
import '../dashboard/example.js';
let ok = 0, bad = 0;
const check = (name, v, got) => { if (v) ok++; else { bad++; console.log('FAIL ' + name + (got === undefined ? '' : '   got ' + JSON.stringify(got))); } };
const text = Deno.readTextFileSync('dashboard/data/example_de.json'), x = JSON.parse(text), by = rec => x.records.filter(r => r.rec === rec);

check('only invented videos', x.records.every(r => (!r.content_id || r.content_id.startsWith('example:')) && (!r.vid || /^example\d\d$/.test(r.vid)) && (!r.site || r.site === 'example')));
check('no real addresses, no channels', !/youtu|https?:|"channel":"[^"]/.test(text));
check('no exam words', !/"exam"/i.test(text));
check('only the known kinds of records', x.records.every(r => ['track', 'exposure', 'lookup', 'saved', 'known'].includes(r.rec)));
check('German only', x.records.every(r => (r.lang || r.audio_lang) === 'de'));
check('saved words: a meaning in three languages', by('saved').length > 50 && by('saved').every(s => s.short_gloss && s.meanings.de.short && s.meanings.es.short));
const no = x.meanings.filter(m => m.length !== 5 || !x.lines[m[1]] || m.slice(2).some(t => !t)).map(m => m[0]);
check('suggested words: a meaning in three languages', x.meanings.length > 1000 && !no.length, no);
const newestOf = rs => rs.filter(r => r.rec === 'exposure').map(r => r.watched_on).sort().pop();
check('newest day', newestOf(x.records) === x.newest, newestOf(x.records));

const before = JSON.stringify(x.records);
for (const [now, yesterday] of [[new Date(2027, 2, 1, 0, 5), '2027-02-28'], [new Date(2028, 2, 1, 23, 55), '2028-02-29'], [new Date(2026, 11, 23, 12), '2026-12-22'], [new Date(2027, 0, 1, 9), '2026-12-31']]) {
  const m = globalThis.LombExample.moved(x.records, x.newest, now);
  check('newest video yesterday: ' + yesterday, newestOf(m) === yesterday, newestOf(m));
  const e = m.find(r => r.rec === 'exposure'), e0 = x.records.find(r => r.rec === 'exposure');
  check('times of day and gaps stay', e.t_start.slice(10) === e0.t_start.slice(10) && Date.parse(e.t_end) - Date.parse(e.t_start) === Date.parse(e0.t_end) - Date.parse(e0.t_start) && e.t_start.slice(0, 10) === e.watched_on);
  const s = m.find(r => r.rec === 'saved');
  check('saved words move too', s.saved_on === s.last_saved.slice(0, 10) && s.occurrences[0].t === s.last_saved && s.saved_on !== x.records.find(r => r.rec === 'saved').saved_on);
  check('texts stay', JSON.stringify(m.filter(r => r.rec === 'track')) === JSON.stringify(x.records.filter(r => r.rec === 'track')));
}
check('the file itself is not changed', JSON.stringify(x.records) === before);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
