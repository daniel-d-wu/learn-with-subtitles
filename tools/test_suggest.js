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

// groups: the Hunt range, one below, one above
const gs = l => JSON.stringify(S.groupsFor(l));
check('groups B1', gs('B1') === JSON.stringify({ range: ['B1.1', 'B1.2', 'B2.1'], below: 'A2', above: 'B2.2' }), gs('B1'));
check('groups A1', gs('A1') === JSON.stringify({ range: ['A2'], below: 'A1', above: 'B1.1' }), gs('A1'));
check('groups C1: none above (no Rare)', gs('C1') === JSON.stringify({ range: ['C1.1', 'C1.2', 'C1.3'], below: 'B2.2', above: null }), gs('C1'));
check('groups: no level', S.groupsFor(null) === null && S.groupsFor('estimate') === null, [gs(null), gs('estimate')]);

// a small level list: one word per group, plus a name
const list = L.create({ cutoffs: [['A1', 10], ['A2', 20], ['B1.1', 30], ['B1.2', 40], ['B2.1', 50], ['B2.2', 60], ['C1.1', 70], ['C1.2', 80], ['C1.3', 90], ['Rare', null]],
  bases: { eins: { group: 'A1', rank: 5 }, Haus: { group: 'A2', rank: 15 }, gehen: { group: 'A2', rank: 12 }, Brücke: { group: 'B1.1', rank: 25 }, Weg: { group: 'B1.2', rank: 35 },
    Ufer: { group: 'B2.1', rank: 45 }, Gipfel: { group: 'B2.2', rank: 55 }, Grat: { group: 'B2.2', rank: 52 }, Zinne: { group: 'C1.1', rank: 65 }, selten: { group: 'Rare', rank: 99 } },
  forms: { ging: 'gehen', häuser: 'Haus' }, none: ['berlin'] }, 'de');
const exp = (vid, day, plays, mode, title) => ({ rec: 'exposure', content_id: 'youtube:' + vid, vid, title: title || vid, watched_on: day, t_start: day + 'T10:00:00Z', t_end: day + 'T10:10:00Z',
  audio_lang: 'de', track_lang: 'de', track_kind: 'asr', plays, mode });
const track = (vid, cues) => ({ rec: 'track', content_id: 'youtube:' + vid, lang: 'de', kind: 'asr', cues });
const cuesA = [[0, 2, 'Eins Haus und Berlin'], [2, 4, 'Die Brücke über dem Weg'], [4, 6, 'Ufer und Gipfel und Grat'], [6, 8, 'Zinne selten 2024'], [8, 10, 'Er ging zur Brücke']];
const tracks = { 'youtube:a': [track('a', cuesA)], 'youtube:b': [track('b', [[0, 2, 'Die Häuser am Weg'], [2, 4, 'Brücke']])], 'youtube:h': [track('h', [[0, 2, 'Brücke Weg Ufer']])] };
const base = { tracks, listFor: lang => lang === 'de' ? list : null, levelFor: () => 'B1', saved: [], known: {}, later: {}, now: Date.parse('2026-12-21T12:00:00Z') };
const run = o => S.forVideos(Object.assign({}, base, o));
const words = v => v ? v.words.map(w => w.word).join(' ') : null;

let r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])] });
// range B1.1 B1.2 B2.1: Brücke, Weg, Ufer; below A2: one of Haus (15) / gehen (12) -> gehen; above B2.2: Grat (52) before Gipfel (55)
check('picks: range + 1 below + 1 above, by rank', words(r[0]) === 'gehen Brücke Weg Ufer Grat', words(r[0]));
const br = r[0] && r[0].words.find(w => w.word === 'Brücke');
check('first line and time of the word in the video', br && br.line === 'Die Brücke über dem Weg' && br.s === 2, br);
const ge = r[0] && r[0].words.find(w => w.word === 'gehen');
check('a form counts for its base word, with the form heard', ge && ge.form === 'ging' && ge.level.group === 'A2', ge);
check('no names, numbers, Rare, A1 below the probe', !/Berlin|selten|2024|Eins/.test(words(r[0])), words(r[0]));

