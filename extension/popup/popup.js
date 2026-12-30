// Lomb's popup (the icon in Chrome). One job since v0.65.0: what do I want to see? On/off, Hunt or Chill, the four hunters, subtitles and sidebar,
// and the way to My Words, where everything that is set once lives (levels, looks, language, flags, export).
// Texts in the user's language: core/i18n.js (t), filled in by showTexts().
const { t, langName } = LombI18n;
const $ = id => document.getElementById(id);
const PAGE = 'https://daniel-d-wu.github.io/learn-with-subtitles/';
const quiet = () => void chrome.runtime.lastError;

let settings = {};
const read = s => {
  settings = Object.assign({}, LombHunters.upgrade(s));
  if (settings.enabled === undefined) settings.enabled = true;
  settings.nativeLang = LombI18n.nativeOf(settings, navigator.language);
  LombMyLevel.set(settings.myLevel);
  LombColors.paint(settings);
};
// One change at a time, always on top of what is stored now: the video page and My Words change settings too.
// change: what to store, or a function that works it out from the settings.
let queue = Promise.resolve();
function setOpts(change) {
  return queue = queue.then(async () => {
    read((await chrome.storage.local.get('settings')).settings);
    Object.assign(settings, typeof change === 'function' ? change(settings) : change);
    delete settings.secondLang;
    LombMyLevel.set(settings.myLevel);
    await chrome.storage.local.set({ settings });
    show();
  }).catch(e => console.warn('Lomb: the setting was not stored', e));
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings && changes.settings.newValue) { const was = settings.nativeLang; read(changes.settings.newValue); if (settings.nativeLang !== was) showTexts(); else show(); }
  if (changes.sync) showSync();
});

// ---------- the language of the hunters: the video's in this tab, else the one watched most ----------
let videoLang = null, watchedLang = null, known = false;      // known: both were looked up, so the switches don't jump from one language to another
const huntLang = () => videoLang || watchedLang || LombMyLevel.languages(settings.nativeLang)[0];
const askVideo = () => new Promise(done => {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs || !tabs[0]) return done(null);
    chrome.tabs.sendMessage(tabs[0].id, { type: 'status' }, r => done(chrome.runtime.lastError || !r ? null : r.audio || null));
  });
});
async function mostWatched() {
  const exps = [], tracks = {}, minutes = {};
  for (const [k, v] of Object.entries(await chrome.storage.local.get(null))) {
    if (k.startsWith('x:')) exps.push(v);
    else if (k.startsWith('t:')) (tracks[v.content_id] = tracks[v.content_id] || []).push(v);
  }
  for (const x of exps) { const of = LombHeard.langOf(x, LombHeard.trackOf(x, tracks[x.content_id])); minutes[of] = (minutes[of] || 0) + (x.minutes || 0); }
  return Object.keys(minutes).filter(LombMyLevel.canLearn).sort((a, b) => minutes[b] - minutes[a])[0] || null;
}
async function findLang() {
  try { videoLang = await askVideo(); if (!videoLang) watchedLang = await mostWatched(); } catch (e) { console.warn('Lomb: the language was not found', e); }
  known = true; show();
}

// ---------- what is shown ----------
function showTexts() {
  LombI18n.setLang(settings.nativeLang);
  document.documentElement.lang = settings.nativeLang;
  LombI18n.apply(document);
  $('askBtns').innerHTML = Object.entries(LombI18n.LANGS).map(([code, name]) => `<button data-lang="${code}"${code === settings.nativeLang ? ' class="primary"' : ''}>${name}</button>`).join('');
  $('moved').textContent = '';
  show();
  showTranslator();
  showSync();
}
function show() {
  const on = settings.enabled, mode = LombHunters.modeOf(settings), lang = huntLang(), hunters = known && LombMyLevel.canLearn(lang);
  $('power').checked = on;
  $('paused').hidden = on; $('on').hidden = !on;
  $('ask').hidden = !on || !settings.askLang;
  showAskLevel(on && !settings.askLang && !!settings.askLevel);
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode);
  $('modeLine').textContent = t(mode === 'hunt' ? 'pop.huntLine' : 'pop.chillLine');
  $('hunt').hidden = mode !== 'hunt';
  $('langName').textContent = on && known && mode === 'hunt' ? langName(lang) : '';
  $('hunters').hidden = !hunters;
  if (hunters) {
    const html = LombHunters.switchesHtml(settings, lang, LombMyLevel.myLevelFor(lang)), at = document.activeElement && document.activeElement.dataset.hunt;
    $('switches').innerHTML = html;
    if (at) $('switches').querySelector(`[data-hunt="${at}"]`).focus();        // drawn again: the switch keeps the focus
    $('change').href = LombHunters.PAGE + ':' + lang;
  }
  $('optOverlay').checked = settings.overlay !== false;
  $('optSidebar').checked = settings.sidebar !== false;
}

