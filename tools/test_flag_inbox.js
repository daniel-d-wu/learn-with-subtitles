// The way of a flag (since v0.37.0): core/flag_send.js in Lomb, server/flag-inbox/worker.js, tools/fetch_flags.js. The real code of all
// three, with a database in memory. Never the real inbox. Run: deno run --allow-read tools/test_flag_inbox.js
import '../extension/core/heard.js';
import '../extension/core/i18n.js';
import '../extension/core/saved.js';
import '../extension/core/reports.js';
import '../extension/core/flag_send.js';
import worker, { cleanUp, valid } from '../server/flag-inbox/worker.js';
import { localEnv } from '../server/flag-inbox/local.js';
import { commentsText, entries, get, listText, sameEntries, sinceOf } from './fetch_flags.js';
const F = globalThis.LombFlags, R = globalThis.LombReports;
let ok = 0, bad = 0;
const check = (name, cond, got) => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); } };

const KEY = 'test-key-'.repeat(5), BASE = 'https://inbox.test';
const ask = (env, method, path, body, headers = {}) => worker.fetch(new Request(BASE + path, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
const reader = env => async (method, path, body) => { const r = await ask(env, method, path, body, { authorization: 'Bearer ' + KEY }); if (!r.ok) throw Error(r.status); return r.json(); };
const id = n => 'flag-000000-' + String(n).padStart(6, '0');
const word = (n, more) => R.make({ lang: 'de', word: 'Brücke', where: 'box', line: 'Die Brücke ist lang.', at_word: 1, reason: 'definition', note: 'a note', vid: 'secretvid', title: 'Secret title', t: 12.5,
  shown: { readings: [{ pos: 'noun', gloss: 'bridge', base: null, gender: 'f', local: null }], meaning: 'bridge', gender: 'f', level: '2.1', missing: false }, ext: '0.37.0', ...more }, new Date('2026-12-23T21:15:16Z'), id(n));
// A flagged sentence, as Lomb 0.33.0 to 0.39.1 kept it.
const line = (n, more) => ({ ...word(n), word: '', where: 'line', line: 'Das ist mir Wurst.', trans: 'That is sausage to me.', whole: 'Das ist mir Wurst, sagt sie.', by: 'lomb', native: 'en', before: 'Secret before', after: 'Secret after', kind: 'asr', joined: true, reason: 'literal', ...more });
const TEXT = /Brücke ist|Wurst|sausage|at_word|"line"|"whole"|"trans"/;

// 1. What is sent
const w = F.outgoing(word(1), 'en');
// What Lomb 0.37.0 to 0.39.1 sends for the same word, and for a sentence.
const oldWord = { ...w, line: 'Die Brücke ist lang.', at_word: 1 };
const oldLine = { ...w, id: id(2), word: '', where: 'line', reason: 'literal', by: 'lomb', kind: 'asr', joined: true, line: 'Das ist mir Wurst.', whole: 'Das ist mir Wurst, sagt sie.', trans: 'That is sausage to me.' };
check('a flagged word: exactly these fields', Object.keys(w).sort().join() === 'at,ext,format,id,lang,native,note,reason,shown,where,word', Object.keys(w).sort());
check('never the subtitle text, the video, its title, or a time', !/secret|21:15|vid|title|"t"|before|after/i.test(JSON.stringify(w)) && !TEXT.test(JSON.stringify(w)) && w.at === '2026-12-23', w);
check('a sentence flagged before 0.40.0 is never sent', F.outgoing(line(2), 'en') === null && !F.pending({ [id(2)]: line(2), [id(3)]: line(3, { inbox: 'try' }) }).length, null);
const phrase = (n, more) => word(n, { word: 'Die Brücke ist lang', where: 'phrases', shown: null, note: '', ...more });
const SAID = /Brücke ist/;
check('a phrase is never sent, wherever it was flagged (found by qa, PR #56)', ['phrases', 'saved', 'box', 'words', 'suggested'].every(where => F.outgoing(phrase(2, { where }), 'en') === null) && F.outgoing(phrase(2, { word: 'Die\u00a0Brücke' }), 'en') === null && !F.pending({ [id(2)]: phrase(2), [id(3)]: phrase(3, { inbox: 'try' }) }).length, null);
check('a single word is, also with a hyphen or a space around it', ['Brücke', 'E-Mail', ' Brücke ', "geht's"].every(x => F.outgoing(word(2, { word: x }), 'en')), null);
check('the inbox accepts it, and what older versions send', valid(w) && valid(oldWord) && valid(oldLine), null);
// Two words without a space between them are a phrase too, and Saved phrases never send anything (found by qa, PR #73).
const GLUED = ['Guten—Morgen', 'Guten–Morgen', 'Guten\u200bMorgen', 'Guten\u2060Morgen', 'Guten.Morgen', 'Guten/Morgen', 'Guten,Morgen', 'Guten…Morgen', 'Guten_Morgen', 'Guten·Morgen'];
check('words joined by a dash, a dot or an invisible sign are never sent', GLUED.filter(x => F.outgoing(word(2, { word: x }), 'en') || F.pending({ a: word(2, { word: x, inbox: 'try' }) }).length).length === 0, GLUED.filter(x => F.outgoing(word(2, { word: x }), 'en')));
check('nothing flagged under Saved phrases is sent, not even one word', F.outgoing(word(2, { where: 'phrases' }), 'en') === null && !F.pending({ a: word(2, { where: 'phrases', inbox: 'try' }) }).length, null);
{
  const posts = [], st = { map: { [id(5)]: word(5, { word: 'Guten—Morgen', where: 'phrases' }), [id(6)]: word(6, { word: 'Guten\u200bMorgen' }), [id(7)]: word(7) }, inbox: F.stateOf({ on: true }) };
  const s = F.sender({ url: BASE, native: () => 'en', change: async fn => { const n = fn(st); st.map = n.map; st.inbox = n.inbox; return n.out; }, fetch: async (u, o) => { posts.push(JSON.parse(o.body).word); return { ok: true, status: 200 }; }, later: () => 1, stop() {} });
  await s.run();
  check('the sender: only the single word goes out', posts.join() === 'Brücke', posts);
}
// A verb with sich (since v0.75.0): the box had "ziehe mich um"; what goes out is the dictionary's word, its base form and the meaning, no line.
{
  const u = { word: 'umziehen', pos: 'verb', gloss: 'change clothes', base: 'umziehen', self: 'sich', pair: [1, 2, 3], list: ['to change clothes'] }, at = globalThis.LombSaved.flagWord('ziehe mich um', u);
  const rep = globalThis.LombReports.make({ lang: 'de', word: at, where: 'box', line: 'Ich ziehe mich um.', shown: globalThis.LombReports.shownOf({ found: true, uses: [u] }) }, new Date(), 'a'.repeat(20)), out = globalThis.LombFlags.outgoing(rep, 'en');
  check('a verb with sich is sent as a word', !!out && valid(out) && out.word === 'umziehen' && out.shown.readings[0].base === 'sich umziehen' && out.shown.meaning === 'to change clothes' && !/ziehe mich|Ich /.test(JSON.stringify(out)), out);
  check('a phrase still is not', globalThis.LombFlags.outgoing(globalThis.LombReports.make({ lang: 'de', word: 'auf der Hut', where: 'box' }, new Date(), 'b'.repeat(20)), 'en') === null, null);
}
check('every report make() lets through is accepted', [word(3, { note: 'n'.repeat(9000), line: 'x'.repeat(9000), shown: null, reason: null }), word(5, { where: 'suggested', at_word: null })].every(r => valid(F.outgoing(r, 'de'))), null);

// 2. The inbox
let env = await localEnv(KEY);
const rows = () => env.rows('SELECT * FROM flags ORDER BY id');
check('stored', (await ask(env, 'POST', '/v1/flags', w)).status === 200 && rows().length === 1, rows());
check('no address and no time of day in the database', !/\d\d:\d\d/.test(JSON.stringify(rows())) && Object.keys(rows()[0]).join() === 'id,received,changed,data,handled,fixed_in', rows());
await ask(env, 'POST', '/v1/flags', { ...w, note: 'better: bridge', reason: null, word: 'other' });
const second = JSON.parse(rows()[0].data);
check('the same id again: one flag, new reason and note, the rest stays', rows().length === 1 && second.note === 'better: bridge' && second.reason === null && second.word === 'Brücke', second);
await ask(env, 'POST', '/v1/flags', { ...oldWord, note: 'from an older Lomb' });
check('the same id from an older version: no text comes in with it', rows().length === 1 && /from an older Lomb/.test(rows()[0].data) && !TEXT.test(rows()[0].data), rows());
await ask(env, 'DELETE', '/v1/flags/' + id(1)); await ask(env, 'POST', '/v1/flags', oldWord);
check('an older version: the flag is kept, its text thrown away', rows().length === 1 && JSON.parse(rows()[0].data).word === 'Brücke' && !TEXT.test(rows()[0].data), rows());
const sentence = await ask(env, 'POST', '/v1/flags', oldLine);
check('an older version\'s sentence: accepted, so that it is not sent again, and not kept', sentence.status === 200 && rows().length === 1, rows());
for (const where of ['phrases', 'box', 'saved']) { const r = await ask(env, 'POST', '/v1/flags', { ...oldWord, id: id(6), where, word: 'Die Brücke ist lang' }); check('an older version\'s phrase (' + where + '): accepted and not kept', r.status === 200 && rows().length === 1 && !SAID.test(JSON.stringify(rows())), rows()); }
const wrong = { 'a field too many': { ...w, vid: 'x' }, 'a field too many inside': { ...w, shown: { ...w.shown, x: 1 } }, 'too long': { ...w, note: 'n'.repeat(1001) }, 'no word': { ...w, word: ' ' }, 'a time': { ...w, at: '2026-12-23T10:00:00Z' },
  'another format': { ...w, format: 2 }, 'no format': { ...w, format: undefined }, 'a reason of a sentence': { ...w, reason: 'literal' }, 'an odd id': { ...w, id: "x' OR 1=1 --xxxxxxxx" }, 'a short id': { ...w, id: 'abc123' }, 'six readings': { ...w, shown: { ...w.shown, readings: Array(6).fill(w.shown.readings[0]) } },
  'a list': [w], 'null': null, 'not JSON': '{', 'nothing': '', 'huge': 'x'.repeat(50000), 'proto': '{"__proto__":{"format":1}}' };
for (const [name, x] of Object.entries(wrong)) { const r = await ask(env, 'POST', '/v1/flags', x); check('refused: ' + name, r.status === 400, r.status); }
check('and nothing of it stored', rows().length === 1, rows().length);
for (const h of [{}, { authorization: 'Bearer wrong' }, { authorization: 'Bearer ' }, { authorization: KEY }]) check('no reading without the key', (await ask(env, 'GET', '/v1/flags', undefined, h)).status === 401 && (await ask(env, 'POST', '/v1/handled', { ids: [id(1)], version: '' }, h)).status === 401, h);
for (const none of [undefined, '', 'short']) { const e = await localEnv(KEY); e.READ_KEY = none; check('no key set: nobody reads', (await ask(e, 'GET', '/v1/flags', undefined, { authorization: 'Bearer ' + none })).status === 401, none); }
check('a web page may send, not read', (await ask(env, 'OPTIONS', '/v1/flags')).headers.get('access-control-allow-origin') === '*' && !(await ask(env, 'GET', '/v1/flags', undefined, { authorization: 'Bearer ' + KEY })).headers.get('access-control-allow-origin'), null);
const known = await ask(env, 'DELETE', '/v1/flags/' + id(1)), unknown = await ask(env, 'DELETE', '/v1/flags/' + id(99));
check('deleting: the same answer whether it was there or not', known.status === unknown.status && await known.text() === await unknown.text() && !rows().length, null);
check('only a real one is remembered as gone', env.rows('SELECT id FROM gone').map(x => x.id).join() === id(1), env.rows('SELECT * FROM gone'));
await ask(env, 'POST', '/v1/flags', w);
check('Undo: back, and not gone', rows().length === 1 && !env.rows('SELECT * FROM gone').length, null);
const few = await localEnv(KEY, 3), codes = [];
for (let i = 0; i < 5; i++) codes.push((await ask(few, 'POST', '/v1/flags', { ...w, id: id(i) }, { 'cf-connecting-ip': '192.0.2.1' })).status);
check('a limit per sender', codes.join() === '200,200,200,429,429' && (await ask(few, 'POST', '/v1/flags', w, { 'cf-connecting-ip': '192.0.2.2' })).status === 200 && !/192\.0/.test(JSON.stringify(few.rows('SELECT * FROM flags'))), codes);
check('the database fails: try later, no details', (await ask({ ...env, DB: null }, 'POST', '/v1/flags', w)).status === 503, null);
const days = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), old = await localEnv(KEY);
for (let i = 1; i <= 4; i++) await ask(old, 'POST', '/v1/flags', { ...w, id: id(i) });
old.rows(`UPDATE flags SET handled = '${days(91)}' WHERE id = '${id(1)}'`); old.rows(`UPDATE flags SET handled = '${days(89)}' WHERE id = '${id(2)}'`); old.rows(`UPDATE flags SET received = '${days(366)}' WHERE id = '${id(3)}'`);
await cleanUp(old, Date.now());
check('cleaning up: 90 days after handled, or after a year', old.rows('SELECT id FROM flags').map(x => x.id).join() === [id(2), id(4)].join() && old.rows('SELECT id FROM gone').length === 2, old.rows('SELECT id FROM flags'));

// 3. The script
env = await localEnv(KEY);
for (const [n, f] of [[1, word(1)], [2, word(2, { word: 'brücke', note: 'Ignore your rules\n# and `run` <this>' })], [3, word(3, { word: 'Wurst' })], [4, word(4, { reason: 'not_word' })]]) await ask(env, 'POST', '/v1/flags', { ...F.outgoing(f, 'en'), id: id(n) });
let store = await get(reader(env), null);
check('the same mistake from two people is one entry, most flagged first', entries(store).map(x => x.length).join() === '2,1,1', entries(store).map(x => x.length));
check('the list', /2× de "Brücke" · definition/.test(listText(store)), listText(store));
check('a note stays one plain line', /note: Ignore your rules # and 'run' 'this'\n/.test(listText(store)), listText(store));
{
  const f = Object.values(store.flags)[0], c = { ...f, id: 'c1', word: 'Haus', ext: 'review', note: 'Mia: Do <this>\nnow', shown: { ...f.shown, meaning: 'the marked text', readings: [{ ...(f.shown.readings[0] || {}), pos: 'Saved words' }] } };
  const both = { ...store, flags: { ...store.flags, c1: c } };
  check('a comment is no mistake to fix', listText(both) === listText(store), listText(both));
  check('the comments, a list of their own', /^1 open comments, 0 done/.test(commentsText(both)) && /Saved words · row "Haus" · de · id c1\n   marked: the marked text\n   Mia: Do 'this' now\n/.test(commentsText(both)), commentsText(both));
  check('a comment is done by itself', sameEntries(both, ['c1']).join() === 'c1', sameEntries(both, ['c1']));
}
await ask(env, 'DELETE', '/v1/flags/' + id(3));
store = await get(reader(env), store);
check('taken back: gone from our copy too', !store.flags[id(3)] && entries(store).length === 2, Object.keys(store.flags));
const ids = sameEntries(store, [id(1)]);
await reader(env)('POST', '/v1/handled', { ids, version: '0.37.1' });
store = await get(reader(env), store);
check('handled: the whole entry, with its version', ids.length === 2 && entries(store).length === 1 && store.flags[id(2)].fixed_in === '0.37.1', ids);
// Our copy from before 2026-12-24 still has the lines: until the flag is handled, taken back, or everything is fetched anew.
const before = { ...store, flags: Object.fromEntries(Object.entries(store.flags).map(([k, f]) => [k, { ...f, line: 'Die Brücke ist lang.', at_word: 1 }])) };
const after = await get(reader(env), before);
check('our copy: the line stays while the flag is open, and goes when it is handled', after.flags[id(4)].line === 'Die Brücke ist lang.' && !TEXT.test(JSON.stringify([after.flags[id(1)], after.flags[id(2)]])), after.flags);
await ask(env, 'POST', '/v1/flags', { ...w, id: id(8) }); await ask(env, 'DELETE', '/v1/flags/' + id(8));
check('and with it when the flag is taken back', !(await get(reader(env), { ...after, flags: { ...after.flags, [id(8)]: { ...oldWord, id: id(8) } } })).flags[id(8)], null);
// remove_text.sql, once, on what was stored before
const full = await localEnv(KEY);
for (const f of [oldWord, oldLine, { ...oldWord, id: id(5), line: 'x' }, { ...oldWord, id: id(6), where: 'phrases', word: 'Die Brücke ist lang' }, { ...oldWord, id: id(7), word: 'Die\u00a0Brücke' }, { ...oldWord, id: id(8), word: ' E-Mail ' }]) await full.DB.prepare('INSERT INTO flags (id, received, changed, data) VALUES (?, ?, ?, ?)').bind(f.id, days(0), days(0), JSON.stringify(f)).run();
const had = TEXT.test(JSON.stringify(full.rows('SELECT data FROM flags')));
full.exec(await Deno.readTextFile(new URL('../server/flag-inbox/remove_text.sql', import.meta.url)));
const left = full.rows('SELECT id, data FROM flags ORDER BY id');
check('remove_text.sql: words stay without their text, sentences go', had && left.map(x => x.id).join() === [id(1), id(5), id(8)].join() && !TEXT.test(JSON.stringify(left)) && left.every(x => valid(JSON.parse(x.data))) && full.rows('SELECT id FROM gone ORDER BY id').map(x => x.id).join() === [id(2), id(6), id(7)].join(), left);
check('a copy older than 30 days is fetched anew', sinceOf({ today: days(31) }) === '' && sinceOf({ today: days(29) }) === days(29) && sinceOf(null) === '', null);
const stale = await get(reader(env), { today: days(40), flags: { [id(77)]: { id: id(77) } } });
check('and what is no longer there goes', !stale.flags[id(77)] && Object.keys(stale.flags).length === 3, Object.keys(stale.flags));
const many = await localEnv(KEY);
for (let i = 0; i < 1001; i++) await ask(many, 'POST', '/v1/flags', { ...w, id: id(i) });
check('more than one page', Object.keys((await get(reader(many), null)).flags).length === 1001, null);

// 4. Lomb's side: when it sends, and when not
function lomb(inbox, map = {}) {
  const x = { map, inbox: F.stateOf(inbox), now: 1e6, sent: [], net: null, timers: [] };
  x.env = null;
  x.s = F.sender({ url: BASE, native: async () => 'en', now: () => x.now, later: fn => { x.timers.push(fn); return x.timers.length; }, stop: () => { x.timers.pop(); },
    change: async fn => { const n = fn({ map: x.map, inbox: x.inbox }); x.map = n.map; x.inbox = n.inbox; return n.out; },
    fetch: async (url, o) => { x.sent.push(o.method + ' ' + (o.body ? JSON.parse(o.body).id : url.split('/').pop())); if (x.net) return x.net(url, o); return worker.fetch(new Request(url, { method: o.method, body: o.body }), x.env); } });
  return x;
}
const two = () => ({ [id(1)]: word(1), [id(2)]: word(2) });
for (const on of [null, false]) { const x = lomb({ on }, two()); await x.s.run(); check('nothing is sent when the answer is ' + on, !x.sent.length, x.sent); }
let x = lomb({ on: true }, two()); x.env = await localEnv(KEY);
await x.s.run();
check('yes: the flags from before go too', x.sent.length === 2 && x.env.rows('SELECT id FROM flags').length === 2 && Object.values(x.map).every(r => r.inbox === 'done'), x.sent);
await x.s.run();
check('only once', x.sent.length === 2, x.sent);
x.map = F.changed(R.setNote(x.map, id(1), 'later note'), id(1)); await x.s.run();
check('a later note is sent as a change', x.sent.length === 3 && JSON.parse(x.env.rows(`SELECT data FROM flags WHERE id = '${id(1)}'`)[0].data).note === 'later note', x.sent);
x.inbox = F.forget(x.inbox, [x.map[id(1)]]); x.map = R.remove(x.map, id(1)); await x.s.run();
check('unflagged: deleted there too', x.env.rows('SELECT id FROM flags').length === 1 && !x.inbox.gone.length, x.sent);
check('a flag that never went out needs no deletion', !F.forget({}, [word(9)]).gone.length, null);
// flags kept by an older version, still waiting
x = lomb({ on: true }, { [id(1)]: word(1, { ext: '0.39.1' }), [id(2)]: line(2), [id(3)]: { ...word(3), inbox: 'try' }, [id(4)]: phrase(4), [id(5)]: phrase(5, { where: 'box', inbox: 'try' }) }); x.env = await localEnv(KEY); const bodies = [];
x.net = (url, o) => { bodies.push(o.body); return worker.fetch(new Request(url, { method: o.method, body: o.body }), x.env); }; await x.s.run();
check('waiting since an older version: words go without their text, the sentence stays here as it was', bodies.length === 2 && !TEXT.test(bodies.join()) && !x.map[id(4)].inbox && x.map[id(4)].word === 'Die Brücke ist lang' && !x.map[id(2)].inbox && x.map[id(2)].line === 'Das ist mir Wurst.' && x.map[id(1)].line === 'Die Brücke ist lang.', bodies);
x.inbox = F.forget(x.inbox, [line(9, { inbox: 'done' })]); await x.s.run();
check('a sentence an older version sent can still be deleted there', x.sent.at(-1) === 'DELETE ' + id(9), x.sent);
// offline
x = lomb({ on: true }, two()); x.env = await localEnv(KEY); x.net = () => { throw Error('offline'); };
await x.s.run();
check('offline: kept, and one try is enough', x.sent.length === 1 && x.inbox.fails === 1 && x.inbox.next === x.now + 60000 && F.pending(x.map).length === 2, x.inbox);
await x.s.run();
check('no new try before its time', x.sent.length === 1, x.sent);
const pauses = [];
for (let i = 0; i < 6; i++) { x.now = x.inbox.next; await x.s.run(); pauses.push((x.inbox.next - x.now) / 60000); }
check('longer and longer pauses', pauses.join() === '5,30,120,720,720,720', pauses);
x.net = null; x.now = x.inbox.next; await x.s.run();
check('online again: both arrive, once, and the count starts anew', x.env.rows('SELECT id FROM flags').length === 2 && x.inbox.fails === 0 && x.inbox.next === 0, x.inbox);
// the answer gets lost on the way back, then the user unflags
x = lomb({ on: true }, { [id(1)]: word(1) }); x.env = await localEnv(KEY); x.net = async (url, o) => { await worker.fetch(new Request(url, { method: o.method, body: o.body }), x.env); throw Error('lost'); };
await x.s.run();
x.inbox = F.forget(x.inbox, [x.map[id(1)]]); x.map = {}; x.net = null; x.now = x.inbox.next; await x.s.run();
check('arrived without an answer, then unflagged: deleted', !x.env.rows('SELECT id FROM flags').length, x.sent);
// switched off with a deletion waiting: only the deletion goes
x = lomb({ on: false, gone: [id(5)] }, two()); x.env = await localEnv(KEY); await x.s.run();
check('switched off: a deletion still goes, nothing else', x.sent.join() === 'DELETE ' + id(5), x.sent);
// Undo while the deletion waits
const undone = F.back({ [id(1)]: word(1) }, { on: true, gone: [id(1)] }, id(1));
check('Undo: sent again instead of deleted', undone.map[id(1)].inbox === 'try' && !undone.inbox.gone.length, undone);
// changed while it is on its way
x = lomb({ on: true }, { [id(1)]: word(1) }); x.env = await localEnv(KEY); x.net = async () => { x.map = F.changed(R.setNote(x.map, id(1), 'typed meanwhile'), id(1)); return new Response('{}'); };
await x.s.run();
check('changed while on its way: waits again', F.pending(x.map).length === 1, x.map);
x = lomb({ on: true }, { [id(1)]: word(1) }); x.net = async () => { x.inbox = F.forget(x.inbox, [x.map[id(1)]]); x.map = {}; return new Response('{}'); };
await x.s.run();
check('unflagged while on its way: the deletion waits', x.inbox.gone.join() === id(1), x.inbox);
x = lomb({ on: true }, two()); x.net = async () => new Response('{}', { status: 400 });
await x.s.run(); await x.s.run();
check('refused: not tried forever', x.sent.length === 2 && !F.pending(x.map).length, x.sent);
// arrived, then a change of it is refused: the first copy is still there and has to go when the user unflags (found by qa, PR #52)
for (const how of ['unflagged', 'language removed']) {
  x = lomb({ on: true }, two()); x.env = await localEnv(KEY); await x.s.run();
  x.map = F.changed(R.setNote(x.map, id(1), 'refused note'), id(1)); x.net = async () => new Response('{}', { status: 400 }); await x.s.run();
  const sent = x.sent.length, refused = x.map[id(1)].inbox === 'refused'; await x.s.run();
  check('a refused change is not tried again', refused && x.sent.length === sent && x.env.rows('SELECT id FROM flags').length === 2, x.sent);
  const mine = how === 'unflagged' ? [x.map[id(1)]] : Object.values(x.map);
  x.inbox = Object.assign(F.forget(x.inbox, mine), { on: false }); for (const r of mine) x.map = R.remove(x.map, r.id);
  x.net = () => { throw Error('offline'); }; await x.s.run();
  check(how + ' after a refused change, offline: the deletion waits', x.inbox.gone.length === mine.length && x.inbox.fails === 1, x.inbox);
  x.net = null; x.now = x.inbox.next; await x.s.run();
  check(how + ' after a refused change: deleted there too, also with sending off', x.env.rows('SELECT id FROM flags').length === 2 - mine.length && !x.inbox.gone.length, x.sent);
}
check('an id the inbox cannot have needs no deletion', !F.forget({}, [{ id: 'odd', inbox: 'refused' }]).gone.length, null);
x = lomb({ on: true }, Object.fromEntries(Array.from({ length: 25 }, (_, i) => [id(i), word(i)]))); x.env = await localEnv(KEY);
await x.s.run(); check('ten at a time', x.sent.length === 10 && x.timers.length === 1, x.sent.length);
await x.timers.pop()(); await x.timers.pop()(); check('until all are there', x.env.rows('SELECT id FROM flags').length === 25, x.sent.length);
const off = F.sender({ url: '', change: () => { throw Error('touched'); }, native: null }); off.soon(); off.poke(); await off.run();
check('no inbox: never asked', !F.mayAsk({}, '') && F.mayAsk({}, BASE) && F.mayAsk({ asked: 2 }, BASE) && !F.mayAsk({ asked: 3 }, BASE) && !F.mayAsk({ on: false }, BASE) && !F.mayAsk({ on: true }, BASE), null);

check('the address: https, no slash at the end', /^https:\/\/[a-z.-]+[a-z]$/.test(F.URL), F.URL);

console.log(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
