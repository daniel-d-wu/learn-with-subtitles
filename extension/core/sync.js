// The same words on every computer (since v0.54.0): one round of syncing. Rules for joining: core/sync_join.js.
// The files lie in a folder that only Lomb can open, in the user's own Google Drive (core/google.js; tests use a stand-in).
//
//   lomb1.<computer>.<kind>.<name>.gz      1 = FORMAT · kind d = everything but captions, t = caption tracks
//
// Files are written once and never changed. A computer writes only its own; what changed since its last file goes into a new one.
// More than LIMIT of them, or a removed language: it writes its part anew in one file and deletes its old ones.
// The book (keep, IndexedDB): what this computer knows of every item, which files it has read (`seen`), which are its own (`own`).
// Always storage first, then the book: if Lomb is stopped in between, the worst is doing it twice, never a word that seems deleted.
(function (g) {
  'use strict';
  const J = g.LombSyncJoin;
  const FORMAT = 1;              // up by 1 when an older Lomb would damage what this one writes: the older one then stops syncing
  const LIMIT = 20, FULL = 2e6;  // files with changes; characters in one file before it is packed
  const GONE = 10 * 60e3;        // an own file this old that is missing: the copy was deleted on another computer
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const fail = kind => Object.assign(new Error('sync: ' + kind), { kind });
  const nameOf = (device, kind, n) => `lomb${FORMAT}.${device}.${kind}.${n}.gz`;
  function readName(name) {
    const m = /^lomb(\d+)\.([^.]+)\.([a-z]+)\./.exec(name || '');
    return m && { format: +m[1], device: m[2], kind: m[3] };
  }

  // store: { get(keys or null), set, remove } (chrome.storage.local) · keep: { load, save, clear } the book
  // drive: { list() -> [{ id, name }], read(id) -> data or null if it is gone, write(name, data) -> id, remove(id) }
  // came(patch): told what other computers changed here
  function create({ store, keep, drive, device, now = Date.now, came = () => {}, settle = 60 }) {
    let book = null, watching = null, line = Promise.resolve(), halt = false, busy = null;
    const applied = new Map(), changed = new Map();             // item key -> { t, value } that came · storage key -> when it last changed
    // watching: storage key -> all its values since storage was last read, in order
    const trail = new Map();                                    // storage key just written -> { t, values: what a page may still start from }
    // One change of the book at a time. halt: the user signs out while a round is running.
    const one = fn => { const p = line.then(() => { if (halt) throw fail('off'); return fn(); }), done = () => { watching = null; }; line = p.then(done, done); return p; };
    const open = async () => book || (book = await keep.load() || null);
    const save = () => keep.save(book);
    const start = async () => { book = { format: FORMAT, device, first: true, items: {}, seen: {}, own: [] }; applied.clear(); await save(); };
    const stop = async () => {
      halt = true;
      try { await busy; } catch { /* it was stopped */ }
      await line;
      halt = false; book = null; applied.clear(); await keep.clear();
    };
    const waiting = () => Object.keys(book.items).filter(k => book.items[k].u);

    // Writes what came from other computers. before: what storage had when it was read. A page may change something in the same moment,
    // just before this write (which then wrote over it) or right after it: what it added stays, what it deleted stays deleted. Chrome
    // reports all changes in their order, so once this write has been reported, everything before it has been too.
    async function write(patch, before) {
      const ours = new Map([...Object.entries(patch.set), ...patch.remove.map(k => [k, undefined])].filter(([k]) => J.isSynced(k)).map(([k, v]) => [k, [v]]));
      const values = k => watching && watching.get(k) || [], same = (a, b) => J.canon(a) === J.canon(b), latest = list => list[list.length - 1], end = Object.assign({}, patch.set);
      for (const k of ours.keys()) trail.delete(k);
      if (Object.keys(patch.set).length) await store.set(patch.set);
      if (patch.remove.length) await store.remove(patch.remove);
      for (let n = 0; settle && n < 5; n++) {
        for (let i = 0; i < 16; i++) { await sleep(settle); if ([...ours].every(([k, list]) => values(k).some(x => same(x, latest(list))))) break; }
        const set = {}, remove = [];
        for (const [k, list] of ours) {
          const seen = values(k), r = J.replay(k, before[k], list, seen);
          trail.set(k, { t: now(), values: r.values });
          end[k] = r.value;
          if (same(r.value, seen.length ? latest(seen) : list[0])) continue;
          list.push(r.value);
          if (r.value === undefined) remove.push(k); else set[k] = r.value;
        }
        if (!Object.keys(set).length && !remove.length) break;
        if (Object.keys(set).length) await store.set(set);
        if (remove.length) await store.remove(remove);
      }
      // What a page deleted meanwhile must not be put back later as something that got overwritten.
      const there = J.itemsOf(end, device);
      for (const [k, a] of applied) if (ours.has(J.storageKeyOf(k, device))) { if (there.has(k)) a.value = there.get(k); else applied.delete(k); }
    }
    // The same for a change in the seconds after a write. One that started from what was there before the write has overwritten it
    // (note puts it back); what is missing from one that knew it was deleted.
    function later(k, v) {
      const w = trail.get(k);
      if (!w) return;
      if (now() - w.t > J.GRACE) { trail.delete(k); return; }
      const last = w.values[w.values.length - 1];
      if (J.canon(last) === J.canon(v)) return;
      const had = J.itemsOf({ [k]: v === undefined ? last : J.startOf(k, w.values, v) }, device), has = J.itemsOf({ [k]: v }, device);
      for (const item of had.keys()) if (!has.has(item)) applied.delete(item);
      if (v === undefined) w.values = [v]; else w.values.push(v);
    }
    // Reads the storage keys (null: all) and notes in the book what changed on this computer.
    async function look(keys) {
      watching = new Map();                          // from before reading: what a page saves from now on is noticed
      let all = await store.get(keys);
      const t = now();
      for (const [k, a] of applied) if (t - a.t > 60e3) applied.delete(k);
      const back = J.note(book, all, keys, { device, now: t, when: k => changed.get(k), applied });
      for (const k of keys || [...changed.keys()]) changed.delete(k);
      if (back.length) { await write(J.patchOf(new Map(back), all, device), all); watching = new Map(); all = await store.get(keys); }
      return all;
    }
    // Joins items of other computers into the book and into storage.
    async function take(items, all) {
      const values = J.itemsOf(all, device), changes = new Map(), t = now();
      for (const [k, wire] of Object.entries(items)) {
        if (!J.storageKeyOf(k, device)) continue;
        const r = J.join(book, k, wire, values.get(k), { now: t });
        if (!r.write) continue;
        changes.set(k, r.value);
        if (r.value !== undefined) applied.set(k, { t, value: r.value });
      }
      if (!changes.size) return;
      const patch = J.patchOf(changes, all, device);
      await write(patch, all);
      came(patch);
    }
    const storageKeys = keys => [...new Set(keys.map(k => J.storageKeyOf(k, device)).filter(Boolean))];
    const groups = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

    async function read(file, name) {
      const data = await drive.read(file.id);
      if (!data || typeof data.items !== 'object' || !data.items) return;           // gone meanwhile (written anew), or not ours
      const keys = Object.keys(data.items);
      for (const some of groups(keys, 400)) await one(async () => {
        const all = await look(storageKeys(some));
        await take(Object.fromEntries(some.map(k => [k, data.items[k]])), all);
      });
      await one(async () => {
        if (name.device === device) {                   // from before a sign-out, or its upload was never confirmed
          book.own.push({ id: file.id, kind: name.kind, at: now(), ...(name.kind === 't' ? { keys } : {}) });
          for (const k of keys) if (book.items[k]) book.items[k].m = 1;
        }
        book.seen[file.id] = 1;
        await save();
      });
    }

    // Writes these items into as few files as makes sense. done(k, stamp): called for each once its file is there.
    async function put(kind, keys, done) {
      for (const some of groups(keys, kind === 't' ? 40 : 1000)) {
        const parts = await one(async () => {
          const values = J.itemsOf(await look(storageKeys(some)), device), out = [];
          let part = null, size = 0;
          for (const k of some) {
            const e = book.items[k];
            if (!e || J.alive(k, e) && values.get(k) === undefined || kind === 't' && e.d) continue;
            const wire = J.wireOf(k, e, values.get(k));
            if (!part || size > FULL) { out.push(part = { items: {}, stamps: {} }); size = 0; }
            part.items[k] = wire; part.stamps[k] = e.u;
            size += kind === 't' ? 60 * values.get(k).cues.length : J.canon(wire).length;
          }
          await save();                                // before the upload: whatever is in the copy, this computer knows that it had it
          return out;
        });
        for (const part of parts) {
          const id = await drive.write(nameOf(device, kind, now().toString(36) + Math.random().toString(36).slice(2, 8)), { format: FORMAT, items: part.items });
          await one(async () => {
            const list = Object.keys(part.items);
            book.own.push({ id, kind, at: now(), ...(kind === 't' ? { keys: list } : {}) });
            book.seen[id] = 1;
            for (const k of list) { const e = book.items[k]; if (!e) continue; e.m = 1; if (e.u === part.stamps[k]) delete e.u; }
            await save();
          });
        }
      }
    }

    // A track that is there. The note that one was deleted lies with the other changes.
    const isTrack = k => k.startsWith('t:') && J.alive(k, book.items[k]);
    async function tidy() {
      const live = kind => book.own.filter(f => f.kind === kind && !f.old), data = live('d');
      if (data.length > LIMIT || book.clean) {
        await put('d', Object.keys(book.items).filter(k => book.items[k].m && !isTrack(k)));
        for (const f of data) f.old = 1;
      }
      for (const f of live('t')) if (f.keys.some(k => !isTrack(k))) { await put('t', f.keys.filter(isTrack)); f.old = 1; }     // some were deleted
      delete book.clean;
      await one(save);
      for (const f of book.own.filter(f => f.old)) {
        await drive.remove(f.id);
        await one(async () => { book.own.splice(book.own.indexOf(f), 1); delete book.seen[f.id]; await save(); });
      }
    }

    // One round. keys: the storage keys that may have changed since the last one, or null to look at everything.
    const round = keys => busy = go(keys);
    async function go(keys) {
      if (!await open()) throw fail('off');
      await one(async () => { await look(keys); await save(); });
      const files = (await drive.list()).map(f => Object.assign({ name: readName(f.name), id: f.id })).filter(f => f.name), there = new Set(files.map(f => f.id));
      if (files.some(f => f.name.format > FORMAT)) throw fail('update');
      if (book.own.some(f => !f.old && !there.has(f.id) && f.at < now() - GONE)) throw fail('gone');
      for (const f of files.filter(f => !book.seen[f.id]).sort((a, b) => a.name.kind < b.name.kind ? -1 : a.name.kind > b.name.kind ? 1 : 0)) await read(f, f.name);
      if (book.first) await one(async () => { J.finishFirst(book, now()); await save(); });
      const todo = waiting();
      await put('d', todo.filter(k => !isTrack(k)));
      await put('t', todo.filter(isTrack));
      await tidy();
      for (const id of Object.keys(book.seen)) if (!there.has(id) && !book.own.some(f => f.id === id)) delete book.seen[id];
      await one(save);
    }
    // Only notes what changed here. True if there is something to upload.
    const notice = keys => one(async () => { if (!await open()) return false; await look(keys); await save(); return waiting().length > 0; });
    // Deletes every file of the copy, also those of the other computers.
    async function wipe(mine) {
      for (let i = 0; i < 20; i++) {
        const files = (await drive.list()).filter(f => !mine || (readName(f.name) || {}).device === device);
        if (!files.length) return;
        for (const f of files) await drive.remove(f.id);
      }
      throw fail('error');
    }
    // storage.onChanged, for every key that is synced.
    const saw = (k, value) => { changed.set(k, now()); later(k, value); if (watching) watching.set(k, [...(watching.get(k) || []), value]); };
    return { start, stop, round, notice, wipe, saw, open };
  }

  g.LombSync = { create, FORMAT, LIMIT, GONE, nameOf, readName, fail };
})(typeof window !== 'undefined' ? window : globalThis);
