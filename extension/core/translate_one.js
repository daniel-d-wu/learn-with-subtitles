// Translates one sentence the user clicked on in the sidebar (since v0.42.0), through our own small server
// (server/translate/). Loaded by background.js, the only one that sends.
// Also asked by core/phrase_meaning.js, for a phrase the user saved.
// Sent: the two languages and the sentence, nothing else. Nothing is stored here but how many were asked for today.
(function (g) {
  'use strict';
  // The server's address, the only place it is written.
  const URL = 'https://lomb-translate.flag-inbox.workers.dev/v1/translate';
  const FROM = ['de', 'es'], TO = ['en', 'de', 'es'], MAX_TEXT = 600, A_DAY = 100, WAIT = 15000;

  // A button for this video at all? And for this sentence: not for "[Musik]".
  const pair = (from, to) => FROM.includes(from) && TO.includes(to) && from !== to;
  const worth = text => /\p{L}/u.test(text) && !/^(?:\[[^\]]*\]|\([^)]*\))$/u.test(text.trim());
  // The page of Google Translate with the sentence filled in, for when there is no translation.
  const google = (from, to, text) => 'https://translate.google.com/?' + new URLSearchParams({ sl: from, tl: to, text, op: 'translate' });

  // The answer as plain text, cut off if it is far too long for the sentence.
  function clean(answer, asked) {
    const t = typeof answer === 'string' ? answer.replace(/\s+/g, ' ').trim() : '', max = 100 + asked.length * 3;
    return t.length > max ? t.slice(0, max).trimEnd() + '…' : t;
  }

  // count: { get() -> { day, n } or undefined, set(v) }, kept on the user's computer; today() -> '2026-12-24' (local day).
  // ask(from, to, text) -> { text } or { error: 'day' (today's 100 are used up) | 'none' }
  function create({ count, today, url = URL, fetch = (...a) => g.fetch(...a) }) {
    // waiting: sentences sent and not answered yet. Each takes its place before it is sent, so that several clicks at once never go over the limit.
    let turn = Promise.resolve(), waiting = 0;
    const inTurn = fn => { const p = turn.then(fn); turn = p.catch(() => {}); return p; };
    const counted = async () => { const c = await count.get(), day = today(); return c && c.day === day && c.n > 0 ? c.n : 0; };
    const take = () => inTurn(async () => { if (await counted() + waiting >= A_DAY) return false; waiting++; return true; });
    const giveBack = done => inTurn(async () => { try { if (done) await count.set({ day: today(), n: await counted() + 1 }); } finally { waiting--; } }).catch(() => {});
    return async function ask(from, to, text) {
      if (!pair(from, to) || typeof text !== 'string' || !worth(text) || text.length > MAX_TEXT) return { error: 'none' };
      let got = '';
      try {
        if (!await take()) return { error: 'day' };
      } catch { return { error: 'none' }; }
      try {
        const r = await fetch(url, { method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT),
          headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from, to, text }) });
        if (r.ok) got = clean((await r.json()).text, text);
      } catch { /* No internet, too slow, or not an answer: no translation. */ }
      await giveBack(!!got);
      return got ? { text: got } : { error: 'none' };
    };
  }
  g.LombTranslate = { create, pair, worth, google, clean, A_DAY, MAX_TEXT };
})(typeof globalThis !== 'undefined' ? globalThis : self);
