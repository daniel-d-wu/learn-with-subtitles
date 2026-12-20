// Runs only on the dashboard page (GitHub Pages; its source is dashboard/ at the repo root). Hands the page the records kept in
// chrome.storage so it can show them, and lets the page delete (and undo deleting) a saved word or phrase.
// Nothing is sent anywhere else: the page runs in this browser and has no server.
// It also passes on the user's language (settings.nativeLang), the color theme (settings.colorTheme) and the user's level per language
// (settings.myLevel), and stores them when they are changed on the page. core/i18n.js, saved.js, colors.js and my_level.js are loaded first.
(() => {
  const KEEP = ['x:', 't:', 'l:', 's:'];
  const post = msg => window.postMessage(msg, location.origin);
  let asked = false;
  async function send() {
    const all = await chrome.storage.local.get(null), native = LombI18n.nativeOf(all.settings, navigator.language);
    // Nouns saved before v0.13 have no gender yet, and compounds saved before v0.15 no parts,
    // and words may have no meaning in the user's language yet: let the background add them (once per page; changes are sent on).
    if (!asked && Object.entries(all).some(([k, v]) => k.startsWith('s:') && (LombSaved.needsFill(v) || LombSaved.needsMeaning(v, native)))) {
      asked = true;
      chrome.runtime.sendMessage({ type: 'fillGenders' }, () => void chrome.runtime.lastError);
    }
    const records = Object.entries(all).filter(([k]) => KEEP.some(p => k.startsWith(p))).map(([, v]) => v);
    post({ __lomb: 'data', records, canEdit: true, settings: shared(all.settings), translator: translatorOf(all.mt, native) });
  }
  // Chrome's translator for the user's language: "missing" = not downloaded yet (the popup does that).
  const translatorOf = (mt, native) => mt && (mt.none || mt[native]) ? 'ready' : 'missing';
  // The settings the page shows.
  const shared = settings => ({ nativeLang: LombI18n.nativeOf(settings, navigator.language), colorTheme: LombColors.themeOf(settings), myLevel: LombMyLevel.clean(settings && settings.myLevel) });
  async function setLevel(lang, level) {
    if (!LombMyLevel.canLearn(lang) || !(level === null || LombMyLevel.isChoice(level))) return;
    const settings = (await chrome.storage.local.get('settings')).settings || {};
    await chrome.storage.local.set({ settings: Object.assign({ enabled: true }, settings, { myLevel: LombMyLevel.withChoice(settings.myLevel, lang, level), askLevel: false }) });
  }
  async function setColors(theme) {
    if (!LombColors.isTheme(theme)) return;
    const settings = (await chrome.storage.local.get('settings')).settings || {};
    await chrome.storage.local.set({ settings: Object.assign({ enabled: true }, settings, { colorTheme: theme }) });
  }
  async function setLang(lang) {
    if (!LombI18n.isLang(lang)) return;
    const settings = (await chrome.storage.local.get('settings')).settings || {};
    const next = Object.assign({ enabled: true }, settings, { nativeLang: lang, askLang: false });
    delete next.secondLang;
    await chrome.storage.local.set({ settings: next });
    chrome.runtime.sendMessage({ type: 'fillMeanings' }, () => void chrome.runtime.lastError);
  }

  // Delete one saved word / phrase: every saved record of that language + form (old one-click records too).
  // The removed records go back to the page so it can offer Undo.
  async function del(lang, text) {
    if (typeof text !== 'string' || !text.trim()) return;
    const want = LombSaved.savedKey(lang, text);
    const all = await chrome.storage.local.get(null);
    const entries = {};
    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith('s:') || !v) continue;
      if (k === want || (v.text && LombSaved.savedKey(v.lang, v.text) === want)) entries[k] = v;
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

  window.addEventListener('message', e => {
    if (e.source !== window || !e.data) return;
    const m = e.data;
    if (m.__lomb === 'request') send();
    else if (m.__lomb === 'delete') del(m.lang, m.text);
    else if (m.__lomb === 'restore') restore(m.entries);
    else if (m.__lomb === 'setLang') setLang(m.lang);
    else if (m.__lomb === 'setColors') setColors(m.theme);
    else if (m.__lomb === 'setLevel') setLevel(m.lang, m.level);
  });
  // Keep the page in step with changes (a delete here, or a save in a YouTube tab).
  let t = 0;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) post({ __lomb: 'settings', settings: shared(changes.settings.newValue) });
    if (area !== 'local' || !Object.keys(changes).some(k => k.startsWith('s:') || k === 'mt')) return;
    clearTimeout(t);
    t = setTimeout(send, 150);
  });
  send();
})();
