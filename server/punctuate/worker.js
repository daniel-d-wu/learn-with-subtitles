// Adds punctuation and capitals to a piece of automatic subtitles. A Cloudflare Worker with Workers AI, on the free plan.
//   POST /v1/punctuate   { lang, text } → { text }
// This file is public. It stores nothing and writes no logs: not the text, not the answer, not who asked.
import { LANGS, MODEL, OPTIONS, question } from './ask.js';
const MAX_TEXT = 1500, MAX_BODY = 9000;

export const valid = q => !!q && typeof q === 'object' && !Array.isArray(q) && Object.keys(q).sort().join() === 'lang,text' &&
  LANGS.includes(q.lang) && typeof q.text === 'string' && q.text.length <= MAX_TEXT && /\p{L}/u.test(q.text);

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const answer = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });

// The body as JSON, or null: too long or not JSON. Stops reading at the limit, whatever the sender says the length is.
async function bodyOf(request) {
  if (!request.body) return null;
  const parts = [];
  let size = 0;
  for await (const part of request.body) { size += part.length; if (size > MAX_BODY) return null; parts.push(part); }
  try { return JSON.parse(await new Blob(parts).text()); } catch { return null; }
}
// The model's answer as plain text, or '' if it is of no use: empty, cut off, or much longer than what was sent.
export function textOf(result, asked) {
  const one = result?.choices?.[0], text = one?.message?.content;
  if (typeof text !== 'string' || one.finish_reason === 'length') return '';
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 100 + asked.length * 1.5 ? '' : clean;
}

async function handle(request, env) {
  if (request.method === 'OPTIONS') return answer(204);
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/v1/punctuate') return answer(404, { error: 'not found' });
  // The sender's address is only the key of Cloudflare's own short-lived counter.
  const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
  if (!success) return answer(429, { error: 'too many' });
  const q = await bodyOf(request);
  if (!valid(q)) return answer(400, { error: 'not subtitles to punctuate' });
  const text = textOf(await env.AI.run(MODEL, { messages: question(q.lang, q.text), ...OPTIONS }), q.text);
  return text ? answer(200, { text }) : answer(502, { error: 'no answer' });
}

export default {
  // Also when the free amount for the day is used up. No details: not to the sender, not to a log.
  async fetch(request, env) { try { return await handle(request, env); } catch { return answer(503, { error: 'try later' }); } },
};
