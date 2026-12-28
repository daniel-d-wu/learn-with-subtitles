// Checks what counts as heard (extension/core/heard.js), from simulated playback to the counts (ops/pm/specs/heard-count.md).
//   deno run --allow-read tools/test_heard.js
import '../extension/core/heard.js';
const { recorder, stored, perDay } = globalThis.LombHeard;
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };

// The line of STRAT-001, between two others.
const track = { rec: 'track', content_id: 'youtube:v', lang: 'de', kind: 'asr', audio_lang: 'de', cues: [[3, 9.5, 'vorher'], [10, 14, 'so in eine Richtung'], [15, 18, 'nachher']] };
const tracks = { 'youtube:v': [track] }, TICK = 0.15;
// A viewing, as sites/youtube/youtube.js records it: steps = [from, to, sound] or 'pause'; a step that does not go on where the
// last one ended is a jump.
let n = 0;
function view(steps, day = '2026-12-19') {
  const plays = [], rec = recorder(plays); let at = null, secs = 0, muted = 0;
  for (const s of steps) {
    if (s === 'pause') { rec.landed(); continue; }
    const [from, to, sound = 1] = s;
    if (at != null && from !== at) { rec.seek(); rec.landed(); }
    for (let t = from; t < to - 1e-9; t += TICK) { const b = Math.min(to, t + TICK); rec.played(t, b, sound); secs += b - t; if (!sound) muted += b - t; }
    at = to;
  }
  return { rec: 'exposure', schema: 4, exp_id: String(++n), content_id: 'youtube:v', vid: 'v', watched_on: day, t_end: `${day}T10:00:${String(n % 60).padStart(2, '0')}Z`, audio_lang: 'de', track_lang: 'de', track_kind: 'asr', play_s: secs, muted_s: muted, plays: stored(plays), ranges: [] };
}
const words = (exps, what = 'heard') => perDay(exps, tracks).flatMap(d => d.lines).filter(l => l[what] && l.cue[0] === 10).reduce((sum, l) => sum + l.cue[2].split(' ').length, 0);
const full = [10, 14];
for (const [name, exps, heard, shown] of [
  ['one full play', [view([full])], 4, 4],
  ['three full plays in one viewing', [view([full, full, full])], 4, 4],
  ['three full plays in three viewings, same day', [view([full]), view([full]), view([full])], 4, 4],
  ['one play today, one tomorrow', [view([full]), view([full], '2026-12-20')], 8, 8],
  ['one full play, muted throughout', [view([[10, 14, 0]])], 0, 4],
  ['muted from second 11 (25% with sound)', [view([[10, 11], [11, 14, 0]])], 0, 4],
  ['muted from second 13 (75% with sound)', [view([[10, 13], [13, 14, 0]])], 4, 4],
  ['playback 6 to 10 (ends at the start of the line)', [view([[6, 10]])], 0, 0],
  ['playback 6 to 9.99', [view([[6, 9.99]])], 0, 0],
  ['playback 6 to 12 (50%)', [view([[6, 12]])], 4, 4],
  ['10 to 11.5, skip to 12, to 14 (87.5%)', [view([[10, 11.5], [12, 14]])], 4, 4],
  ['10 to 11, skip to 13, to 14 (50%)', [view([[10, 11], [13, 14]])], 4, 4],
  ['10 to 11, skip to 13.5, to 14 (37.5%)', [view([[10, 11], [13.5, 14]])], 0, 4],
  ['the same 30% three times is still 30%', [view([[10, 11.2], [10, 11.2], [10, 11.2]])], 0, 4],
  ['two halves in two viewings, same day', [view([[10, 11.2]]), view([[12, 13.2]])], 4, 4],
  ['two halves on two days', [view([[10, 11.2]]), view([[12, 13.2]], '2026-12-20')], 0, 8],
]) check(`${name}: heard ${heard}, shown ${shown}`, [words(exps), words(exps, 'shown')], [heard, shown]);

