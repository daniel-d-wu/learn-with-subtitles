// Modes and Suggested words (core/suggest.js, ops/pm/specs/chill-mode-and-suggested-words.md).
// Run: deno run --allow-read tools/test_suggest.js
import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/levels.js';
import '../extension/core/suggest.js';
const S = globalThis.LombSuggest, L = globalThis.LombLevels;
let ok = 0, bad = 0;
const check = (name, cond, got) => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); } };

// modes: an old Hunt switch on arrives as Hunt, off as Standard; Standard by default
check('mode: default', S.modeOf({}) === 'standard', S.modeOf({}));
check('mode: none', S.modeOf(null) === 'standard', S.modeOf(null));
check('mode: old hunt on', S.modeOf({ hunt: true }) === 'hunt', S.modeOf({ hunt: true }));
check('mode: old hunt off', S.modeOf({ hunt: false }) === 'standard', S.modeOf({ hunt: false }));
check('mode: chill', S.modeOf({ mode: 'chill', hunt: true }) === 'chill', S.modeOf({ mode: 'chill', hunt: true }));
check('mode: unknown value', S.modeOf({ mode: 'party' }) === 'standard', S.modeOf({ mode: 'party' }));

// groups: your own tier, one up, one down
const gs = l => JSON.stringify(S.groupsFor(l));
check('groups Tier 3', gs('3') === JSON.stringify([['3.1', '3.2'], ['4.1', '4.2'], ['2.1', '2.2']]), gs('3'));
check('groups Tier 1: own is 1.2, down is 1.1', gs('1') === JSON.stringify([['1.2'], ['2.1', '2.2'], ['1.1']]), gs('1'));
check('groups Tier 2: down is all of Tier 1', gs('2') === JSON.stringify([['2.1', '2.2'], ['3.1', '3.2'], ['1.1', '1.2']]), gs('2'));
check('groups Tier 5: nothing up (no Rare)', gs('5') === JSON.stringify([['5.1', '5.2', '5.3'], [], ['4.1', '4.2']]), gs('5'));
check('groups: no tier', S.groupsFor(null) === null && S.groupsFor('estimate') === null, [gs(null), gs('estimate')]);

// a small level list, plus a name
const list = L.create({ cutoffs: [['1.1', 5], ['1.2', 10], ['2.1', 15], ['2.2', 20], ['3.1', 30], ['3.2', 40], ['4.1', 50], ['4.2', 60], ['5.1', 70], ['5.2', 80], ['5.3', 90], ['Rare', null]],
  bases: { eins: { group: '1.1', rank: 5 }, Haus: { group: '2.1', rank: 15 }, gehen: { group: '2.1', rank: 12 }, Brücke: { group: '3.1', rank: 25 }, Weg: { group: '3.2', rank: 35 },
    Ufer: { group: '4.1', rank: 45 }, Gipfel: { group: '4.2', rank: 55 }, Grat: { group: '4.2', rank: 52 }, Zinne: { group: '5.1', rank: 65 }, selten: { group: 'Rare', rank: 99 } },
  forms: { ging: 'gehen', häuser: 'Haus' }, none: ['berlin'] }, 'de');
const exp = (vid, day, plays, mode, title) => ({ rec: 'exposure', content_id: 'youtube:' + vid, vid, title: title || vid, watched_on: day, t_start: day + 'T10:00:00Z', t_end: day + 'T10:10:00Z',
  audio_lang: 'de', track_lang: 'de', track_kind: 'asr', plays, mode });
const track = (vid, cues) => ({ rec: 'track', content_id: 'youtube:' + vid, lang: 'de', kind: 'asr', cues });
const cuesA = [[0, 2, 'Eins Haus und Berlin'], [2, 4, 'Die Brücke über dem Weg'], [4, 6, 'Ufer und Gipfel und Grat'], [6, 8, 'Zinne selten 2024'], [8, 10, 'Er ging zur Brücke']];
const tracks = { 'youtube:a': [track('a', cuesA)], 'youtube:b': [track('b', [[0, 2, 'Die Häuser am Weg'], [2, 4, 'Brücke']])], 'youtube:h': [track('h', [[0, 2, 'Brücke Weg Ufer']])] };
const base = { tracks, listFor: lang => lang === 'de' ? list : null, levelFor: () => '3', saved: [], known: {}, later: {}, now: Date.parse('2026-12-21T12:00:00Z') };
const run = o => S.forVideos(Object.assign({}, base, o));
const words = v => v ? v.words.map(w => w.word).join(' ') : null;

