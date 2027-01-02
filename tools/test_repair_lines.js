// Words saved with the next line get their own line back (core/repair_lines.js).
//   deno run --allow-read tools/test_repair_lines.js
for (const f of ['i18n', 'heard', 'sentences', 'saved', 'sync_join', 'repair_lines']) await import(`../extension/core/${f}.js`);
const { LombSaved: S, LombRepairLines: R, LombSentences: Z, LombSyncJoin: J } = globalThis;
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };

const LINES = [[0, 3, 'Das Kind trinkt heute Milch.'], [3, 6, 'Der Hund schläft im Garten.'], [6, 9, 'Die Katze sucht ihren Ball.'], [15, 18, 'Der Vogel singt auf dem Dach.'], [18, 21, 'Alle hören ihm gerne zu.'],
  [21, 33, 'Meine Tante backt am Wochenende einen großen Kuchen mit Äpfeln und Nüssen, weil ihre Kinder dann zu Besuch kommen und immer hungrig sind,'],
  [33, 42, 'aber mein Onkel kocht lieber eine Suppe mit Bohnen, weil er Kuchen viel zu süß findet.']];
const track = { rec: 'track', vid: 'v1', audio_lang: 'de', lang: 'de', cues: LINES };
const cues = Z.toSentences(LINES.map(([s, e, t]) => ({ s, e, t })), 'de'), at = w => cues.findIndex(c => c.t.includes(w));
const occ = (i, more) => ({ t: '2026-12-01T10:00:00.000Z', vid: 'v1', content_id: 'youtube:v1', title: 'Video', exp_id: 'e1', vt: cues[i].s, cue_idx: i, cue_text: cues[i].t, source: 'overlay', ...more });
const row = (text, item, ...occs) => occs.reduce((r, o) => S.upsertSaved(r, { text, lang: 'de', words: text.split(' '), short_gloss: 'x', ...item }, o), null);
const storeOf = rows => { const d = { 't:youtube:v1:de:asr': track, ...rows }; return { d, get: async k => structuredClone(k == null ? d : { [k]: d[k] }), set: async o => { Object.assign(d, structuredClone(o)); } }; };
const after = async (text, item, ...occs) => { const was = row(text, item, ...occs), text0 = JSON.stringify(was), s = storeOf({ 's:de:x': was }), r = await R.repairLines(s); return { fixed: r.fixed, was: text0, row: s.d['s:de:x'] }; };

{ const { fixed, row: r } = await after('trinkt', {}, occ(at('Hund')));
  check('the word gets its own line', [fixed, r.cue_text, r.vt, r.cue_idx, r.occurrences.length], [1, 'Das Kind trinkt heute Milch.', 0, 0, 1]);
  check('when it was saved, and its meaning, stay', [r.first_saved, r.save_count, r.short_gloss, r.occurrences[0].meant], ['2026-12-01T10:00:00.000Z', 1, 'x', { short_gloss: 'x' }]); }
{ const s = storeOf({ 's:de:trinkt': row('trinkt', {}, occ(at('Hund'))) }); await R.repairLines(s);
  check('a second run changes nothing', await R.repairLines(s), { checked: 0, fixed: 0 }); }
for (const [name, text, item, o] of [
  ['the right line stays', 'schläft', {}, occ(at('Hund'))],
  ['the line before does not have the word either', 'singt', {}, occ(at('Hund'))],
  ['another form of the word is not enough', 'trinken', {}, occ(at('Hund'))],
  ['part of a word is not enough', 'Kin', {}, occ(at('Hund'))],
  ['a pause between the two lines', 'Ball', {}, occ(at('Vogel'))],
  ['saved from the sidebar', 'trinkt', {}, occ(at('Hund'), { source: 'sidebar' })],
  ['a phrase', 'trinkt heute', { phrase: true }, occ(at('Hund'))],
  ['a verb with several pieces', 'trinkt Milch', { verb: 'trinken' }, occ(at('Hund'), { at: [2, 4] })],
  ['a line that is not in the track', 'trinkt', {}, occ(at('Hund'), { cue_text: 'Ein anderer Satz.' })],
  ['the same line somewhere else in the video', 'trinkt', {}, occ(at('Hund'), { vt: 100 })],
  ['a video without its track', 'trinkt', {}, occ(at('Hund'), { vid: 'v2' })],
]) { const { fixed, was, row: r } = await after(text, item, o); check('untouched: ' + name, [fixed, JSON.stringify(r) === was], [0, true]); }
{ const own = occ(at('Hund') - 1, { t: '2026-12-02T10:00:00.000Z' }), { row: r } = await after('trinkt', {}, occ(at('Hund')), own);
  check('already saved with the right line too: one sighting stays, with the earlier date', [r.occurrences.map(o => o.cue_text), r.first_saved, r.last_saved, r.save_count],
    [['Das Kind trinkt heute Milch.'], '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z', 1]); }
