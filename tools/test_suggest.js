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

// steps: your own and the next one
const gs = l => JSON.stringify(S.groupsFor(l));
for (const [l, want] of Object.entries({ 1: ['1.2', '2.1'], 2.1: ['2.1', '2.2'], 2.2: ['2.2', '3.1'], 3.1: ['3.1', '3.2'], 3.2: ['3.2', '4.1'], 4.2: ['4.2', '5.1'], 5.2: ['5.2', '5.3'], 5.3: ['5.3'] })) check('steps of ' + l, gs(l) === JSON.stringify(want), gs(l));
check('steps: no level', S.groupsFor(null) === null && S.groupsFor('estimate') === null, [gs(null), gs('estimate')]);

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
const base = { tracks, listFor: lang => lang === 'de' ? list : null, levelFor: () => '3.1', saved: [], known: {}, later: {}, now: Date.parse('2026-12-21T12:00:00Z') };
const run = o => S.forVideos(Object.assign({}, base, o));
const words = v => v ? v.words.map(w => w.word).join(' ') : null;

const house = run({ levelFor: () => '2.1', exps: ['a', 'b'].map(id => exp(id, '2026-12-20', [[0, 10, 1]])) }).flatMap(v => v.words).find(w => w.word === 'Haus');
check('heard forms across videos', house?.forms.length === 1 && house.forms[0] !== house.form && house.forms[0] === 'Häuser', house);
const verbs = run({ levelFor: () => '2.1', tracks: { 'youtube:a': [track('a', [[0, 2, 'Wir gehen'], [2, 4, 'Ging er?'], [4, 6, 'GING sie?']])] }, exps: [exp('a', '2026-12-20', [[0, 6, 1]])] });
check('sentence-start verb and capitals normalize once', verbs[0]?.words[0]?.forms.join() === 'ging', verbs);
check('only the highlighted form heard', run({ levelFor: () => '2.1', exps: [exp('a', '2026-12-20', [[0, 10, 1]])] })[0].words.find(w => w.word === 'gehen').forms.length === 0);

let r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])] });
// Brücke is heard twice, Weg once. Just started (fewer than 10 words heard twice): the newest video shows both.
check('most often heard first', words(r[0]) === 'Brücke Weg' && r[0].first === 2, r[0]);
check('how often it was heard', r[0].words.map(w => w.times).join() === '2,1', r[0].words);
const of = level => words(run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], levelFor: () => level })[0]);
check('3.2: 3.2 and 4.1', of('3.2') === 'Weg Ufer', of('3.2'));
check('2.1: only 2.1 and 2.2', of('2.1') === 'gehen Haus', of('2.1'));
check('5.3 and 5.2: never Rare', of('5.3') === null && of('5.2') === null && of('5.1') === 'Zinne', [of('5.3'), of('5.1')]);
check('4.2: its own step first, then the more common word', of('4.2') === 'Grat Gipfel Zinne', of('4.2'));
check('Level 1: 2.1, never 1.1', of('1') === 'gehen Haus', of('1'));
const br = r[0].words.find(w => w.word === 'Brücke');
check('first line and time of the word in the video', br && br.line === 'Die Brücke über dem Weg' && br.s === 2, br);
const ge = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], levelFor: () => '2.1' })[0].words.find(w => w.word === 'gehen');
check('a form counts for its base word, with the form heard', ge && ge.form === 'ging' && ge.level.group === '2.1', ge);

r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 0]])] });
check('muted: nothing heard, no suggestions', r.length === 0, r);
r = run({ exps: [exp('a', '2026-12-20', [[0, 3, 1]])] });
check('only lines heard (≥ half with sound)', words(r[0]) === 'Brücke Weg' && r[0].words[0].times === 1, r[0]);       // line 2 played 1 of 2 s: half counts
r = run({ exps: [exp('h', '2026-12-20', [[0, 2, 1]], 'hunt')] });
check('Hunt viewings give none', r.length === 0, r);
r = run({ exps: [exp('b', '2026-12-20', [[0, 4, 1]], 'chill'), exp('h', '2026-12-21', [[0, 2, 1]], 'hunt')] });
check('… but they count for how often a word was heard; Chill gives suggestions', r.length === 1 && r[0].vid === 'b' && r[0].words.every(w => w.times === 2), r);
r = run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]]), exp('b', '2026-12-21', [[0, 4, 1]], undefined, 'Video B')] });
check('each word once, under the newest video; a video without one is not listed', r.length === 1 && r[0].vid === 'b' && r[0].title === 'Video B' && r[0].words.map(w => w.word + w.times).join() === 'Brücke3,Weg2', r);
check('no level: nothing', run({ exps: [exp('a', '2026-12-20', [[0, 10, 1]])], levelFor: () => null }).length === 0, null);

