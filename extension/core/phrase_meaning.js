// The meaning of a saved phrase that the dictionary doesn't know (since v0.81.0, ops/pm/specs/phrase-translation.md). Loaded by background.js.
// Asked once, right after saving, from the same small server as the translate button (core/translate_one.js).
// Sent: the phrase and the two languages. Never the line it was in, the video or its title.
// The answer is kept in the record like any machine-translated meaning: meanings[<the user's language>] = { short, src: 'mt' }.
(function (g) {
  'use strict';
  // Phrases without a meaning from before: 20 a day at most, so that the 100 a day for the translate button aren't used up.
  // Not faster than the server allows from one address (20 a minute).
  const OLD_A_DAY = 20, GAP = 3200, MISSES = 2;
  const base = lang => String(lang || '').split('-')[0].toLowerCase();
  // The phrases already tried today are kept as numbers, not as text.
  const mark = key => { let h = 0; for (const c of key) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0; return h; };

  // store: chrome.storage.local. ask(from, to, text) -> { text } or { error: 'day' | 'none' }. native() -> 'en'. today() -> '2026-12-30'.
  // Storage: phraseTr = { day, old: how many old ones were asked for today, tried: [numbers] }.
  function create({ store, ask, native, today, gap = GAP }) {
    // One phrase at a time; one that was just saved doesn't wait for the old ones.
    let turn = Promise.resolve(), olds = Promise.resolve();
    const inTurn = fn => { const p = turn.then(fn); turn = p.catch(() => {}); return p; };
    const read = async key => (await store.get(key))[key];
    const state = async () => { const s = await read('phraseTr'), day = today(); return s && s.day === day ? { day, old: s.old || 0, tried: s.tried || [] } : { day, old: 0, tried: [] }; };
    const wants = (rec, to) => g.LombSaved.needsTranslation(rec, to) && g.LombTranslate.pair(base(rec.lang), to) && g.LombTranslate.worth(rec.text) && rec.text.length <= g.LombTranslate.MAX_TEXT;

    // -> 'done', 'skip' (nothing to ask), 'day' (today's 100 are used up) or 'none' (no answer: another day)
    async function one(key, old) {
      const to = await native(), rec = await read(key), s = await state();
      if (!wants(rec, to) || s.tried.includes(mark(key)) || (old && s.old >= OLD_A_DAY)) return 'skip';
      // Written down before it is sent: closing Chrome in between doesn't ask twice.
      await store.set({ phraseTr: { day: s.day, old: s.old + (old ? 1 : 0), tried: [...s.tried, mark(key)] } });
      const got = await ask(base(rec.lang), to, rec.text);
      if (!got || !got.text) return got && got.error === 'day' ? 'day' : 'none';
      const now = await read(key);                                         // deleted, or the dictionary knows it by now
      if (wants(now, to) && now.text === rec.text) await store.set({ [key]: Object.assign({}, now, g.LombSaved.withMeaning(now, { lang: to, short: got.text, src: 'mt' })) });
      return 'done';
    }
    // Right after saving.
    const saved = key => inTurn(() => one(key, false));
    // The page Saved phrases was opened: the ones without a meaning in this language, the newest first.
    const older = lang => olds = olds.then(async () => {
      const all = await store.get(null), to = await native();
      const keys = Object.keys(all).filter(k => k.startsWith('s:') && base(all[k] && all[k].lang) === lang && wants(all[k], to))
        .sort((a, b) => String(all[b].last_saved).localeCompare(String(all[a].last_saved)));
      let asked = 0, misses = 0;
      for (const key of keys) {
        if ((await state()).old >= OLD_A_DAY) break;
        if (asked) await new Promise(r => setTimeout(r, gap));
        const r = await inTurn(() => one(key, true));
        if (r === 'skip') { asked = 0; continue; }
        asked = 1;
        misses = r === 'done' ? 0 : misses + 1;
        if (r === 'day' || misses >= MISSES) break;                         // no internet: the others wait for another day, untried
      }
    }).catch(() => {});
    return { saved, older };
  }
  g.LombPhraseMeaning = { create, OLD_A_DAY };
})(typeof globalThis !== 'undefined' ? globalThis : self);