let r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])] });
// own tier: Brücke (25), Weg (35); one up: Ufer (45), Grat (52), Gipfel (55); one down: gehen (12), Haus (15). In each: most common first.
check('own tier, then one up, then one down', words(r[0]) === 'Brücke Weg Ufer Grat Gipfel gehen Haus', words(r[0]));
const of = tier => words(run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], levelFor: () => tier })[0]);
check('Tier 2: own, up, down', of('2') === 'gehen Haus Brücke Weg Eins'.replace('Eins', 'eins'), of('2'));
check('Tier 5: own, then one down, never Rare', of('5') === 'Zinne Ufer Grat Gipfel', of('5'));
check('Tier 1: up, then 1.1', of('1') === 'gehen Haus eins', of('1'));
const br = r[0] && r[0].words.find(w => w.word === 'Brücke');
check('first line and time of the word in the video', br && br.line === 'Die Brücke über dem Weg' && br.s === 2, br);
const ge = r[0] && r[0].words.find(w => w.word === 'gehen');
check('a form counts for its base word, with the form heard', ge && ge.form === 'ging' && ge.level.group === '2.1', ge);
check('no names, numbers, Rare, or words two tiers away', !/Berlin|selten|2024|Eins/.test(words(r[0])), words(r[0]));

r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 0]])] });
check('muted: nothing heard, no suggestions', r.length === 0, r);
r = run({ exps: [exp('a', '2026-12-20', [[0, 3, 1]])] });
check('only lines heard (≥ half with sound)', words(r[0]) === 'Brücke Weg Haus', words(r[0]));       // line 2 played 1 of 2 s: half counts
r = run({ exps: [exp('h', '2026-12-20', [[0, 2, 1]], 'hunt')] });
check('Hunt viewings give none', r.length === 0, r);
r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]], 'chill')] });
check('Chill viewings give suggestions', r.length === 1, r.length);

r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], saved: [{ lang: 'de', text: 'Brücken' }, { lang: 'de', text: 'ging' }],
  known: { 'de|weg': { word: 'Weg' } }, later: { 'de|ufer': { at: '2026-12-18T00:00:00Z' }, 'de|grat': { at: '2026-12-10T00:00:00Z' } } });
// Brücken: a compound/plural? not in the list -> saved as itself, so Brücke stays; ging saved -> gehen out; Weg known; Ufer hidden (3 days); Grat back (11 days)
check('saved (by base), known and Not now (7 days) are left out', words(r[0]) === 'Brücke Grat Gipfel Haus', words(r[0]));

// order: most common first, then heard in more videos; newest video first
r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]]), exp('b', '2026-12-21', [[0, 4, 1]], undefined, 'Video B')] });
check('newest video first', r.map(v => v.vid).join() === 'b,a', r.map(v => v.vid));
check('video B: its words', words(r[0]) === 'Brücke Weg Haus', words(r[0]));
const bb = r[0].words.find(w => w.word === 'Brücke');
check('heard in 2 videos', bb && bb.videos === 2, bb && bb.videos);
check('title kept', r[0].title === 'Video B', r[0].title);
check('no level: nothing', run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], levelFor: () => null }).length === 0, null);

// link, known record, counts
check('link 2 s before', S.linkOf('abc', 83.7) === 'https://www.youtube.com/watch?v=abc&t=81s', S.linkOf('abc', 83.7));
check('link never below 0', S.linkOf('abc', 1) === 'https://www.youtube.com/watch?v=abc&t=0s', S.linkOf('abc', 1));
const k = S.knownRecord('Brücke', 'de', '3.1', '2026-12-21T00:00:00Z', () => 0.1);
check('known record', JSON.stringify(k) === JSON.stringify({ word: 'Brücke', lang: 'de', at: '2026-12-21T00:00:00Z', level: '3.1', source: 'suggested', check: true }), k);
check('check flag about 1 in 5', S.knownRecord('x', 'de', '2.1', '', () => 0.5).check === false, null);
let n = 0; for (let i = 0; i < 5000; i++) if (S.knownRecord('x', 'de', '2.1', '').check) n++;
check('check flag ~20% of 5000', n > 850 && n < 1150, n);
let st = S.addSeen(null, 'de', { brücke: '3.1', weg: '3.2' });
check('seen added', st && Object.keys(st.seen.de).length === 2, st);
check('seen again: nothing new', S.addSeen(st, 'de', { brücke: '3.1' }) === null, null);
check('seen: Rare is not counted', S.addSeen(st, 'de', { selten: 'Rare' }) === null, null);
st = S.countAnswer(st, 'de', '3.1', 'known', 1); st = S.countAnswer(st, 'de', '3.1', 'saved', 1); st = S.countAnswer(st, 'de', '3.1', 'saved', -1); st = S.countAnswer(st, 'de', '3.1', 'later', -1);
const c = S.counts(st);
check('counts per group (undo takes back, never below 0)', JSON.stringify(c.de['3.1']) === JSON.stringify({ shown: 1, known: 1, saved: 0, later: 0 }), c.de);
check('counts: shown only', JSON.stringify(c.de['3.2']) === JSON.stringify({ shown: 1, known: 0, saved: 0, later: 0 }), c.de['3.2']);