check('plays: three full plays are three stretches', view([full, full, full]).plays, [[10, 14, 1], [10, 14, 1], [10, 14, 1]]);
check('plays: a 0.5 s skip is not joined', view([[10, 11.5], [12, 14]]).plays, [[10, 11.5, 1], [12, 14, 1]]);
check('plays: a mute starts a new stretch', view([[10, 12], [12, 14, 0]]).plays, [[10, 12, 1], [12, 14, 0]]);
check('plays: a pause does not', view([[10, 12], 'pause', [12, 14]]).plays, [[10, 14, 1]]);

// Records from before v0.21.0: merged ranges, any overlap, once a day, not if (nearly) all of it was muted.
const old = (ranges, muted = 0, day = '2026-12-01') => ({ rec: 'exposure', schema: 3, exp_id: String(++n), content_id: 'youtube:v', watched_on: day, t_end: day + 'T10:00:00Z', audio_lang: 'de', track_lang: 'de', track_kind: 'asr', play_s: 10, muted_s: muted, ranges });
check('older: played', words([old([[6, 11]])]), 4);
check('older: twice on one day', words([old([[6, 14]]), old([[6, 14]])]), 4);
check('older: only touching', words([old([[6, 10]])]), 0);
check('older: 90% muted', [words([old([[6, 14]], 9)]), words([old([[6, 14]], 9)], 'shown')], [0, 4]);
check('older: 80% muted', words([old([[6, 14]], 8)]), 4);
const rules = exps => perDay(exps, tracks).flatMap(d => d.lines).filter(l => l.cue[0] === 10).map(l => l.rule);
check('the rule is named', [rules([view([full])]), rules([old([[6, 14]])]), rules([old([[6, 14]]), view([full], '2026-12-01')]), rules([view([[10, 14, 0]])])], [['v2'], ['before_0.21.0'], ['v2'], ['']]);

// Two caption tracks of one video on one day: the line is counted once. Another spoken language is counted on its own.
tracks['youtube:v'].push({ ...track, kind: 'manual', cues: [[10.2, 14, 'So, in eine Richtung.']] });
check('two versions of the subtitles, same day', perDay([view([full]), { ...view([full]), track_kind: 'manual' }], tracks).map(d => d.lines.filter(l => l.heard).length), [1]);
check('dubbed: two languages', perDay([view([full]), { ...view([full]), audio_lang: 'es' }], tracks).map(d => d.lang), ['de', 'es']);

// Size of a heavy hour: 900 lines of 3 s, every 3rd replayed, a pause after every line, 60 times muted and unmuted.
const steps = []; for (let i = 0; i < 900; i++) { const a = i * 3 + 0.123, b = a + 3; steps.push([a, b, i % 15 === 7 ? 0 : 1], 'pause'); if (i % 3 === 0) steps.push([a, b], 'pause', [a, b], 'pause'); }
const heavy = view(steps), size = r => new TextEncoder().encode(JSON.stringify(r)).length, before = { ...heavy, ranges: [[0.123, 2700.123]] }; delete before.plays;
console.log(`info a heavy hour: ${heavy.plays.length} stretches, ${size(before)} bytes before, ${size({ ...before, plays: heavy.plays })} bytes now`);
// Sound labels (since v0.60.3): words of the line like the others, but told apart; also a label that goes on in the next line.
{
  const H = globalThis.LombHeard, said = t => H.tokens(t).filter(x => !x.sound).map(x => x.word).join(' ');
  const same = (what, got, want) => { if (got === want) ok++; else { bad++; console.log('FAIL', what, got, want); } };
  for (const [line, want] of [['[Musik]', ''], ['[risas] Hola a todos.', 'Hola a todos'], ['Das [lacht laut] geht.', 'Das geht'], ['Gut. [leise', 'Gut'], ['Musik] Gut.', 'Gut'], ['Er (leise) sagt es.', 'Er leise sagt es'], ['[ __ ] nein', 'nein']]) same(line, said(line), want);
  same('every word keeps its number', H.tokens('Das [lacht laut] geht.').length, H.words('Das [lacht laut] geht.').length);
  for (const [v, want] of [['0.9.0', true], ['0.60.2', true], ['0.60.3', false], ['0.61.0', false], ['1.0.0', false], [undefined, true]]) same('counted before: ' + v, H.countsLabels({ ext_ver: v }), want);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