$('power').onchange = e => setOpts({ enabled: e.target.checked });
$('optOverlay').onchange = e => setOpts({ overlay: e.target.checked });
$('optSidebar').onchange = e => setOpts({ sidebar: e.target.checked });
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => {
  $('moved').textContent = '';
  if (b.dataset.mode !== LombHunters.modeOf(settings)) setOpts(LombHunters.modeSettings(b.dataset.mode));
  chrome.runtime.sendMessage({ type: 'newsClose', id: 'icon-menu' }, quiet);      // found: no line has to say where it is
};
$('switches').onchange = e => {
  const h = e.target.dataset.hunt, on = e.target.checked, lang = huntLang();
  if (h) setOpts(s => { const { patch, moved } = LombHunters.toggle(s, lang, h, on); $('moved').textContent = LombHunters.movedText(moved); return patch; });
};
$('dash').onclick = () => chrome.tabs.create({ url: PAGE });

// ---------- asked once after the first install; the browser's language is the highlighted button ----------
const fillMeanings = () => chrome.runtime.sendMessage({ type: 'fillMeanings' }, quiet);
$('askBtns').onclick = async e => { const b = e.target.closest('[data-lang]'); if (!b) return; await setOpts({ nativeLang: b.dataset.lang, askLang: false }); showTexts(); fillMeanings(); };
let pickedLang = null;                 // the question can be about another language, when the user learns several
const levelLangs = () => LombMyLevel.languages(settings.nativeLang, videoLang || watchedLang);
const levelLang = () => { const langs = levelLangs(); return langs.includes(pickedLang) ? pickedLang : langs[0]; };
function showAskLevel(asking) {
  $('askLevel').hidden = !asking;
  if (!asking) return;
  $('askLevelTitle').innerHTML = LombMyLevel.titleHtml(levelLangs(), levelLang(), 'learn');
  $('askLevelBtns').innerHTML = LombMyLevel.buttonsHtml();
}
$('askLevelTitle').onchange = e => { pickedLang = e.target.value; show(); };
$('askLevelBtns').onclick = e => { const b = e.target.closest('[data-level]'), lang = levelLang(); if (b) setOpts(s => ({ myLevel: LombMyLevel.withChoice(s.myLevel, lang, b.dataset.level), askLevel: false })); };
$('askLevelSkip').onclick = () => setOpts({ askLevel: false });

// ---------- Chrome's on-device translator, for meanings our dictionaries in the user's language do not have (core/meanings.js) ----------
// The language pack needs a click here. Shown only while the user can do something about it (since v0.65.0): a download, a restart, a problem.
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const mtBox = $('mt'), mtText = $('mtText'), mtGet = $('mtGet');
const mtPair = lang => ({ sourceLanguage: 'en', targetLanguage: lang });
let mtBusy = false;
async function showTranslator() {
  const lang = settings.nativeLang, name = LombI18n.LANGS[lang];
  if (mtBusy) return;
  mtBox.hidden = true;
  if (lang === 'en') return;
  let state = 'unavailable';
  if ('Translator' in self) try { state = await within(Translator.availability(mtPair(lang)), 5000); } catch (e) { state = 'silent'; }
  const { mt = {}, mtProblem } = await chrome.storage.local.get(['mt', 'mtProblem']);
  if (lang !== settings.nativeLang || mtBusy) return;
  const none = state === 'unavailable', offer = state === 'downloadable' || state === 'downloading';
  if (!!mt.none !== none) await chrome.storage.local.set({ mt: Object.assign({}, mt, { none }) });      // the word box then does not point here
  if (state === 'available') mtReady(lang);
  mtText.textContent = state === 'silent' ? t('pop.mtSilent') : offer ? t('pop.mtWhy') : mtProblem ? t('pop.mtError', { error: mtProblem }) : '';
  mtGet.textContent = t('pop.mtGet', { lang: name });
  mtGet.hidden = !offer; mtBox.hidden = none || !mtText.textContent;
}
async function mtReady(lang) {
  const mt = (await chrome.storage.local.get('mt')).mt || {};
  if (mt[lang]) return;
  await chrome.storage.local.set({ mt: Object.assign({}, mt, { [lang]: true, none: false }) });
  fillMeanings();
}
mtGet.onclick = async () => {
  const lang = settings.nativeLang, busy = n => { mtText.textContent = t('pop.mtBusy', { n }); };
  mtBusy = true; mtGet.hidden = true; busy(0);
  try {
    const tr = await Translator.create(Object.assign(mtPair(lang), { monitor: m => m.addEventListener('downloadprogress', e => busy(Math.round(e.loaded * 100))) }));
    tr.destroy();
    await mtReady(lang);
    mtBusy = false; showTranslator();
  } catch (e) {
    console.warn('Lomb: translator download failed', e);
    mtBusy = false; mtText.textContent = t('pop.mtFail') + (e && e.message ? ` (${e.message})` : ''); mtGet.hidden = false;
  }
};

// The same words on every computer: only when Google wants a new sign-in, which is done in Settings on My Words.
async function showSync() {
  const s = (await chrome.storage.local.get('sync')).sync || {};
  $('syncAgain').hidden = !(s.on && (s.state === 'signin' || s.state === 'scope'));
}
$('syncLink').onclick = () => chrome.tabs.create({ url: PAGE + '#settings' });

chrome.storage.local.get('settings').then(r => { read(r.settings); showTexts(); findLang(); });
