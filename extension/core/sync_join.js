// The same words on every computer (since v0.57.2): how the data of two computers is joined. Only rules here: no storage, no network.
// core/sync.js reads and writes the files, core/google.js signs in.
//
// Each computer writes only its own files and reads everybody's. Everything that is synced is an item with a key and a time of change.
// For two versions of an item the newer one counts, so the order of the files doesn't matter and reading one twice changes nothing.
//   x: t: l:             viewings, caption tracks, lookups: the record, under its storage key
//   s:                   saved words: the set of their sentences, each with its own "added at" or "deleted at"; the word is there as
//                        long as one sentence is. The rest of the row (meaning, gender …) counts as one piece
//   k:<lang>|<word>      "I know it"        n:<lang>|<word>   "Not now"        q:<lang>  when its suggestions were last cleared
//   g:nativeLang  g:colorTheme  g:level:<lang>
//   c:<computer>:<lang>  counts of answers: one part per computer, added up when read (LombSuggest.withOthers), so they never grow by syncing
//
// In a file:        [at, value], or [at] for a deleted one; a saved word: { i: [at, row], o: { <sentence id>: [at, occurrence] or [at] } }
// In the book (what this computer knows, core/sync.js): { at, h: hash } or { at, d: 1 }; a saved word: { at, h, q, o: { id: [at, deleted, l] } }
//   u  still to be uploaded      m  in one of this computer's own files      l  was here before the first sync
//   q  has a meaning             f  a track's fetched_at, to skip hashing it again
(function (g) {
  'use strict';
  const S = g.LombSaved;
  const GRACE = 3000;            // something that vanishes this soon after it came from another computer was overwritten, not deleted

  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
    : JSON.stringify(v === undefined ? null : v);
  function hash(s) {             // 53 bits (cyrb53): enough to tell versions of one item apart
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const isRow = k => k.startsWith('s:');
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // ---------- storage <-> items ----------
  const DIRECT = /^[xtls]:/, MAPS = ['known', 'later', 'sugCleared', 'settings', 'suggestStats', 'suggestOthers'];
  const isSynced = storageKey => DIRECT.test(storageKey) || MAPS.includes(storageKey);
  function storageKeyOf(k, device) {
    if (DIRECT.test(k)) return k;
    if (k.startsWith('k:')) return 'known';
    if (k.startsWith('n:')) return 'later';
    if (k.startsWith('q:')) return 'sugCleared';
    if (k.startsWith('g:')) return 'settings';
    if (k.startsWith('c:')) return k.startsWith('c:' + device + ':') ? 'suggestStats' : 'suggestOthers';
    return null;                 // from a newer Lomb: left alone
  }
  const statsParts = st => {
    const out = {};
    for (const part of ['seen', 'answers']) for (const [lang, v] of Object.entries((st && st[part]) || {})) if (Object.keys(v || {}).length) (out[lang] = out[lang] || {})[part] = v;
    return out;
  };
  function itemsOf(all, device) {
    const out = new Map();
    for (const [k, v] of Object.entries(all)) {
      if (!v || typeof v !== 'object') continue;
      if (isRow(k)) { if (S.isMerged(v) && v.text && v.occurrences.length) out.set(k, v); }     // one record per click (before v0.10): merged first, background.js
      else if (DIRECT.test(k)) out.set(k, v);
      else if (k === 'known' || k === 'later') for (const [w, r] of Object.entries(v)) out.set((k === 'known' ? 'k:' : 'n:') + w, r);
      else if (k === 'sugCleared') { for (const [lang, at] of Object.entries(v)) if (Date.parse(at) > 0) out.set('q:' + lang, at); }
      else if (k === 'settings') {
        if (v.nativeLang && !v.askLang) out.set('g:nativeLang', v.nativeLang);
        if (v.colorTheme) out.set('g:colorTheme', v.colorTheme);
        for (const [lang, level] of Object.entries(v.myLevel || {})) if (level) out.set('g:level:' + lang, level);
      }
      else if (k === 'suggestStats') for (const [lang, part] of Object.entries(statsParts(v))) out.set(`c:${device}:${lang}`, part);
      else if (k === 'suggestOthers') for (const [dev, langs] of Object.entries(v)) for (const [lang, part] of Object.entries(langs)) out.set(`c:${dev}:${lang}`, part);
    }
    return out;
  }
  // changes: Map(item key -> value, undefined = deleted) -> what to write and remove. all: the storage keys concerned, just read.
  function patchOf(changes, all, device) {
    const set = {}, remove = [], map = k => set[k] = set[k] || Object.assign({}, all[k]);
    for (const [k, v] of changes) {
      const sk = storageKeyOf(k, device), gone = v === undefined;
      if (DIRECT.test(k)) { if (!gone) set[k] = v; else { remove.push(k); if (k.startsWith('t:')) remove.push('p:' + k.slice(2), 'punct:' + k.slice(2)); } }
      else if (sk === 'known' || sk === 'later' || sk === 'sugCleared') { const m = map(sk); if (gone) delete m[k.slice(2)]; else m[k.slice(2)] = v; }
      else if (sk === 'settings') {
        const s = map(sk);
        if (!own(s, 'enabled')) s.enabled = true;
        if (k.startsWith('g:level:')) {
          s.myLevel = Object.assign({}, s.myLevel);
          if (gone) delete s.myLevel[k.slice(8)]; else { s.myLevel[k.slice(8)] = v; s.askLevel = false; }
        } else if (!gone) { s[k.slice(2)] = v; if (k === 'g:nativeLang') s.askLang = false; }
      } else if (sk === 'suggestStats') {
        const st = map(sk), lang = k.slice(k.lastIndexOf(':') + 1);
        for (const part of ['seen', 'answers']) { st[part] = Object.assign({}, st[part]); if (gone || !v[part]) delete st[part][lang]; else st[part][lang] = v[part]; }
      } else if (sk === 'suggestOthers') {
        const st = map(sk), [, dev, lang] = k.split(':');
        st[dev] = Object.assign({}, st[dev]);
        if (gone) delete st[dev][lang]; else st[dev][lang] = v;
      }
    }
    return { set, remove };
  }

  // ---------- one saved word ----------
  // row -> { info, occ: Map(sentence id -> occurrence) }
  const occKey = o => hash(S.occId(o));
  const split = row => ({ info: S.infoOf(row), occ: new Map(row.occurrences.map(o => [occKey(o), o])) });
  const hasMeaning = info => info && (info.short_gloss || info.gloss) ? 1 : 0;
  const alive = (k, e) => !!e && (isRow(k) ? Object.values(e.o).some(o => !o[1]) : !e.d);
  // A row with a meaning beats one without, then the newer one, then any fixed order.
  const infoWins = (a, b) => a.q !== b.q ? a.q > b.q : a.at !== b.at ? a.at > b.at : a.h > b.h;

  // ---------- what changed on this computer ----------
  const time = (...tries) => { for (const x of tries) { const n = Date.parse(x); if (n > 0) return n; } return 0; };
  // When something from before the first sync was last changed. Settings: unknown, so the ones in the account win.
  function naturalAt(k, v, device, now) {
    if (k.startsWith('g:')) return 0;
    if (k.startsWith('q:')) return Math.min(now, time(v) || now);
    if (k.startsWith('c:')) return k.startsWith('c:' + device + ':') ? now : 0;
    return Math.min(now, time(v.t_end, v.t_start, v.fetched_at, v.at, v.t) || now);
  }
  const hashOf = (k, v, e) => !k.startsWith('t:') ? hash(canon(v)) : e && e.f && e.f === v.fetched_at ? e.h : hash(canon(v.cues));
  let stamp = Date.now();
  const mark = e => { e.u = ++stamp; };

  // Compares the storage keys read (all) with the book, and writes the differences into the book.
  // keys: the storage keys looked at, or null for all. applied: Map(item key -> { t, value }) of what just came from other computers.
  // when(storage key): the time it changed, if that was noticed. Returns what has to be put back: [[item key, value]].
  function note(book, all, keys, { device, now: today, when = () => 0, applied = new Map() }) {
    const items = book.items, first = !!book.first, values = itemsOf(all, device), back = [];
    const at = k => Math.min(today, when(storageKeyOf(k, device)) || today);
    const recent = k => { const a = applied.get(k); return a && at(k) - a.t < GRACE ? a.value : undefined; };
    for (const [k, v] of values) {
      let e = items[k];
      const now = at(k);
      if (isRow(k)) { noteRow(k, v); continue; }
      const h = hashOf(k, v, e);
      if (e && !e.d && e.h === h) { if (k.startsWith('t:')) e.f = v.fetched_at; continue; }
      const t = !e ? (first ? naturalAt(k, v, device, now) : now) : Math.max(now, e.at + 1);
      e = items[k] = Object.assign({ at: t, h }, e && e.m ? { m: 1 } : {}, first && !e ? { l: 1 } : {}, k.startsWith('t:') ? { f: v.fetched_at } : {});
      mark(e);
    }
    const looked = !keys ? Object.keys(items) : keys.flatMap(sk => DIRECT.test(sk) ? [sk] : Object.keys(items).filter(k => storageKeyOf(k, device) === sk));
    for (const k of looked) {
      const e = items[k];
      if (values.has(k) || !alive(k, e)) continue;
      const value = recent(k), now = at(k);
      if (value !== undefined) { back.push([k, value]); continue; }
      if (isRow(k)) { for (const o of Object.values(e.o)) if (!o[1]) { o[0] = Math.max(now, o[0] + 1); o[1] = 1; delete o[2]; } bury(e); }
      else { e.at = Math.max(now, e.at + 1); e.d = 1; delete e.h; delete e.f; delete e.l; }
      mark(e);
      if (/^[tx]:/.test(k)) book.clean = true;         // only "Remove language" does this: the files are written anew without it
    }
    return back;

    function noteRow(k, row) {
      const { info, occ } = split(row), e = items[k] || (items[k] = { o: {} }), was = canon(e), now = at(k), came = recent(k), arrived = came ? split(came).occ : new Map();
      for (const [id, o] of occ) {
        const x = e.o[id];
        if (!x) e.o[id] = first ? [Math.min(now, time(o.t) || now), 0, 1] : [now, 0];
        else if (x[1]) e.o[id] = [Math.max(now, x[0] + 1), 0];
      }
      let lost = false;
      for (const [id, x] of Object.entries(e.o)) if (!x[1] && !occ.has(id)) {
        if (arrived.has(id)) { lost = true; occ.set(id, arrived.get(id)); } else e.o[id] = [Math.max(now, x[0] + 1), 1];
      }
      const h = hash(canon(info));
      if (e.h !== h) { e.at = first && !e.h ? Math.min(now, time(row.last_saved) || now) : Math.max(now, (e.at || 0) + 1); e.h = h; e.q = hasMeaning(info); }
      if (canon(e) !== was) mark(e);
      if (lost) back.push([k, S.rowOf(info, [...occ.values()])]);
    }
  }
  const bury = e => { delete e.at; delete e.h; delete e.q; };         // a deleted word: only the times of its sentences stay

  // An item as it goes into a file. value: what storage has for it.
  function wireOf(k, e, value) {
    if (!isRow(k)) return e.d ? [e.at] : [e.at, value];
    const { info, occ } = alive(k, e) ? split(value) : { occ: new Map() }, o = {};
    for (const [id, x] of Object.entries(e.o)) o[id] = x[1] || !occ.has(id) ? [x[0]] : [x[0], occ.get(id)];
    return info ? { i: [e.at, info], o } : { o };
  }

  // ---------- joining ----------
  // Joins one item from a file into the book. value: this computer's, undefined if it has none.
  // Returns { write: storage has to change, value: to what (undefined = deleted) }.
  const NOTHING = { write: false };
  const okTime = n => Number.isFinite(n) && n >= 0;
  function join(book, k, wire, value, { now }) {
    const items = book.items, e = items[k];
    if (isRow(k)) return joinRow(book, k, wire, value, now);
    if (!Array.isArray(wire) || !okTime(wire[0])) return NOTHING;
    const [at, v] = wire, there = wire.length > 1, h = there ? hashOf(k, v) : '';
    if (there && (v === null || v === undefined || k.startsWith('q:') && !(Date.parse(v) > 0) || k.startsWith('t:') && !Array.isArray(v.cues))) return NOTHING;
    const take = () => { items[k] = Object.assign(there ? { at, h } : { at, d: 1 }, e && e.m ? { m: 1 } : {}, there && k.startsWith('t:') ? { f: v.fetched_at } : {}); };
    if (!e) { take(); return { write: there, value: v }; }
    if (book.first && e.l && !e.d && !there) { e.at = Math.max(now, at + 1); mark(e); return NOTHING; }      // the first sync only adds
    if (e && !e.d && there && k.startsWith('c:' + book.device + ':')) {                  // its own counts: nobody knows them better
      if (e.h !== h && at >= e.at) { e.at = at + 1; mark(e); } else if (e.h === h) delete e.u;
      return NOTHING;
    }
    if (there && !e.d && e.h === h) { e.at = Math.max(e.at, at); if (at >= e.at || k.startsWith('t:')) delete e.u; return NOTHING; }    // the same: no upload needed
    if (e.d && !there) { if (at >= e.at) { e.at = at; delete e.u; } return NOTHING; }
    const newer = at !== e.at ? at > e.at : there !== !e.d ? there : h > e.h;
    if (!newer) return NOTHING;
    take();
    if (!there && /^[tx]:/.test(k)) book.clean = true;
    return { write: true, value: v };
  }
  function joinRow(book, k, wire, value, now) {
    if (!wire || typeof wire.o !== 'object' || !wire.o) return NOTHING;
    const inc = Object.entries(wire.o).filter(([, x]) => Array.isArray(x) && okTime(x[0]) && (x.length === 1 || x[1] && typeof x[1] === 'object'));
    const info = Array.isArray(wire.i) && okTime(wire.i[0]) && wire.i[1] && wire.i[1].text ? wire.i[1] : null;
    if (inc.some(([, x]) => x.length > 1) && !info) return NOTHING;
    const e = book.items[k] || (book.items[k] = { o: {} });
    const mine = value ? split(value) : { info: null, occ: new Map() }, occ = mine.occ;
    let write = false, extra = false;                 // extra: this computer knows something the file doesn't
    for (const [id, x] of inc) {
      const there = x.length > 1, y = e.o[id];
      if (y && book.first && y[2] && !y[1] && !there) { e.o[id] = [Math.max(now, x[0] + 1), 0, 1]; mark(e); extra = true; continue; }
      if (y && y[0] === x[0] && !y[1] === there) continue;
      if (y && (y[0] !== x[0] ? y[0] > x[0] : !y[1])) { extra = true; continue; }
      e.o[id] = there ? [x[0], 0] : [x[0], 1];
      if (there) { if (!occ.has(id)) write = true; occ.set(id, x[1]); } else if (occ.delete(id)) write = true;
    }
    if (Object.keys(e.o).some(id => !own(wire.o, id))) extra = true;
    let best = mine.info;
    if (!alive(k, e)) bury(e);
    else if (info) {
      const there = { at: wire.i[0], h: hash(canon(info)), q: hasMeaning(info) };
      if (!e.h || infoWins(there, e)) { if (e.h !== there.h || !best) write = true; Object.assign(e, there); best = info; }
      else if (e.h !== there.h || e.at !== there.at) extra = true;
    }
    if (!extra) delete e.u;                          // everything it knows is in this file already
    return write ? { write, value: occ.size && best ? S.rowOf(best, [...occ.values()]) : undefined } : NOTHING;
  }

  // The first sync is done: what was here before is now like everything else, and settings nobody had yet get a time.
  function finishFirst(book, now) {
    for (const [k, e] of Object.entries(book.items)) {
      if (isRow(k)) for (const o of Object.values(e.o)) o.length = 2;
      if (e.l && e.at === 0) { e.at = now; mark(e); }
      delete e.l;
    }
    delete book.first;
  }

  // ---------- a page changes something while this computer writes ----------
  // The parts of a storage key that change on their own: the sentences of a saved word and the rest of its row, the entries of a list.
  function partsOf(storageKey, v) {
    if (!v) return new Map();
    if (isRow(storageKey)) { if (!v.occurrences) return new Map(); const { info, occ } = split(v); return occ.set('', info); }
    if (DIRECT.test(storageKey)) return new Map([['', v]]);
    const out = new Map(), deep = storageKey !== 'known' && storageKey !== 'later';
    for (const [k, x] of Object.entries(v)) if (deep && x && typeof x === 'object' && !Array.isArray(x)) for (const [j, y] of Object.entries(x)) out.set(k + '\n' + j, y); else out.set(k, x);
    return out;
  }
  const same = (a, b) => canon(a) === canon(b);
  function difference(a, b) {      // -> [[part, value in b or undefined]]
    const out = [];
    for (const [k, x] of b) if (!a.has(k) || !same(a.get(k), x)) out.push([k, x]);
    for (const k of a.keys()) if (!b.has(k)) out.push([k, undefined]);
    return out;
  }
  // What a page's new value v started from: a page may have read storage before the last change. The value it differs least from.
  function startOf(storageKey, values, v) {
    const parts = partsOf(storageKey, v); let best = values.length - 1, least = Infinity;
    for (let i = values.length - 1; i >= 0; i--) {
      const n = difference(partsOf(storageKey, values[i]), parts).length;
      if (n < least && (n || isRow(storageKey))) { best = i; least = n; }                  // a page never writes a list it didn't change
    }
    return values[best];
  }
  // Makes the change from `base` to `theirs` in `mine`.
  function change(storageKey, mine, base, theirs) {
    const todo = difference(partsOf(storageKey, base), partsOf(storageKey, theirs));
    if (!todo.length) return mine;
    if (isRow(storageKey)) {
      const m = mine ? split(mine) : { info: null, occ: new Map() };
      for (const [id, x] of todo) if (!id) m.info = x || m.info; else if (x) m.occ.set(id, x); else m.occ.delete(id);
      return m.occ.size ? S.rowOf(m.info || S.infoOf(theirs), [...m.occ.values()]) : undefined;
    }
    if (DIRECT.test(storageKey)) return theirs;
    const out = Object.assign({}, mine);
    for (const [path, x] of todo) {
      const [k, j] = path.split('\n');
      if (j === undefined) { if (x === undefined) delete out[k]; else out[k] = x; continue; }
      out[k] = Object.assign({}, out[k]);
      if (x === undefined) delete out[k][j]; else out[k][j] = x;
    }
    return out;
  }
  // seen: all values of a storage key since it was read (then: `before`), in order. ours: what this computer wrote, in order (undefined:
  // removed). Returns what it should be: ours[0] with every change the pages made, new sentences and deletions alike, and `values`,
  // what a page may still start from.
  function replay(storageKey, before, ours, seen) {
    const at = new Set(); let last = -1;
    ours.forEach((v, n) => {       // which of them are ours. Can't be told for certain with two removals: then nothing gets lost
      let i = seen.findIndex((x, i) => i > last && same(x, v));
      if (v === undefined && i >= 0) {
        const next = n + 1 < ours.length ? seen.findIndex((x, j) => j > i && same(x, ours[n + 1])) : -1;
        for (let j = next < 0 ? seen.length - 1 : next - 1; j > i; j--) if (seen[j] === undefined) { i = j; break; }
      }
      if (i >= 0) { at.add(i); last = i; }
    });
    const first = at.size ? Math.min(...at) : seen.length;
    let values = [before], value = ours[0];
    for (let i = seen.slice(0, first).findLastIndex(x => same(x, before)) + 1; i < seen.length; i++) {          // up to there: known when it was read
      const v = seen[i], now = values[values.length - 1];
      if (at.has(i)) values.push(v);
      else if (v === undefined) { value = change(storageKey, value, now, v); values = [v]; }                    // a removal is always meant
      else if (!same(v, now)) { value = change(storageKey, value, startOf(storageKey, values, v), v); values.push(v); }
    }
    return { value, values };
  }

  g.LombSyncJoin = { itemsOf, patchOf, storageKeyOf, isSynced, note, wireOf, join, finishFirst, replay, startOf, alive, canon, hash, GRACE };
})(typeof window !== 'undefined' ? window : globalThis);
