// The flag inbox (since v0.37.0): takes the flags ⚑ that users of Lomb agreed to send. A Cloudflare Worker with a D1 database.
//   POST   /v1/flags          anyone: one flag (JSON). The same id again only changes its reason and note.
//   DELETE /v1/flags/<id>     whoever knows the id (random, only the user's own Lomb has it). Always the same answer.
//   GET    /v1/flags?since=<day>&after=<id>   read key: the flags new or changed since that day, 500 at a time, and the ids deleted since.
//   POST   /v1/handled        read key: { ids, version } were looked at (version: where it is fixed, or '').
// Once a day it deletes flags 90 days after they were handled, and any flag after a year.
// No subtitle text is kept (since 2026-12-24). Lomb before 0.40.0 still sends it: its flags are accepted and the text is thrown away. Of
// a flagged sentence or phrase (also only before 0.40.0) nothing would be left, so it is accepted and not stored.
// This file is public. It keeps no internet address, no time of day and writes no logs. A flag it does not know the form of is refused.
const REASONS = ['definition', 'no_definition', 'not_word', 'other'], LINE_REASONS = ['literal', 'translation', 'caption', 'other'];
const WHERE = ['box', 'line', 'suggested', 'saved', 'phrases', 'words'];
const MAX_BODY = 24000, PAGE = 500, KEEP_HANDLED = 90, KEEP = 365, KEEP_GONE = 60;

const ID = /^[\w-]{16,60}$/, DAY = /^\d{4}-\d\d-\d\d$/, LANG = /^[a-z]{2,3}$/;
const text = n => x => typeof x === 'string' && x.length <= n;
const orNull = ok => x => x === null || ok(x);
const day = x => typeof x === 'string' && DAY.test(x) && !isNaN(Date.parse(x));
const lang = x => typeof x === 'string' && LANG.test(x);
const flag = x => typeof x === 'boolean';
const object = fields => x => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(k => Object.hasOwn(fields, k)) && Object.entries(fields).every(([k, ok]) => ok(x[k]));
const reading = object({ pos: text(30), gloss: text(300), base: orNull(text(80)), gender: orNull(text(10)), local: orNull(text(300)) });
const shown = object({ readings: x => Array.isArray(x) && x.length <= 5 && x.every(reading), meaning: text(300), gender: orNull(text(10)), level: orNull(text(10)), missing: flag });
const optional = ok => x => x === undefined || ok(x);
// Format 1. extension/core/flag_send.js makes it. A new format gets its own list here; this one stays.
const ALL = { format: x => x === 1, id: x => typeof x === 'string' && ID.test(x), at: day, lang, native: orNull(lang), where: x => WHERE.includes(x), shown,
  note: text(1000), ext: text(20), line: optional(text(600)) };
const WORD = object({ ...ALL, word: x => text(200)(x) && !!x.trim(), reason: orNull(x => REASONS.includes(x)), at_word: optional(orNull(x => Number.isInteger(x) && x >= 0 && x < 1000)) });
const LINE = object({ ...ALL, word: x => x === '', reason: orNull(x => LINE_REASONS.includes(x)), by: x => ['lomb', 'youtube', ''].includes(x), kind: text(20), joined: flag,
  whole: optional(text(600)), trans: optional(text(1000)) });
export const valid = f => !!f && typeof f === 'object' && (f.where === 'line' ? LINE(f) : WORD(f));
// What is stored of a flag, or null.
const kept = ({ line, at_word, ...f }) => f.where === 'line' || /\s/.test(f.word.trim()) ? null : f;

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, DELETE', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const answer = (status, body, more) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...more } });
const dayOf = (now, back = 0) => new Date(now - back * 864e5).toISOString().slice(0, 10);

async function mayRead(request, env) {
  if (typeof env.READ_KEY !== 'string' || env.READ_KEY.length < 32) return false;      // no key set: nobody reads
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([hash(request.headers.get('authorization') || ''), hash('Bearer ' + env.READ_KEY)]);
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}
// The body as JSON, or null: too long or not JSON. Stops reading at the limit, whatever the sender says the length is.
async function bodyOf(request, max) {
  if (!request.body) return null;
  const parts = [];
  let size = 0;
  for await (const part of request.body) { size += part.length; if (size > max) return null; parts.push(part); }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  try { return JSON.parse(new TextDecoder().decode(all)); } catch { return null; }
}