r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 0]])] });
check('muted: nothing heard, no suggestions', r.length === 0, r);
r = run({ exps: [exp('a', '2026-12-20', [[0, 3, 1]])] });
check('only lines heard (≥ half with sound)', words(r[0]) === 'Haus Brücke Weg', words(r[0]));       // line 2 played 1 of 2 s: half counts; Haus = the one below
r = run({ exps: [exp('h', '2026-12-20', [[0, 2, 1]], 'hunt')] });
check('Hunt viewings give none', r.length === 0, r);
r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]], 'chill')] });
check('Chill viewings give suggestions', r.length === 1, r.length);

r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], saved: [{ lang: 'de', text: 'Brücken' }, { lang: 'de', text: 'ging' }],
  known: { 'de|weg': { word: 'Weg' } }, later: { 'de|ufer': { at: '2026-12-18T00:00:00Z' }, 'de|grat': { at: '2026-12-10T00:00:00Z' } } });
// Brücken: a compound/plural? not in the list -> saved as itself, so Brücke stays; ging saved -> gehen out; Weg known; Ufer hidden (3 days); Grat back (11 days)
check('saved (by base), known and Not now (7 days) are left out', words(r[0]) === 'Haus Brücke Grat', words(r[0]));

// order: most common first, then heard in more videos; newest video first
r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]]), exp('b', '2026-12-21', [[0, 4, 1]], undefined, 'Video B')] });
check('newest video first', r.map(v => v.vid).join() === 'b,a', r.map(v => v.vid));
check('video B: its words', words(r[0]) === 'Haus Brücke Weg', words(r[0]));
const bb = r[0].words.find(w => w.word === 'Brücke');
check('heard in 2 videos', bb && bb.videos === 2, bb && bb.videos);
check('title kept', r[0].title === 'Video B', r[0].title);
check('no level: nothing', run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], levelFor: () => null }).length === 0, null);

// link, known record, counts
check('link 2 s before', S.linkOf('abc', 83.7) === 'https://www.youtube.com/watch?v=abc&t=81s', S.linkOf('abc', 83.7));
check('link never below 0', S.linkOf('abc', 1) === 'https://www.youtube.com/watch?v=abc&t=0s', S.linkOf('abc', 1));
const k = S.knownRecord('Brücke', 'de', 'B1.1', '2026-12-21T00:00:00Z', () => 0.1);
check('known record', JSON.stringify(k) === JSON.stringify({ word: 'Brücke', lang: 'de', at: '2026-12-21T00:00:00Z', level: 'B1.1', source: 'suggested', check: true }), k);
check('check flag about 1 in 5', S.knownRecord('x', 'de', 'A2', '', () => 0.5).check === false, null);
let n = 0; for (let i = 0; i < 5000; i++) if (S.knownRecord('x', 'de', 'A2', '').check) n++;
check('check flag ~20% of 5000', n > 850 && n < 1150, n);
let st = S.addSeen(null, 'de', { brücke: 'B1.1', weg: 'B1.2' });
check('seen added', st && Object.keys(st.seen.de).length === 2, st);
check('seen again: nothing new', S.addSeen(st, 'de', { brücke: 'B1.1' }) === null, null);
check('seen: Rare is not counted', S.addSeen(st, 'de', { selten: 'Rare' }) === null, null);
st = S.countAnswer(st, 'de', 'B1.1', 'known', 1); st = S.countAnswer(st, 'de', 'B1.1', 'saved', 1); st = S.countAnswer(st, 'de', 'B1.1', 'saved', -1); st = S.countAnswer(st, 'de', 'B1.1', 'later', -1);
const c = S.counts(st);
check('counts per group (undo takes back, never below 0)', JSON.stringify(c.de['B1.1']) === JSON.stringify({ shown: 1, known: 1, saved: 0, later: 0 }), c.de);
check('counts: shown only', JSON.stringify(c.de['B1.2']) === JSON.stringify({ shown: 1, known: 0, saved: 0, later: 0 }), c.de['B1.2']);

// known words are not hunted, by base word
L.setKnown({ 'de|brücke': k });
check('known: not hunted', L.isKnownForHunt('Brücke', 'de') && L.isKnownForHunt('brücke', 'de'), null);
check('known: other language', !L.isKnownForHunt('brücke', 'es'), null);
L.setKnown(null);
check('known: cleared', !L.isKnownForHunt('brücke', 'de'), null);

console.log(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
