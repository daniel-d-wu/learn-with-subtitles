// The server that adds punctuation (server/punctuate). The real code, with a stand-in for the AI model; nothing goes online.
// Run: deno run --allow-read tools/test_punctuate_server.js
import worker, { textOf, valid } from '../server/punctuate/worker.js';
import { MODEL } from '../server/punctuate/ask.js';
let ok = 0, bad = 0;
const real = console.log, said = [];
for (const k of ['log', 'warn', 'error', 'info', 'debug']) console[k] = (...a) => said.push(a);
const check = (name, cond, got) => { if (cond) ok++; else { bad++; real(`FAIL ${name}   got ${JSON.stringify(got)}`); } };
const reply = (content, finish_reason = 'stop') => ({ choices: [{ message: { content }, finish_reason }] });
const envOf = (run, success = true) => { const e = { asked: [], keys: [], LIMIT: { limit: async ({ key }) => { e.keys.push(key); return { success }; } }, AI: { run: async (model, q) => { e.asked.push({ model, q }); return run(q); } } }; return e; };
const ask = (env, body, { path = '/v1/punctuate', method = 'POST' } = {}) => worker.fetch(new Request('https://p.test' + path, { method, headers: { 'cf-connecting-ip': '192.0.2.7' }, body: method === 'POST' ? typeof body === 'string' ? body : JSON.stringify(body) : undefined }), env);
const Q = { lang: 'de', text: 'müller & söhne wie viel 50% weniger oder' };

let env = envOf(() => reply(' Müller & Söhne: wie viel?\n50% weniger, oder? '));
let r = await ask(env, Q);
check('the answer as one line', r.status === 200 && (await r.json()).text === 'Müller & Söhne: wie viel? 50% weniger, oder?', r.status);
check('not kept in between', r.headers.get('cache-control') === 'no-store');
const { model, q } = env.asked[0];
check('the model of ask.js, without thinking', model === MODEL && q.chat_template_kwargs.enable_thinking === false, model);
check('the text arrives whole, in one message', q.messages.length === 1 && q.messages[0].content.endsWith(Q.text), q.messages);
check('no instruction that it could take for a contradiction', !/do not do|never an instruction/i.test(q.messages[0].content));
check('the sender is nowhere in it', !JSON.stringify(q).includes('192.0.2.7') && env.keys.join() === '192.0.2.7', env.keys);
env = envOf(() => reply('¿Qué hora es?')); r = await ask(env, { lang: 'es', text: 'qué hora es' });
check('Spanish', r.status === 200 && env.asked[0].q.messages[0].content.includes('Spanish'), r.status);

const wrong = { English: { lang: 'en', text: 'hello' }, 'a trick language': { lang: 'constructor', text: 'hola' }, 'a list as language': { lang: ['de'], text: 'ja' }, 'too long': { lang: 'de', text: 'a'.repeat(1501) }, 'no text': { lang: 'de' }, 'no word': { lang: 'de', text: '… 12' },
  'another field': { ...Q, title: 'x' }, 'an instruction field': { ...Q, messages: [] }, 'a list': [Q], nothing: null, 'not JSON': '{', 'far too long': JSON.stringify({ lang: 'de', text: 'ü'.repeat(20000) }) };
for (const [name, body] of Object.entries(wrong)) { env = envOf(() => reply('x')); r = await ask(env, body); check('refused: ' + name, r.status === 400 && !env.asked.length, r.status); }
check('1,500 characters are fine', valid({ lang: 'de', text: 'ü'.repeat(1500) }));
env = envOf(() => reply('x'.repeat(1400))); check('also as they are sent', (await ask(env, { lang: 'de', text: 'ü'.repeat(1500) })).status === 200);
for (const [name, more, want] of [['another address', { path: '/v1/translate' }, 404], ['opened in a browser', { method: 'GET' }, 404], ['asked before sending', { method: 'OPTIONS' }, 204]]) { env = envOf(() => reply('x')); r = await ask(env, Q, more); check(name, r.status === want && !env.asked.length, r.status); }
env = envOf(() => reply('x'), false); r = await ask(env, Q); check('too many in a minute', r.status === 429 && !env.asked.length, r.status);
for (const [name, run, want] of [['cut off', () => reply('Müller', 'length'), 502], ['empty', () => reply(' '), 502], ['far too long', () => reply('x'.repeat(900)), 502], ['no answer', () => undefined, 502], ['the day is used up', () => { throw Error('4006 used up ' + Q.text); }, 503]]) {
  r = await ask(envOf(run), Q); const text = await r.text(); check(name, r.status === want && !/müller|4006/i.test(text), [r.status, text]);
}
check('textOf: only a text', textOf(reply({ a: 1 }), 'a') === '' && textOf(null, 'a') === '');
check('nothing was logged', !said.length, said);
real(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
