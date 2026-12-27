// The same words on every computer (since v0.57.2): when to sync, signing in and out, and the copy kept before the first sync.
// Only the background worker loads this. Rounds: core/sync.js · joining: core/sync_join.js · Google: core/google.js.
//
// chrome.storage.local, `sync`: { on, sub, email, state, last, busy }. Missing: never signed in, and nothing of this runs.
//   state  ok · offline · signin · scope · full · update · error, or after signing out: gone (the copy was deleted on another computer)
//   last   when everything was in step (ms)      busy  a round began (ms)
// `syncDevice`: this computer's own random name, kept after a sign-out, so that its counts are never counted twice.
// IndexedDB `lomb-sync`: `book` (core/sync.js), and up to 3 of `copy:<ms>`, everything as it was before a first sync.
(function (g) {
  'use strict';
  const J = g.LombSyncJoin, EVERY = 5, SOON = 4000, COPIES = 3;                                     // minutes, ms
  const COPIED = /^[xtls]:|^(known|later|sugCleared|settings|suggestStats|suggestOthers)$/;

  // A small store for big things: chrome.storage.local is read as a whole in many places, this is not.
  function box(name) {
    let db = null;
    const open = () => db || (db = new Promise((ok, no) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
    }));
    const run = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
    return { get: k => run('readonly', s => s.get(k)), set: (k, v) => run('readwrite', s => s.put(v, k)), del: k => run('readwrite', s => s.delete(k)), keys: () => run('readonly', s => s.getAllKeys()) };
  }

  // before(): what has to be done before a round (old records merged) · came(patch): other computers changed something here
  function create({ chrome, before = async () => {}, came = () => {} }) {
    if (!g.LombGoogle.ready) return { ready: false, message: () => false };
    const local = chrome.storage.local, session = chrome.storage.session, kv = box('lomb-sync');
    const stateOf = async () => (await local.get('sync')).sync || {};
    const setState = async patch => local.set({ sync: Object.assign(await stateOf(), patch) });
    const google = g.LombGoogle.create({ identity: chrome.identity, session, fetch: (...a) => fetch(...a), hint: async () => { const s = await stateOf(); return s.on ? s.email : ''; } });
    let engine = null, running = null, again = null, timer = 0;
    async function getEngine() {
      if (engine) return engine;
      let { syncDevice: device } = await local.get('syncDevice');
      if (!device) await local.set({ syncDevice: device = crypto.randomUUID().replace(/-/g, '').slice(0, 12) });
      return engine = engine || g.LombSync.create({ store: local, device, drive: google.drive, came,
        keep: { load: () => kv.get('book'), save: b => kv.set('book', b), clear: () => kv.del('book') } });
    }

    // ---------- what changed here ----------
    // The names of the storage keys that changed, also kept in chrome.storage.session: this worker is stopped after 30 quiet seconds.
    const dirty = new Set();
    const onChanged = (changes, area) => {
      if (area !== 'local') return;
      const keys = Object.keys(changes).filter(J.isSynced);
      if (!keys.length) return;
      if (engine) for (const k of keys) engine.saw(k, changes[k].newValue);
      const fresh = keys.filter(k => !dirty.has(k));
      for (const k of fresh) dirty.add(k);
      if (fresh.length) session.set({ ['syncDirty:' + crypto.randomUUID()]: fresh });
      // A viewing is written every few seconds while a video plays: it waits for the next round.
      if (keys.some(k => !k.startsWith('x:') || !changes[k].newValue)) { clearTimeout(timer); timer = setTimeout(() => soon().catch(() => {}), SOON); }
    };
    async function takeDirty() {
      const all = await session.get(null), names = Object.keys(all).filter(k => k.startsWith('syncDirty:')), keys = [...new Set([...dirty, ...names.flatMap(k => all[k])])];
      dirty.clear();
      if (names.length) await session.remove(names);
      return keys;
    }
    async function soon() {
      if (!(await stateOf()).on) return;
      if (running) { again = again || { full: false }; return; }
      const e = await getEngine();
      if (await e.notice(await takeDirty())) await sync(false);
    }

    // ---------- a round ----------
    // full: look at everything stored, not only at what is known to have changed. One round at a time; one more if asked meanwhile.
    function sync(full, byUser) {
      if (running) { again = { full: full || !!(again && again.full) }; return running; }
      return running = round(full, byUser).finally(() => { running = null; const a = again; again = null; if (a) return sync(a.full); });
    }
    async function round(full, byUser) {
      const was = await stateOf();
      if (!was.on) return;
      // Signed out of Google: tried again once an hour, silently, or when the user asks.
      if (was.state === 'signin' && !byUser && Date.now() - (was.tried || 0) < 3600e3) return;
      await setState({ busy: Date.now() });
      try {
        await before();
        const { syncSeen } = await session.get('syncSeen'), keys = await takeDirty(), e = await getEngine();
        await session.remove('syncSeen');                      // stopped or failed: the next round looks at everything
        await e.round(full || !syncSeen ? null : keys);
        await session.set({ syncSeen: true });
        await setState({ state: 'ok', last: Date.now(), busy: 0 });
      } catch (e) {
        const kind = (e && e.kind) || 'error';
        if (kind === 'off') return;
        if (kind === 'gone') { await leave({ state: 'gone' }, async () => engine.wipe(true).catch(() => {})); return; }
        if (kind === 'error') console.warn('Lomb: syncing failed', e);
        await setState({ state: kind, busy: 0, tried: Date.now() });
      }
    }

    // ---------- signing in and out ----------
    async function signIn() {
      await google.signIn();
      const me = await google.who(), was = await stateOf(), e = await getEngine();
      if (!(was.on && was.sub === me.sub && await e.open())) {
        if (was.on) await e.stop();
        await before();
        // First a full copy of everything on this computer. If that fails, nothing is synced.
        await kv.set('copy:' + Date.now(), Object.fromEntries(Object.entries(await local.get(null)).filter(([k]) => COPIED.test(k))));
        for (const k of (await copies()).slice(COPIES)) await kv.del('copy:' + k);
        await e.start();
      }
      await local.set({ sync: { on: true, sub: me.sub, email: me.email, state: 'ok', last: was.last && was.sub === me.sub ? was.last : 0, busy: Date.now() } });
      listen(true);
      sync(true, true).catch(() => {});
    }
    // The words on this computer stay. first: what still needs the pass.
    async function leave(patch = {}, first) {
      again = null; clearTimeout(timer);
      await local.set({ sync: Object.assign({ on: false }, patch) });
      const e = await getEngine();
      if (first) await first();
      await e.stop(); await google.forget(); await takeDirty(); await session.remove('syncSeen');
      listen(false);
    }
    async function deleteCopy() {
      const was = await stateOf(), e = await getEngine();
      await local.set({ sync: Object.assign({}, was, { on: false }) });                           // no round may write new files meanwhile
      again = null;
      try { await running; } catch { /* it has told already */ }
      try { await e.wipe(); } catch (err) { await setState({ on: true, state: (err && err.kind) || 'error', busy: 0 }); throw err; }
      await leave({ state: 'deleted' });
    }
    // ---------- the copy from before the first sync ----------
    const copies = async () => (await kv.keys()).filter(k => String(k).startsWith('copy:')).map(k => +k.slice(5)).sort((a, b) => b - a);
    // Everything in the copy is again as it was then. What was added since stays. Syncing stops, so that nothing happens to it again.
    async function bringBack(at) {
      const copy = await kv.get('copy:' + at);
      if (!copy) return;
      if ((await stateOf()).on) await leave();
      const now = await local.get(['known', 'later', 'sugCleared', 'settings']);
      for (const k of ['known', 'later', 'sugCleared', 'settings']) if (copy[k]) copy[k] = Object.assign({}, now[k], copy[k]);
      await local.set(copy);
    }

    // ---------- when ----------
    let listening = false;
    function listen(on) {
      if (on && !listening) chrome.storage.onChanged.addListener(onChanged);
      if (!on && listening) chrome.storage.onChanged.removeListener(onChanged);
      listening = on;
      if (on) chrome.alarms.get('sync').then(a => { if (!a) chrome.alarms.create('sync', { periodInMinutes: EVERY }); }); else chrome.alarms.clear('sync');
    }
    // Chrome wakes the worker only for what is listened to in its first moment; for someone who never signed in it stops at once.
    chrome.storage.onChanged.addListener(onChanged); listening = true;
    stateOf().then(s => listen(!!s.on));
    chrome.alarms.onAlarm.addListener(a => { if (a.name === 'sync') sync(false).catch(() => {}); });
    chrome.runtime.onStartup.addListener(() => sync(true).catch(() => {}));

    // From My Words (dashboard_bridge.js), after a real click there, and "open" when the page is opened.
    const DO = { signIn, now: () => sync(true, true), signOut: () => leave(), delete: deleteCopy, copies, bringBack: m => bringBack(m.at),
      open: async () => { const s = await stateOf(); if (s.on && Date.now() - (s.last || 0) > 20e3) sync(true).catch(() => {}); } };
    function message(msg, sender, answer) {
      if (!msg || msg.type !== 'sync' || !Object.hasOwn(DO, msg.op)) return false;
      Promise.resolve(DO[msg.op](msg)).then(r => answer({ ok: true, r })).catch(e => answer({ ok: false, kind: (e && e.kind) || 'error' }));
      return true;
    }
    return { ready: true, message };
  }
  g.LombSyncService = { create };
})(globalThis);
