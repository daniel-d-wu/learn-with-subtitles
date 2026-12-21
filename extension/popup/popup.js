// Lomb Input popup: on/off switch, settings, totals by language, JSONL export.
// Texts in the user's language: core/i18n.js (t, tn), filled in by showTexts().
const { t, tn, num, langName, date: showDate } = LombI18n;

const localDate = (d = new Date()) => d.toLocaleDateString('en-CA');
const fmtMin = m => num(m, m < 10 ? 1 : 0);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- on / off ----------
const power = document.getElementById('power');
let settings = {};
async function loadSettings() {
  settings = (await chrome.storage.local.get('settings')).settings || {};
  if (settings.enabled === undefined) settings.enabled = true;
  settings.nativeLang = LombI18n.nativeOf(settings, navigator.language);
  showTexts();
}
// Everything that depends on the language; also called when it is changed (here or on the dashboard).
function showTexts() {
  LombI18n.setLang(settings.nativeLang);
  document.documentElement.lang = settings.nativeLang;
  LombI18n.apply(document);
  document.getElementById('note').textContent = '';
  showPower();
  showOpts();
  showAsk();
  showSameLang();
  showTranslator();
  render();
}
// ---------- your language ----------
const optLang = document.getElementById('optLang');
optLang.innerHTML = Object.entries(LombI18n.LANGS).map(([code, name]) => `<option value="${code}">${name}</option>`).join('');
const pickLang = async lang => { await setOpts({ nativeLang: lang, askLang: false }); showTexts(); fillMeanings(); };
const fillMeanings = () => chrome.runtime.sendMessage({ type: 'fillMeanings' }, () => void chrome.runtime.lastError);
optLang.onchange = () => pickLang(optLang.value);
// Asked once after the first install; the browser's language is the highlighted button.
function showAsk() {
  const box = document.getElementById('ask');
  box.hidden = !settings.askLang;
  document.getElementById('askBtns').innerHTML = Object.entries(LombI18n.LANGS)
    .map(([code, name]) => `<button data-lang="${code}"${code === settings.nativeLang ? ' class="primary"' : ''}>${name}</button>`).join('');
}
document.getElementById('askBtns').onclick = e => { const b = e.target.closest('[data-lang]'); if (b) pickLang(b.dataset.lang); };
// ---------- your level (core/my_level.js) ----------
// Per language being learned: the one picked here, or the one of the video in this tab, or the one watched most.
let pickedLang = null, watchedLang = null;
const $ = id => document.getElementById(id);
function levelLang() {
  const langs = LombMyLevel.languages(settings.nativeLang, videoLang || watchedLang);
  return { langs, lang: langs.includes(pickedLang) ? pickedLang : langs[0] };
}
function showLevel() {
  LombMyLevel.set(settings.myLevel);
  const { langs, lang } = levelLang(), asking = !settings.askLang && !!settings.askLevel, title = LombMyLevel.titleHtml(langs, lang, 'learn');
  $('askLevel').hidden = !asking;
  $('levelRow').hidden = asking || !!settings.askLang;
  $('askLevelTitle').innerHTML = asking ? title : '';
  $('askLevelBtns').innerHTML = LombMyLevel.buttonsHtml();
  $('levelTitle').innerHTML = title;
  $('optLevel').innerHTML = LombMyLevel.optionsHtml(lang);
  $('levelInfo').textContent = LombMyLevel.infoText(lang);
  $('levelInfo').hidden = !$('levelInfo').textContent;
}
const pickLevel = choice => setOpts({ myLevel: LombMyLevel.withChoice(settings.myLevel, levelLang().lang, choice), askLevel: false });
$('optLevel').onchange = e => pickLevel(e.target.value);
$('askLevelBtns').onclick = e => { const b = e.target.closest('[data-level]'); if (b) pickLevel(b.dataset.level); };
$('askLevelSkip').onclick = () => setOpt('askLevel', false);
document.addEventListener('change', e => { if (e.target.matches('select.learn')) { pickedLang = e.target.value; showLevel(); } });
// ---------- colors of nouns (core/colors.js) ----------
let videoLang = null;                  // the previews use the language of the video in this tab: der · die · das, or el · la
const showColors = () => { document.getElementById('colors').innerHTML = LombColors.optionsHtml(settings, videoLang); };
document.getElementById('colors').onchange = e => setOpt('colorTheme', e.target.value);

