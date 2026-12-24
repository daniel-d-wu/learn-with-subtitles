// Sending flags ⚑ (core/reports.js) to the Lomb team's inbox (server/flag-inbox/), since v0.37.0. Only after the user said yes
// (asked at the first flag, at most ASK times; the switch in the popup changes the answer). Loaded by background.js, which
// is the only one that sends, and by the popup (is there an inbox at all?).
//
// Kept in chrome.storage.local: `flagInbox` { on, asked, gone, fails, next }
//   on      true / false / null (not answered: nothing is sent)       asked   how often the question was shown
//   gone    ids of unflagged reports that the inbox may have and still has to delete
//   fails, next   failed tries in a row, and when (ms) to try again
// and on each report `inbox`: missing (never tried) | 'try' (tried or changed since: the inbox may have it) | 'done' | 'refused'.
(function (g) {
  'use strict';
  // The inbox's address, the only place it is written. '' = no inbox: nothing is asked or sent.
  const URL = 'https://lomb-flags.flag-inbox.workers.dev';
  const SEND_LINE = true;             // the sentence and its translation go too (Dan, 2026-12-23); the question's text says so
  const ASK = 3, PASS = 10, SOON = 8000, NEXT_PASS = 20000;            // 10 flags, then a pause of 20 s: at most 30 a minute
  const PAUSES = [1, 5, 30, 120, 720].map(min => min * 60000);
  const OK_ID = /^[\w-]{16,60}$/;

  const stateOf = x => Object.assign({ on: null, asked: 0, gone: [], fails: 0, next: 0 }, x);
  const mayAsk = (inbox, url = URL) => { const s = stateOf(inbox); return !!url && s.on === null && s.asked < ASK; };

  // What is sent of a report: a list of its own, so a new field of a report is never sent by accident.
  // Never: vid, title, t, before, after, the time of day.
  function outgoing(r, native, withLine = SEND_LINE) {
    if (!r || !OK_ID.test(r.id)) return null;
    const s = r.shown || {}, whole = r.where === 'line';
    const out = { format: 1, id: r.id, at: String(r.at).slice(0, 10), lang: r.lang, native: (whole && r.native) || native || null, word: r.word, where: r.where,
      shown: { readings: (s.readings || []).map(x => ({ pos: x.pos, gloss: x.gloss, base: x.base, gender: x.gender, local: x.local })),
        meaning: s.meaning || '', gender: s.gender || null, level: s.level || null, missing: !!s.missing },
      reason: r.reason || null, note: r.note || '', ext: r.ext || '' };
    if (whole) Object.assign(out, { by: r.by || '', kind: r.kind || '', joined: !!r.joined });
    if (withLine) Object.assign(out, { line: r.line || '' }, whole ? { whole: r.whole || '', trans: r.trans || '' } : { at_word: r.at_word ?? null });
    return out;
  }
  const waits = r => !!r && r.inbox !== 'done' && r.inbox !== 'refused';
  const pending = map => Object.values(map || {}).filter(waits).sort((a, b) => String(a.at).localeCompare(String(b.at)));

  // Changes that go with a change to the reports. Each takes and returns { map, inbox } (new objects).
  const mark = (map, id, inbox) => map[id] ? Object.assign({}, map, { [id]: Object.assign({}, map[id], { inbox }) }) : map;
  // A reason or note changed: what the inbox has is old.
  const changed = (map, id) => map[id] && map[id].inbox ? mark(map, id, 'try') : map;
  // Reports were taken back: the ones the inbox may have are deleted there too. A refused one counts: an earlier version of it
  // may have arrived. Deleting one that is not there does no harm.
  function forget(inbox, reports) {
    const s = stateOf(inbox), ids = reports.filter(r => r.inbox && OK_ID.test(r.id)).map(r => r.id);
    return ids.length ? Object.assign({}, s, { gone: [...new Set([...s.gone, ...ids])] }) : s;
  }
  // Undo: the report is back. If its deletion still waits, it is sent again instead.
  function back(map, inbox, id) {
    const s = stateOf(inbox);
    return s.gone.includes(id) ? { map: mark(map, id, 'try'), inbox: Object.assign({}, s, { gone: s.gone.filter(x => x !== id) }) } : { map, inbox: s };
  }

  // The sender. change(fn): fn gets { map, inbox } as stored now and returns { map, inbox, out }; one change at a time with all
  // other changes to the reports; gives back out. native(): the user's language. fetch, now and later are given by the tests.
  function sender({ change, native, url = URL, fetch = (...a) => g.fetch(...a), now = Date.now, later = (fn, ms) => setTimeout(fn, ms), stop = t => clearTimeout(t) }) {
    let running = false, timer = null, nothingLeft = false;
    async function call(method, path, body) {
      try {
        const r = await fetch(url + path, Object.assign({ method, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) },
          body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}));
        return r.ok ? 'ok' : r.status === 400 ? 'refused' : 'later';
      } catch { return 'later'; }
    }
    const works = () => change(({ map, inbox }) => ({ map, inbox: inbox.fails ? Object.assign({}, inbox, { fails: 0, next: 0 }) : inbox }));
    const failed = () => change(({ map, inbox }) => { const fails = inbox.fails + 1; return { map, inbox: Object.assign({}, inbox, { fails, next: now() + PAUSES[Math.min(fails, PAUSES.length) - 1] }) }; });
    // One round. Gives back when to come again: a number of ms, or null (nothing left, or a pause after an error).
    async function round() {
      const start = await change(s => Object.assign({}, s, { out: s }));
      const gone = start.inbox.gone, flags = start.inbox.on === true ? pending(start.map) : [];
      nothingLeft = !gone.length && !flags.length;
      if (nothingLeft || now() < start.inbox.next) return null;
      let n = 0;
      for (const id of gone) {
        if (n++ >= PASS) return NEXT_PASS;
        if (await call('DELETE', '/v1/flags/' + encodeURIComponent(id)) === 'later') { await failed(); return null; }
        await change(({ map, inbox }) => ({ map, inbox: Object.assign({}, inbox, { gone: inbox.gone.filter(x => x !== id) }) }));
      }
      const lang = await native();
      for (const { id } of flags) {
        if (n++ >= PASS) return NEXT_PASS;
        // Marked before it goes out: if the answer never comes, the inbox may still have it.
        const rep = await change(({ map, inbox }) => inbox.on === true && waits(map[id]) ? { map: mark(map, id, 'try'), inbox, out: map[id] } : { map, inbox, out: null });
        if (!rep) continue;
        const flag = outgoing(rep, lang), r = flag ? await call('POST', '/v1/flags', flag) : 'refused';
        if (r === 'later') { await failed(); return null; }
        await change(({ map, inbox }) => {                       // changed while it was on its way: once more
          const is = map[id], same = is && is.reason === rep.reason && is.note === rep.note;
          return { map: is ? mark(map, id, !same ? 'try' : r === 'ok' ? 'done' : 'refused') : map, inbox };
        });
      }
      await works();
      return null;
    }
    async function run() {
      timer = null;
      if (!url) return;
      if (running) { soon(2000); return; }
      running = true;
      let again = null;
      try { again = await round(); } catch (e) { console.warn('Lomb: flags not sent, trying later', e && e.message); }
      running = false;
      if (again != null && timer == null) soon(again);
    }
    // In a few seconds, counted from the last change, so that the reason and the note are in.
    function soon(ms = SOON) { if (!url) return; nothingLeft = false; if (timer != null) stop(timer); timer = later(run, ms); }
    // Lomb is awake anyway (a word was looked up, …): is there something left from before?
    let poked = 0;
    function poke() { if (!url || nothingLeft || running || timer != null || now() - poked < 30000) return; poked = now(); timer = later(run, 2000); }
    return { soon, poke, run };
  }

  g.LombFlags = { URL, SEND_LINE, ASK, PASS, PAUSES, stateOf, mayAsk, outgoing, pending, changed, forget, back, sender };
})(typeof globalThis !== 'undefined' ? globalThis : self);