// The word is in its line with a sign stuck to it, and the line before has it bare: the line is right.
for (const [word, before, line] of [['ich', 'Ich sehe den Mond nicht.', 'Aber ich- ach, egal ist es.'], ['Ein', 'Ein Vogel sitzt dort oben.', 'Der Ein- und Ausgang ist zu.'], ['Hallo', 'Hallo ist ein kurzes Wort.', "Er rief 'Hallo' und ging."],
  ['Hallo', 'Hallo ist ein kurzes Wort.', 'Er rief ’Hallo’ und ging.'], ['Haus', 'Das Haus ist sehr alt.', 'Die Haustür steht offen.']]) {
  const was = row(word, {}, { ...occ(0), vt: 3, cue_idx: 1, cue_text: line }), s = storeOf({ 's:de:x': was });
  s.d['t:youtube:v1:de:asr'] = { ...track, cues: [[0, 3, before], [3, 6, line]] };
  check('untouched: ' + line, [(await R.repairLines(s)).fixed, JSON.stringify(s.d['s:de:x']) === JSON.stringify(was)], [0, true]);
}
{ const s = storeOf({ 's:de:x': row('Ein', {}, { ...occ(0), vt: 3, cue_idx: 1, cue_text: 'Danach gehen wir los.' }) });
  s.d['t:youtube:v1:de:asr'] = { ...track, cues: [[0, 3, 'Der Ein- und Ausgang ist zu.'], [3, 6, 'Danach gehen wir los.']] };
  check('a sign at the word in the line before is no obstacle', [(await R.repairLines(s)).fixed, s.d['s:de:x'].cue_text], [1, 'Der Ein- und Ausgang ist zu.']); }
{ const other = occ(at('Katze'), { vid: 'v3', exp_id: 'e3', cue_text: 'Wer trinkt Tee?' }), { row: r } = await after('trinkt', {}, occ(at('Hund')), other);
  check('other sightings stay', r.occurrences.map(o => o.cue_text).sort(), ['Das Kind trinkt heute Milch.', 'Wer trinkt Tee?']); }
{ const i = cues.findIndex((c, k) => c.whole && cues[k + 1] && cues[k + 1].whole === c.whole), w = cues[i].t.match(/\p{L}{4,}/gu).find(x => !cues[i + 1].t.includes(x)), { row: r } = await after(w, {}, occ(i + 1)), a = Z.around(cues, i);
  check('a piece of a long sentence gets the whole one', [r.cue_text, r.occurrences[0].sentence], [cues[i].t, { text: a.text, from: a.from }]); }
{ // Two computers: one repairs, the other one gets the right line, and the wrong one doesn't come back.
  const k = 's:de:trinkt', s = storeOf({ [k]: row('trinkt', {}, occ(at('Hund'))) }), wrong = structuredClone(s.d[k]), opt = { device: 'a', now: 1000 };
  const a = { items: {}, device: 'a' }, b = { items: {}, device: 'b' };
  J.note(a, { [k]: wrong }, [k], opt); J.join(b, k, J.wireOf(k, a.items[k], wrong), undefined, { now: 1000 });
  const old = J.wireOf(k, b.items[k], wrong);
  await R.repairLines(s); J.note(a, { [k]: s.d[k] }, [k], { ...opt, now: 9000 });
  const got = J.join(b, k, J.wireOf(k, a.items[k], s.d[k]), wrong, { now: 9000 });
  check('sync: the other computer gets the right line', got.value.occurrences.map(o => o.cue_text), ['Das Kind trinkt heute Milch.']);
  check('sync: the wrong line does not come back', J.join(a, k, old, s.d[k], { now: 9500 }).write, false); }

console.log(`\n${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