// The video in this tab is in the user's language: say why there is no second line.
function showSameLang() {
  const p = document.getElementById('sameLang');
  p.hidden = true;
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs || !tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, { type: 'status' }, r => {
      if (chrome.runtime.lastError || !r) return;
      if (r.audio && r.audio !== videoLang) { videoLang = r.audio; showColors(); showLevel(); showLinePack(); }
      if (r.audio !== settings.nativeLang) return;
      p.textContent = t('pop.sameLang', { lang: langName(r.audio) });
      p.hidden = false;
    });
  });
}
// Chrome's on-device translator, for meanings our dictionaries in the user's language do not have (core/meanings.js).
// The language pack needs a click here. The box always says where things stand, because without it about one word in ten stays in English.
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const mtBox = document.getElementById('mt'), mtText = document.getElementById('mtText'), mtGet = document.getElementById('mtGet');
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
  mtText.textContent = state === 'silent' ? t('pop.mtSilent') : none ? t('pop.mtNone') : offer ? t('pop.mtWhy') : mtProblem ? t('pop.mtError', { error: mtProblem }) : t('pop.mtReady', { lang: name });
  mtGet.textContent = t('pop.mtGet', { lang: name });
  mtBox.classList.toggle('quiet', !offer && state !== 'silent' && !mtProblem);
  mtGet.hidden = !offer; mtBox.hidden = false;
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
chrome.storage.onChanged.addListener((changes, area) => {
  const now = area === 'local' && changes.settings && changes.settings.newValue;
  if (!now) return;
  const lang = now.nativeLang && now.nativeLang !== settings.nativeLang, colors = LombColors.themeOf(now) !== LombColors.themeOf(settings);
  const level = JSON.stringify([now.myLevel, now.askLevel]) !== JSON.stringify([settings.myLevel, settings.askLevel]);
  if (lang || colors || level) settings = now;
  if (lang) showTexts(); else { if (colors) showColors(); if (level) showLevel(); }
});