// records from before v0.30.0: B1.1 … keep their counts as 3.1 …, A1 and A2 words are looked up again
{
  const find = (lang, w) => ({ haus: '1.1', suppe: '1.2', lampe: '1.2', hose: '2.1', koffer: '2.2', brücke: '3.1' })[w.toLowerCase()] || null;
  const old = { known: { 'de|haus': { word: 'Haus', lang: 'de', level: 'A1', check: true }, 'de|brücke': { word: 'Brücke', lang: 'de', level: 'B1.1' } }, later: { 'de|koffer': { at: 'x', level: 'A2' }, 'de|neu': { at: 'x', level: '3.1' } },
    suggestStats: { seen: { de: { haus: 'A1', suppe: 'A1', lampe: 'A1', hose: 'A2', koffer: 'A2', brücke: 'B1.1', wort: 'A2' } }, answers: { de: { A1: { known: 2, saved: 1, later: 0 }, A2: { known: 0, saved: 0, later: 2 }, 'B1.1': { known: 1, saved: 2, later: 3 } } } } };
  const before = JSON.stringify(old), m = S.migrateLevels(old, find, () => ['Suppe']);
  check('old records: known and later get steps, the rest stays', m.known['de|haus'].level === '1.1' && m.known['de|haus'].check === true && m.known['de|brücke'].level === '3.1' && m.later['de|koffer'].level === '2.2' && m.later['de|neu'].level === '3.1', m);
  check('old stats: words shown are looked up again', JSON.stringify(m.suggestStats.seen.de) === JSON.stringify({ haus: '1.1', suppe: '1.2', lampe: '1.2', hose: '2.1', koffer: '2.2', brücke: '3.1', wort: '2.2' }), m.suggestStats.seen.de);
  const an = m.suggestStats.answers.de;
  check('old stats: B1.1 keeps its counts', JSON.stringify(an['3.1']) === JSON.stringify({ known: 1, saved: 2, later: 3 }), an);
  check('old stats: A1 and A2 by the answers on record, the rest where most words were', JSON.stringify(an['1.1']) === JSON.stringify({ known: 1, saved: 0, later: 0 }) && JSON.stringify(an['1.2']) === JSON.stringify({ known: 1, saved: 1, later: 0 }) && an['2.2'].later === 2, an);
  const sum = a => Object.values(a).reduce((n, x) => n + x.known + x.saved + x.later, 0);
  check('old stats: no answer lost or added', sum(an) === sum(old.suggestStats.answers.de), [sum(an), sum(old.suggestStats.answers.de)]);
  check('the old maps are not changed, a second run does nothing', JSON.stringify(old) === before && S.migrateLevels(Object.assign({}, old, m), find) === null, null);
  check('nothing stored: nothing to do', S.migrateLevels({}, find) === null, null);
}

// "Clear all suggestions": only viewings started after it count, for that language alone
{
  const mk = (id, lang, line, start, more) => ({ exp: { rec: 'exposure', content_id: 'youtube:' + id, vid: id, lang, audio_lang: lang, watched_on: start.slice(0, 10), t_start: start, t_end: start.slice(0, 11) + '23:00:00.000Z', plays: [[0, 10, 1]], ...more },
    track: { rec: 'track', content_id: 'youtube:' + id, lang, audio_lang: lang, cues: [[0, 5, line]] } });
  const vs = [mk('a', 'de', 'Wir gehen über die Brücke.', '2026-01-01T10:00:00.000Z'), mk('b', 'de', 'Wir gehen über die Brücke.', '2026-01-03T10:00:00.000Z'), mk('c', 'es', 'Vamos por el puente.', '2026-01-01T10:00:00.000Z')];
  const one = () => ({ find: f => /^(brücke|puente)$/i.test(f) ? { base: f, source: 'rank', group: '3.1', sort: 1, rank: 1 } : null });
  const run = (cleared, exps = vs.map(v => v.exp)) => S.forVideos({ exps, tracks: Object.fromEntries(vs.map(v => [v.exp.content_id, [v.track]])), listFor: one, levelFor: () => '3', saved: [], known: {}, later: {}, cleared, now: 0 }).map(v => v.vid).sort().join();
  check('clear: nothing cleared, everything is there', run(undefined) === 'a,b,c' && run({}) === 'a,b,c', run({}));
  check('clear: German, only the video watched after it, Spanish stays', run({ de: '2026-01-02T00:00:00.000Z' }) === 'b,c', run({ de: '2026-01-02T00:00:00.000Z' }));
  check('clear: Spanish', run({ es: '2026-01-02T00:00:00.000Z' }) === 'a,b', run({ es: '2026-01-02T00:00:00.000Z' }));
  check('clear: a video running at that moment is cleared too', run({ de: '2026-01-03T12:00:00.000Z' }) === 'c', run({ de: '2026-01-03T12:00:00.000Z' }));
  check('clear: watched again later, it gives suggestions again', run({ de: '2026-01-04T00:00:00.000Z' }, [...vs.map(v => v.exp), { ...vs[0].exp, watched_on: '2026-01-05', t_start: '2026-01-05T10:00:00.000Z', t_end: '2026-01-05T11:00:00.000Z' }]) === 'a,c', null);
}

// known words are not hunted, by base word
L.setKnown({ 'de|brücke': k });
check('known: not hunted', L.isKnownForHunt('Brücke', 'de') && L.isKnownForHunt('brücke', 'de'), null);
check('known: other language', !L.isKnownForHunt('brücke', 'es'), null);
L.setKnown(null);
check('known: cleared', !L.isKnownForHunt('brücke', 'de'), null);

console.log(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
