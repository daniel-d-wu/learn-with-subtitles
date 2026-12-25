// Checks the sending side of the translate button (extension/core/translate_one.js) with a made-up server.
//   deno run --allow-read tools/test_translate_one.js
import '../extension/core/translate_one.js';
const T = globalThis.LombTranslate;
let ok = 0, bad = 0;
const check = (name, pass, got = '') => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : '   got ' + JSON.stringify(got)}`); };

let kept, day = '2026-01-05', calls = [], reply;
const good = text => new Response(JSON.stringify({ text }), { status: 200 });
const make = () => T.create({ count: { get: async () => kept, set: async v => { kept = v; } }, today: () => day, url: 'https://server.test/v1/translate',
  fetch: async (url, o) => { calls.push({ url, o }); return reply(); } });
let ask = make(), r;

reply = () => good('  I like\n it here. ');
r = await ask('de', 'en', 'Mir gefällt’s „hier“ & dort?');
check('the answer as one line of text', r.text === 'I like it here.', r);
const sent = JSON.parse(calls[0].o.body);
check('only from, to and the text are sent', Object.keys(sent).sort().join() === 'from,text,to' && sent.from === 'de' && sent.to === 'en', sent);
check('the text goes out unchanged', sent.text === 'Mir gefällt’s „hier“ & dort?', sent.text);
check('no cookies, no address of the page', calls[0].o.credentials === 'omit' && calls[0].o.referrerPolicy === 'no-referrer');
check('counted, without the text', JSON.stringify(kept) === '{"day":"2026-01-05","n":1}', kept);

calls = [];
for (const [from, to, text] of [['de', 'de', 'Hallo du.'], ['fr', 'en', 'Bonjour.'], ['de', 'fr', 'Hallo.'], ['de', 'en', '[Musik]'], ['de', 'en', '… 12'], ['de', 'en', 'a'.repeat(601)], ['de', 'en', null], [undefined, 'en', 'Hallo.']])
  check(`not sent: ${from} → ${to} ${String(text).slice(0, 12)}`, (await ask(from, to, text)).error === 'none' && !calls.length);

for (const [name, f] of [['429', () => new Response('{"error":"too many"}', { status: 429 })], ['503', () => new Response('', { status: 503 })], ['not JSON', () => new Response('<html>', { status: 200 })],
  ['empty', () => good(' ')], ['not a text', () => good({ a: 1 })], ['no internet', () => { throw new TypeError('Failed to fetch'); }]]) {
  reply = f; r = await ask('de', 'en', 'Hallo du.');
  check(`no translation: ${name}`, r.error === 'none' && !r.text, r);
}
check('failed tries are not counted', kept.n === 1, kept);
reply = () => good('x'.repeat(900)); r = await ask('es', 'de', 'Hola.');
check('far too long: cut off', r.text.length === 116 && r.text.endsWith('…'), r.text.length);

reply = () => good('Yes.'); kept = undefined;
await Promise.all(Array.from({ length: 5 }, () => ask('de', 'en', 'Ja, klar.')));
check('five at once are five', kept.n === 5, kept);
kept = { day, n: T.A_DAY - 1 }; calls = [];
check('number 100 still works', (await ask('de', 'en', 'Ja.')).text === 'Yes.');
check('number 101 is not sent', (await ask('de', 'en', 'Ja.')).error === 'day' && calls.length === 1, calls.length);
// Several at once at the limit: a place is taken before anything is sent, and given back if there is no translation.
const both = () => Promise.all(['Hallo.', 'Danke.'].map(t => ask('de', 'en', t)));
kept = { day, n: T.A_DAY - 1 }; calls = []; ask = make();
r = await both();
check('two at once at 99: one is sent, one is told the day is used up', calls.length === 1 && r[0].text === 'Yes.' && r[1].error === 'day' && kept.n === T.A_DAY, { r, sent: calls.length, kept });
for (const [name, fail] of [['the server says no', () => new Response('', { status: 503 })], ['no internet', () => { throw new TypeError('Failed to fetch'); }]]) {
  kept = { day, n: T.A_DAY - 1 }; calls = []; reply = fail; ask = make();
  r = await both();
  check(`two at once at 99, ${name}: one tried, nothing counted`, calls.length === 1 && r[0].error === 'none' && r[1].error === 'day' && kept.n === T.A_DAY - 1, { r, kept });
  await ask('de', 'en', 'Hallo.'); reply = () => good('Yes.');
  check(`after failed tries (${name}) the last place is still there`, (await ask('de', 'en', 'Hallo.')).text === 'Yes.' && kept.n === T.A_DAY, kept);
  check('and then the day is used up', (await ask('de', 'en', 'Hallo.')).error === 'day' && calls.length === 3, calls.length);
}
ask = make(); check('also after a restart of the background', (await ask('de', 'en', 'Ja.')).error === 'day');
day = '2026-01-06'; check('the next day it works again', (await ask('de', 'en', 'Ja.')).text === 'Yes.' && kept.n === 1, kept);

const u = new URL(T.google('de', 'es', '„Käse & Brot“? 5 %'));
check('Google Translate gets the whole sentence', u.origin === 'https://translate.google.com' && u.searchParams.get('text') === '„Käse & Brot“? 5 %' && u.searchParams.get('sl') === 'de' && u.searchParams.get('tl') === 'es', u.href);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