const optVideo = document.getElementById('optVideo');
const optSidebar = document.getElementById('optSidebar');
const optSecond = document.getElementById('optSecond');
const optLineLomb = document.getElementById('optLineLomb');
const optHover = document.getElementById('optHover');
const optSentences = document.getElementById('optSentences');
// Subtitles on the video: Lomb's overlay, YouTube's own captions, or nothing (sidebar only).
const videoMode = () => (settings.overlay !== false ? 'lomb' : settings.ytCaptions ? 'youtube' : 'none');
function showOpts() {
  optLang.value = settings.nativeLang;
  showColors();
  showLevel();
  document.getElementById('secondLabel').textContent = t('pop.second', { lang: LombI18n.LANGS[settings.nativeLang] });
  optVideo.value = videoMode();
  optSidebar.checked = settings.sidebar !== false;
  optSecond.checked = settings.second !== false;
  optSecond.disabled = videoMode() !== 'lomb';   // the second line is part of Lomb's overlay
  optLineLomb.checked = settings.lineBy !== 'youtube';     // Lomb's line unless the user chose YouTube's (default since 0.26.2)
  optLineLomb.disabled = optSecond.disabled || !optSecond.checked;
  showLinePack();
  optHover.checked = settings.hoverDict !== false;
  optSentences.checked = settings.sentences !== false;
  document.body.classList.toggle('logonly', videoMode() !== 'lomb' && !optSidebar.checked);
}
async function setOpts(patch) {
  const cur = (await chrome.storage.local.get('settings')).settings || {};
  settings = Object.assign(cur, patch);
  if (settings.enabled === undefined) settings.enabled = true;
  settings.nativeLang = LombI18n.nativeOf(settings, navigator.language);
  delete settings.secondLang;
  await chrome.storage.local.set({ settings });
  showOpts();
}
const setOpt = (key, val) => setOpts({ [key]: val });
optVideo.onchange = () => setOpts({ overlay: optVideo.value === 'lomb', ytCaptions: optVideo.value === 'youtube' });
optSidebar.onchange = () => setOpt('sidebar', optSidebar.checked);
optSecond.onchange = () => setOpt('second', optSecond.checked);
optLineLomb.onchange = () => setOpt('lineBy', optLineLomb.checked ? 'lomb' : 'youtube');
// Lomb's own line needs Chrome's translator from the video's language to the user's: offered here, because the download
// needs a click. Without the video's language known (no video in this tab): German and Spanish.
const lineBox = document.getElementById('lineMt'), lineText = document.getElementById('lineMtText'), lineGet = document.getElementById('lineMtGet');
let lineBusy = false;
async function showLinePack() {
  if (lineBusy) return;
  lineBox.hidden = true;
  const to = settings.nativeLang;
  if (settings.lineBy === 'youtube' || settings.second === false) return;
  for (const from of (videoLang ? [videoLang] : ['de', 'es']).filter(l => l !== to)) {
    let state = 'unavailable';
    if ('Translator' in self) try { state = await within(Translator.availability({ sourceLanguage: from, targetLanguage: to }), 5000); } catch (e) { state = 'silent'; }
    if (state === 'available' || lineBusy) continue;
    const names = { from: langName(from), to: langName(to) }, offer = state === 'downloadable' || state === 'downloading';
    lineText.textContent = offer ? t('pop.lineWhy', names) : t('pop.lineNone', names);
    lineGet.textContent = t('pop.lineGet', names); lineGet.dataset.from = from; lineGet.hidden = !offer;
    lineBox.hidden = false;
    return;
  }
}
lineGet.onclick = async () => {
  const from = lineGet.dataset.from, to = settings.nativeLang, busy = n => { lineText.textContent = t('pop.mtBusy', { n }); };
  lineBusy = true; lineGet.hidden = true; busy(0);
  try {
    const tr = await Translator.create({ sourceLanguage: from, targetLanguage: to, monitor: m => m.addEventListener('downloadprogress', e => busy(Math.round(e.loaded * 100))) });
    tr.destroy();
    await chrome.storage.local.set({ lineReady: Date.now() });     // open videos try Lomb's line again (youtube.js)
    lineBusy = false; showLinePack();
  } catch (e) {
    console.warn('Lomb: translator download failed', e);
    lineBusy = false; lineText.textContent = t('pop.mtFail') + (e && e.message ? ` (${e.message})` : ''); lineGet.hidden = false;
  }
};
optHover.onchange = () => setOpt('hoverDict', optHover.checked);
optSentences.onchange = () => setOpt('sentences', optSentences.checked);

function showPower() {
  power.classList.toggle('on', settings.enabled);
  power.setAttribute('aria-checked', String(settings.enabled));
  document.getElementById('powerLabel').textContent = t(settings.enabled ? 'pop.on' : 'pop.off');
  document.body.classList.toggle('off', !settings.enabled);
}
async function togglePower() {
  settings = Object.assign((await chrome.storage.local.get('settings')).settings || {}, { enabled: !settings.enabled });
  await chrome.storage.local.set({ settings });
  showPower();
}
power.onclick = togglePower;
power.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); togglePower(); } };

// ---------- data ----------
async function load() {
  const all = await chrome.storage.local.get(null);
  const exps = [], tracks = {}, lookups = [], saved = [];
  for (const [k, v] of Object.entries(all)) {
    if (k.startsWith('x:')) exps.push(v);
    else if (k.startsWith('l:')) lookups.push(v);
    else if (k.startsWith('s:')) saved.push(v);
    else if (k.startsWith('t:')) (tracks[v.content_id] = tracks[v.content_id] || []).push(v);
  }
  return { exps, tracks, lookups, saved };
}