// Bigger: German with forms, Spanish without. Made-up words w1, w2 …: rank = number; 1 to 20 are 3.1, 21 to 40 are 3.2, 41 to 60 are 4.1.
for (const lang of ['de', 'es']) {
  const word = i => 'w' + 'abcdefghij'[Math.floor(i / 10)] + 'abcdefghij'[i % 10], step = i => i <= 20 ? '3.1' : i <= 40 ? '3.2' : '4.1';
  const big = L.create({ cutoffs: [['3.1', 20], ['3.2', 40], ['4.1', 60], ['Rare', null]], bases: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [word(i + 1), { group: step(i + 1), rank: i + 1 }])),
    forms: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [word(i + 1) + 'en', word(i + 1)])) }, lang);
  // video(id, day, { number: how often }): each word in lines of its own, every second time in its other form
  const video = (id, day, ns, more = {}) => { let s = 0; const cues = []; for (const [i, n] of Object.entries(ns)) for (let k = 0; k < n; k++) cues.push([s, s += 2, word(+i) + (k % 2 ? 'en' : '')]);
    return { exp: { ...exp(id, day, [[0, s, 1]]), audio_lang: lang, track_lang: lang, ...more }, track: { ...track(id, cues), lang } }; };
  const all = (vs, o = {}) => S.forVideos({ exps: vs.map(v => v.exp), tracks: Object.fromEntries(vs.map(v => [v.exp.content_id, [v.track]])), listFor: l => l === lang ? big : null, levelFor: () => '3.1', saved: [], known: {}, later: {}, now: Date.parse('2026-12-21T12:00:00Z'), ...o });
  const nums = v => v.words.map(w => { for (let i = 1; i <= 60; i++) if (word(i) === w.word) return i; }), show = r => r.map(v => v.vid + ' ' + nums(v).slice(0, v.first).join() + ' | ' + nums(v).slice(v.first).join()).join(' / ');
  const is = (name, r, want) => check(lang + ': ' + name, show(r) === want, show(r));
  const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i + 1, 2])), key = i => lang + '|' + word(i), at = '2026-12-20T20:00:00Z';
  const A = video('a', '2026-12-20', { ...many, 30: 5, 12: 1, 25: 1, 45: 9 });
  is('12 words heard twice: 10, the most often heard first, then the more common one; words heard once last', all([A]), 'a 30,1,2,3,4,5,6,7,8,9 | 10,11,12,25');
  is('heard equally often: the own step first', all([video('a', '2026-12-20', { ...many, 21: 3, 2: 3, 1: 3 })]), 'a 1,2,21,3,4,5,6,7,8,9 | 10,11');
  is('3.2: the next step is 4.1', all([A], { levelFor: () => '3.2' }), 'a 45,30,25 | ');
  const ans = (o, ...is) => Object.fromEntries(is.map(i => [key(i), { at: o }]));
  is('answered after the video: no new one moves up', all([A], { known: ans(at, 30, 1), later: ans(at, 2) }), 'a 3,4,5,6,7,8,9 | 10,11,12,25');
  is('saved after the video: the same', all([A], { saved: [{ lang, text: word(30), occurrences: [{ t: at }] }] }), 'a 1,2,3,4,5,6,7,8,9 | 10,11,12,25');
  is('answered before the video: no place in its list', all([A], { known: ans('2026-12-19T00:00:00Z', 30), saved: [{ lang, text: word(1), occurrences: [{ t: '2026-12-01T00:00:00Z' }, { t: at }] }] }), 'a 2,3,4,5,6,7,8,9,10,11 | 12,25');
  is('"Not now" is over after 7 days', all([A], { later: { ...ans('2026-12-10T00:00:00Z', 30) } }), 'a 30,1,2,3,4,5,6,7,8,9 | 10,11,12,25');
  const done = ans(at, 30, 1, 2, 3, 4, 5, 6, 7, 8, 9);
  is('all ten answered: the video goes, with what is behind "Show more"', all([A], { known: done }), '');
  is('… and a word from there comes back when it is heard again', all([A, video('b', '2026-12-21', { 11: 1, 1: 1 })], { known: done }), 'b 11 | ');
  is('one word in three videos: under the newest', all([video('a', '2026-12-18', { ...many, 30: 1 }), video('b', '2026-12-19', { 30: 1, 5: 1 }), video('c', '2026-12-20', { 30: 1 })]), 'c 30 |  / b 5 |  / a 1,2,3,4,6,7,8,9,10,11 | ');
  is('no word heard twice in the newest video: it is not listed', all([A, video('b', '2026-12-21', { 13: 1 })]), 'a 30,1,2,3,4,5,6,7,8,9 | 10,11,12,25');
  is('just started: the newest video is filled up to 10 with words heard once', all([video('a', '2026-12-19', { 1: 2, 2: 1 }), video('b', '2026-12-20', { 20: 2, 21: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 })]), 'b 20,3,4,5,6,7,8,9,10,11 | 12,21 / a 1 | 2');
  is('just started, all answered: the page is finished', all([video('a', '2026-12-20', { 1: 1, 2: 1 })], { known: ans(at, 1, 2) }), '');
  is('two forms are one word', all([video('a', '2026-12-20', { ...many, 1: 1 }), { ...video('b', '2026-12-19', {}), track: { ...track('b', [[0, 2, word(1) + 'en']]), lang } }].map((v, i) => i ? { exp: { ...v.exp, plays: [[0, 2, 1]] }, track: v.track } : v)), 'a 1,2,3,4,5,6,7,8,9,10 | 11');
}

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
    track: { rec: 'track', content_id: 'youtube:' + id, lang, audio_lang: lang, cues: [[0, 5, line], [5, 10, line]] } });
  const vs = [mk('a', 'de', 'Wir sehen einen Fluss.', '2026-01-01T10:00:00.000Z'), mk('b', 'de', 'Wir gehen über die Brücke.', '2026-01-03T10:00:00.000Z'), mk('c', 'es', 'Vamos por el puente.', '2026-01-01T10:00:00.000Z')];
  const one = () => ({ find: f => /^(brücke|fluss|puente)$/i.test(f) ? { base: f, source: 'rank', group: '3.1', sort: 1, rank: 1 } : null });
  const run = (cleared, exps = vs.map(v => v.exp)) => S.forVideos({ exps, tracks: Object.fromEntries(vs.map(v => [v.exp.content_id, [v.track]])), listFor: one, levelFor: () => '3.1', saved: [], known: {}, later: {}, cleared, now: 0 }).map(v => v.vid).sort().join();
  check('clear: nothing cleared, everything is there', run(undefined) === 'a,b,c' && run({}) === 'a,b,c', run({}));
  check('clear: German, only the video watched after it, Spanish stays', run({ de: '2026-01-02T00:00:00.000Z' }) === 'b,c', run({ de: '2026-01-02T00:00:00.000Z' }));
  check('clear: Spanish', run({ es: '2026-01-02T00:00:00.000Z' }) === 'a,b', run({ es: '2026-01-02T00:00:00.000Z' }));
  check('clear: a video running at that moment is cleared too', run({ de: '2026-01-03T12:00:00.000Z' }) === 'c', run({ de: '2026-01-03T12:00:00.000Z' }));
  check('clear: watched again later, it gives suggestions again', run({ de: '2026-01-04T00:00:00.000Z' }, [...vs.map(v => v.exp), { ...vs[0].exp, watched_on: '2026-01-05', t_start: '2026-01-05T10:00:00.000Z', t_end: '2026-01-05T11:00:00.000Z' }]) === 'a,c', null);
}

