// The flag inbox on this computer, for the tests: the real worker.js with a database in memory instead of Cloudflare's.
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.js';

export async function localEnv(key = 'k'.repeat(40), perMinute = 1e6) {
  const db = new DatabaseSync(':memory:');
  db.exec(await Deno.readTextFile(new URL('./schema.sql', import.meta.url)));
  const plain = rows => rows.map(r => ({ ...r }));
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    all: async () => ({ success: true, results: plain(db.prepare(sql).all(...args)) }),
    run: async () => ({ success: true, results: plain(db.prepare(sql).all(...args)) }),
  });
  const batch = async list => {                      // like D1: all of them, or none
    db.exec('BEGIN');
    try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const used = new Map();
  return { READ_KEY: key, DB: { prepare, batch }, rows: sql => plain(db.prepare(sql).all()), exec: sql => db.exec(sql),
    LIMIT: { limit: async ({ key: k }) => { used.set(k, (used.get(k) || 0) + 1); return { success: used.get(k) <= perMinute }; } } };
}
// A server for the browser test. `requests` keeps what arrived; `down` makes it refuse everything.
export async function serve(key) {
  const env = await localEnv(key), state = { env, requests: [], down: false };
  const server = Deno.serve({ port: 0, hostname: '127.0.0.1', onListen() {} }, async request => {
    const body = request.method === 'POST' ? await request.clone().text() : '';
    state.requests.push({ method: request.method, path: new URL(request.url).pathname, body, headers: Object.fromEntries(request.headers) });
    return state.down ? new Response(null, { status: 503 }) : worker.fetch(request, env);
  });
  return Object.assign(state, { url: 'http://127.0.0.1:' + server.addr.port, stop: () => server.shutdown() });
}