async function render() {
  const { exps, tracks } = await load();
  const today = localDate();
  const byDay = {}, byLangToday = {}, minutes = {};
  for (const x of exps) {
    const of = LombHeard.langOf(x, LombHeard.trackOf(x, tracks[x.content_id]));
    minutes[of] = (minutes[of] || 0) + (x.minutes || 0);
    const d = (byDay[x.watched_on] = byDay[x.watched_on] || { min: 0, lines: 0, vids: new Set() });
    d.min += x.minutes || 0; d.vids.add(x.vid);
    if (x.watched_on === today) {
      const l = (byLangToday[of] = byLangToday[of] || { min: 0, lines: 0 });
      l.min += x.minutes || 0;
    }
  }
  // Lines heard, counted like on the dashboard: once a day, with the sound on (core/heard.js).
  for (const g of LombHeard.perDay(exps, tracks)) {
    const n = g.lines.filter(l => l.heard).length;
    byDay[g.day].lines += n;
    if (g.day === today) byLangToday[g.lang].lines += n;
  }
  const most = Object.keys(minutes).filter(LombMyLevel.canLearn).sort((a, b) => minutes[b] - minutes[a])[0] || null;
  if (most !== watchedLang) { watchedLang = most; showLevel(); }
  const now = byDay[today] || { min: 0, lines: 0, vids: new Set() };
  document.getElementById('min').textContent = fmtMin(now.min);
  document.getElementById('lines').textContent = num(now.lines);
  document.getElementById('vids').textContent = num(now.vids.size);
  const cell = text => `<td class="n">${esc(text)}</td>`;

  const langs = Object.entries(byLangToday).sort((a, b) => b[1].min - a[1].min);
  document.getElementById('langs').innerHTML = langs.length
    ? langs.map(([k, v]) => `<tr><td>${esc(langName(k))}</td>${cell(t('pop.min', { n: fmtMin(v.min) }))}${cell(tn('pop.lines', v.lines))}</tr>`).join('')
    : `<tr><td class="muted">${esc(t('pop.nothingToday'))}</td></tr>`;

  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = localDate(d), v = byDay[k];
    days.push(`<tr><td>${esc(showDate(k))}</td>${cell(t('pop.min', { n: fmtMin(v ? v.min : 0) }))}${cell(tn('pop.lines', v ? v.lines : 0))}</tr>`);
  }
  document.getElementById('days').innerHTML = days.join('');

  const recent = exps.sort((a, b) => String(b.t_end).localeCompare(String(a.t_end))).slice(0, 6);
  document.getElementById('recent').innerHTML = recent.length
    ? recent.map(x => `<tr><td><div class="vt">${esc(x.title || x.vid)}<span class="tag">${esc(langName(x.audio_lang))}</span></div></td>` +
        `<td class="n">${esc(t('pop.min', { n: fmtMin(x.minutes) }))}${x.text_source === 'live_track' ? '' : `<br><span class="muted">${esc(t('pop.noSubs'))}</span>`}</td></tr>`).join('')
    : `<tr><td class="muted">${esc(t('pop.start'))}</td></tr>`;
}

document.getElementById('dash').onclick = () => chrome.tabs.create({ url: 'https://daniel-d-wu.github.io/learn-with-subtitles/' });

document.getElementById('export').onclick = async () => {
  const { exps, tracks, lookups, saved } = await load();
  if (!exps.length && !saved.length) { document.getElementById('note').textContent = t('pop.nothingExport'); return; }
  const ids = new Set(exps.map(x => x.content_id));
  const trackRecs = Object.entries(tracks).filter(([id]) => ids.has(id)).flatMap(([, v]) => v);
  const lines = [...exps, ...trackRecs, ...lookups, ...saved].map(r => JSON.stringify(r)).join('\n') + '\n';
  const dates = [...exps.map(x => x.watched_on), ...saved.map(x => x.saved_on)].sort();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines], { type: 'application/x-ndjson' }));
  a.download = `lomb_input_${dates[0]}_${dates[dates.length - 1]}.jsonl`;
  a.click();
  document.getElementById('note').textContent = t('pop.exported', { views: num(exps.length), tracks: num(trackRecs.length), lookups: num(lookups.length), saved: num(saved.length) });
};

document.getElementById('clear').onclick = async () => {
  if (!confirm(t('pop.clearAsk'))) return;
  const all = await chrome.storage.local.get(null);
  await chrome.storage.local.remove(Object.keys(all).filter(k => k.startsWith('x:') || k.startsWith('l:')));
  render();
};

loadSettings();