// "Show more": the opened words stay when the first ten are answered, and nothing moves up in their place (since v0.66.2).
for (const lang of ['de', 'es']) {
  const all = Array.from({ length: 25 }, (_, i) => 'wort' + String.fromCharCode(97 + i)), key = w => lang + '|' + w;
  const line = all.join(' '), x = { exp: exp('m', '2026-12-20', [[0, 4, 1]], 'chill'), track: track('m', [[0, 2, line], [2, 4, line]]) };
  x.exp.audio_lang = x.track.lang = x.track.audio_lang = lang;
  const list = { find: w => all.includes(w) ? { base: w, source: 'rank', group: '3.1', sort: 1, rank: all.indexOf(w) } : null };
  const known = ws => Object.fromEntries(ws.map(w => [key(w), { at: '2026-12-22T10:00:00.000Z' }]));
  const see = (opened, done) => { const v = S.forVideos({ exps: [x.exp], tracks: { [x.exp.content_id]: [x.track] }, listFor: () => list, levelFor: () => '3.1', saved: [], known: known(done), later: {}, now: Date.parse('2026-12-23T12:00:00Z'), opened: opened && new Set(opened.map(key)) })[0]; return v ? v.first + '/' + v.words.length + ' ' + v.words[0].word : 'gone'; };
  const ten = all.slice(0, 10), more = all.slice(10, 20);
  check(lang + ' more: closed', see(null, []) === '10/25 worta', see(null, []));
  check(lang + ' more: opened', see(more, []) === '20/25 worta', see(more, []));
  check(lang + ' more: an opened word answered, none moves up', see(more, [more[0]]) === '19/24 worta', see(more, [more[0]]));
  check(lang + ' more: ten answered, opened ones stay, the rest goes', see(more, ten) === '10/10 wortk', see(more, ten));
  check(lang + ' more: ten answered, opened again', see(null, ten) === 'gone', see(null, ten));
  check(lang + ' more: all answered', see(more, [...ten, ...more]) === 'gone', see(more, [...ten, ...more]));
}

// known words are not hunted, by base word
L.setKnown({ 'de|brücke': k });
check('known: not hunted', L.isKnownForHunt('Brücke', 'de') && L.isKnownForHunt('brücke', 'de'), null);
check('known: other language', !L.isKnownForHunt('brücke', 'es'), null);
L.setKnown(null);
check('known: cleared', !L.isKnownForHunt('brücke', 'de'), null);

// "[Brücke]" is a sound label: not suggested, and not heard a second time (since v0.60.3).
{
  const t = { 'youtube:s': [track('s', [[0, 2, '[Brücke] Weg'], [2, 4, '[Ufer] und ein Weg']])] };
  const r = run({ exps: [exp('s', '2026-12-20', [[0, 4, 1]], 'chill')], tracks: t });
  check('sound labels are not suggested', words(r[0]) === 'Weg', r[0]);
}
console.log(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
