// Translates one sentence the user clicked on in the sidebar (since v0.42.0), through our own small server
// (server/translate/). Loaded by background.js, the only one that sends.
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
    let turn = Promise.resolve();
    const counted = async () => { const c = await count.get(), day = today(); return c && c.day === day && c.n > 0 ? c.n : 0; };
    const add = () => turn = turn.then(async () => count.set({ day: today(), n: await counted() + 1 })).catch(() => {});
    return async function ask(from, to, text) {
      if (!pair(from, to) || typeof text !== 'string' || !worth(text) || text.length > MAX_TEXT) return { error: 'none' };
      await turn;
      if (await counted() >= A_DAY) return { error: 'day' };
      try {
        const r = await fetch(url, { method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT),
          headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from, to, text }) });
        const got = r.ok ? clean((await r.json()).text, text) : '';
        if (!got) return { error: 'none' };
        await add();
        return { text: got };
      } catch { return { error: 'none' }; }
    };
  }
  g.LombTranslate = { create, pair, worth, google, clean, A_DAY, MAX_TEXT };
})(typeof globalThis !== 'undefined' ? globalThis : self);
