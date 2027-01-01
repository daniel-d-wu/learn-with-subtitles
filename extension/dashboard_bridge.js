// Runs only on the dashboard page (GitHub Pages; its source is dashboard/ at the repo root). Hands the page the records kept in
// chrome.storage so it can show them, and lets the page delete (and undo deleting) a saved word or phrase.
// The page sends nothing anywhere: it runs in this browser and has no server. Signing in with Google, for the same words on every
// computer (since v0.57.2), is done by the background worker (core/sync_service.js); the buttons in Settings only reach it from here.
// It also passes on the user's language (settings.nativeLang) and the user's level per language (settings.myLevel), and stores them when
// they are changed on the page, and the looks of the marks (settings.looks) for "What the marks mean". core/i18n.js, saved.js and my_level.js are loaded first.
// Suggested words (since v0.28.0): the answers kept for them (known, later, suggestStats; core/suggest.js, loaded first with
// gloss.js and levels.js), the meanings of the words shown (from the background worker's offline dictionary), and the three
// buttons: Save, I know it, Not now, each with an Undo.
// Word reports (since v0.29.0, core/reports.js): the reports kept (`reports`), and the page's flags, notes and removals,
// passed on to the background worker, which is the only one that writes them.
(() => {
  // The example words (index.html?example, since v0.36.0) have nothing to do with the user's data: nothing is read, sent or filled in.
  if (new URLSearchParams(location.search).has('example')) return;
  // Lomb was updated or reloaded: background.js puts a new copy into this open tab, and the old one, which has lost its connection,
  // keeps quiet. Never two that work: a tab that was just loading can get the script twice.
  const connected = () => { try { return !!chrome.runtime.id; } catch { return false; } };
  if (globalThis.lombBridge && globalThis.lombBridge()) return;
  globalThis.lombBridge = connected;
  const KEEP = ['x:', 't:', 'l:', 's:'];
  const post = msg => window.postMessage(msg, location.origin);
  let asked = false;
  const copy = Math.random().toString(36).slice(2);          // which copy of this script answers: a new one lets the page ask again what got lost
  async function send() {
    const all = await chrome.storage.local.get(null), native = LombI18n.nativeOf(all.settings, navigator.language);
    // Nouns saved before v0.13 have no gender yet, and compounds saved before v0.15 no parts,
    // and words may have no meaning in the user's language yet: let the background add them (once per page; changes are sent on).
    if (!asked && Object.entries(all).some(([k, v]) => k.startsWith('s:') && (LombSaved.needsFill(v) || LombSaved.needsMeaning(v, native)))) {
      asked = true;
      chrome.runtime.sendMessage({ type: 'fillGenders' }, () => void chrome.runtime.lastError);
    }
    const records = Object.entries(all).filter(([k]) => KEEP.some(p => k.startsWith(p))).map(([, v]) => v);
    const suggest = { known: all.known || {}, later: all.later || {}, cleared: all.sugCleared || {}, canClear: true, stats: LombSuggest.withOthers(all.suggestStats, all.suggestOthers) };
    const reports = { map: all.reports || {} };
    post({ __lomb: 'data', copy, records, canEdit: true, subLevels: true, canRemoveLanguage: true, canAnswer: true, canReport: true, hasExam: true, translatesPhrases: true, reports, suggest, settings: shared(all.settings), translator: translatorOf(all.mt, native) });
  }
  // Chrome's translator for the user's language: "missing" = not downloaded yet (the popup does that).
  const translatorOf = (mt, native) => mt && (mt.none || mt[native]) ? 'ready' : 'missing';
  // The settings the page shows. canChoose (since v0.64.0): the levels and looks can be chosen there, see choose().
  // colors (since v0.74.0): the picked ones, {} = none. eachColor (since v0.86.0): one per level and verb pattern; missing: an older Lomb, and the page offers no colors.
  const huntsOf = settings => { const { hunts = {}, looks = {}, huntLevels = {}, colors = {} } = LombHunters.upgrade(settings); return { hunts, looks, huntLevels, colors }; };
  const shared = settings => Object.assign(huntsOf(settings), { canChoose: true, eachColor: true, nativeLang: LombI18n.nativeOf(settings, navigator.language), myLevel: LombMyLevel.clean(settings && settings.myLevel) });
  async function setLevel(lang, level) {
    if (!LombMyLevel.canLearn(lang) || !(level === null || LombMyLevel.isChoice(level))) return;
    const settings = (await chrome.storage.local.get('settings')).settings || {};
    await chrome.storage.local.set({ settings: Object.assign({ enabled: true }, settings, { myLevel: LombMyLevel.withChoice(settings.myLevel, lang, level), askLevel: false }) });
  }
  // The page Modes: a level or a look was chosen. x: { mine } · { level } · { id, look } · { tint, color } · { same } · { usual }, see core/hunters.js; the rules are applied to what is stored now.
  const choose = (lang, x) => serial(async () => {
    if (!x || typeof x !== 'object') return;
    const settings = LombHunters.upgrade((await chrome.storage.local.get('settings')).settings);
    LombMyLevel.set(settings.myLevel);
    const { patch } = LombHunters.choose(settings, lang, x, LombMyLevel.myLevelFor(lang));
    if (Object.keys(patch).length) await chrome.storage.local.set({ settings: Object.assign({ enabled: true }, settings, patch) });
  });
  // The other settings that the page can change (since v0.64.0): { hover, flags, punctuation (since v0.96.0) }. flags null: this Lomb has no inbox. No answer: an older Lomb,
  // and the page shows none of it.
  async function sendPrefs() {
    const { settings, flagInbox } = await chrome.storage.local.get(['settings', 'flagInbox']);
    post({ __lomb: 'prefs', prefs: { hover: !settings || settings.hoverDict !== false, punctuation: !!settings && settings.punctuation === true, flags: LombFlags.URL ? LombFlags.stateOf(flagInbox).on === true : null } });
  }
  const setPunctuation = on => serial(async () => {
    const settings = LombHunters.upgrade((await chrome.storage.local.get('settings')).settings);
    await chrome.storage.local.set({ settings: Object.assign({ enabled: true }, settings, { punctuation: on }) });
  });
  const setHover = on => serial(async () => {
    const settings = LombHunters.upgrade((await chrome.storage.local.get('settings')).settings);
    await chrome.storage.local.set({ settings: Object.assign({ enabled: true }, settings, { hoverDict: on }) });
  });
  async function setLang(lang) {
    if (!LombI18n.isLang(lang)) return;
    const settings = (await chrome.storage.local.get('settings')).settings || {};
    const next = Object.assign({ enabled: true }, settings, { nativeLang: lang, askLang: false });
    delete next.secondLang;
    await chrome.storage.local.set({ settings: next });
    chrome.runtime.sendMessage({ type: 'fillMeanings' }, () => void chrome.runtime.lastError);
  }

  // Delete one saved word / phrase: every saved record of that language + form (old one-click records too).
  // pieces: the verb saved with its pieces, not a phrase with the same words.
  // The removed records go back to the page so it can offer Undo.
  async function del(lang, text, pieces) {
    if (typeof text !== 'string' || !text.trim()) return;
    const want = LombSaved.savedKey(lang, text, pieces === true);
    const all = await chrome.storage.local.get(null);
    const entries = {};
    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith('s:') || !v) continue;
      if (k === want || (v.text && LombSaved.keyOf(v) === want)) entries[k] = v;
    }
    const keys = Object.keys(entries);
    if (keys.length) await chrome.storage.local.remove(keys);
    post({ __lomb: 'deleted', text, entries });
  }
  // Undo: put back only saved records (keys starting with "s:").
  async function restore(entries) {
    if (!entries || typeof entries !== 'object') return;
    const ok = {};
    for (const [k, v] of Object.entries(entries)) {
      if (typeof k === 'string' && k.startsWith('s:') && v && typeof v === 'object' && v.rec === 'saved') ok[k] = v;
    }
    if (Object.keys(ok).length) await chrome.storage.local.set(ok);
  }

  // Only a real click in the live dashboard can start a wipe. No postMessage
  // command can authorize it. Chrome's confirmation runs in the isolated world.
  document.addEventListener('click', e => {
    const button = document.getElementById('removeLang');
    if (!connected() || !e.isTrusted || !button || e.target !== button || button.hidden || button.disabled ||
        window !== window.top || document.getElementById('app')?.hidden) return;
    const lang = document.getElementById('lang')?.value;
    if (!lang || button.dataset.lang !== lang) return;
    button.disabled = true;
    serial(async () => {
      try {
        const all = await chrome.storage.local.get(null);
        const preview = LombLanguageData.plan(all, lang);
        if (!preview.views && !preview.saves) return;
        LombI18n.setLang(LombI18n.nativeOf(all.settings, navigator.language));
        const label = LombI18n.langName(lang) + ' (' + lang + ')', everywhere = all.sync && all.sync.on ? '\n\n' + LombI18n.t('sync.removeAll') : '';
        if (!confirm(LombI18n.t('d.removeAsk', { lang: label, views: preview.views, saves: preview.saves }) + everywhere)) return;
        // Re-read after confirmation so another tab's changes aren't rolled back.
        const fresh = LombLanguageData.plan(await chrome.storage.local.get(null), lang);
        const confirmed = new Set(preview.remove);
        if (fresh.saves !== preview.saves || fresh.views !== preview.views ||
            fresh.remove.length !== confirmed.size || fresh.remove.some(key => !confirmed.has(key))) {
          post({ __lomb: 'languageRemoveChanged' });
          return;
        }
        await ask({ type: 'report', op: 'forget', lang });      // flags: in the inbox too, if they were sent (core/flag_send.js)
        if (Object.keys(fresh.update).length) await chrome.storage.local.set(fresh.update);
        await chrome.storage.local.remove(fresh.remove);
        meant.clear();
        post({ __lomb: 'languageRemoved', lang });
      } catch {
        post({ __lomb: 'languageRemoveError' });
      } finally {
        button.disabled = false;
        await send();
      }
    });
  });

  // Export and "Clear viewings" (since v0.64.0), as in the popup (core/my_data.js). Only a real click on the page's own buttons.
  document.addEventListener('click', e => {
    const button = e.isTrusted && connected() && window === window.top && e.target.closest && e.target.closest('#exportData, #clearViews');
    if (!button || button.disabled) return;
    button.disabled = true;
    serial(async () => {
      try {
        const all = await chrome.storage.local.get(null), sync = all.sync;
        if (button.id === 'exportData') {
          const file = LombMyData.file(all);
          if (file) LombMyData.download(file);
          if (file && file.reports.length) ask({ type: 'report', op: 'sent', ids: file.reports });
          post({ __lomb: 'exported', counts: file && file.counts });
          return;
        }
        LombI18n.setLang(LombI18n.nativeOf(all.settings, navigator.language));
        if (!confirm(LombMyData.clearAsk(sync))) return;
        const out = sync && sync.on ? await ask({ type: 'sync', op: 'signOut' }, 60e3) : { ok: true };
        if (out && out.ok) await chrome.storage.local.remove(LombMyData.viewings(await chrome.storage.local.get(null)));
        post({ __lomb: 'viewsCleared', ok: !!(out && out.ok) });
      } finally {
        button.disabled = false;
      }
    });
  });

  // ---------- the same words on every computer ----------
  // What Settings shows: { on, email, state, last, busy, copies: [ms] }. No answer: this Lomb can't do it, and the page shows nothing.
  async function sendSync() {
    const r = await ask({ type: 'sync', op: 'copies' }, 5000);
    if (!r || !r.ok) return;
    const { on, email, state, last, busy } = (await chrome.storage.local.get('sync')).sync || {};
    post({ __lomb: 'sync', sync: { on: !!on, email: on ? email : '', state, last, busy, copies: r.r } });
  }
  // Like removing a language: only a real click on the page's own button, never a message.
  document.addEventListener('click', async e => {
    const button = e.isTrusted && window === window.top && e.target.closest && e.target.closest('#syncRow button[data-sync]'), op = button && button.dataset.sync;
    if (!op || button.disabled || !['signIn', 'now', 'signOut', 'delete', 'bringBack'].includes(op)) return;
    const { settings } = await chrome.storage.local.get('settings');
    LombI18n.setLang(LombI18n.nativeOf(settings, navigator.language));
    if (op === 'delete' && !confirm(LombI18n.t('sync.deleteAsk')) || op === 'bringBack' && !confirm(LombI18n.t('sync.backAsk'))) return;
    button.disabled = true;
    const r = await ask({ type: 'sync', op, at: Number(button.dataset.at) || 0 }, 10 * 60e3);
    button.disabled = false;
    post({ __lomb: 'syncDone', op, ok: !!(r && r.ok), kind: r ? r.kind : 'error' });
    sendSync();
  });

  // ---------- Suggested words ----------
  // One change at a time: the answers are read, changed and written back.
  let queue = Promise.resolve();
  const serial = fn => (queue = queue.then(fn).catch(err => console.warn('Lomb:', err)));
  const okWord = (lang, word) => LombMyLevel.canLearn(lang) && typeof word === 'string' && word.length > 0 && word.length <= 80;
  const okGroup = group => LombLevels.GROUPS.includes(group);
  const ask = (msg, ms = 15000) => new Promise(done => { setTimeout(() => done(null), ms); chrome.runtime.sendMessage(msg, r => done(chrome.runtime.lastError ? null : r)); });
  // The offline dictionary's answer for a word, as the word box reads it (core/saved.js). With the line it was heard in and
  // its place there (at = word index), the reading that fits the line comes first: "keinen Flug buchen" = book, not beech.
  const okLine = line => typeof line === 'string' ? line.slice(0, 600) : '';
  const lookup = async (lang, word, line, at) => {
    const r = await ask({ type: 'dict', lang, word, line: okLine(line), at: Number.isInteger(at) && at >= 0 ? at : null });
    return r && r.found && r.uses && r.uses.length ? LombSaved.fromOffline(r) : r;
  };

  // The meaning of each word in the line it was heard in, as the word box shows it (same dictionary, same language).
  // words: [{ word, line, at }] -> { __lomb: 'meanings', lang, items: [{ word, line, fields }] }
  const meant = new Map();                    // lang|word|line|at|native -> fields
  async function meanings(lang, words) {
    if (!LombMyLevel.canLearn(lang) || !Array.isArray(words)) return;
    const native = LombI18n.nativeOf((await chrome.storage.local.get('settings')).settings, navigator.language), items = [];
    const todo = words.filter(w => w && okWord(lang, w.word)).slice(0, 300);
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(todo.slice(i, i + 4).map(async ({ word, line, at }) => {
        const k = [lang, word, okLine(line), at, native].join('|');
        if (!meant.has(k)) { const res = await lookup(lang, word, line, at); if (res) meant.set(k, Object.assign(LombSaved.fieldsOf(res, native), res.uses && res.uses[0] && res.uses[0].list ? { list: res.uses[0].list } : {})); }      // list: only to show, never saved
        items.push({ word, line: okLine(line), fields: meant.get(k) || null });
      }));
    }
    post({ __lomb: 'meanings', lang, items });
  }
  // What "Show" marks in the sentences on the page (since v0.46.0): genders and verbs in pieces, from the background worker (core/marks.js).
  // lines: [{ t: text, c: goes on }] -> { __lomb: 'marks', lang, lines: [text], marks: [{ g, v, p } or null] }
  // verbs: only p, the verbs in pieces, for a word that opens: much faster, and the answer says so too.
  // No answer from the background worker: { __lomb: 'askFailed', what, lang }, never an empty answer (since v0.57.3).
  async function marks(lang, lines, verbs) {
    if (!LombMyLevel.canLearn(lang) || !Array.isArray(lines)) return;
    const todo = lines.filter(l => l && typeof l.t === 'string' && l.t.length <= 600).slice(0, 5000);
    const got = [], size = verbs ? 100 : 60;
    for (let i = 0; i < todo.length; i += size) {
      const some = todo.slice(i, i + size).map(l => ({ t: l.t, c: l.c === true })), r = await ask({ type: 'marks', lang, lines: some, verbs });
      if (!connected()) return;
      if (!r || !Array.isArray(r.lines)) break;
      got.push(...r.lines);
    }
    if (got.length) post({ __lomb: 'marks', lang, verbs, lines: todo.slice(0, got.length).map(l => l.t), marks: got });
    if (got.length < todo.length) post({ __lomb: 'askFailed', what: verbs ? 'verbs' : 'marks', lang });
  }
  // The base word of each heard word, and the verbs it can be a form of, for a word that opens (since v0.47.0; core/marks.js).
  // words: "zieht", or "essen#n" / "essen#l" (the noun, not the noun) -> { __lomb: 'bases', lang, words, bases, verbs },
  // in several answers, or 'askFailed' as above
  async function bases(lang, words) {
    if (!LombMyLevel.canLearn(lang) || !Array.isArray(words)) return;
    const todo = words.filter(w => typeof w === 'string' && w.length <= 80);
    // Four parts of the alphabet at once: most of the time goes into waiting for the dictionary's files.
    let failed = false;
    const part = Math.ceil(todo.length / 4);
    await Promise.all([0, 1, 2, 3].map(async p => {
      for (let i = p * part; i < Math.min(todo.length, (p + 1) * part) && !failed; i += 1000) {
        const some = todo.slice(i, Math.min(i + 1000, (p + 1) * part)), r = await ask({ type: 'bases', lang, words: some, verbs: true });
        if (!connected()) { failed = true; return; }
        if (r && r.bases) post({ __lomb: 'bases', lang, words: some, bases: r.bases, verbs: r.verbs || {} });
        else if (!failed) { failed = true; post({ __lomb: 'askFailed', what: 'bases', lang }); }
      }
    }));
  }
  // The filter Pattern (since v0.48.0): what each of these videos has, the kept ones at once, then the others as they are worked out.
  // tracks: [[id, number of lines, fetched_at]] -> { __lomb: 'patterns', lang, items: [{ id, hits }], done, total }
  let patternRun = 0;
  async function patterns(lang, tracks) {
    if (!LombMyLevel.canLearn(lang) || !Array.isArray(tracks)) return;
    const run = ++patternRun, todo = tracks.filter(x => Array.isArray(x) && typeof x[0] === 'string' && x[0].length <= 200), total = todo.length;
    const kept = await chrome.storage.local.get(todo.map(x => 'p:' + x[0])), items = [], missing = [];
    for (const [id, n, f] of todo) {
      const r = kept['p:' + id];
      if (r && r.v === LombMarks.PATTERNS && r.n === n && r.f === (f || null)) items.push({ id, hits: r.hits }); else missing.push(id);
    }
    let done = items.length;
    post({ __lomb: 'patterns', lang, items, done, total });
    for (let i = 0; i < missing.length && run === patternRun; i += 4) {
      const got = await Promise.all(missing.slice(i, i + 4).map(async id => { const r = await ask({ type: 'patterns', id }); return { id, hits: (r && r.rec && r.rec.hits) || [] }; }));
      done += got.length;
      post({ __lomb: 'patterns', lang, items: got, done, total });
    }
  }
  // "Clear all suggestions" (since v0.55.2): a real click and Chrome's question, as for removing a language. Only the time is kept
  // (sugCleared): saved and known words, the viewings and the answers stay as they are.
  document.addEventListener('click', e => {
    const button = document.getElementById('clearSug');
    if (!e.isTrusted || !button || e.target !== button || button.disabled || window !== window.top) return;
    const lang = document.getElementById('lang')?.value;
    if (!LombMyLevel.canLearn(lang) || button.dataset.lang !== lang) return;
    serial(async () => {
      LombI18n.setLang(LombI18n.nativeOf((await chrome.storage.local.get('settings')).settings, navigator.language));
      if (!confirm(LombI18n.t('d.sugClearAsk', { lang: LombI18n.langName(lang) }))) return;
      const map = (await chrome.storage.local.get('sugCleared')).sugCleared || {}, at = new Date().toISOString();
      await chrome.storage.local.set({ sugCleared: Object.assign({}, map, { [lang]: at }) });
      post({ __lomb: 'sugCleared', lang, at, before: map[lang] || null });
    });
  });
  // Undo: the time from before. Not if the list was cleared again since.
  const undoClear = m => serial(async () => {
    if (!LombMyLevel.canLearn(m.lang)) return;
    const map = Object.assign({}, (await chrome.storage.local.get('sugCleared')).sugCleared);
    if (!map[m.lang] || map[m.lang] !== m.at) return;
    if (typeof m.before === 'string' && Date.parse(m.before) < Date.parse(m.at)) map[m.lang] = m.before; else delete map[m.lang];
    await chrome.storage.local.set({ sugCleared: map });
  });
  // Words shown on the page for the first time (the "shown" count per step).
  const seen = (lang, words) => serial(async () => {
    if (!LombMyLevel.canLearn(lang) || !words || typeof words !== 'object') return;
    const next = LombSuggest.addSeen((await chrome.storage.local.get('suggestStats')).suggestStats, lang, words);
    if (next) await chrome.storage.local.set({ suggestStats: next });
  });
  // m: { answer: 'save' | 'known' | 'later', lang, word, level, line, s, vid, content_id, title }
  const answer = m => serial(async () => {
    const { lang, word, level } = m;
    if (!okWord(lang, word) || !okGroup(level) || !['save', 'known', 'later'].includes(m.answer)) return;
    const key = LombSuggest.wordKey(lang, word), at = new Date().toISOString();
    const st = await chrome.storage.local.get(['known', 'later', 'suggestStats', 'settings']);
    const undo = { answer: m.answer, lang, word, level, key };
    const out = {};
    if (m.answer === 'known') out.known = Object.assign({}, st.known, { [key]: LombSuggest.knownRecord(word, lang, level, at) });
    if (m.answer === 'later') out.later = Object.assign({}, st.later, { [key]: { at, level } });
    if (m.answer === 'save') {
      const native = LombI18n.nativeOf(st.settings, navigator.language);
      const res = await lookup(lang, word, m.line, m.at);
      const item = Object.assign({ text: word, words: [word], lang, phrase: false, meaning_lang: 'en' }, LombSaved.fieldsOf(res, native));
      const vid = typeof m.vid === 'string' ? m.vid.slice(0, 40) : null;
      const occ = { t: at, source: 'suggested', content_id: vid ? 'youtube:' + vid : null, vid, title: String(m.title || '').slice(0, 300), exp_id: null,
        vt: Number.isFinite(m.s) ? m.s : null, cue_idx: null, cue_text: String(m.line || '').slice(0, 600) };
      const sk = LombSaved.savedKey(lang, word);
      const cur = (await chrome.storage.local.get(sk))[sk];
      out[sk] = LombSaved.upsertSaved(cur, item, occ);
      undo.saved = { key: sk, before: cur || null };
    }
    out.suggestStats = LombSuggest.countAnswer(st.suggestStats, lang, level, m.answer === 'save' ? 'saved' : m.answer, 1);
    await chrome.storage.local.set(out);
    if (m.answer === 'save') chrome.runtime.sendMessage({ type: 'fillMeanings' }, () => void chrome.runtime.lastError);
    post({ __lomb: 'answered', answer: m.answer, word, undo });
  });
  // Undo one of the three buttons, or the removal of a Known mark.
  const takeBack = u => serial(async () => {
    if (!u || !okWord(u.lang, u.word)) return;
    const key = LombSuggest.wordKey(u.lang, u.word);
    const st = await chrome.storage.local.get(['known', 'later', 'suggestStats']);
    const out = {};
    if (u.answer === 'unknown') {                 // the Known mark comes back as it was
      if (u.rec && typeof u.rec === 'object' && u.rec.word === u.word) out.known = Object.assign({}, st.known, { [key]: u.rec });
    } else {
      if (!okGroup(u.level)) return;
      if (u.answer === 'known' && st.known && st.known[key]) { out.known = Object.assign({}, st.known); delete out.known[key]; }
      if (u.answer === 'later' && st.later && st.later[key]) { out.later = Object.assign({}, st.later); delete out.later[key]; }
      if (u.answer === 'save' && u.saved && u.saved.key === LombSaved.savedKey(u.lang, u.word)) {
        if (u.saved.before && u.saved.before.rec === 'saved') out[u.saved.key] = u.saved.before; else await chrome.storage.local.remove(u.saved.key);
      }
      out.suggestStats = LombSuggest.countAnswer(st.suggestStats, u.lang, u.level, u.answer === 'save' ? 'saved' : u.answer, -1);
    }
    if (Object.keys(out).length) await chrome.storage.local.set(out);
  });
  // All words: remove the Known mark of a word (the counts stay: they say what was answered then).
  const unknown = (lang, word) => serial(async () => {
    if (!okWord(lang, word)) return;
    const key = LombSuggest.wordKey(lang, word), known = (await chrome.storage.local.get('known')).known || {};
    if (!known[key]) return;
    const rec = known[key], next = Object.assign({}, known);
    delete next[key];
    await chrome.storage.local.set({ known: next });
    post({ __lomb: 'answered', answer: 'unknown', word: rec.word, undo: { answer: 'unknown', lang, word: rec.word, rec } });
  });

  // The exam tag of a word whose card is open on the page. The page gets no list, only this one answer.
  async function exam(m) {
    if (typeof m.word !== 'string' || m.word.length > 80) return;
    const r = await ask({ type: 'exam', lang: m.lang, word: m.word });
    post({ __lomb: 'examTag', lang: m.lang, word: m.word, exam: (r && r.exam) || null });
  }

  // The tags of the words in All words (since v0.32.0), for its Exam word column. words: the ones the page has no answer for yet.
  async function exams(m) {
    if (!Array.isArray(m.words)) return;
    const words = m.words.filter(w => typeof w === 'string' && w.length <= 80).slice(0, 20000);
    const r = await ask({ type: 'exams', lang: m.lang, words, level: typeof m.level === 'string' ? m.level : undefined });
    if (r) post({ __lomb: 'examTags', lang: m.lang, has: !!r.has, words, tags: r.tags || [], level: r.level || null });
  }

  // Today's meanings of saved words, one by one (since v0.68.0). words: LombSaved.listKey of each, the newest first -> { __lomb: 'meaningLists', lang, words, lists: [[meaning] or null], notes: [{ meaning: explanation } or null] (since v0.88.0) }
  async function meaningLists(m) {
    if (!LombMyLevel.canLearn(m.lang) || !Array.isArray(m.words)) return;
    // The first 100 by themselves (since v0.75.0): they are on the screen, and an old meaning takes longer to look up.
    for (const words of [m.words.slice(0, 100), m.words.slice(100, 20000)]) {
      const r = words.length && await ask({ type: 'meaningLines', lang: m.lang, words });
      if (r && Array.isArray(r.lists)) post({ __lomb: 'meaningLists', lang: m.lang, words, lists: r.lists, notes: r.notes });
    }
  }

  // ---------- word reports ----------
  // m: { __lomb: 'report', report } (a flag, or Undo of a removal: the report as it was) -> { __lomb: 'reported', id, word, undone, ask }
  // ask (since v0.37.0): show the question whether flags may be sent to the Lomb team; the answer comes as { __lomb: 'flagAnswer', on }
  // No answer in 5 s: if the report is kept after all, that counts; else { __lomb: 'reportFailed', id }, and the page can try again (since v0.53.2).
  async function report(m) {
    let r = await ask({ type: 'report', op: 'add', report: m.report, undone: !!m.undone }, 5000);
    const id = m.report && m.report.id;
    if (!r) { const kept = (await chrome.storage.local.get('reports')).reports || {}; if (Object.hasOwn(kept, String(id))) r = { ok: true, id, report: kept[id] }; }
    if (!r || !r.ok) post({ __lomb: 'reportFailed', id });
    else post({ __lomb: 'reported', id: r.id, word: r.report.word, undone: !!m.undone, ask: !!r.ask });
  }
  async function reportRemove(id) {
    const r = await ask({ type: 'report', op: 'remove', id });
    if (r && r.ok && r.report) post({ __lomb: 'reportRemoved', report: r.report });
  }

  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !connected()) return;
    const m = e.data;
    if (m.__lomb === 'exam') { exam(m); return; }
    if (m.__lomb === 'exams') { exams(m); return; }
    if (m.__lomb === 'meaningLists') { meaningLists(m); return; }
    if (m.__lomb === 'report') { report(m); return; }
    if (m.__lomb === 'flagAnswer' && typeof m.on === 'boolean') { ask({ type: 'flagAnswer', on: m.on }); return; }
    if (m.__lomb === 'reportNote') { ask({ type: 'report', op: 'note', id: m.id, note: m.note }); return; }
    if (m.__lomb === 'reportReason') { ask({ type: 'report', op: 'reason', id: m.id, reason: m.reason }); return; }
    if (m.__lomb === 'reportRemove') { reportRemove(m.id); return; }
    if (m.__lomb === 'request') send();
    else if (m.__lomb === 'delete') del(m.lang, m.text, m.pieces);
    else if (m.__lomb === 'restore') restore(m.entries);
    else if (m.__lomb === 'setLang') setLang(m.lang);
    else if (m.__lomb === 'phrases' && LombMyLevel.canLearn(m.lang)) chrome.runtime.sendMessage({ type: 'oldPhrases', lang: m.lang }, () => void chrome.runtime.lastError);
    else if (m.__lomb === 'choose') choose(m.lang, m.x);
    else if (m.__lomb === 'setPunctuation' && typeof m.on === 'boolean') setPunctuation(m.on);
    else if (m.__lomb === 'setHover' && typeof m.on === 'boolean') setHover(m.on);
    else if (m.__lomb === 'marks') marks(m.lang, m.lines, m.verbs === true);
    else if (m.__lomb === 'bases' && !m.bases) bases(m.lang, m.words);        // with bases it is our own answer: until v0.57.3 it was answered again, without end
    else if (m.__lomb === 'patterns') patterns(m.lang, m.tracks);
    else if (m.__lomb === 'setLevel') setLevel(m.lang, m.level);
    else if (m.__lomb === 'meanings') meanings(m.lang, m.words);
    else if (m.__lomb === 'seen') seen(m.lang, m.words);
    else if (m.__lomb === 'answer') answer(m);
    else if (m.__lomb === 'undoAnswer') takeBack(m.undo);
    else if (m.__lomb === 'undoClear') undoClear(m);
    else if (m.__lomb === 'unknown') unknown(m.lang, m.word);
  });
  // Keep the page in step with changes (a delete here, or a save in a YouTube tab).
  let t = 0;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.sync) sendSync();
    if (area === 'local' && (changes.settings || changes.flagInbox)) sendPrefs();
    if (area === 'local' && changes.settings) post({ __lomb: 'settings', settings: shared(changes.settings.newValue) });
    if (area !== 'local' || !Object.keys(changes).some(k => (k.startsWith('x:') && !changes[k].newValue) || k.startsWith('s:') || ['mt', 'known', 'later', 'sugCleared', 'reports'].includes(k))) return;
    clearTimeout(t);
    t = setTimeout(send, 150);
  });
  send();
  sendPrefs();
  ask({ type: 'sync', op: 'open' }, 5000);          // signed in: the page is about to show the words, so look for changes now
  sendSync();
})();