async function handle(request, env, now) {
  const url = new URL(request.url), { method } = request, one = url.pathname.match(/^\/v1\/flags\/([\w-]{1,80})$/);
  if (method === 'OPTIONS') return answer(204, undefined, CORS);
  // The sender's address is only the key of Cloudflare's own short-lived counter; it is not stored with a flag.
  const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
  if (!success) return answer(429, { error: 'too many' }, CORS);

  if (method === 'POST' && url.pathname === '/v1/flags') {
    const f = await bodyOf(request, MAX_BODY);
    if (!valid(f)) return answer(400, { error: 'not a flag' }, CORS);
    const today = dayOf(now), keep = kept(f);
    if (!keep) return answer(200, { ok: true }, CORS);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO flags (id, received, changed, data) VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET changed = excluded.changed, data = json_set(data, '$.reason', excluded.data ->> '$.reason', '$.note', excluded.data ->> '$.note')`)
        .bind(keep.id, today, today, JSON.stringify(keep)),
      env.DB.prepare('DELETE FROM gone WHERE id = ?').bind(f.id),
    ]);
    return answer(200, { ok: true }, CORS);
  }
  if (method === 'DELETE' && one) {
    await env.DB.batch([
      env.DB.prepare('INSERT OR REPLACE INTO gone (id, day) SELECT id, ? FROM flags WHERE id = ?').bind(dayOf(now), one[1]),
      env.DB.prepare('DELETE FROM flags WHERE id = ?').bind(one[1]),
    ]);
    return answer(200, { ok: true }, CORS);
  }

  // From here on only with the read key, and without the CORS headers: no web page may read an answer.
  const reads = method === 'GET' && url.pathname === '/v1/flags', marks = method === 'POST' && url.pathname === '/v1/handled';
  if (!reads && !marks) return answer(404, { error: 'not found' });
  if (!await mayRead(request, env)) return answer(401, { error: 'no' });
  if (reads) {
    const since = day(url.searchParams.get('since')) ? url.searchParams.get('since') : '0000-00-00', after = url.searchParams.get('after') || '';
    const rows = (await env.DB.prepare('SELECT id, received, data, handled, fixed_in FROM flags WHERE changed >= ? AND id > ? ORDER BY id LIMIT ?').bind(since, after, PAGE).all()).results;
    const gone = after ? [] : (await env.DB.prepare('SELECT id FROM gone WHERE day >= ?').bind(since).all()).results.map(r => r.id);
    return answer(200, { today: dayOf(now), flags: rows.map(r => ({ ...JSON.parse(r.data), received: r.received, handled: r.handled, fixed_in: r.fixed_in })), gone, next: rows.length === PAGE ? rows[PAGE - 1].id : null });
  }
  const m = await bodyOf(request, 60000);
  if (!m || !Array.isArray(m.ids) || !m.ids.length || m.ids.length > PAGE || !m.ids.every(ALL.id) || !text(20)(m.version)) return answer(400, { error: 'not ids and a version' });
  await env.DB.batch(m.ids.map(id => env.DB.prepare('UPDATE flags SET handled = ?, fixed_in = ?, changed = ? WHERE id = ?').bind(dayOf(now), m.version, dayOf(now), id)));
  return answer(200, { ok: true });
}

// Once a day (wrangler.toml, crons). Deleted ids are kept for a while, so that our own copy is deleted too (tools/fetch_flags.js).
export async function cleanUp(env, now) {
  const old = 'handled < ? OR received < ?', days = [dayOf(now, KEEP_HANDLED), dayOf(now, KEEP)];
  await env.DB.batch([
    env.DB.prepare(`INSERT OR REPLACE INTO gone (id, day) SELECT id, ? FROM flags WHERE ${old}`).bind(dayOf(now), ...days),
    env.DB.prepare(`DELETE FROM flags WHERE ${old}`).bind(...days),
    env.DB.prepare('DELETE FROM gone WHERE day < ?').bind(dayOf(now, KEEP_GONE)),
  ]);
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env, Date.now()); } catch { return answer(503, { error: 'try later' }, CORS); }      // no details: not to the sender, not to a log
  },
  scheduled: (event, env) => cleanUp(env, Date.now()),
};
