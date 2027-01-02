// Lomb Input: content script (YouTube).
//
// - Works out each video's SPOKEN language (from YouTube's speech-recognition
//   track, which follows the audio) and tags everything with it. Any language.
// - Receives that language's subtitle file (captured by page_hook.js) and turns
//   it into cues. Translated tracks are never stored.
// - Draws its own subtitles over the video (the spoken language only) and a
//   transcript panel next to the video.
// - Logs exposure: which ranges of the video actually played (paused time,
//   seeks and ads excluded). Audio-only counts.
// - A global on/off switch (popup) stops everything: no overlay, no logging.
//
// Storage (chrome.storage.local), one key per record so tabs never overwrite each other:
//   x:<YYYY-MM-DD>:<exp_id>        exposure record (one viewing of one video)
//   t:youtube:<vid>:<lang>:<kind>  track record (full cue list, stored once per video)
//   settings                       on/off and display toggles, nativeLang (the user's language)
//
// Texts: LombI18n.t(key) in the user's language, see core/i18n.js.

(() => {
  // Lomb was updated or reloaded and is put into this open tab again (background.js): the old copy must leave first, see retire().
  document.dispatchEvent(new CustomEvent('lomb-new-copy'));
  if (window.__lombContent) return;
  window.__lombContent = true;

  const EXT_VER = chrome.runtime.getManifest().version;
  const SCHEMA = 3, EXPOSURE_SCHEMA = 4;       // viewings: 4 since v0.21.0 (plays)
  const TAG = '__lomb';
  const SAVE_EVERY_MS = 5000;
  const TICK_MS = 150;
  const MAX_ENABLE_TRIES = 12;

  // ---------- small helpers ----------
  const localDate = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD
  const r3 = x => Math.round(x * 1000) / 1000;
  const base = c => String(c || '').split('-')[0].toLowerCase();
  const { t: tr, tn, num, langName, pos: posName } = LombI18n;
  const DASHBOARD = 'https://daniel-d-wu.github.io/learn-with-subtitles/';
  // The English name of a language, for Wiktionary ("German" section, "Category:German idioms"). Labels use langName.
  const langEnglish = code => {
    try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code; } catch (e) { return code; }
  };
  const fmtTime = s => {
    s = Math.max(0, Math.floor(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const mm = h ? String(m).padStart(2, '0') : String(m);
    return (h ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
  };
  const sendPage = msg => window.postMessage(Object.assign({ __lombReq: true }, msg), '*');
  const currentVid = () => {
    if (location.pathname !== '/watch') return null;
    return new URLSearchParams(location.search).get('v');
  };
  const getPlayer = () => document.getElementById('movie_player');
  const getVideo = () => {
    const p = getPlayer();
    return (p && p.querySelector('video')) || document.querySelector('video.html5-main-video');
  };

  // ---------- settings ----------
  const settings = {
    enabled: true, overlay: true, sidebar: true, autopause: false,   // an old `second` (the translated line, until v0.40.0) is ignored
    nativeLang: LombI18n.fromBrowser(navigator.language),   // the user's language: interface and meanings
    hoverDict: true,      // hover a word in the overlay: pause + definition
    panelFloat: null,     // null = docked in YouTube's right column; {x, y, w, h} = floating
    // mode: 'hunt' | 'chill'; hunts and looks: what Hunt marks, and how, per language (core/hunters.js, since v0.58.0)
  };
  // Chill (since v0.28.0): no subtitles and no sidebar, whatever their switches say (they are kept for when Chill is left).
  // Lomb still reads the captions (switched on in the player and hidden, as with the sidebar alone), so heard counts go on.
  const mode = () => LombHunters.modeOf(settings);
  const chill = () => mode() === 'chill';
  const ovOn = () => !!settings.overlay && !chill();
  const sbOn = () => !!settings.sidebar && !chill();
  // Auto-pause is never saved: it starts off on every page and is only on after the
  // user turns it on in this tab (Q or the ⏸ button). Otherwise playback is never
  // interrupted without the user doing something.
  const saveSettings = () => {
    const { autopause, ...rest } = settings;
    return chrome.storage.local.set({ settings: rest });
  };
  chrome.storage.local.get('settings').then(r => {
    const stored = LombHunters.upgrade(r.settings);
    Object.assign(settings, stored, { autopause: false, nativeLang: LombI18n.nativeOf(r.settings ? stored : { nativeLang: 'en' }, navigator.language) });
    delete settings.secondLang;                  // before v0.17: the language of the second line only
    LombI18n.setLang(settings.nativeLang);
    LombMyLevel.set(settings.myLevel);
    if ('autopause' in stored) saveSettings();   // drop a value saved by older versions
    applySettings();
  });

  // Is Chrome's translator downloaded for the user's language (storage key mt, set by the popup)? mt.none: this browser has none.
  let mt = {};
  const translatorReady = () => !!(mt.none || mt[settings.nativeLang]);
  chrome.storage.local.get('mt').then(r => { mt = r.mt || {}; });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.mt) return;
    mt = changes.mt.newValue || {};
    dictCache.clear(); phraseCache.clear();      // words looked up so far have no translation
    if (S.sel && S.selRes) refreshSel();
  });

  // React live to the popup's on/off switch (and other setting changes).
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    const wasOn = settings.enabled, wasLang = settings.nativeLang;
    const huntNow = () => JSON.stringify([mode(), settings.myLevel || {}, settings.hunts || {}, settings.looks || {}, settings.huntLevels || {}, settings.colors || {}]), wasHunt = huntNow();
    Object.assign(settings, { looks: undefined, huntLevels: undefined, colors: undefined, punctuation: undefined }, LombHunters.upgrade(changes.settings.newValue), { autopause: settings.autopause });
    LombMyLevel.set(settings.myLevel);
    if (huntNow() !== wasHunt) huntChanged();
    if (settings.nativeLang !== wasLang) changeLang();
    if (settings.nativeLang !== wasLang) { dictCache.clear(); renderPanelHeader(); }
    if (wasOn && !settings.enabled) startVideo(null);       // save, then switch everything off
    if (!wasOn && settings.enabled) S.vid = undefined;      // next tick starts fresh
    if (wantsTrack() && !S.track) S.enableTries = 0;        // UI turned back on: load the track
    applySettings();
  });

  // The user picked another language: redraw every text.
  function changeLang() {
    LombI18n.setLang(settings.nativeLang);
    ovText = null;
    dictCache.clear(); phraseCache.clear();      // meanings are looked up in the user's language
    closeHover(); closeSideTip();
    if (pick.items.length) renderPick();
    renderPanelList(); renderSaved();
    if (spick.items.length) renderSpick(); else if (S.sel) { renderSelBox(S.selRes); if (S.selRes) refreshSel(); }
  }
  // The word box again, with the meaning in the new language.
  async function refreshSel() {
    const seq = S.selSeq, res = S.sel.title ? await lookupExpr(S.sel.title) : await lookup(S.sel.text, S.audio, S.cues[S.sel.cueIdx] ? S.cues[S.sel.cueIdx].t : '', S.sel.ctx);
    if (seq !== S.selSeq || !S.sel) return;
    S.selRes = res; renderSelBox(res);
    selWhenTranslated(res, seq);
  }
  // The open word box, when a late translation comes in.
  const selWhenTranslated = (res, seq) => whenTranslated(res, () => S.sel.title ? lookupExpr(S.sel.title) : lookup(S.sel.text, S.audio, S.sel.suggested || !S.cues[S.sel.cueIdx] ? '' : S.cues[S.sel.cueIdx].t, S.sel.suggested ? {} : S.sel.ctx), r => {
    if (seq !== S.selSeq || !S.sel) return false;
    if (panelSel && panelSel.querySelector('.lomb-def-more:not([hidden])')) { S.selRes = r; return true; }      // "More" is open: do not close it
    S.selRes = r; renderSelBox(r); return true;
  });
  // The popup asks what is spoken in this tab's video (whose level and colors to show).
  if (chrome.runtime.onMessage) chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg && msg.type === 'status') reply({ audio: currentVid() ? S.audio : null });
  });

  // ---------- state ----------
  const S = {
    vid: null,
    exp: null,            // current exposure record
    cur: null,            // open watched range [start, end] (element of exp.ranges)
    lastVt: null, lastWall: null,
    rec: null, sound: true,   // writes exp.plays (core/heard.js); is the sound on?
    audio: null,          // spoken language (base code, e.g. 'de'); null = unknown
    langStatus: '',       // '', 'ok', 'unknown_lang', 'no_tracks'
    chosen: null,         // { lang, kind } the player was asked to load
    pending: {},          // subtitle files that arrived before the language was known
    track: null,          // { lang, kind, name }
    raw: [],              // [{s, e, t}] the track's lines as YouTube splits them (stored as is)
    cues: [],             // [{s, e, t}] lines shown: raw, or joined into sentences (see rebuildCues)
    joined: false,        // cues are sentences (not raw lines)
    seen: new Set(),      // indices of cues overlapped by a watched range
    curIdx: -1,
    apArm: -1, apDone: -1,
    enableTries: 0, nextEnable: 0,
    lastSave: 0,
    fetchId: 0,
    active: false,        // overlay + panel shown
    tab: 'transcript',    // sidebar tab: 'transcript' | 'saved'
    sel: null,            // sidebar selection: { text, words, cueIdx, title }
    selEl: null, selRes: null, selSeq: 0, selPaused: false,
    expr: null,           // per cue: expressions found [{ from, to, title }]
  };

  // ---------- parsing subtitle files ----------
  function parseJson3(obj, isAsr) {
    const cues = [];
    for (const ev of obj.events || []) {
      if (!ev.segs) continue;
      const t = ev.segs.map(x => x.utf8 || '').join('').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      const s = (ev.tStartMs || 0) / 1000;
      cues.push({ s, e: s + (ev.dDurationMs || 0) / 1000, t });
    }
    return finish(cues, isAsr);
  }

  function parseXml(text, isAsr) {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    const cues = [];
    for (const p of doc.querySelectorAll('p')) {              // srv3: <p t="ms" d="ms">
      const t = (p.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      const s = Number(p.getAttribute('t') || 0) / 1000;
      cues.push({ s, e: s + Number(p.getAttribute('d') || 0) / 1000, t });
    }
    if (!cues.length) {
      for (const n of doc.querySelectorAll('text')) {         // format 1: <text start dur>
        const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
        if (!t) continue;
        const s = Number(n.getAttribute('start') || 0);
        cues.push({ s, e: s + Number(n.getAttribute('dur') || 0), t });
      }
    }
    return finish(cues, isAsr);
  }

  function parseVtt(text, isAsr) {
    const toS = x => {
      const p = x.trim().split(':').map(Number);
      return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
    };
    const cues = [];
    for (const block of text.replace(/\r/g, '').split(/\n\n+/)) {
      const lines = block.split('\n');
      const i = lines.findIndex(l => l.includes('-->'));
      if (i < 0) continue;
      const [a, b] = lines[i].split('-->');
      const t = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (t) cues.push({ s: toS(a), e: toS(b.trim().split(/\s/)[0]), t });
    }
    return finish(cues, isAsr);
  }

  function finish(cues, isAsr) {
    cues.sort((a, b) => a.s - b.s);
    const out = [];
    for (const c of cues) {
      const prev = out[out.length - 1];
      if (prev && prev.t === c.t && Math.abs(prev.s - c.s) < 0.05) continue;
      out.push(c);
    }
    // Speech-recognition lines stay on screen while the next scrolls in;
    // end each one when the next starts so only one line shows at a time.
    if (isAsr) for (let i = 0; i < out.length - 1; i++) {
      if (out[i + 1].s > out[i].s) out[i].e = Math.min(out[i].e, out[i + 1].s);
    }
    for (const c of out) if (c.e <= c.s) c.e = c.s + 2;
    return out;
  }

  function parseAny(body, isAsr) {
    const b = (body || '').trimStart();
    try {
      if (b.startsWith('{')) return parseJson3(JSON.parse(b), isAsr);
      if (/^(<\?xml[^>]*>\s*)?<(timedtext|transcript)\b/.test(b)) return parseXml(b, isAsr);   // not an HTML error page
      if (b.startsWith('WEBVTT')) return parseVtt(b, isAsr);
    } catch (e) {}
    return [];
  }

  // ---------- messages from the page ----------
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !e.data[TAG]) return;
    if (!settings.enabled) return;
    const d = e.data;
    if (d.type === 'timedtext' || (d.type === 'fetched' && d.status === 200)) onTimedText(d.url, d.body);
    if (d.type === 'tracks' && d.vid === S.vid) onTracks(d);
  });

  function onTracks(d) {
    if (d.status === 'ok') {
      S.langStatus = 'ok';
      if (d.from === 'said' && !(S.spoken && S.spoken.lang === d.spoken)) return;        // an answer from before the user changed it
      if (d.from !== 'said') { S.spoken = null; ensureSpokenBox(); }
      S.audio = d.spoken;
      S.chosen = d.chosen;
      if (S.exp) { S.exp.audio_lang = d.spoken; S.exp.audio_lang_source = d.from === 'said' ? S.spoken.state : 'asr'; }
      // Files that arrived before the language was known.
      const waiting = S.pending; S.pending = {};
      for (const k of Object.keys(waiting)) onTimedText(waiting[k].url, waiting[k].body);
    } else if (d.status === 'unknown_lang' || d.status === 'no_tracks') {
      // No speech-recognition track (yet). The player often hasn't loaded its caption
      // list when the page opens, so keep asking until MAX_ENABLE_TRIES; only then is
      // the language treated as unknown (watch time still logged, audio_lang = null).
      if (S.langStatus !== 'ok') S.langStatus = d.status;
      S.lastTracks = d.tracks || [];
      if (d.status === 'unknown_lang' && ++S.unknown === 2) findSpoken(d);       // twice: the list is complete now
    }
    renderPanelHeader();
  }

  // ---------- a video without automatic subtitles (core/spoken.js, since v0.63.4) ----------
  // S.spoken: { state: 'title' | 'user' | 'ask' | 'off', lang, choices }, or null: YouTube says what is spoken, or there is nothing to choose.
  async function findSpoken({ tracks, title, description }) {
    const vid = S.vid, text = LombSpoken.textOf(title, description);
    let said = null, found = null;
    try { said = (((await chrome.storage.local.get('spoken')).spoken || {})[vid] || {}).lang || null; } catch (e) {}
    try { if (text) found = await chrome.i18n.detectLanguage(text); } catch (e) {}
    if (vid !== S.vid || S.audio) return;
    S.spoken = LombSpoken.decide({ tracks: tracks.map(x => x.lang), said, found, learn: LombMyLevel.LEARN, native: settings.nativeLang });
    if (S.spoken && S.spoken.lang) { S.enableTries = 0; S.nextEnable = 0; }
    ensureSpokenBox();
  }
  // The user says what is spoken. What was kept with a wrong guess is put right: the viewings of this video, and its subtitles go.
  async function chooseSpoken(lang) {
    const vid = S.vid, was = S.spoken, now = lang === LombSpoken.OTHER ? null : lang;
    if (!vid || !was) return;
    const wrong = was.lang && was.lang !== now ? was.lang : null;
    if (wrong && S.exp) Object.assign(S.exp, { audio_lang: now, audio_lang_source: 'user', text_source: 'none', track_lang: null, track_kind: null });
    if (now && now === was.lang) { S.spoken = Object.assign({}, was, { state: 'user', open: false }); if (S.exp) S.exp.audio_lang_source = 'user'; }
    else {
      startVideo(vid);                          // from the beginning, with the right language
      S.unknown = 2;
      S.spoken = { state: now ? 'user' : 'off', lang: now, choices: was.choices };
    }
    ensureSpokenBox();
    try {
      const all = await chrome.storage.local.get(wrong ? null : 'spoken');
      const set = { spoken: LombSpoken.remember(all.spoken, vid, lang, new Date().toISOString()) };
      if (wrong) for (const [k, x] of Object.entries(all)) {
        if (x && x.rec === 'exposure' && x.vid === vid && x.audio_lang === wrong && /^(title|user)$/.test(x.audio_lang_source || '')) {
          set[k] = Object.assign({}, x, { audio_lang: now, audio_lang_source: 'user', text_source: 'none', track_lang: null, track_kind: null });
        }
      }
      await chrome.storage.local.set(set);
      if (wrong) await chrome.storage.local.remove(Object.keys(all).filter(k => all[k] && ['t', 'p', 'punct'].some(x => k.startsWith(x + ':youtube:' + vid + ':' + wrong))));
    } catch (e) {}
  }
  // A small box above the sidebar: the question, or how Lomb knows the language, with a way to change it. In Chill only the question,
  // because nothing would be counted without the answer. It floats when the page has no right column or doesn't show it (a narrow window).
  let spokenBox = null;
  // Where a small box goes: above the sidebar, or floating over the page.
  const boxHost = () => { const dock = dockHost(); return dock && (dock.getClientRects().length > 0 || document.readyState !== 'complete') ? dock : document.body; };
  function ensureSpokenBox() {
    const s = S.spoken, ask = !!s && (s.state === 'ask' || !!s.open);
    const host = s && settings.enabled && wantsTrack() && (ask || !chill()) && currentVid() === S.vid && boxHost();
    if (!host) { if (spokenBox) spokenBox.remove(); spokenBox = null; return; }
    const button = (attr, text, on) => `<button type="button" ${attr}${on === undefined ? '' : ` aria-pressed="${on}"`}>${esc(text)}</button>`;
    const line = s.state === 'off' ? tr('spoken.off') : tr(s.state === 'title' ? 'spoken.title' : 'spoken.user', { lang: langName(s.lang || '') });
    const html = ask
      ? `<b>${esc(tr('spoken.ask'))}</b><p>${esc(tr('spoken.why'))}</p><div>${s.choices.map(l => button(`data-spoken="${l}"`, langName(l), s.lang === l)).join('')}${button(`data-spoken="${LombSpoken.OTHER}"`, tr('spoken.other'), s.state === 'off')}</div>`
      : `<span>${esc(line)}</span>${button('data-spoken-open', tr('spoken.change'))}`;
    if (!spokenBox) {
      spokenBox = document.createElement('div');
      spokenBox.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b || !S.spoken) return;
        if (b.dataset.spoken) chooseSpoken(b.dataset.spoken);
        else { S.spoken.open = true; ensureSpokenBox(); const first = spokenBox && spokenBox.querySelector('button'); if (first) first.focus({ preventScroll: true }); }
      });
      // Enter and Space press the button and don't reach YouTube, where Space pauses the video.
      for (const type of ['keydown', 'keyup', 'keypress']) spokenBox.addEventListener(type, e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
    }
    if (spokenBox.dataset.text !== html) { spokenBox.innerHTML = html; spokenBox.dataset.text = html; }
    spokenBox.className = 'lomb-spoken' + (ask ? ' lomb-asks' : '') + (host === document.body ? ' lomb-floating' : '');
    if (spokenBox.parentElement !== host || spokenBox.previousElementSibling && host !== document.body) host.prepend(spokenBox);
  }

  function onTimedText(url, body) {
    let u;
    try { u = new URL(url); } catch (e) { return; }
    const q = u.searchParams;
    const vid = q.get('v');
    const lang = q.get('lang') || '';
    const kind = q.get('kind') === 'asr' ? 'asr' : 'manual';
    if (!vid || vid !== S.vid || !body) return;

    if (q.get('tlang')) return;             // YouTube's machine translation, chosen in the player
    if (!S.audio) {                         // language not known yet: keep for later
      S.pending[lang + '|' + kind] = { url, body };
      return;
    }
    if (base(lang) !== S.audio) return;     // other-language subtitles = translations

    const cues = parseAny(body, kind === 'asr');
    if (!cues.length) {
      if (q.get('fmt') !== 'json3') {       // unknown format: ask for json3
        q.set('fmt', 'json3');
        sendPage({ type: 'fetch', id: ++S.fetchId, url: u.href });
      }
      return;
    }
    if (S.track && S.track.kind === 'manual' && kind === 'asr') return;   // keep creator-uploaded
    if (S.track && S.track.kind === kind && S.track.lang === lang && S.raw.length === cues.length) return;

    S.track = { lang, kind, name: q.get('name') || '' };
    S.trackUrl = u.href;
    S.raw = cues;
    if (S.exp) {
      S.exp.text_source = 'live_track';
      S.exp.track_lang = lang;
      S.exp.track_kind = kind;
    }
    saveTrack(vid, S.track, cues);              // the track is stored as YouTube's lines, never as sentences
    setActive(true);
    rebuildCues();
  }

  // Group the raw track once for both surfaces. Rebuilding invalidates word and row indexes.
  function rebuildCues() {
    S.cues = LombSentences.toSentences(S.raw, S.audio);
    S.joined = S.cues !== S.raw;
    S.onScreen = -1;
    S.seen = new Set();
    S.curIdx = -1; S.apArm = -1; S.apDone = -1;
    dropPicks(true);
    S.sel = null; S.selEl = null; S.selRes = null; S.selSeq++;
    if (hover.open) closeHover();
    ovText = null;                              // redraw the overlay line
    if (S.exp) for (const r of S.exp.ranges) markRange(r[0], r[1]);
    S.expr = null;
    renderPanelList();
    markExpressions();
    askLevels(); askMarks();
  }

  const trackId = (vid, track) => `youtube:${vid}:${track.lang}:${track.kind}`;
  function saveTrack(vid, track, cues) {
    chrome.storage.local.set({
      ['t:' + trackId(vid, track)]: {
        schema: SCHEMA, rec: 'track', content_id: 'youtube:' + vid, site: 'youtube', vid,
        audio_lang: S.audio, lang: track.lang, kind: track.kind, name: track.name,
        source: 'player_capture', fetched_at: new Date().toISOString(), n_cues: cues.length,
        cues: cues.map(c => [r3(c.s), r3(c.e), c.t]),
      },
    });
  }

  // ---------- missing punctuation (since v0.96.0) ----------
  // Automatic subtitles without signs, and "Add missing punctuation" is on: the signs come part by part, around what is being watched
  // (core/punctuate.js). The stored track stays as YouTube sent it. A new part changes the lines only when nobody is reading them.
  // of: the track's words; shown: what the lines on the page have by now; wait: parts that came and are not shown yet.
  let punct = null;
  const wantsPunct = () => settings.punctuation === true && !!settings.enabled && showsUi() && !!S.track && S.raw.length > 0 && LombPunctuate.canLang(S.audio);
  function punctuate(v) {
    if (punct && (punct.raw !== S.raw || !wantsPunct())) {
      const back = punct.raw === S.raw && punct.shown.some(Boolean);
      punct = null;
      if (back) rebuildCues();                  // switched off: YouTube's lines again
    }
    if (!wantsPunct()) return;
    if (!punct) {
      const mine = punct = { raw: S.raw, key: 'punct:' + trackId(S.vid, S.track), of: null, shown: [], wait: [], asking: false, next: 0, fails: 0, tried: '', off: !LombPunctuate.needs(S.raw) };
      if (mine.off) return;
      const ready = kept => { mine.of = LombPunctuate.track(mine.raw, kept); mine.wait = mine.of.record().parts.map(([at, t]) => ({ at, words: t.split(' ') })); };
      chrome.storage.local.get(mine.key).then(r => ready(r[mine.key])).catch(() => ready(null));
    }
    if (punct.off || !punct.of) return;
    if (punct.wait.length) showParts(v);
    if (!punct.asking && Date.now() >= punct.next) askPart(v);
  }
  // The part being watched first, then a few ahead. Nothing before the video has played, and nothing during an ad (its time is not the video's).
  function askPart(v) {
    const mine = punct, i = lastStartedAt(v.currentTime);
    mine.next = Date.now() + 500;
    if (!S.exp || !(S.exp.play_s > 0) || getPlayer()?.classList.contains('ad-showing')) return;
    const part = mine.of.next(i >= 0 ? S.cues[i].from : 0);
    if (!part) return;
    mine.asking = true;
    const done = r => {
      if (punct !== mine) return;
      mine.asking = false;
      if (r && (r.text || r.error === 'no')) {
        const got = LombPunctuate.take(part.words, r.text, part.last), words = got.words || part.words.slice(0, got.upto);      // of no use: these words stay as they are
        mine.fails = mine.next = 0;
        mine.of.put(part.at, words);
        chrome.storage.local.set({ [mine.key]: mine.of.record() }).catch(() => {});
        if (got.words) mine.wait.push({ at: part.at, words });
      } else if (r && r.error === 'day' || ++mine.fails >= 3) mine.next = Infinity;                                            // not again for this video
      else mine.next = Date.now() + 15000 * mine.fails;
    };
    try { chrome.runtime.sendMessage({ type: 'punctuate', lang: S.audio, words: part.words }, r => done(chrome.runtime.lastError ? null : r)); } catch (e) { done(null); }
  }
  // The lines somebody is reading or working with: the one on screen, an open word box, a picked phrase.
  function heldLines(now) {
    const held = new Set();
    if (now >= 0 && now === S.onScreen) held.add(now);
    if (hover.open) { if (ovMain) held.add(Number(ovMain.dataset.cue)); if (hover.save && hover.save.cueIdx != null) held.add(hover.save.cueIdx); }
    if (S.sel && S.sel.cueIdx != null) held.add(S.sel.cueIdx);
    const row = side.span && side.span.closest('.lomb-row');
    if (row) held.add(Number(row.dataset.i));
    for (const x of pick.items.concat(spick.items)) held.add(x.cue);
    held.delete(-1);
    return held;
  }
  function showParts(v) {
    if (panelList && panelRows.length < S.cues.length) return;                   // the list is still being drawn
    const sel = getSelection();
    if (sel && !sel.isCollapsed && [overlay, panelList].some(x => x && x.contains(sel.anchorNode))) return;
    const now = cueAt(S.cues, v.currentTime), held = [...heldLines(now)], tried = JSON.stringify([now, held, punct.wait.length]);
    if (punct.tried === tried) return;
    const show = parts => {
      const shown = punct.shown.slice();
      for (const p of parts) p.words.forEach((w, k) => { shown[p.at + k] = w; });
      const next = LombSentences.toSentences(punct.of.cues(shown), S.audio);
      if (!held.every(i => next[i] && S.cues[i] && next[i].s === S.cues[i].s && next[i].t === S.cues[i].t)) return false;
      punct.shown = shown;
      swapCues(next);
      return true;
    };
    if (show(punct.wait)) punct.wait = [];
    else if (punct.wait.length > 1) punct.wait = punct.wait.filter(p => !show([p]));
    punct.tried = punct.wait.length ? JSON.stringify([now, held, punct.wait.length]) : '';
  }
  // Other lines for a part of the video: only their rows are drawn anew, so the list keeps its place and a film stays fast.
  function swapCues(next) {
    const old = S.cues, same = (x, y) => x.s === y.s && x.e === y.e && x.t === y.t;
    let a = 0, z = 0;
    while (a < old.length && a < next.length && same(old[a], next[a])) a++;
    while (z < old.length - a && z < next.length - a && same(old[old.length - 1 - z], next[next.length - 1 - z])) z++;
    const oldEnd = old.length - z, newEnd = next.length - z, by = next.length - old.length;
    const trs = [];
    for (let i = a; i < oldEnd; i++) if (shownTr.has(trKey(i))) trs.push([i, shownTr.get(trKey(i))]);
    const move = i => i < a ? i : i >= oldEnd ? i + by : -1, moved = set => new Set([...set].map(move).filter(i => i >= 0));
    S.cues = next;
    S.curIdx = move(S.curIdx); S.onScreen = move(S.onScreen); S.apArm = move(S.apArm); S.apDone = move(S.apDone);
    if (aim !== null) aim = move(aim);
    // A translation stays with its line when the line only got its signs.
    for (const [i, st] of trs) for (let k = a; k < newEnd; k++) if (next[k].s === old[i].s && LombPunctuate.samePlain(next[k].t, old[i].t)) shownTr.set(trKey(k), st);
    S.seen = moved(S.seen); toPaint = moved(toPaint);
    if (S.expr) S.expr = [...S.expr.slice(0, a), ...findAllExpressions(next.slice(Math.max(0, a - 2), newEnd + 2), S.exprIndex).slice(Math.min(a, 2)).slice(0, newEnd - a), ...S.expr.slice(oldEnd)];
    if (panelList && panelRows.length === old.length) {
      const top = panelList.getBoundingClientRect().top, stays = panelRows.find((r, i) => move(i) >= 0 && r.getBoundingClientRect().bottom > top), was = stays && stays.getBoundingClientRect().top;
      for (const r of panelRows.slice(a, oldEnd)) { const box = r.nextElementSibling; if (box && box.classList.contains('lomb-tr')) box.remove(); r.remove(); }
      const fresh = [], frag = document.createDocumentFragment(), before = panelRows[oldEnd] || null;
      for (let i = a; i < newEnd; i++) { const r = makeRow(i); fresh.push(r); frag.append(r); toPaint.add(i); }
      panelList.insertBefore(frag, before);
      panelRows = panelRows.slice(0, a).concat(fresh, panelRows.slice(oldEnd));
      if (by) for (let i = newEnd; i < panelRows.length; i++) {
        panelRows[i].dataset.i = i;
        const b = panelRows[i].querySelector('.lomb-tr-btn'), box = panelRows[i].nextElementSibling, again = box && box.classList.contains('lomb-tr') && box.querySelector('[data-tr-again]');
        if (b) b.dataset.tr = i;
        if (again) again.dataset.trAgain = i;
      }
      for (let i = a; i < newEnd; i++) if (shownTr.has(trKey(i))) drawTr(i);
      const off = stays ? stays.getBoundingClientRect().top - was : 0;
      if (Math.abs(off) > 1) panelList.scrollTop += off;
    }
    if (S.exp) for (const r of S.exp.ranges) markRange(r[0], r[1]);
    markSpicked();
    const here = hereNow(), on = looks();
    for (const i of [...toPaint]) if (panelRows[i] && Math.abs(i - here) <= NEAR) { toPaint.delete(i); paintRow(panelRows[i], i, on); }
    paintLater();
    askMarks();
  }

  // ---------- exposure ----------
  function newExposure(vid) {
    return {
      schema: EXPOSURE_SCHEMA, rec: 'exposure', exp_id: crypto.randomUUID(),
      capture: 'live', device: 'desktop_chrome', site: 'youtube', vid,
      content_id: 'youtube:' + vid, title: '', channel: '', url: location.href,
      watched_on: localDate(), t_start: new Date().toISOString(), t_end: null,
      play_s: 0, muted_s: 0, minutes: 0, ranges: [], plays: [], dur: null,
      audio_lang: null, audio_lang_source: null,
      text_source: 'none', track_lang: null, track_kind: null, ext_ver: EXT_VER,
    };
  }

  function mergeRanges(ranges) {
    const rs = ranges.map(r => [r[0], r[1]]).filter(r => r[1] >= r[0]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const r of rs) {
      const last = out[out.length - 1];
      if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
      else out.push(r);
    }
    return out.map(r => [r3(r[0]), r3(r[1])]);
  }

  function readMeta() {
    const e = S.exp;
    if (!e) return;
    const h1 = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, h1.title yt-formatted-string');
    const title = (h1 && h1.textContent.trim()) ||
      document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '').trim();
    if (title && e.play_s > 3) e.title = title;
    const ch = document.querySelector('ytd-watch-metadata #channel-name a, #owner #channel-name a, ytd-channel-name a');
    if (ch && e.play_s > 3) e.channel = ch.textContent.trim();
    const v = getVideo();
    if (v && isFinite(v.duration) && v.duration > 0 && !getPlayer()?.classList.contains('ad-showing')) e.dur = r3(v.duration);
  }

  // A paused tab must not restore a viewing removed from My Words on pagehide.
  const removedViews = new WeakSet();
  chrome.storage.onChanged.addListener((changes, area) => {
    const e = S.exp;
    if (area !== 'local' || !e) return;
    const change = changes['x:' + e.watched_on + ':' + e.exp_id];
    if (change && !change.newValue) removedViews.add(e);
  });
  function saveExposure(force) {
    const e = S.exp;
    if (!e || removedViews.has(e) || e.play_s < 1) return;            // ignore page loads that never played
    if (!force && Date.now() - S.lastSave < SAVE_EVERY_MS) return;
    S.lastSave = Date.now();
    readMeta();
    e.t_end = new Date().toISOString();
    e.minutes = r3(e.play_s / 60);
    if (!e.mode) noteMode();
    const rec = Object.assign({}, e, { ranges: mergeRanges(e.ranges), plays: LombHeard.stored(e.plays), play_s: r3(e.play_s), muted_s: r3(e.muted_s) });
    try { return chrome.storage.local.set({ [`x:${e.watched_on}:${e.exp_id}`]: rec }).catch(() => {}); }
    catch (err) { /* Lomb was reloaded: this copy can no longer write (tick retires it) */ }
  }

  // What a viewing counts as (since v0.28.0), noted while the video plays: 'hunt' once Vocabulary Hunter was on while it played (its words
  // were marked, so a word not looked up says little), else the last of the two it played in: 'chill', or 'standard' = Vocabulary Hunter off.
  // The user's own level has to be among the marked ones (since v0.63.0): at 3.1, hunting only 5.1 leaves their own words unmarked.
  // Vocabulary Hunter without a level is 'standard' too. The three names are older than v0.58.0, so old and new viewings count the same.
  const countsAs = () => chill() ? 'chill' : LombHunters.huntsOwn(hunting() ? settings : { hunts: { [S.audio]: [] } }, S.audio, LombMyLevel.myLevelFor(S.audio)) ? 'hunt' : 'standard';
  function noteMode() {
    if (!S.exp) return;
    S.exp.mode = S.exp.mode === 'hunt' ? 'hunt' : countsAs();
  }

  function startVideo(vid) {
    saveExposure(true);
    endNote = null;
    S.vid = vid;
    S.exp = vid ? newExposure(vid) : null;
    S.rec = S.exp && LombHeard.recorder(S.exp.plays);
    S.cur = null; S.lastVt = null; S.lastWall = null;
    S.audio = null; S.langStatus = ''; S.spoken = null; S.unknown = 0; S.lastTracks = []; S.chosen = null; S.pending = {};
    S.track = null; S.trackUrl = null; S.raw = []; S.cues = []; S.joined = false; S.seen = new Set();
    S.sel = null; S.selEl = null; S.selRes = null; S.selSeq++; S.selPaused = false; S.expr = null; S.exprList = null;
    S.curIdx = -1; S.apArm = -1; S.apDone = -1; S.enableTries = 0; S.nextEnable = 0;
    dropPicks(false);                           // picks point at lines of the old video
    lvOf = new Map(); lvBase = new Map(); lvVid = null;     // Hunt mode: the old video's words
    setActive(false);
  }

  // Jumps and the sound switch are taken from the video's own events, so that a line half skipped or half muted is measured right.
  const soundOn = v => !v.muted && v.volume !== 0;
  document.addEventListener('seeking', e => { if (S.rec && e.target === getVideo()) S.rec.seek(); }, true);
  document.addEventListener('volumechange', e => {
    const v = e.target;
    if (!S.rec || v !== getVideo() || soundOn(v) === S.sound) return;
    trackPlayback(v);                           // up to here it was as before
    S.sound = soundOn(v);
  }, true);

  // Extend the watched range while the video plays normally; start a new one after a jump.
  function trackPlayback(v) {
    const p = getPlayer();
    const ad = p && p.classList.contains('ad-showing');
    if (!S.exp || !v || v.paused || v.seeking || v.ended || ad || v.readyState < 2) {
      S.cur = null; S.lastVt = null;
      if (S.rec && (ad || !v || v.ended)) S.rec.cut();
      return;
    }
    const t = v.currentTime, now = performance.now();
    if (S.lastVt != null) {
      const dv = t - S.lastVt, dw = (now - S.lastWall) / 1000;
      if (dv >= 0 && dv <= dw * (v.playbackRate || 1) * 1.5 + 0.5) {
        if (!S.cur) { S.cur = [S.lastVt, t]; S.exp.ranges.push(S.cur); }
        const from = S.cur[1];
        S.cur[1] = t;
        S.exp.play_s += dw;
        noteMode();
        if (!soundOn(v)) S.exp.muted_s += dw;
        S.rec.played(S.lastVt, t, S.sound);
        markRange(from, t);
      } else {
        S.cur = null;                           // jump (seek / skip): close the range
        S.rec.cut();
      }
    } else { S.rec.landed(); S.sound = soundOn(v); }
    S.lastVt = t; S.lastWall = now;
  }

  // A cue counts as seen if any part of it falls inside a watched range.
  function markRange(a, b) {
    const cues = S.cues;
    if (!cues.length) return;
    let lo = 0, hi = cues.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cues[m].s < a - 30) lo = m + 1; else hi = m; }
    for (let i = lo; i < cues.length && cues[i].s <= b; i++) {
      if (cues[i].e >= a && !S.seen.has(i)) { S.seen.add(i); markRow(i); }
    }
  }

  // ---------- cue lookup ----------
  function cueAt(list, t) {
    let lo = 0, hi = list.length - 1, ans = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].s <= t) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans >= 0 && t < list[ans].e ? ans : -1;
  }
  function lastStartedAt(t) {
    let lo = 0, hi = S.cues.length - 1, ans = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (S.cues[m].s <= t) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans;
  }

  // ---------- UI on / off ----------
  let overlay, ovMain, panel, panelHead, panelList, panelSel, panelSaved, panelRows = [];

  function setActive(v) {
    S.active = v;
    document.documentElement.classList.toggle('lomb-active', v);
    if (!v) {
      closeHover();
      if (overlay) overlay.remove();
      overlay = null;
      removePanel();
    }
  }

  // ---------- Hunt mode (ops/pm/specs/hunt-mode.md, since v0.27.0) ----------
  // Words at the learner's tier get a soft tint in the overlay and the sidebar (youtube.css .lomb-hunt).
  // The level group of every word of the video comes from the background worker in one message; which groups are hunted is
  // LombHunters.stepsOf: the levels the user picked, or their own and the next one (since v0.63.0). The popup and the page Modes on My Words change it.
  let lvOf = new Map(), lvVid = null;           // lower-case word -> step ("3.2") or null; for which video
  let lvBase = new Map();                       // lower-case word -> its base word ("ging" -> "gehen"), for the words known (core/suggest.js)
  // What Hunt marks is chosen per language (since v0.45.0), and in which look (since v0.58.0): core/hunters.js.
  const hunting = () => mode() === 'hunt' && !!S.audio && LombMyLevel.canLearn(S.audio);
  const hunts = id => hunting() && LombHunters.huntsOf(settings, S.audio).includes(id);
  const looks = () => hunting() ? LombHunters.active(settings, S.audio) : {};         // { level: 'highlight', sep: 'underline', saved: true }
  const huntSteps = () => hunting() ? LombHunters.stepsOf(settings, S.audio, LombMyLevel.myLevelFor(S.audio)) : [];      // ["3.1", "3.2"]
  // noun: true / false / null, see LombHeard.tokens ("die Tat" is not "tat").
  function huntGroup(word, noun) {
    const steps = huntSteps(); let w = String(word).toLowerCase();
    if (noun != null && lvOf.has(w + (noun ? '#n' : '#l'))) w += noun ? '#n' : '#l';
    const group = steps.length && lvOf.get(w);
    return group && steps.includes(group) && !LombLevels.isKnownForHunt(lvBase.get(w) || w, S.audio) ? group : null;
  }
  // A level from a lookup (the word box), marked as a hunt word for its card: "Hunt word: at a level you hunt".
  const huntMark = (word, level) =>
    level && huntSteps().includes(level.group) && !LombLevels.isKnownForHunt(level.base || word, S.audio) ? Object.assign({}, level, { hunt: true }) : level;
  function askLevels() {
    if (!huntSteps().length || !S.raw.length) return;
    // The subtitles of a video can be exchanged while it is open: only the words not asked yet, and from the start in another language.
    const vid = S.vid + '|' + S.audio, words = new Set(), now = () => S.vid + '|' + S.audio;
    if (lvVid !== vid) { lvVid = vid; lvOf = new Map(); lvBase = new Map(); }
    for (const c of S.raw) for (const w of LombHeard.words(c.t)) if (!lvOf.has(w.toLowerCase())) words.add(w.toLowerCase());
    if (!words.size) return;
    try {
      chrome.runtime.sendMessage({ type: 'levels', lang: S.audio, words: [...words].slice(0, 20000) }, r => {
        if (chrome.runtime.lastError || !r || !r.groups || now() !== vid) return;
        for (const [w, g] of Object.entries(r.groups)) lvOf.set(w, g);
        for (const [w, b] of Object.entries(r.bases || {})) lvBase.set(w, b);
        paintHunt();
      });
    } catch (e) { }                             // Lomb was reloaded: this copy retires (tick)
  }
  const NOUN = { n: true, l: false };           // data-n of a word on the page
  const nounMark = noun => noun === true ? 'n' : noun === false ? 'l' : '';
  // Genders, verbs in pieces and saved words (since v0.45.0). The background finds them line by line (core/marks.js); the lines
  // around the one being watched come first. marksOf: a line's text -> { g: Map(word -> gender), v: Set(words), k: { s, r, p: Set(words) }, p: [verbs] }.
  let marksOf = new Map(), marksVid = null, asking = false, baseOf = new Map();
  const lineKey = i => S.cues[i] ? (continuesAt(i) ? '+' : '-') + S.cues[i].t : '';
  const LINES_AT_ONCE = 20, WORDS_AT_ONCE = 500;
  const askMark = (msg, done) => {
    const vid = S.vid, lang = S.audio, end = r => {
      asking = false;
      if (S.vid !== vid || S.audio !== lang) askMarks();      // another video by now: its lines had to wait for this answer
      else if (r) { done(r); askMarks(); }
    };
    asking = true;
    try { chrome.runtime.sendMessage(Object.assign({ lang }, msg), r => end(chrome.runtime.lastError ? null : r)); } catch (e) { end(null); }
  };
  // Another video or language in the same tab: nothing found for the last one counts, and the stars follow the new language's words.
  function freshMarks() {
    if (marksVid === S.vid + S.audio) return;
    marksVid = S.vid + S.audio; marksOf = new Map(); baseOf = new Map(); starMemo = new Map(); savedSet = null; tokensMemo = new Map();
  }
  function askMarks() {
    freshMarks();
    if (hunts('saved') && !savedAsked) refreshSaved();           // without the sidebar, nothing else loads the saved words
    if (asking || !S.cues.length || !['gender', 'verb', 'saved'].some(hunts)) return;
    const here = Math.max(0, hereNow() - 5), order = [...S.cues.keys()].sort((a, b) => (a < here) - (b < here) || a - b), keys = [];
    for (const i of order) { const k = lineKey(i); if (!marksOf.has(k) && !keys.includes(k)) { keys.push(k); if (keys.length === LINES_AT_ONCE) break; } }
    if (keys.length) {
      askMark({ type: 'marks', lines: keys.map(k => ({ t: k.slice(1), c: k[0] === '+' })) }, r => {
        const got = r.lines || [];
        keys.forEach((k, n) => { const m = got[n]; marksOf.set(k, m ? { g: new Map(m.g), v: new Set(m.v.flat()), k: Object.fromEntries(Object.entries(m.k).map(([x, at]) => [x, new Set(at)])), p: m.p } : { g: new Map(), v: new Set(), k: {}, p: [] }); });
        paintHunt(new Set(keys));
      });
    } else if (hunts('saved') && savedItems.length) {
      const words = new Set();
      for (const c of S.cues) for (const x of tokensOf(c.t)) { const k = baseKey(x.word, x.noun); if (!baseOf.has(k)) words.add(k); }
      const some = [...words].slice(0, WORDS_AT_ONCE);
      if (some.length) askMark({ type: 'bases', words: some }, r => { for (const k of some) baseOf.set(k, r.bases && Object.hasOwn(r.bases, k) && r.bases[k] || k.replace(/#n$/, '')); if (some.length === words.size) paintHunt(); });
    }
  }
  // A line is cut into words once, however often it is marked.
  let tokensMemo = new Map();
  const tokensOf = text => { let t = tokensMemo.get(text); if (!t) tokensMemo.set(text, t = LombHeard.tokens(text)); return t; };
  const baseKey = (word, noun) => clean(word).toLowerCase() + (S.audio === 'de' && noun === true ? '#n' : '');
  // ★: which words of a line were saved, or are another form of a saved word. A verb in pieces counts as one, at its first piece.
  let starMemo = new Map(), savedSet = null;
  function savedForms() {
    if (savedSet) return savedSet;
    savedSet = { forms: new Map(), bases: new Map(), verbs: new Set(), phrases: new Map(), here: new Map() };
    for (const { rec: r } of savedItems) {
      if (String(r.lang || '').split('-')[0] !== S.audio || r.not_found) continue;
      // A verb whose pieces are in two lines: its first piece in the line it was saved from, and only in that sentence.
      if (r.verb) for (const o of r.occurrences || []) if (o.sentence && o.vid === S.vid && o.at && o.at.length && o.at.length < (o.sentence.at || []).length) savedSet.here.set(o.cue_text, [...savedSet.here.get(o.cue_text) || [], { text: o.sentence.text, from: o.sentence.from, at: o.at[0] }]);
      const text = clean(r.text).toLowerCase(), base = String(r.base || r.text).toLowerCase(), several = /\s/.test(text);
      const kind = r.gender ? 'n' : /^\p{Lu}/u.test(r.text) ? '' : 'l';       // der Arm is not arm
      if (r.verb || !r.phrase) savedSet.verbs.add(base);
      if (r.phrase && !r.verb) savedSet.phrases.set(text, LombHeard.words(text).map(x => x.toLowerCase()));
      else if (!several) { savedSet.forms.set(text, kind); if (!/\s/.test(base)) savedSet.bases.set(base, kind); }
    }
    return savedSet;
  }
  function starsOf(i) {
    const out = starsIn(i), here = savedForms().here.get(S.cues[i].t), s = here && sentenceOf(i);      // two sentences can begin with the same line
    return s ? new Set([...out, ...here.filter(x => x.text === s.text && x.from === s.from).map(x => x.at)]) : out;
  }
  function starsIn(i) {
    const k = lineKey(i);
    if (starMemo.has(k)) return starMemo.get(k);
    const s = savedForms(), m = marksOf.get(k), out = new Set(), used = new Set(), t = tokensOf(S.cues[i].t), low = t.map(x => clean(x.word).toLowerCase());
    for (const p of (m && m.p) || []) {
      const self = p.base.toLowerCase(), plain = self.replace(/^sich /, '');
      if (s.verbs.has(self) || !p.at.some(x => m.v.has(x)) && s.verbs.has(plain)) out.add(p.at[0]);
      for (const x of p.at) used.add(x);
    }
    const fits = (kind, noun) => S.audio !== 'de' || !kind || noun === null || noun === undefined || (kind === 'n') === noun;
    low.forEach((w, x) => {
      const base = baseOf.get(baseKey(t[x].word, t[x].noun)) || w;
      if (!used.has(x) && !t[x].sound && (s.forms.has(w) && fits(s.forms.get(w), t[x].noun) || s.bases.has(base) && fits(s.bases.get(base), t[x].noun))) out.add(x);
    });
    for (const words of s.phrases.values()) for (let x = 0; words.length && x + words.length <= low.length; x++) if (words.every((w, y) => low[x + y] === w)) out.add(x);
    starMemo.set(k, out);                       // also before the line's marks are there: paintHunt forgets it when they come
    return out;
  }
  function savedChanged() { savedSet = null; starMemo = new Map(); if (hunts('saved')) { askMarks(); paintHunt(); } }
  // The marks of one word on the page: a tint, the color of its letters, an underline, a star; several at once from different concepts.
  const MARKS = ['lomb-hunt', 'lomb-hc-word', 'lomb-hc-verb', 'lomb-hg-m', 'lomb-hg-f', 'lomb-hg-n', 'lomb-hg-x', 'lomb-hv', 'lomb-hs'];
  const lookClass = (look, hunter) => look === 'highlight' ? 'lomb-hunt' : look === 'underline' ? 'lomb-hv' : 'lomb-hc-' + hunter;
  // A chain that is Konjunktiv II and passive at once has one mark: the passive's when that is marked, else the other one (since v0.76.0).
  const VERBS = [['sep', 's'], ['refl', 'r'], ['prep', 'p'], ['would', 'c'], ['passive', 'w'], ['passive', 'b'], ['would', 'b', 'passive']];
  function markWord(w, i, on = looks()) {
    freshMarks();
    const wi = Number(w.dataset.wi), m = S.cues[i] ? marksOf.get(lineKey(i)) : null, want = new Set(), tones = [];
    const group = on.level && !w.dataset.sound && huntGroup(w.textContent, NOUN[w.dataset.n]);
    if (group) {
      want.add(lookClass(on.level, 'word'));
      if (on.level !== 'underline') tones.push((on.level === 'color' ? 'word:' : 'hl:') + LombHunters.levelOfStep(group));
    }
    if (on.gender && m && m.g.has(wi)) want.add('lomb-hg-' + m.g.get(wi));
    for (const [c, k, not] of VERBS) if (on[c] && !on[not] && m && m.k[k] && m.k[k].has(wi)) {
      want.add(lookClass(on[c], 'verb'));
      if (on[c] === 'color' && !tones.some(x => x.startsWith('verb:'))) tones.push('verb:' + c);      // two patterns on one word: the first one's color
    }
    if (on.saved && S.cues[i] && starsOf(i).has(wi)) want.add('lomb-hs');
    for (const c of MARKS) if (w.classList.contains(c) !== want.has(c)) w.classList.toggle(c);
    LombColors.paintMark(w, settings, tones);                     // the color of the level, of the verb pattern (since v0.86.0)
  }
  // Marks the words already on the page: no redraw, so an open word box or a selection stays. keys: only these lines.
  // A film has 2,000 lines: the ones around the line being watched at once, the others in small steps, so that the page never stands still (since v0.94.2).
  const NEAR = 40, STEP_MS = 12;
  let toPaint = new Set(), painting = false;    // numbers of the rows still to mark
  const paintRow = (root, i, on) => { for (const w of root.querySelectorAll('.lomb-w, .lomb-sw')) markWord(w, i, on); };
  function paintNext() {
    painting = false;
    const on = looks(), end = performance.now() + (document.hidden ? 50 : STEP_MS);   // a tab in the background gets only one step a second
    for (const i of toPaint) { toPaint.delete(i); if (panelRows[i]) paintRow(panelRows[i], i, on); if (performance.now() > end) break; }
    if (!toPaint.size) keepInView();
    paintLater();
  }
  // The line being watched, before the list knows it too: a film is often opened in the middle.
  const hereNow = () => { if (S.curIdx >= 0) return S.curIdx; const v = getVideo(); return Math.max(0, v ? lastStartedAt(v.currentTime) : 0); };
  // The line the list was last moved to; null when somebody has scrolled it since: then it stays where they put it until the next line.
  let aim = null;
  const placeOf = row => panelList.scrollTop + row.getBoundingClientRect().top - panel.getBoundingClientRect().top - panelList.clientHeight / 3;
  // Marks make words wider: lines above the one being watched grow while the list is on its way to it (since v0.94.3).
  function keepInView() {
    const row = panelRows[S.curIdx];
    if (!row || !panelList || aim !== S.curIdx || panelList.matches(':hover')) return;
    const r = row.getBoundingClientRect(), l = panelList.getBoundingClientRect();
    if (r.top < l.top || r.bottom > l.bottom) panelList.scrollTo({ top: placeOf(row) });
  }
  // The lines around the new place get their real height only once they are in sight, a picture or two later: then the place is corrected
  // (since 2027-01-01). Until nothing moves any more, at most ten pictures.
  let settling = 0;
  function settle() {
    const mine = ++settling; let left = 10, still = 0;
    const look = () => {
      if (mine !== settling || !panelList) return;
      const was = panelList.scrollTop; keepInView();
      still = panelList.scrollTop === was ? still + 1 : 0;
      if (--left > 0 && still < 3) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }
  function paintLater() { if (!painting && toPaint.size) { painting = true; setTimeout(paintNext, 4); } }
  function paintHunt(keys) {
    const on = looks();
    if (keys) for (const k of keys) starMemo.delete(k); else starMemo = new Map();
    const mine = i => !S.cues[i] || !keys || keys.has(lineKey(i)), here = hereNow();
    if (ovMain && mine(Number(ovMain.dataset.cue))) paintRow(ovMain, Number(ovMain.dataset.cue), on);
    for (let i = 0; i < panelRows.length; i++) if (mine(i)) { if (Math.abs(i - here) <= NEAR) { toPaint.delete(i); paintRow(panelRows[i], i, on); } else toPaint.add(i); }
    paintLater();
  }
  // Article Hunter also decides whether the articles in the word boxes and under Saved are colored (since v0.65.0; youtube.css reads this).
  const colorNouns = () => { const now = hunts('gender') ? 'gender' : 'none', at = document.documentElement.dataset; if (at.lombColors !== now) at.lombColors = now; LombColors.paint(settings); };
  function huntChanged() { colorNouns(); askLevels(); askMarks(); paintHunt(); renderPanelHeader(); }
  // Words answered "I know it" in Suggested words are not hunted (storage key known, core/suggest.js).
  chrome.storage.local.get('known').then(r => { LombLevels.setKnown(r.known); paintHunt(); }).catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.known) { LombLevels.setKnown(changes.known.newValue); paintHunt(); }
  });

  // ---------- end-of-video note (only with Vocabulary Hunter off, since v0.28.0) ----------
  // When the video itself ends (not on leaving the page) and it has suggested words, one line in the sidebar leads to them.
  // The background worker counts them from the stored records, the same way as the dashboard (core/suggest.js).
  let endNote = null;                           // { vid, n, lang }
  document.addEventListener('ended', e => { if (e.target === getVideo()) videoEnded(); }, true);
  function videoEnded() {
    if (countsAs() !== 'standard' || !sbOn() || !S.exp || !S.audio || !LombMyLevel.canLearn(S.audio)) return;
    const vid = S.vid, content_id = S.exp.content_id, lang = S.audio;
    Promise.resolve(saveExposure(true)).then(() => {
      try {
        chrome.runtime.sendMessage({ type: 'suggestCount', content_id, lang }, r => {
          if (chrome.runtime.lastError || !r || !(r.n > 0) || S.vid !== vid || countsAs() !== 'standard') return;
          endNote = { vid, n: r.n, lang };
          renderPanelHeader();
        });
      } catch (e) {}                            // Lomb was reloaded
    });
  }
  const endNoteHtml = () => endNote && endNote.vid === S.vid && countsAs() === 'standard'
    ? `<a class="lomb-endnote" href="${esc(DASHBOARD + '#suggested:' + endNote.lang)}" target="_blank" rel="noopener">${esc(tn('side.endNote', endNote.n))}</a>` : '';

  // ---------- "New in Lomb" (since v0.43.0) ----------
  // One sentence about one new thing, at the top of the sidebar (core/news.js). Asked for once per video, and only when it can
  // really be seen: so nothing is used up in Chill, without the sidebar or in a tab in the background.
  let news = null;                              // { vid, id }; id = null: nothing for this video
  const otherNote = () => !!(endNote && endNote.vid === S.vid) || !!(S.exprList && S.exprList.error);
  function askNews() {
    if ((news && news.vid === S.vid) || !S.vid || !S.audio || !sbOn() || !panel || !panel.isConnected || !S.cues.length || !S.exprList || otherNote() || document.hidden) return;
    const mine = news = { vid: S.vid, id: null };
    try {
      chrome.runtime.sendMessage({ type: 'news', vid: S.vid, lang: S.audio, native: settings.nativeLang }, r => {
        if (chrome.runtime.lastError || !r || !r.id || news !== mine) return;
        mine.id = r.id;
        renderPanelHeader();
      });
    } catch (e) {}                              // Lomb was reloaded
  }
  function newsHtml() {
    const text = news && news.vid === S.vid && news.id && !otherNote() && LombNews.suits(news.id, { lang: S.audio, native: settings.nativeLang }) ? LombNews.textOf(news.id, settings.nativeLang) : '';
    return text && `<div class="lomb-new"><span>${news.id === LombNews.PIN.id ? '' : `<b>${esc(tr('side.new'))}</b> `}${esc(text)}</span><button class="lomb-icon" data-act="closenews" title="${esc(tr('side.newClose'))}" aria-label="${esc(tr('side.newClose'))}">✕</button></div>`;
  }
  function closeNews() {
    if (!news || !news.id) return;
    try { chrome.runtime.sendMessage({ type: 'newsClose', id: news.id }, () => void chrome.runtime.lastError); } catch (e) {}
    news.id = null;
    renderPanelHeader();
  }
  // Closed in another tab: gone here too.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.news || !news || !news.id) return;
    if (((changes.news.newValue || {}).done || []).includes(news.id)) { news.id = null; renderPanelHeader(); }
  });

  // Chill had a small bar with the two modes until v0.65.0. Whoever is in Chill after that update gets one line, once, that says where they
  // are now: over nothing but the page, with a ✕, and gone with the next video. Nothing else of Lomb is on the page in Chill.
  let chillLine = null, chillAsked = null;       // { vid, ids, el }; the video it was asked for
  function ensureChillLine() {
    const vid = currentVid(), may = !!vid && !!settings.enabled && chill();
    if (chillLine && !(may && chillLine.vid === vid)) { if (chillLine.el) chillLine.el.remove(); chillLine = null; }
    if (may && !chillLine && chillAsked !== vid && !document.hidden && !document.fullscreenElement) {
      chillAsked = vid;
      try {
        chrome.runtime.sendMessage({ type: 'chillNews' }, r => {
          if (chrome.runtime.lastError || !r || !Array.isArray(r.ids) || !r.ids.length) return;
          chillLine = { vid, ids: r.ids, el: null };
          ensureChillLine();
        });
      } catch (e) {}                              // Lomb was reloaded
    }
    if (!chillLine || chillLine.closed) return;
    const host = boxHost(), text = chillLine.ids.map(id => LombNews.textOf(id, settings.nativeLang)).join(' ');
    if (!chillLine.el) {
      const el = chillLine.el = document.createElement('div'), line = chillLine;
      el.setAttribute('role', 'status');
      el.addEventListener('click', e => { if (e.target.closest('button')) { line.closed = true; el.remove(); } });
      for (const type of ['keydown', 'keyup', 'keypress']) el.addEventListener(type, e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
    }
    const el = chillLine.el, html = `<span>${esc(text)}</span><button type="button" class="lomb-icon" title="${esc(tr('side.newClose'))}" aria-label="${esc(tr('side.newClose'))}">✕</button>`;
    if (el.dataset.text !== html) { el.innerHTML = html; el.dataset.text = html; }
    el.className = 'lomb-chillline' + (host === document.body ? ' lomb-floating' : '');
    if (el.parentElement !== host) host.prepend(el);
  }

  // ---------- UI: overlay ----------
  // The spoken-language line is split into word spans so each word can be hovered.
  const WORD_RE = LombHeard.WORD_RE;          // the words of a line (core/heard.js): "z.B." is one word
  let ovText = null;

  function ensureOverlay() {
    const p = getPlayer();
    if (!p) return;
    if (overlay && overlay.isConnected && overlay.parentElement === p) return;
    // A new player: boxes of the old overlay go with it (an open one would also keep the line from changing).
    closeHover();
    if (pick.tip) { pick.tip.remove(); pick.tip = null; }
    if (overlay) overlay.remove();
    overlay = document.createElement('div');
    overlay.className = 'lomb-ov';
    ovMain = document.createElement('div'); ovMain.className = 'lomb-ov-main';
    overlay.append(ovMain);
    p.appendChild(overlay);
    ovText = null;
    hookHover(overlay);
    if (pick.items.length) renderPick();
  }

  // exprs: expressions found in this line ([{ from, to, title }] word indexes), highlighted too.
  function renderMain(text, exprs, key, cueIdx) {
    ovText = key;
    ovMain.textContent = '';
    ovMain.dataset.cue = cueIdx;                // which line this is, for phrase picks across lines
    let last = 0, wi = 0, host = ovMain, ex = null;
    const tokens = LombHeard.tokens(text);
    for (const m of text.matchAll(WORD_RE)) {
      const startEx = (exprs || []).find(x => x.from === wi);
      if (m.index > last) (startEx ? ovMain : host).append(text.slice(last, m.index));
      if (startEx) {
        ex = startEx;
        host = document.createElement('span');
        host.className = 'lomb-ex-ov';
        host.dataset.title = ex.title;
        ovMain.append(host);
      }
      const w = document.createElement('span');
      const noun = tokens[wi] ? tokens[wi].noun : null;
      w.className = 'lomb-w';
      w.dataset.n = nounMark(noun);
      w.dataset.wi = wi;
      if (tokens[wi] && tokens[wi].sound) w.dataset.sound = 1;
      w.textContent = m[0];
      markWord(w, cueIdx);
      host.append(w);
      last = m.index + m[0].length;
      if (ex && wi === ex.to) { host = ovMain; ex = null; }
      wi++;
    }
    if (last < text.length) ovMain.append(text.slice(last));
  }

  function setOverlay(main, cueIdx) {
    if (!overlay) return;
    if (hover.open) return;                   // keep the line steady while a definition is open
    const exprs = cueIdx >= 0 && S.expr ? S.expr[cueIdx] : null;
    const key = cueIdx + '|' + main + '|' + (exprs ? exprs.length : 0);
    if (ovText !== key) {
      renderMain(main, exprs, key, cueIdx);
      if (pick.items.length) {                // a phrase being picked: keep its words marked on every line
        markPicked();
        if (pick.tip) placeTip(pickAnchor(), pick.tip);
      }
    }
    overlay.classList.toggle('lomb-empty', !main);
  }

  // ---------- hover dictionary ----------
  // Hover a word: the video pauses and a definition appears (in English: the dictionary is the English Wiktionary).
  // Leaving the subtitles closes it and resumes playback if the hover paused it.
  // pinned: the word was clicked, so the box stays until a click elsewhere, Escape or play. quiet: a word under the
  // pointer that must not reopen its box (it was just closed by play or turned into a phrase).
  const hover = { open: false, timer: 0, span: null, next: null, exprEl: null, pausedByUs: false, tip: null, seq: 0, pinned: false, quiet: null };
  // "Part of: <expression> →" under a word's definition, when the word sits inside an expression.
  // It is first in the box: a word inside an expression mostly means what the expression means. Its meaning is filled in
  // once known (fillExpr): "Part of “auf keinen Fall”: under no circumstances →".
  const exprMeant = new Map();             // S.audio|title -> the expression's short meaning
  const exprLabel = title => { const m = exprMeant.get(S.audio + '|' + title); return m ? tr('box.partOfMeans', { title, meaning: m }) : tr('box.partOf', { title }); };
  const exprLink = (title, attr) => `<button class="lomb-expr-link lomb-expr-first" ${attr} data-title="${esc(title)}">${esc(exprLabel(title))} →</button>`;
  function fillExpr(box, title) {
    if (!box || !title || exprMeant.has(S.audio + '|' + title)) return;
    const lang = S.audio;
    lookupExpr(title).then(res => {
      const m = res && res.found ? (localOf(res) || {}).short || res.short : '';
      if (!m || lang !== S.audio) return;
      exprMeant.set(lang + '|' + title, m);
      box.querySelectorAll('[data-title]').forEach(b => { if (b.dataset.title === title) b.textContent = exprLabel(title) + (b.classList.contains('lomb-expr-link') ? ' →' : ''); });
    });
  }
  const lookingUp = () => `<div class="lomb-tip-muted">${esc(tr('box.looking'))}</div>`;
  const dictCache = new Map();

  function hookHover(ov) {
    // Open only when the pointer actually moves onto a word. When a new line is drawn
    // under a resting cursor, Chrome fires mouse events at the same position; those
    // must not count as a hover, or the video would pause at every new line.
    let lastX = null, lastY = null;
    ov.addEventListener('mousemove', e => {
      if (e.screenX === lastX && e.screenY === lastY) return;
      lastX = e.screenX; lastY = e.screenY;
      // The word under the pointer wins over the expression around it; the expression
      // opens from the gaps between its words or from the "Part of" link in the definition.
      const w = e.target.closest('.lomb-w') || e.target.closest('.lomb-ex-ov');
      if (w !== hover.quiet) hover.quiet = null;
      if (!w) { clearTimeout(hover.timer); hover.next = null; return; }
      // A clicked (fixed) word or a phrase being picked stays on screen: hovering other words opens nothing.
      if (!settings.hoverDict || hover.pinned || pick.items.length || w === hover.span || w === hover.next || w === hover.quiet) return;
      clearTimeout(hover.timer);
      hover.next = w;
      hover.timer = setTimeout(() => { hover.next = null; openWord(w); }, 120);
    });
    ov.addEventListener('mouseout', e => {
      if (e.target.closest('.lomb-w') || e.target.closest('.lomb-ex-ov')) { clearTimeout(hover.timer); hover.next = null; }
      if (!ov.contains(e.relatedTarget) && !hover.pinned) closeHover();
    });
    // Shift-click words to build a phrase (they may have gaps; the phrase keeps their order).
    // mousedown: keep shift-click from extending the browser's text selection.
    ov.addEventListener('mousedown', e => {
      if (e.shiftKey && e.target.closest('.lomb-w')) { e.preventDefault(); clearTextSelection(); }
    });
    ov.addEventListener('click', e => {
      const w = e.target.closest('.lomb-w');
      const el = w || e.target.closest('.lomb-ex-ov');
      if (!el || e.target.closest('.lomb-tip')) return;       // clicks elsewhere: see "click away" below
      e.preventDefault();
      e.stopPropagation();                                    // not a click on the video (YouTube would play / pause)
      if (e.shiftKey) { if (w) shiftPick(w); return; }
      clickWord(el);
    });
  }

  // Click a word (or the gap of a highlighted expression): its definition stays on screen and the word
  // stays highlighted, so more words can be shift-clicked onto it. A plain click ends a phrase being picked;
  // clicking the fixed word again lets it go.
  function clickWord(el) {
    clearTimeout(hover.timer); hover.next = null;
    const paused = pick.items.length && pick.paused;       // the phrase paused the video: the word keeps it paused
    if (pick.items.length) clearPick(false);
    if (hover.pinned && hover.span === el) { closeHover(); return; }
    if (!hover.open || hover.span !== el) openWord(el);
    if (paused && !hover.pausedByUs) hover.pausedByUs = true;
    hover.pinned = true;
    el.classList.add('picked');
  }

  // Shift-click. A word that is open (clicked or hovered) becomes the phrase's first word, as if it had been
  // shift-clicked too: its box closes and, if opening it paused the video, the phrase takes that over.
  function shiftPick(w) {
    const cue = ovMain ? Number(ovMain.dataset.cue) : -1;
    let seeded = false;
    if (hover.open) {
      const el = hover.span, paused = hover.pausedByUs, wasPinned = hover.pinned;
      hover.pausedByUs = false;
      closeHover(false);
      hover.quiet = w;                                       // don't reopen the hover box under the pointer
      if (wasPinned && !pick.items.length && el && el.isConnected) {
        const words = el.classList.contains('lomb-w') ? [el] : [...el.querySelectorAll('.lomb-w')];
        for (const x of words) toggleItem(pick.items, cue, x);
        seeded = pick.items.length > 0;
      }
      if (paused) pick.paused = true;
    }
    // Shift-clicking the word that was just clicked only turns it into the phrase's first word.
    if (seeded && pick.items.some(x => x.cue === cue && x.wi === Number(w.dataset.wi))) renderPick();
    else togglePick(w);
  }

  // Click away (anywhere but a subtitle word or one of their boxes): the fixed word and the phrase being
  // picked end. In the player (the video, its controls) YouTube's own click decides about playing; elsewhere
  // on the page the video plays again if Lomb paused it, as when the pointer leaves the subtitles.
  window.addEventListener('click', e => {
    if (!hover.pinned && !pick.items.length) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (overlay && overlay.contains(t) && t.closest('.lomb-w, .lomb-ex-ov, .lomb-tip')) return;
    const resume = !(t.closest('#movie_player') || (panel && panel.contains(t)));
    if (hover.pinned) closeHover(resume);
    if (pick.items.length) clearPick(resume);
  }, true);

  // The video starts playing (the play button, the space bar, a click on the video): the word box closes.
  // Media events don't bubble, so listen while they travel down (capture).
  document.addEventListener('play', e => {
    if (!hover.open || e.target !== getVideo()) return;
    hover.quiet = hover.span;                               // the pointer may still rest on the word
    hover.pausedByUs = false;
    closeHover(false);
  }, true);

  function clearTextSelection() {
    const s = window.getSelection();
    if (s && !s.isCollapsed) s.removeAllRanges();
  }

  // Each surface owns its marks. Scope by rendered cue and token index, never
  // by spelling (the same particle can occur twice in different roles).
  // muss … repariert werden, wird … machen, warte … auf, or the verb's own pieces
  // The places count from the start of the whole sentence (res.sent, see ctxOf): inLine counts them from the start of the line on screen.
  const inLine = (res, i) => res.sent ? i - res.sent.from : i;
  const lit = res => { const x = allLit(res); return x?.pair && res.sent ? { pair: x.pair.map(i => inLine(res, i)) } : x; };
  const allLit = res => res.chain ? { pair: res.chain.at } : res.here && res.here.pair.length > 1 ? res.here : res.needs && res.needs.pair ? res.needs : res.uses?.[0];
  function markVerbPair(owner, use) {
    for (const el of owner.marks || []) el.classList.remove('lomb-verb-pair');
    owner.marks = [];
    const span = owner.span;
    if (!use?.pair || !span?.isConnected || !use.pair.includes(Number(span.dataset.wi))) return;
    const row = span.closest('.lomb-row, .lomb-ov-main');
    if (!row) return;
    const marks = use.pair.map(i => row.querySelector(`[data-wi="${i}"]`)).filter(Boolean);           // the others are in the next piece of the sentence
    if (!marks.includes(span) || marks.length < Math.min(2, use.pair.length)) return;
    owner.marks = marks;
    for (const el of marks) el.classList.add('lomb-verb-pair');
  }

  function openWord(span) {
    if (!overlay || !span.isConnected) return;
    const v = getVideo();
    if (v && !v.paused) { v.pause(); hover.pausedByUs = true; }
    if (hover.span) hover.span.classList.remove('on', 'picked');
    hover.pinned = false;
    markVerbPair(hover);
    hover.span = span;
    hover.open = true;
    span.classList.add('on');
    if (!hover.tip) {
      hover.tip = document.createElement('div');
      hover.tip.className = 'lomb-tip';
      hover.tip.addEventListener('click', e => {
        if (e.target.closest('[data-expr]') && hover.exprEl && hover.exprEl.isConnected) {
          const pinned = hover.pinned;
          openWord(hover.exprEl);
          if (pinned) { hover.pinned = true; hover.span.classList.add('picked'); }      // a fixed box stays fixed
          return;
        }
        const meant = e.target.closest('[data-suggest]');
        if (meant && hover.span) { openSuggested(meant.dataset.suggest); return; }
        const flag = e.target.closest('[data-flag]');
        if (flag && hover.save && !flag.disabled) {
          hover.pinned = true; if (hover.span) hover.span.classList.add('picked');            // the bubble stays open for the note
          reportWord(flag, hover.save, hover.save.res.chain && hover.save.res.chain.word ? inLine(hover.save.res, hover.save.res.chain.main) : hover.span ? Number(hover.span.dataset.wi) : null);
          return;
        }
        if (reportNoteClick(e)) return;
        const b = e.target.closest('[data-save]');
        if (b && hover.save && !b.disabled) saveAndMark(b, hover.save);
      });
      overlay.appendChild(hover.tip);
    }
    const isExpr = span.classList.contains('lomb-ex-ov');
    const shown = span.textContent.replace(/^[-'’]+|[-'’]+$/g, '');
    const word = isExpr ? span.dataset.title : shown;
    // A word inside a highlighted expression: offer the expression as a link.
    hover.exprEl = isExpr ? null : span.closest('.lomb-ex-ov');
    const partOf = () => hover.exprEl ? exprLink(hover.exprEl.dataset.title, 'data-expr') : '';
    const seq = ++hover.seq;
    hover.tip.innerHTML = partOf() + `<div class="lomb-tip-word">${esc(word)}</div>` + lookingUp();
    placeTip(span);
    if (hover.exprEl) fillExpr(hover.tip, hover.exprEl.dataset.title);
    const ctx = isExpr ? {} : ctxOf(span, ovMain ? Number(ovMain.dataset.cue) : -1, hover.exprEl);
    const line = ovMain ? ovMain.textContent : '', look = () => isExpr ? lookupExpr(word) : lookup(word, S.audio, line, ctx);
    const draw = res => {
      if (seq !== hover.seq || !hover.tip) return false;
      markVerbPair(hover, lit(res));
      hover.tip.innerHTML = (isExpr && word.toLowerCase() !== shown.toLowerCase()
        ? `<div class="lomb-tip-form">${esc(tr('box.expression', { text: shown }))}</div>` : '') + (res.chain?.wish ? '' : partOf()) + renderDefinition(word, res, true);
      placeTip(span);
      const ci = ovMain ? Number(ovMain.dataset.cue) : -1;                     // the line on screen: the video may have stopped a moment into the next one
      const verb = res.chain && res.chain.word || shown;                       // "muss … repariert werden": Save and the flag are about repariert
      hover.save = Object.assign({ text: verb, words: tokenizeRaw(verb), res, cueIdx: ci >= 0 ? ci : null, source: 'overlay' }, piecesIn(res, line, verb));
      syncSaveBtn(hover.tip.querySelector('[data-save]'), hover.save);
      return ci >= 0 ? { cue: ci } : {};
    };
    look().then(res => {
      const at = draw(res);
      if (!at) return;
      logLookup(word, res, at.cue ?? null, 'overlay');
      whenTranslated(res, look, r => hover.tip && hover.tip.querySelector('.lomb-def-more:not([hidden])') ? true : draw(r));
    });
  }

  // Save keeps all the pieces that lit up ("ziehe mich um"); the flag stays with the word under the mouse.
  const piecesIn = (res, line, word) => { const p = LombSaved.piecesOf(res, LombHeard.words(res.sent ? res.sent.text : line)); return p ? Object.assign(p, { word, sent: res.sent }) : {}; };

  // A "Did you mean…?" word was clicked: the bubble shows that word, and Save saves it (with the line as it was written).
  function openSuggested(word) {
    const seq = ++hover.seq, cueIdx = hover.save ? hover.save.cueIdx : null;
    lookup(word, S.audio, '').then(res => {
      if (seq !== hover.seq || !hover.tip) return;
      hover.tip.innerHTML = renderDefinition(word, res, true);
      placeTip(hover.span);
      hover.save = { text: word, words: tokenizeRaw(word), res, cueIdx, source: 'overlay' };
      syncSaveBtn(hover.tip.querySelector('[data-save]'), hover.save);
      logLookup(word, res, cueIdx, 'overlay');
    });
  }

  // ---------- phrase picking: shift-click words in the overlay ----------
  // Picked words can have gaps ("take … into account") and can come from several lines: each
  // pick is remembered as { cue, wi, word } (line index, word index in the line), so the overlay
  // may move on to the next line (A / D, or playing) and the picks survive. The phrase is the
  // picks in line order. Saving goes through saveItem(), like any other saved item (phrase: true).
  const pick = { items: [], tip: null, res: null, paused: false, seq: 0 };
  const phraseCache = new Map();

  const pickWord = span => span.textContent.replace(/^[-'’]+|[-'’]+$/g, '');
  const byPos = (a, b) => a.cue - b.cue || a.wi - b.wi;
  const itemsText = items => items.map(x => x.word).join(' ');
  // The occurrence of a phrase: its first line (time, cue_idx) and, if it spans lines, the last one.
  const itemsSave = (items, res, source) => {
    const text = itemsText(items);
    return { text, words: tokenizeRaw(text), res, cueIdx: items[0].cue, cueEnd: items[items.length - 1].cue, source };
  };
  const pickText = () => itemsText(pick.items);
  const pickSave = () => itemsSave(pick.items, pick.res, 'overlay-phrase');

  // Add or remove one word. Returns false if the span is not a word of a known line.
  function toggleItem(items, cue, span) {
    const wi = Number(span.dataset.wi);
    if (!(cue >= 0) || !(wi >= 0)) return false;
    const k = items.findIndex(x => x.cue === cue && x.wi === wi);
    if (k >= 0) items.splice(k, 1);
    else { items.push({ cue, wi, word: pickWord(span) }); items.sort(byPos); }
    return true;
  }

  function togglePick(span) {
    const cue = ovMain ? Number(ovMain.dataset.cue) : -1;
    const first = !pick.items.length;
    if (!toggleItem(pick.items, cue, span)) return;
    if (first && pick.items.length) {
      const v = getVideo();
      if (v && !v.paused) { v.pause(); pick.paused = true; }
    }
    renderPick();
  }

  // Highlight the picked words of the line the overlay shows now.
  function markPicked() {
    if (!ovMain) return;
    const cue = Number(ovMain.dataset.cue);
    ovMain.querySelectorAll('.lomb-w').forEach(w =>
      w.classList.toggle('picked', pick.items.some(x => x.cue === cue && x.wi === Number(w.dataset.wi))));
  }

  // Forget phrase picks (their line indexes are stale). resume: play again if a pick paused the video.
  function dropPicks(resume) {
    if (resume && (pick.items.length || spick.items.length)) { clearPick(); clearSpick(); return; }
    for (const p of [pick, spick]) { p.items = []; p.res = null; p.paused = false; p.seq++; }
    if (pick.tip) { pick.tip.remove(); pick.tip = null; }
  }

  function clearPick(resume = true) {
    pick.items = []; pick.res = null; pick.seq++;
    markPicked();
    if (pick.tip) { pick.tip.remove(); pick.tip = null; }
    if (!resume) pick.paused = false;
    if (pick.paused) {
      pick.paused = false;
      const v = getVideo();
      if (v && v.paused) v.play().catch(() => {});
    }
  }

  async function savePick(btn) {
    const o = pickSave();
    btn.disabled = true;
    try {
      const rec = await saveItem(o);
      clearPick();                              // ready for the next phrase
    } catch (e) { btn.disabled = false; }
  }

  function lookupPhrase(text) {
    const key = S.audio + '|phrase|' + text.toLowerCase();
    if (phraseCache.has(key)) return Promise.resolve(phraseCache.get(key));
    const fail = () => finishLookup({ found: false, phrase: true, term: text, groups: [], lemma: null, lemmaGroups: [] });
    const net = { failed: false };
    return definitions(text, S.audio, net).then(async groups => {
      const res = await addLocal(finishLookup({ found: !!groups.length, phrase: true, term: text, groups, lemma: null, lemmaGroups: [] }), S.audio);
      if (!res.found && net.failed) res.failed = true;
      if (!noAnswer(res) && !res.late) phraseCache.set(key, res);
      return res;
    }, fail);
  }

  // The picked word shown on screen nearest the end of the phrase (to anchor the box), or the line.
  function pickAnchor() {
    const shown = [...ovMain.querySelectorAll('.lomb-w.picked')];
    return shown.length ? shown[shown.length - 1] : ovMain;
  }

  function renderPick() {
    if (!overlay) return;
    if (!pick.items.length) { clearPick(); return; }
    markPicked();
    if (!pick.tip) {
      pick.tip = document.createElement('div');
      pick.tip.className = 'lomb-tip lomb-pick-tip';
      pick.tip.addEventListener('click', e => {
        if (reportNoteClick(e)) return;
        const b = e.target.closest('[data-pick]');
        if (!b) return;
        if (b.dataset.pick === 'clear') clearPick();
        else if (b.dataset.pick === 'flag') { if (pick.res && !b.disabled) reportWord(b, pickSave(), pick.items[0].wi); }
        else if (pick.res && !b.disabled) savePick(b);
      });
      overlay.appendChild(pick.tip);
    }
    const text = pickText();
    const seq = ++pick.seq;
    const buttons = `<div class="lomb-sel-btns"><button class="lomb-save" data-pick="save" disabled>${esc(tr('box.savePhrase'))}</button>${flagBtn('data-pick="flag"', 'box.reportPhrase')}` +
      `<button class="lomb-icon" data-pick="clear">${esc(tr('box.clear'))}</button></div>` +
      `<div class="lomb-tip-hint">${esc(tr('box.pickHint'))}</div>`;
    pick.tip.innerHTML = `<div class="lomb-tip-word">${esc(text)}</div>` + lookingUp() + buttons;
    placeTip(pickAnchor(), pick.tip);
    lookupPhrase(text).then(res => {
      if (seq !== pick.seq || !pick.tip) return;
      pick.res = res;
      pick.tip.innerHTML = renderDefinition(text, res, false) + buttons;
      placeTip(pickAnchor(), pick.tip);
      const btn = pick.tip.querySelector('[data-pick="save"]');
      btn.disabled = !!res.stale;
      syncSaveBtn(btn, pickSave());
      syncFlag(pick.tip, pickSave());
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && hover.pinned) closeHover();
    if (e.key === 'Escape' && pick.items.length) clearPick();
    if (e.key === 'Escape' && spick.items.length) clearSpick();
  });

  // The tip sits above the whole subtitle line (centered on the word), never above just the word:
  // a long line wraps onto several rows, and a tip over a word on row 2 would cover the words of
  // row 1, so they could no longer be hovered or shift-clicked.
  function placeTip(span, tip = hover.tip) {
    if (!tip || !overlay || !span) return;
    const o = overlay.getBoundingClientRect(), r = span.getBoundingClientRect();
    const top = Math.min(r.top, ovMain ? ovMain.getBoundingClientRect().top : r.top);
    // Never out of the video: in a small player a long box is lower and scrolls.
    const v = getVideo(), room = top - Math.max(0, v ? v.getBoundingClientRect().top : 0) - 10;
    tip.style.boxSizing = 'content-box';
    tip.style.maxHeight = Math.min(window.innerHeight * 0.46, Math.max(54, room - 20)) + 'px';      // 20: the space around its text
    tip.classList.remove('tight');
    if (tip.scrollHeight > tip.clientHeight + 1) tip.classList.add('tight');       // little room: the meanings come first (since v0.76.0)
    const tw = tip.offsetWidth;
    let left = r.left - o.left + r.width / 2 - tw / 2;
    left = Math.max(-o.left + 8, Math.min(left, window.innerWidth - o.left - tw - 8));
    tip.style.left = left + 'px';
    tip.style.bottom = (o.bottom - top + 8) + 'px';
  }

  // resume: play again if opening the box paused the video.
  function closeHover(resume = true) {
    clearTimeout(hover.timer);
    hover.next = null;
    if (!hover.open) return;
    hover.open = false;
    hover.pinned = false;
    hover.seq++;
    if (hover.span) hover.span.classList.remove('on', 'picked');
    markVerbPair(hover);
    hover.span = null;
    if (hover.tip) { hover.tip.remove(); hover.tip = null; }
    if (!resume) hover.pausedByUs = false;
    if (hover.pausedByUs) {
      hover.pausedByUs = false;
      const v = getVideo();
      if (v && v.paused) v.play().catch(() => {});
    }
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const wikt = (kind, term) => new Promise(res => {
    try { chrome.runtime.sendMessage({ type: 'wikt', kind, term }, r => res(r || { status: 0, body: '' })); }
    catch (e) { res({ status: 0, body: '' }); }
  });
  // Wiktionary HTML carries non-text parts: inline <style> rules (".mw-parser-output …{…}"),
  // scripts and footnote markers. textContent would print them as words, so drop them first.
  const NON_TEXT = 'style, script, link, meta, sup.reference, .reference, .mw-ref, .noprint, .maintenance-line';
  const CSS_LEFTOVER = /(?:\.mw-parser-output[^{}]*\{[^{}]*\})+/g;
  const nodeText = n => {
    n.querySelectorAll(NON_TEXT).forEach(x => x.remove());
    return (n.textContent || '').replace(CSS_LEFTOVER, ' ').replace(/\s+/g, ' ').trim();
  };
  const htmlText = h => nodeText(new DOMParser().parseFromString(`<div>${h || ''}</div>`, 'text/html').body);
  const { FORM_OF } = LombGloss;

  // When the extension is reloaded or updated, pages that were already open lose their connection to it until
  // they are refreshed: no lookups, no saving, no logging.
  const isStale = () => { try { return !chrome.runtime.id; } catch (e) { return true; } };
  // A lookup that got no answer (not the same as "no entry"): never remembered, so the next try asks again.
  //   res.stale = this page must be refreshed, res.failed = the dictionary could not be reached
  const noAnswer = res => { if (!res.found && isStale()) res.stale = true; return !!(res.stale || res.failed); };

  // Look a word up: the offline dictionary first (core/dict.js, in the background worker; instant), live
  // Wiktionary when the language has no offline dictionary or the word is not in it.
  // line: the subtitle line the word is in (for "Ich halte mich ran." -> ranhalten).
  // ctx: for the reading chooser (core/reading.js, run in the background): { at, expr }, see ctxOf().
  // res: { found, term, groups, lemma, lemmaGroups, useLemma, formLine, formTag, short, uses? }
  //   uses (offline only): [{ word, pos, gloss, senses, base?, tag?, parts? }], one line each in the boxes
  async function lookup(word, lang, line, ctx = {}) {
    const key = 'off|' + !!ctx.continues + '|' + lang + '|' + word + '|' + (line || '') + '|' + (ctx.at ?? '') + '|' + (ctx.expr || '') + (ctx.sent ? '|' + ctx.sent.from + '|' + ctx.sent.text : '');
    if (dictCache.has(key)) return dictCache.get(key);
    const off = await offlineLookup(word, lang, line, ctx);
    const res = off && off.found ? fromOffline(off) : Object.assign({}, await lookupLive(word, lang));
    res.sent = off && off.found && ctx.sent || null;
    res.level = (off && off.level) || null;    // how common the word is (core/levels.js)
    if (!res.found) res.suggest = (off && off.suggest) || [];      // "Did you mean…?" words: [{ word, gloss }]
    res.late = !!(off && off.late);              // a translation was not ready: ask again next time
    if (!res.uses) await addLocal(res, lang);
    if (!noAnswer(res) && !res.late) dictCache.set(key, res);
    return res;
  }
  // The meaning in the user's language (core/meanings.js): the offline dictionary's answer already has it, per reading
  // (u.local). Adds it to a live lookup or an expression: res.local = { lang, short, src, full? }.
  const addLocal = (res, lang) => new Promise(done => {
    if (!res.found || !res.short || settings.nativeLang === 'en') { done(res); return; }
    const pos = res.phrase ? '' : ((res.useLemma ? res.lemmaGroups : res.groups)[0] || {}).pos || '';
    try {
      chrome.runtime.sendMessage({ type: 'local', lang, word: res.useLemma ? res.lemma : res.term, pos, gloss: res.short }, r => {
        if (!chrome.runtime.lastError && r) { if (r.local) res.local = r.local; if (r.late) res.late = true; }
        done(res);
      });
    } catch (e) { done(res); }
  });
  // A translation can take a few seconds, above all the first one: the box opens with the English meaning, and is drawn again
  // when the translation is there. again() looks the word up again; show(res) draws it, and returns false if the box is gone.
  const LATE_MS = [800, 1500, 3000, 6000, 10000];
  async function whenTranslated(res, again, show) {
    const lang = S.audio;
    for (const ms of LATE_MS) {
      if (!res.late) return;
      await new Promise(done => setTimeout(done, ms));
      if (lang !== S.audio || isStale()) return;
      const next = res.uses || !res.found ? await again() : await addLocal(Object.assign({}, res, { late: false }), lang);
      if ((!next.late || next.uses) && show(next) === false) return;
      res = next;
    }
  }
  const localOf = x => x && x.local && x.local.lang === settings.nativeLang ? x.local : null;
  // A reading (or a live lookup) as a record core/saved.js can show: with its meaning in the user's language.
  const shownAs = u => ({ parts: u.parts, base: u.base, list: u.list, self: u.self, lang: S.audio, short_gloss: u.gloss || u.short || '', gloss: LombSaved.isLiteral(u) ? LombSaved.partsFull(u.parts) : '', meanings: localOf(u) ? { [u.local.lang]: u.local } : null });
  // What the reading chooser needs from the page: which word of the line it is (as the line is split into words), and the
  // expression around it.
  // A line break can put a preposition at the end of a row, e.g. "kommt aus / Berlin".
  // Send only a continuation bit, not the next line, and distinguish it in the cache.
  function continuesAt(i) {
    const cue = S.cues[i], next = S.cues[i + 1];
    if (!cue || !next || S.audio !== 'de' || /[.,;:!?…]["'»”’)]*\s*$/u.test(cue.t)) return false;
    if (cue.whole && cue.whole === next.whole) return true;
    return next.s - cue.e <= 2 && !/^\s*(?:\[|♪|♫|[-–—]|(?:und|aber|oder|denn|sondern)\s)/iu.test(next.t);
  }
  const wholeAt = i => { const x = LombSentences.around(S.cues, i); return x && LombSaved.isSure(x.text) ? { ...x, goesOn: continuesAt(x.last) } : null; };
  // sent: the line is a piece of a long sentence: the dictionary gets the whole one (since v0.95.0), if its end is a real one, "ruft … | … an" is anrufen.
  const ctxOf = (span, cueIdx, exprEl) => ({ sent: wholeAt(cueIdx), continues: continuesAt(cueIdx), at: Number(span.dataset.wi), expr: exprEl && exprEl.isConnected ? exprEl.dataset.title || '' : '' });
  const offlineLookup = (word, lang, line, ctx = {}) => new Promise(done => {
    if (!lang) { done(null); return; }
    try {
      const s = ctx.sent, at = Number.isInteger(ctx.at) ? ctx.at + (s ? s.from : 0) : null;
      chrome.runtime.sendMessage({ type: 'dict', lang, word, continues: s ? s.goesOn : !!ctx.continues, line: s ? s.text : line || '', at, expr: ctx.expr || '' }, r => {
        if (chrome.runtime.lastError) { done(null); return; }
        done(r || null);
      });
    } catch (e) { done(null); }               // extension reloaded: this page's copy is stale
  });
  // Offline answer -> the same shape as a live lookup (so Save, Saved lists and the boxes work unchanged): core/saved.js.
  const fromOffline = LombSaved.fromOffline;

  // Live Wiktionary. Tries the word as written, lowercase and capitalized (German nouns).
  // Inflected forms also fetch their dictionary form.
  async function lookupLive(word, lang) {
    const key = lang + '|' + word;
    if (dictCache.has(key)) return dictCache.get(key);
    const tries = [...new Set([word, word.toLowerCase(), word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()])];
    const net = { failed: false };
    let res = { found: false, term: word, groups: [], lemma: null, lemmaGroups: [] };
    for (const t of tries) {
      const groups = await definitions(t, lang, net);
      if (groups.length) { res = { found: true, term: t, groups, lemma: null, lemmaGroups: [] }; break; }
    }
    // "kommt" = "third-person singular present of kommen": also show "kommen".
    // A form if ANY line is "… of <word>" with a real link: Wiktionary adds sub-lines that are only
    // case tags ("strong genitive plural"), so requiring every line to match missed most adjectives.
    if (res.found) {
      const defs = res.groups.flatMap(g => g.defs);
      const formDef = defs.find(d => FORM_OF.test(d.text) && d.link && d.link !== res.term);
      if (formDef) {
        res.lemma = formDef.link;
        res.formLine = formDef.text;
        res.lemmaGroups = (await definitions(res.lemma, lang)).filter(g => g.defs.some(d => LombGloss.isSense(d.text)));
      }
    }
    finishLookup(res);
    if (!res.found && net.failed) res.failed = true;
    if (!noAnswer(res)) dictCache.set(key, res);
    return res;
  }
  // The base word's meaning is shown when the word has no meaning of its own (only form-of lines and
  // grammar tags). Adds the short standard meaning line (`short`), see core/gloss.js.
  function finishLookup(res) {
    const own = res.groups.flatMap(g => g.defs).map(d => d.text);
    res.useLemma = !!(res.lemma && res.lemmaGroups.length && !own.some(LombGloss.isSense));
    res.formTag = res.useLemma ? LombGloss.formTag(res.formLine) : null;
    const senses = res.useLemma ? res.lemmaGroups.flatMap(g => g.defs).map(d => d.text) : own;
    res.short = res.found ? LombGloss.shortGloss(senses) : '';
    return res;
  }
  const meaningOf = res => res && res.found ? res.short : '';

  // -> [{ pos, defs: [{ text, link }] }]; net.failed is set when Wiktionary gave no answer at all
  async function definitions(term, lang, net = {}) {
    const r = await wikt('def', term);
    if (r.status === 200) {
      try {
        const j = JSON.parse(r.body);
        const groups = (j[lang] || []).map(g => ({
          pos: g.partOfSpeech || '',
          defs: (g.definitions || []).filter(d => d.definition).map(d => ({ text: htmlText(d.definition), link: defLink(d.definition) })),
        })).filter(g => g.defs.length);
        if (groups.length || r.status === 200) return groups;
      } catch (e) {}
    }
    if (r.status === 404) return [];
    // Fallback: read the language's section from the full page HTML.
    const h = await wikt('html', term);
    if (h.status !== 200) { if (h.status !== 404) net.failed = true; return []; }
    return parsePageHtml(h.body, langEnglish(lang));
  }

  // The word a definition line points to. In "first/third-person singular preterite of gehen" the first
  // links are grammar terms (title "Appendix:Glossary"), so prefer Wiktionary's form-of link and skip
  // links into other namespaces (Appendix:, Wiktionary:, Category:, …).
  function linkIn(root) {
    const a = root.querySelector('.form-of-definition-link a[title]') ||
      [...root.querySelectorAll('a[title]')].find(x => !/^[A-Za-z]+:/.test(x.getAttribute('title')));
    return a ? a.getAttribute('title').replace(/#.*$/, '') : null;
  }
  const defLink = html => linkIn(new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html').body);

  function parsePageHtml(html, languageName) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const h2 = [...doc.querySelectorAll('h2')].find(h => (h.id || h.textContent).trim().replace(/_/g, ' ') === languageName);
    if (!h2) return [];
    const section = h2.closest('section') || h2.parentElement;
    const groups = [];
    let pos = '';
    const walker = doc.createTreeWalker(section, NodeFilter.SHOW_ELEMENT);
    for (let n = walker.currentNode; n; n = walker.nextNode()) {
      if (/^H[3-5]$/.test(n.tagName)) pos = n.textContent.trim();
      if (n.tagName === 'OL' && !n.parentElement.closest('ol')) {
        const defs = [...n.children].filter(li => li.tagName === 'LI').map(li => {
          const clone = li.cloneNode(true);
          clone.querySelectorAll('ul, ol, dl, .HQToggle, .nyms').forEach(x => x.remove());
          return { text: nodeText(clone), link: linkIn(clone) };
        }).filter(d => d.text);
        if (defs.length) groups.push({ pos, defs });
      }
    }
    return groups;
  }

  // Nothing found: why, and for a single word what the captions may have meant. Auto-generated captions mishear words.
  function missHtml(res) {
    if (res.stale) return `<div class="lomb-tip-muted">${esc(tr('box.stale'))}</div><button class="lomb-icon lomb-refresh" data-lomb-refresh>${esc(tr('box.refresh'))}</button>`;
    const misheard = !res.failed && !res.phrase && S.track && S.track.kind === 'asr';
    return `<div class="lomb-tip-muted">${esc(tr(res.failed ? 'box.failed' : 'box.missing') + (misheard ? ' ' + tr('box.misheard') : ''))}</div>` + suggestHtml(res.suggest);
  }
  const brief = s => s.length <= 60 ? s : s.slice(0, 60).replace(/[\s,;:(]+\S*$/, '') + ' …';      // a definition in brackets
  const suggestHtml = list => !list || !list.length ? '' : '<div class="lomb-suggest">' + tr('html.box.meant', {
    list: list.map(s => `<button class="lomb-suggest-btn" data-suggest="${esc(s.word)}">${esc(s.word)}</button> (${esc(brief((localOf(s) || { short: s.gloss }).short))})`).join(` ${esc(tr('box.or'))} `) }) + '</div>';
  // Where a meaning in the user's language comes from, and a note if one is only in English. (Machine translations are
  // marked next to the meaning.)
  function sourceNote(res) {
    if (settings.nativeLang === 'en') return '';
    const same = settings.nativeLang === String(S.audio || '').split('-')[0];          // definitions in the video's own language
    const items = res.uses || [res], dict = items.find(u => localOf(u) && u.local.src === 'dict' && !LombSaved.isLiteral(u));
    const page = dict && (res.uses ? dict.nounBase || dict.base || dict.word : pageOf(res)).split(' + ').pop();
    const from = String(S.audio || '').split('-')[0];          // the translations are listed at the word in its own edition
    const notes = [dict && `<a class="lomb-tip-src" href="https://${from}.wiktionary.org/wiki/${encodeURIComponent(page)}" target="_blank" rel="noopener">Wiktionary (${from})</a>`,
      items.every(localOf) ? '' : same ? (items.some(localOf) ? '' : esc(tr('box.onlyEnglish'))) : esc(tr(res.late ? 'box.translating' : 'box.inEnglish') + (res.late || translatorReady() ? '' : '. ' + tr('box.getMt')))].filter(Boolean);
    return notes.length ? `<div class="lomb-tip-hint">${notes.join(' · ')}</div>` : '';
  }
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('[data-lomb-refresh]')) { e.stopPropagation(); location.reload(); }
  }, true);
  const wiktLink = page => `<a class="lomb-tip-src" href="https://en.wiktionary.org/wiki/${encodeURIComponent(page)}#${encodeURIComponent(langEnglish(S.audio).replace(/ /g, '_'))}" target="_blank" rel="noopener">Wiktionary</a>`;
  // "past of gehen": shown once under the word when it is the same for every reading of it. Otherwise
  // (lange = long, or a form of lang, or of langen) each reading's line says it.
  const nounOf = u => Object.assign({ lang: S.audio }, LombSaved.nounFields(u));       // the language decides the article: der / el
  const useNote = u => LombSaved.formNote(Object.assign({ text: u.word, base: u.base, base_alt: u.orBase, form_tag: u.tag, parts: u.parts, short_gloss: u.gloss }, nounOf(u)));
  function sharedNote(res) {
    if (!res.found) return '';
    if (!res.uses) return LombSaved.formNote({ text: res.term, base: res.useLemma ? res.lemma : null, form_tag: res.formTag });
    const notes = res.uses.map(useNote), [a, b] = res.uses;
    if (a.orBase && res.uses.length === 2 && b.base === a.orBase) return notes[0];     // "fui": preterite of ser · or ir
    return notes.every(n => n === notes[0]) ? notes[0] : '';
  }
  // One line per way the word can be read (offline lookups): "adverb · long; in a long time",
  // "adjective · form of lang · long; tall", "noun · shopkeeper + bridge (literal)", with the parts' fuller meanings on hover.
  const meansHtml = (u, max) => LombSaved.bulletsHtml(shownAs(u), max);
  const useLine = (u, note, max) => `<div class="lomb-use"${hoverTitle(u)}>` +
    `<span class="lomb-use-pos">${esc(posName(u.pos))}${note ? ', ' + esc(note) : ''}</span> ${meansHtml(u, max)}</div>`;
  const hoverTitle = u => { const text = LombSaved.hoverText(shownAs(u)); return text ? ` title="${esc(text)}"` : ''; };
  // Nouns spelled the same with different genders: each line says which one it is
  // ("der See: lake", "die See: sea").
  const genderLine = (u, max) => `<div class="lomb-use"${hoverTitle(u)}><span class="lomb-use-pos">${esc(posName(u.pos))}</span> ` +
    `${LombSaved.nounHtml(u.nounBase || u.word, { gender: u.gender, lang: S.audio })}${u.tag === 'plural' ? ` (${esc(tr('tag.plural'))})` : ''}: ${meansHtml(u, max)}</div>`;
  // small: the box next to the pointer. With two or more readings it has two meanings of each, so that it stays small.
  const usesMax = (res, small) => small && res.uses && res.uses.length > 1 ? 2 : 4;
  const usesHtml = (res, small) => {
    const max = usesMax(res, small);
    const byGender = new Set(res.uses.filter(u => u.gender).map(u => u.gender)).size > 1, shared = sharedNote(res);
    const which = u => shared && res.uses[0].orBase ? u.base : '';                     // the two verbs: each line says which one it is
    return res.uses.map(u => byGender && u.gender ? genderLine(u, max) : useLine(u, u.pair ? pairNote(u) : shared ? which(u) : useNote(u), max)).join('');
  };
  // The verb on top of a box with several pieces lit up: "umziehen", "sich umziehen", "acordarse". Its line below names only the form.
  const { pairName } = LombSaved;
  const pairNote = u => u.tag && u.tag !== 'infinitive' ? LombI18n.tag(u.tag) : '';
  // The word on top of a definition: a noun with its article, in the color of its gender.
  // Then the word's tier (1 … 5, or Rare), and under it what it is a form of.
  // What wird, würde, haría … do in this line (core/helpers.js): "will do", "would buy (not real)".
  const hereHtml = res => !res.here ? '' : `<div class="lomb-here">${esc(res.here.text)}${res.here.unreal ? ` <span>(${esc(tr('box.unreal'))})</span>` : ''}</div>`;
  // "Needs: auf + accusative" (core/preps.js)
  const needsHtml = res => !res.needs ? '' : `<div class="lomb-needs">${esc(LombPreps.text(res.needs.list))}</div>`;
  // "must be …" (core/chains.js), and below the meanings what looks almost the same: "Not muss … reparieren: must repair"
  const saysHtml = res => res.chain?.says ? `<div class="lomb-here">${res.chain.wish ? `<span lang="${esc(S.audio)}">${esc(res.chain.name)}</span>: ` : ''}${esc(res.chain.says)}</div>` : hereHtml(res);
  const notHtml = res => !res.chain?.not ? '' : `<div class="lomb-not">${tr('box.not', { a: `<b lang="${esc(S.audio)}">${esc(res.chain.not.name)}</b>`, b: esc(res.chain.not.says) })}</div>`;
  const chainHtml = (res, small) => `<div class="lomb-tip-word"><span lang="${esc(S.audio)}">${esc(res.chain.name)}</span>${LombLevels.badge(huntMark(res.term, res.level), undefined, true)}${LombLevels.examBadge(res.level)}</div>` + saysHtml(res) +
    `<div class="lomb-use"${hoverTitle(res.uses[0])}><span lang="${esc(S.audio)}">${esc(pairName(res.uses[0]))}</span>: ${meansHtml(res.uses[0], small ? 2 : 4)}</div>`;
  const headWord = (word, res) => {
    const pair = res.uses?.[0]?.pair ? res.uses[0] : null;
    return `<div class="lomb-tip-word">${LombSaved.nounHtml(pair ? pairName(pair) : word, res.uses && nounOf(res.uses[0]), true, true)}${LombLevels.badge(huntMark(word, res.level), undefined, true)}${LombLevels.examBadge(res.level)}</div>` + saysHtml(res) +
    (pair ? '' : LombSaved.formNoteHtml(sharedNote(res))) + needsHtml(res);
  };
  const stopCards = LombLevels.hoverCards(document, () => document.documentElement.hasAttribute('dark'));            // the card shown when hovering over a level badge
  const pageOf = res => res.uses ? (res.uses[0].base || res.term) : (res.useLemma ? res.lemma : res.term);

  // Hover bubbles (video and sidebar) and the video phrase box.
  function renderDefinition(word, res, withSave) {
    const saveBtn = withSave && !res.stale ? `<button class="lomb-save" data-save>${esc(tr('box.saveWord'))}</button>` + flagBtn('data-flag') : '';
    if (!res.found) return headWord(word, res) + missHtml(res) + (saveBtn ? `<div class="lomb-tip-foot">${saveBtn}</div>` : '');
    if (res.uses) {
      return (res.chain?.word ? chainHtml(res, true) : headWord(res.term, res) + usesHtml(res, true)) + notHtml(res) + sourceNote(res) +
        `<div class="lomb-tip-foot">${saveBtn}${wiktLink(pageOf(res))}</div>`;
    }
    // Live Wiktionary: the short standard meaning ("go; leave"), then the full definitions.
    const short = meaningOf(res);
    return headWord(res.term, res) +
      (short ? `<div class="lomb-tip-short"${hoverTitle(res)}>${meansHtml(res)}</div>` : '') + sourceNote(res) + definitionDetails(res, saveBtn);
  }

  // Everything under the meaning line: the form ("dative singular of Haus"), the base word's numbered
  // definitions, the Wiktionary link (and the Save button of the overlay tip, next to that link).
  function definitionDetails(res, saveBtn = '') {
    const list = groups => groups.slice(0, 2).map(g =>
      `<div class="lomb-tip-pos">${esc(posName(g.pos))}</div><ol>` +
      g.defs.slice(0, 3).map(d => `<li>${esc(d.text)}</li>`).join('') + `</ol>`).join('');
    let out;
    if (res.uses) {                            // offline: each reading's fuller definitions
      out = res.uses.filter(u => u.senses && u.senses.length).map(u =>
        `<div class="lomb-tip-pos">${esc(posName(u.pos))} · ${esc(u.base ? pairName(u) : u.word)}</div><ol>` +
        u.senses.map(s => `<li>${esc(s)}</li>`).join('') + `</ol>`).join('');
    } else {
      out = res.useLemma
        ? `<div class="lomb-tip-form">${esc(res.formLine || res.groups[0].defs[0].text)}</div>` +
          `<div class="lomb-tip-word lomb-tip-lemma">${esc(res.lemma)}</div>` + list(res.lemmaGroups)
        : list(res.groups);
    }
    // In the user's language: that dictionary's definitions first, then the English ones under their own heading.
    const local = (res.uses || [res]).filter(u => localOf(u) && u.local.src === 'dict').map(u => {
      const all = String(u.local.full || u.local.short).split(settings.nativeLang === S.audio ? ' · ' : '\n');       // LombMeanings.SEP
      return all.length > 1 ? `<ol>${all.map(d => `<li>${esc(d)}</li>`).join('')}</ol>` : `<div>${esc(all[0])}</div>`;
    });
    if (local.length) out = `<div class="lomb-tip-pos">${esc(langName(settings.nativeLang))}</div>${[...new Set(local)].join('')}<div class="lomb-tip-pos">${esc(langName('en'))}</div>` + out;
    return out + `<div class="lomb-tip-foot">${saveBtn}${wiktLink(pageOf(res))}</div>`;
  }

  // The flag next to Save: "something is wrong with this word" (core/reports.js). attr: data-flag (bubble) or data-sel="flag" (sidebar).
  // A phrase picked with Shift has one too (since v0.53.0): data-pick="flag" (video) or data-spick="flag" (sidebar).
  const flagBtn = (attr, name = 'box.report') => `<button class="lomb-icon lomb-flag" ${attr} title="${esc(tr(name))}" aria-label="${esc(tr(name))}">⚑</button>`;

  // Sidebar box (a clicked word, or a phrase being picked): the word and its meaning line(s) only.
  // The rest (form, numbered definitions, Wiktionary link) waits behind "More" (see moreToggle).
  function renderCompact(word, res) {
    if (!res.found) return `<div class="lomb-tip-word">${esc(word)}</div>` + missHtml(res);
    const more = `<div class="lomb-def-more" hidden>${definitionDetails(res)}</div>`;
    if (res.uses) return (res.chain?.word ? chainHtml(res) : headWord(word, res) + usesHtml(res)) + notHtml(res) + sourceNote(res) + more;
    const senses = (res.useLemma ? res.lemmaGroups : res.groups).flatMap(g => g.defs);
    const meaning = meaningOf(res) || (senses[0] && senses[0].text) || '';
    return `<div class="lomb-tip-word">${esc(word)}</div>` + LombSaved.formNoteHtml(sharedNote(res)) +
      (meaning ? `<div class="lomb-tip-short"${hoverTitle(res)}>${localOf(res) || res.short ? meansHtml(res) : esc(meaning)}</div>` : '') + sourceNote(res) + more;
  }
  // The "More" button for a box made by renderCompact (always: at least the Wiktionary link is behind it).
  const moreToggle = res => res && res.found ? `<button class="lomb-icon lomb-more-btn" data-more-def>${esc(tr('box.more'))}</button>` : '';

  // Each lookup is logged: looked-up words are a signal of unknown words.
  function logLookup(word, res, cueIdx, source) {
    if (!S.exp || res.stale || res.failed || isStale()) return;
    const v = getVideo();
    const vt = v ? r3(v.currentTime) : null;
    const i = cueIdx != null ? cueIdx : -1;
    const id = crypto.randomUUID();
    chrome.storage.local.set({
      [`l:${localDate()}:${id}`]: {
        schema: SCHEMA, rec: 'lookup', lookup_id: id, t: new Date().toISOString(), watched_on: localDate(),
        exp_id: S.exp.exp_id, content_id: S.exp.content_id, site: 'youtube', vid: S.vid,
        audio_lang: S.audio, word, entry: res.found ? res.term : null, lemma: res.lemma || null,
        found: !!res.found, phrase: !!res.phrase, source: source || 'overlay',
        vt, cue_idx: i >= 0 ? i : null, cue_text: i >= 0 && S.cues[i] ? S.cues[i].t : null,
      },
    }).catch(() => {});
  }

  // ---------- expressions (idioms) ----------
  // Wiktionary's idiom list for the video's language (e.g. "Category:German idioms") is
  // downloaded once a month and matched against each subtitle line. Matching uses the
  // fixed part of each idiom: placeholders (jemandem, etwas, sich…) are ignored, the
  // final verb only has to appear in some form (gehen -> geht), e.g.
  // "jemandem auf den Keks gehen" matches "Das geht mir auf den Keks."
  const PLACEHOLDER = /^(jemand|jemandem|jemanden|jemandes|jmdm?|jmdn|jmds|etwas|etw|sich|someone|something|one's|oneself|someone's)$/i;
  const IDIOM_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
  const idiomIndex = new Map();   // lang -> Map(firstCoreToken -> [idiom])
  const idiomLoading = new Map(); // lang -> Promise

  const clean = w => w.replace(/^[-'’]+|[-'’]+$/g, '');
  const tokenize = text => [...text.matchAll(WORD_RE)].map(m => m[0].toLowerCase().replace(/^[-'’]+|[-'’]+$/g, ''));

  // German strong / irregular verbs: stems that appear in their conjugated forms
  // (present, past, participle), so "verstanden" matches "verstehen" and "gab" matches "geben".
  const DE_STRONG = {
    gehen: ['geh', 'ging', 'gang'], stehen: ['steh', 'stand', 'stünd', 'ständ'], kommen: ['komm', 'kam', 'käm'],
    geben: ['geb', 'gib', 'gab', 'gäb'], nehmen: ['nehm', 'nimm', 'nahm', 'nomm', 'nähm'], sehen: ['seh', 'sieh', 'sah', 'säh'],
    haben: ['hab', 'hat', 'hätt'], sein: ['bin', 'bist', 'ist', 'sind', 'seid', 'war', 'wär', 'gewesen', 'sei'],
    werden: ['werd', 'wird', 'wirst', 'wurd', 'würd', 'geworden'], tun: ['tu', 'tat', 'tät'], lassen: ['lass', 'läss', 'ließ', 'lies'],
    fallen: ['fall', 'fäll', 'fiel'], halten: ['halt', 'hält', 'hielt'], ziehen: ['zieh', 'zog', 'zög'], bringen: ['bring', 'bracht', 'brächt'],
    denken: ['denk', 'dacht', 'dächt'], wissen: ['wiss', 'weiß', 'weis', 'wusst', 'wüsst'], werfen: ['werf', 'wirf', 'warf', 'worf', 'würf'],
    treffen: ['treff', 'triff', 'traf', 'träf', 'troff'], schlagen: ['schlag', 'schläg', 'schlug', 'schlüg'], tragen: ['trag', 'träg', 'trug', 'trüg'],
    liegen: ['lieg', 'lag', 'läg'], sitzen: ['sitz', 'saß', 'säß', 'sess'], finden: ['find', 'fand', 'fänd', 'fund'], binden: ['bind', 'band', 'bund'],
    springen: ['spring', 'sprang', 'sprung'], trinken: ['trink', 'trank', 'trunk'], sprechen: ['sprech', 'sprich', 'sprach', 'sproch'],
    brechen: ['brech', 'brich', 'brach', 'broch'], laufen: ['lauf', 'läuf', 'lief'], schießen: ['schieß', 'schoss', 'schöss'],
    fliegen: ['flieg', 'flog', 'flög'], reißen: ['reiß', 'riss'], beißen: ['beiß', 'biss'], greifen: ['greif', 'griff'],
    schneiden: ['schneid', 'schnitt'], steigen: ['steig', 'stieg'], bleiben: ['bleib', 'blieb'], schreiben: ['schreib', 'schrieb'],
    treiben: ['treib', 'trieb'], scheinen: ['schein', 'schien'], weisen: ['weis', 'wies'], fahren: ['fahr', 'fähr', 'fuhr', 'führ'],
    essen: ['ess', 'iss', 'aß', 'äß', 'gegessen'], fressen: ['fress', 'friss', 'fraß'], vergessen: ['vergess', 'vergiss', 'vergaß'],
    sterben: ['sterb', 'stirb', 'starb', 'storb'], helfen: ['helf', 'hilf', 'half', 'holf'], werben: ['werb', 'wirb', 'warb', 'worb'],
    stechen: ['stech', 'stich', 'stach', 'stoch'], schwimmen: ['schwimm', 'schwamm', 'schwomm'], singen: ['sing', 'sang', 'sung'],
    sinken: ['sink', 'sank', 'sunk'], stinken: ['stink', 'stank', 'stunk'], ringen: ['ring', 'rang', 'rung'], gewinnen: ['gewinn', 'gewann', 'gewonn'],
    beginnen: ['beginn', 'begann', 'begonn'], schließen: ['schließ', 'schloss', 'schlöss'], gießen: ['gieß', 'goss'], fließen: ['fließ', 'floss'],
    rufen: ['ruf', 'rief'], schlafen: ['schlaf', 'schläf', 'schlief'], braten: ['brat', 'brät', 'briet'], raten: ['rat', 'rät', 'riet'],
    stoßen: ['stoß', 'stöß', 'stieß'], hängen: ['häng', 'hing', 'hang'], heben: ['heb', 'hob', 'höb'], lügen: ['lüg', 'log', 'lög'],
    bitten: ['bitt', 'bat', 'bät', 'beten'], gelten: ['gelt', 'gilt', 'galt', 'golt'], laden: ['lad', 'läd', 'lud'],
    mögen: ['mag', 'mög', 'mocht', 'möcht'], können: ['kann', 'könn', 'konnt'], müssen: ['muss', 'müss', 'musst'], wollen: ['will', 'woll', 'wollt'],
    dürfen: ['darf', 'dürf', 'durft'], sollen: ['soll', 'sollt'], kennen: ['kenn', 'kannt'], nennen: ['nenn', 'nannt'], rennen: ['renn', 'rannt'],
    brennen: ['brenn', 'brannt'], senden: ['send', 'sandt'], wenden: ['wend', 'wandt'], schieben: ['schieb', 'schob', 'schöb'],
    frieren: ['frier', 'fror'], verlieren: ['verlier', 'verlor'], wiegen: ['wieg', 'wog'], biegen: ['bieg', 'bog'], lesen: ['les', 'lies', 'las', 'läs'],
    messen: ['mess', 'miss', 'maß'], streiten: ['streit', 'stritt'], leiden: ['leid', 'litt'], reiten: ['reit', 'ritt'], gleiten: ['gleit', 'glitt'],
  };
  const DE_PREFIXES = ['zurück', 'zusammen', 'weiter', 'heraus', 'herein', 'hinaus', 'vorbei', 'nieder', 'entgegen',
    'durch', 'unter', 'wider', 'über', 'fest', 'fort', 'hin', 'her', 'los', 'mit', 'nach', 'vor', 'weg', 'auf', 'aus', 'bei', 'ein',
    'ver', 'zer', 'ent', 'emp', 'miss', 'ab', 'an', 'be', 'er', 'ge', 'zu', 'um'];

  // Stems whose presence (anywhere in a word) counts as the idiom's verb being used.
  function verbStems(verb, lang) {
    const own = verb.replace(/(en|n)$/, '');
    const stems = new Set(own.length >= 3 ? [own] : []);
    if (lang === 'de') {
      let root = DE_STRONG[verb] ? verb : null;
      if (!root) for (const p of DE_PREFIXES) {
        const r = verb.slice(p.length);
        if (verb.startsWith(p) && r.length >= 3 && DE_STRONG[r]) { root = r; break; }
      }
      if (root) DE_STRONG[root].forEach(x => x.length >= 3 && stems.add(x));
      else {                                                   // regular verb with a prefix: its root stem
        for (const p of DE_PREFIXES) {
          const r = verb.slice(p.length).replace(/(en|n)$/, '');
          if (verb.startsWith(p) && r.length >= 3) { stems.add(r); break; }
        }
      }
    }
    return [...stems];
  }

  // A word counts as a form of the idiom's verb only if it is built like one: optional
  // prefixes (ge-, auf-, ver-…), then a stem, then a verb ending (geht, gegeben, verstanden,
  // isst, aßen, hätte). Matching the stem anywhere in a word made "Verhältnisse" (…iss…)
  // count as "isst", so "warm essen" underlined "warm für mitteleuropäische Verhältnisse".
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DE_VERB_PREFIX = `(?:${DE_PREFIXES.map(reEsc).join('|')}){0,3}`;
  const DE_VERB_ENDING = '(?:e|en|n|nd|end|t|et|st|est|te|tet|ten|test|ete|eten)?(?:e|en|em|er|es)?';
  function verbFormRe(stems, lang) {
    const alt = stems.map(reEsc).join('|');
    if (lang !== 'de') return new RegExp(`(?:${alt})`);    // other languages: stem anywhere in the word, as before
    return new RegExp(`^${DE_VERB_PREFIX}(?:${alt})${DE_VERB_ENDING}$`);
  }

  // ---- Spanish: the verb comes first ("echar de menos", "tomar el pelo") ----
  // Accents are ignored when comparing verb forms ("echándote").
  const ES_INFINITIVE = /^([a-záéíóúñü]*(?:ar|er|ir|ír))(?:se|les?|l[oa]s?|me|te)*$/;
  const ES_NOT_VERBS = new Set(['mar', 'aparte', 'tercer']);
  const ES_PLACEHOLDER = /^(alguien|algo|uno|su|sus|fulano)$/;
  const ES_STOP = new Set('a al ante con de del desde en entre por para sin sobre y o que se lo la el los las un una ya si sí ello no ni más'.split(' '));
  // Whole forms of the shortest verbs; stems of other irregular verbs (regular stems and vowel changes are worked out below).
  const ES_FORMS = {
    dar: 'd(?:oy|[aei]|as|amos|ais|an|iste|io|imos|isteis|ieron|es|emos|eis|en|ab.+|ar.*|ier.+|ies.+|ando|ad[oa]?s?)',
    ir: '(?:v(?:oy|a|as|amos|ais|an|ay.+|ete)|fu(?:i|e|iste|imos|isteis|eron|er.+|es.+)|iba.*|ir.*|yendo|ido)',
    ser: '(?:soy|eres|es|somos|sois|son|era.*|ser.*|sea.*|siendo|sido|fu(?:i|e|iste|imos|isteis|eron|er.+|es.+))',
    ver: 'v(?:eo|es|e|emos|eis|en|i|iste|io|imos|isteis|ieron|ei?a.*|er.*|ier.+|ies.+|iendo|ist[oa]s?)',
    haber: '(?:h(?:e|as|a|emos|an|ay.*|ab.*|ub.*))',
    estar: 'est(?:oy|as?|amos|ais|an|ab.+|uv.+|ar.*|e.*|ando|ado)',
    oír: '(?:oig.+|oy.+|o[ií].*)', reír: 'r[ií].*',
  };
  const ES_STEMS = {
    tener: ['teng', 'tuv', 'tendr'], poner: ['pong', 'pus', 'pondr', 'puest', 'pon'], hacer: ['hag', 'hic', 'hiz', 'har', 'hech', 'haz'], decir: ['dig', 'dij', 'dir', 'dich', 'dic', 'di'],
    venir: ['veng', 'vin', 'vendr', 'ven'], salir: ['salg', 'saldr', 'sal'], traer: ['traig', 'traj', 'tray'], caer: ['caig', 'cay'], saber: ['se', 'sup', 'sabr', 'sep'],
    poder: ['pud', 'podr'], querer: ['quis', 'querr'], morir: ['muert'], abrir: ['abiert'], romper: ['rot'], volver: ['vuelt'], escribir: ['escrit'], cubrir: ['cubiert'],
    valer: ['valg', 'valdr'], andar: ['anduv'], seguir: ['sig'], oler: ['huel'],
  };
  const ES_ENDING = '(?:o|as?|amos|ais|an|es?|emos|eis|en|i|imos|is|aste|asteis|aron|iste|io|isteis|ieron|eron|yo|yeron|aba(?:s|n|mos|is)?|ia(?:s|n|mos|is)?' +
    '|[aei]?r(?:e|as|an|a|emos|eis|ia(?:s|n|mos|is)?)?|(?:a|ie|e|ye)(?:r|s)[ae](?:s|n|mos|is)?|[aei]d|[aei]r|ando|iendo|yendo|endo|[ai]?d[oa]s?|[oa]s?)?';
  const ES_PRONOUNS = '(?:me|te|se|nos|os|les?|l[oa]s?){0,2}';
  function esVerbRe(verb) {
    const { plain } = LombLemmaEs, v = plain(verb);
    let alt = ES_FORMS[verb] || ES_FORMS[v];
    if (!alt) {
      const root = v.slice(0, -2), stems = new Set([root]);
      const last = root.match(/^(.*)([eou])([^aeiou]*)$/);                      // pensar: piens-, pedir: pid-, contar: cuent-, jugar: jueg-
      if (last) for (const x of { e: ['ie', 'i'], o: ['ue', 'u'], u: ['ue'] }[last[2]]) stems.add(last[1] + x + last[3]);
      for (const s of [...stems]) for (const [from, to] of [[/c$/, 'qu'], [/c$/, 'zc'], [/c$/, 'z'], [/z$/, 'c'], [/g$/, 'gu'], [/g$/, 'j'], [/gu$/, 'g']]) if (from.test(s)) stems.add(s.replace(from, to));
      (ES_STEMS[v] || []).forEach(x => stems.add(x));
      alt = `(?:${[...stems].map(reEsc).join('|')})${ES_ENDING}`;
    }
    const re = new RegExp(`^(?:${alt})${ES_PRONOUNS}$`);
    return { test: word => re.test(plain(word)) };
  }
  // c.near = how many words before the fixed part the verb may stand: "te echo mucho de menos", but "dar pena" only close together.
  function compileSpanish(title) {
    let toks = title.split(/\s+/).map(t => t.replace(/[.,;:!?¡¿„“"()]/g, '').toLowerCase()).filter(Boolean);
    if (toks.length > 2 && toks[0] === 'no') toks = toks.slice(1);              // "no ser para tanto"
    if (toks.length < 2) return null;
    const m = ES_NOT_VERBS.has(toks[0]) ? null : toks[0].match(ES_INFINITIVE), verb = m && m[1];
    let best = [], cur = [];
    for (const t of verb ? toks.slice(1) : toks) {
      if (ES_PLACEHOLDER.test(t)) { cur = []; continue; }
      cur.push(t);
      if (cur.length > best.length) best = cur.slice();
    }
    if (!best.length || best.join('').length < 3 || best.every(t => ES_STOP.has(t)) || (best.length === 1 && !verb)) return null;
    return { title, core: best, stems: [], verbRe: verb ? esVerbRe(verb) : null, needVerb: !!verb && best.length < 3, near: best.length === 1 ? 3 : VERB_SPAN };
  }

  function compileIdiom(title, lang) {
    if (lang === 'es') return compileSpanish(title);
    const toks = title.split(/\s+/).map(t => t.replace(/[.,;:!?„“"()]/g, '')).filter(Boolean);
    if (toks.length < 2) return null;
    let verb = null;
    const last = toks[toks.length - 1];
    // A final lower-case infinitive (≥4 letters) is the verb, matched in any conjugated form.
    if (/^[a-zäöüß]{2,}(en|ern|eln|n)$/.test(last)) verb = last.toLowerCase();
    const rest = verb ? toks.slice(0, -1) : toks;
    // longest run of fixed (non-placeholder) tokens
    let best = [], cur = [], bestEnd = -1;
    rest.forEach((t, i) => {
      if (PLACEHOLDER.test(t)) { cur = []; return; }
      cur.push(t.toLowerCase());
      if (cur.length > best.length) { best = cur.slice(); bestEnd = i; }
    });
    if (!best.length) return null;
    if (best.length === 1) {
      // One fixed word + a verb ("bei jemandem sein", "was wenn") matched almost any line.
      // Allow it only for a long word plus a real infinitive ("Gas geben"); otherwise the
      // verb must sit right after the word and is matched literally ("zu haben").
      const noun = /^[A-ZÄÖÜ]/.test(rest[bestEnd]);           // "Gas geben", "Schwein haben"
      const strong = verb && (best[0].length >= 4 || (noun && best[0].length >= 3)) &&
        ((verb.length >= 5 && /(en|ern|eln)$/.test(verb)) || (lang === 'de' && DE_STRONG[verb]));
      if (!strong) {
        if (!verb || bestEnd !== rest.length - 1) return null;
        return { title, core: [best[0], verb], stems: [], needVerb: false };
      }
    }
    const stems = verb ? verbStems(verb, lang) : [];
    return { title, core: best, stems, verbRe: stems.length ? verbFormRe(stems, lang) : null,
             needVerb: best.length < 3 && stems.length > 0 };
  }

  // Wiktionary lists merged into one expression list per language (deduplicated):
  // "<Language> multiword terms" (≈3,500 for German), plus its "idioms" and "phrases" sub-lists.
  // Wiktionary lists for the video's language, merged (an entry can be in several):
  //   multiword terms (≈3,500 German), idioms, phrases  -> expressions (orange underline)
  //   colloquialisms (≈4,200), slang (≈540), vulgarities -> multi-word ones are expressions too;
  //                                                         single words are left out (their dotted line went in v0.52.1)
  const EXPR_CATEGORIES = L => [
    { cat: `${L} multiword terms`, tag: 'phrase' }, { cat: `${L} idioms`, tag: 'idiom' },
    { cat: `${L} phrases`, tag: 'phrase' }, { cat: `${L} colloquialisms`, tag: 'colloquial' },
    { cat: `${L} slang`, tag: 'slang' }, { cat: `${L} vulgarities`, tag: 'vulgar' },
  ];
  const EXPR_CACHE_VER = 4;          // 4: German list ships with the extension (extension/lists/de.json)
  const BUNDLED_LISTS = new Set(['de', 'es']);
  const EXPR_RETRY_MS = 10 * 60 * 1000;       // after a failed download, try again in 10 minutes

  async function fetchCategory(cat) {
    const titles = [];
    let cont = '';
    for (let page = 0; page < 30; page++) {           // up to 15,000 entries per list
      let r = await wikt('cat', cat + '|' + cont);
      if (r.status !== 200) { await new Promise(res => setTimeout(res, 1500)); r = await wikt('cat', cat + '|' + cont); }
      if (r.status !== 200) return { titles, ok: false, status: r.status };
      let j; try { j = JSON.parse(r.body); } catch (e) { return { titles, ok: false, status: 'bad json' }; }
      for (const m of (j.query && j.query.categorymembers) || []) titles.push(m.title);
      cont = j.continue && j.continue.cmcontinue;
      if (!cont) break;
    }
    return { titles, ok: true };
  }

  async function loadIdioms(lang) {
    if (!lang) return null;
    const have = idiomIndex.get(lang);
    if (have && !(have.error && Date.now() - have.failedAt > EXPR_RETRY_MS)) return have;
    if (idiomLoading.has(lang)) return idiomLoading.get(lang);
    const p = (async () => {
      const key = 'idx:' + lang;
      let cached = null, bundled = false;
      if (BUNDLED_LISTS.has(lang)) {               // shipped with the extension: no download, never partial
        const r = await new Promise(res => chrome.runtime.sendMessage({ type: 'bundled', lang }, x => res(x || {})));
        try { if (r.status === 200) cached = JSON.parse(r.body); } catch (e) { cached = null; }
        if (cached && cached.entries) {
          cached.v = EXPR_CACHE_VER; cached.failed = []; bundled = true;
          chrome.storage.local.remove(key).catch(() => {});   // drop any old downloaded copy
        } else cached = null;
      }
      if (!cached) cached = (await chrome.storage.local.get(key))[key];
      const stale = !bundled && (!cached || cached.v !== EXPR_CACHE_VER || Date.now() - Date.parse(cached.fetched_at) > IDIOM_MAX_AGE_MS ||
        (cached.failed && cached.failed.length && Date.now() - Date.parse(cached.fetched_at) > EXPR_RETRY_MS));
      let error = null;
      if (stale) {
        const entries = {};                         // title -> [tags]
        const lists = {}, failed = [];
        for (const { cat, tag } of EXPR_CATEGORIES(langEnglish(lang))) {
          const r = await fetchCategory(cat);
          lists[cat] = r.titles.length;
          if (!r.ok) failed.push(`${cat} (${r.status})`);
          for (const t of r.titles) (entries[t] = entries[t] || []).includes(tag) || entries[t].push(tag);
        }
        if (Object.keys(entries).length) {
          cached = { v: EXPR_CACHE_VER, fetched_at: new Date().toISOString(), lang, lists, failed, entries };
          chrome.storage.local.set({ [key]: cached }).catch(() => {});
        } else {
          error = { key: 'side.exprDownload', vars: { list: failed.join(', ') } };
          if (!cached || cached.v !== EXPR_CACHE_VER) cached = null;   // keep an older good list if there is one
        }
      }
      const index = new Map();
      let n = 0;
      for (const [t, tags] of Object.entries((cached && cached.entries) || {})) {
        if (!/\s/.test(t)) continue;                // a single word is no expression
        const c = compileIdiom(t, lang);
        if (!c) continue;
        c.tags = tags;
        n++;
        const k = c.core[0];
        if (!index.has(k)) index.set(k, []);
        index.get(k).push(c);
      }
      index.total = cached ? Object.keys(cached.entries).length : 0;
      index.usable = n;
      index.lists = cached ? cached.lists : null;
      index.failed = cached ? cached.failed : null;
      index.error = error || (!cached ? { key: 'side.exprNone' } : null);
      index.failedAt = index.error ? Date.now() : 0;
      idiomIndex.set(lang, index);
      idiomLoading.delete(lang);
      return index;
    })();
    idiomLoading.set(lang, p);
    return p;
  }

  // -> [{ from, to, title, len }] word-index ranges (inclusive) over a token list.
  // verbToks: words around the match (this line and its neighbours) where the verb may appear.
  const VERB_SPAN = 5;                         // max words between the verb and the fixed words
  function matchTokens(toks, index, verbToks) {
    const out = [];
    const vt = verbToks || toks;
    toks.forEach((tok, i) => {
      for (const c of index.get(tok) || []) {
        if (i + c.core.length > toks.length) continue;
        if (!c.core.every((t, k) => toks[i + k] === t)) continue;
        if (c.needVerb && !(c.near ? toks.slice(Math.max(0, i - c.near), i) : vt).some(t => c.verbRe.test(t))) continue;
        let from = i, to = i + c.core.length - 1;
        // Highlight the verb too when it's in the same line, close to the fixed words:
        // "ich [verstehe nur Bahnhof]", "er hat [Gas gegeben]". The span covers the words between.
        if (c.verbRe) {
          let best = -1;
          for (let j = Math.max(0, from - VERB_SPAN); j <= Math.min(toks.length - 1, to + VERB_SPAN); j++) {
            if (j >= from && j <= to) continue;
            if (!c.verbRe.test(toks[j])) continue;
            if (best < 0 || Math.abs(j - i) < Math.abs(best - i)) best = j;
          }
          if (best >= 0) { from = Math.min(from, best); to = Math.max(to, best); }
        }
        out.push({ from, to, title: c.title, len: c.core.length + (to - from + 1 - c.core.length > 0 ? 1 : 0) });
      }
    });
    return out;
  }

  function keepLongest(list) {
    list.sort((a, b) => b.len - a.len || a.from - b.from);
    const taken = [];
    return list.filter(m => {
      if (taken.some(t => m.from <= t.to && m.to >= t.from)) return false;
      taken.push(m); return true;
    }).sort((a, b) => a.from - b.from);
  }

  // Per cue: expressions inside the line, plus ones that run on into the next line
  // (auto-generated subtitles often split sentences across lines).
  function findAllExpressions(cues, index) {
    const toks = cues.map(c => tokenize(c.t));
    const per = cues.map(() => []);
    if (!index || !index.size) return per;
    // Lines i and i+1 belong to one sentence if they're close in time and line i doesn't end
    // a sentence (auto-generated subtitles have no punctuation, so they always continue).
    const joined = i => i >= 0 && i < cues.length - 1 && cues[i + 1].s - cues[i].e <= 1.5 && !/[.!?…]["“”'»]?\s*$/.test(cues[i].t);
    const near = i => {                                // this line plus the rest of its sentence
      let v = toks[i];
      if (joined(i - 1)) v = toks[i - 1].concat(v);
      if (joined(i)) v = v.concat(toks[i + 1]);
      return v;
    };
    toks.forEach((t, i) => { per[i].push(...matchTokens(t, index, near(i))); });
    for (let i = 0; i < cues.length - 1; i++) {
      const a = toks[i], b = toks[i + 1];
      if (!a.length || !b.length || !joined(i)) continue;
      const window = (joined(i - 1) ? toks[i - 1] : []).concat(a, b, joined(i + 1) ? toks[i + 2] : []);
      for (const m of matchTokens(a.concat(b), index, window)) {
        if (m.from < a.length && m.to >= a.length) {           // crosses the line break
          per[i].push({ from: m.from, to: a.length - 1, title: m.title, len: m.len });
          per[i + 1].push({ from: 0, to: m.to - a.length, title: m.title, len: m.len });
        }
      }
    }
    return per.map(keepLongest);
  }

  async function markExpressions() {
    const lang = S.audio;
    const index = await loadIdioms(lang);
    if (lang !== S.audio || !index) return;
    S.exprList = { total: index.total, usable: index.usable, error: index.error, failed: index.failed };
    S.exprIndex = index;
    S.expr = findAllExpressions(S.cues, index);
    renderPanelHeader();
    if (!panelList) return;
    // Only the lines with an idiom are drawn again, not the whole list.
    panelRows.forEach((row, i) => { if (row.querySelector('.lomb-ex') || S.expr[i] && S.expr[i].length) row.querySelector('.lomb-x').replaceWith(rowText(i, true)); });
    markSpicked();
  }

  // ---------- saved words / phrases ----------
  // s:<lang>:<form> -> one saved word form or phrase (see core/saved.js). Saving it again
  // from another line adds that sighting to the same record instead of a new row.
  // o: { text, words, res, cueIdx, cueEnd?, source }. A phrase picked across lines has cueEnd
  // (its last line); its cue_text is the lines from first to last, joined.
  function sighting(o) {
    const ci = o.cueIdx, s = ci != null && S.cues[ci] ? sentenceOf(ci, o.cueEnd) : null;
    // The pieces of a verb, counted in the sentence -> those in the line on screen.
    const same = s && o.sent && o.sent.text === s.text, n = same ? LombHeard.words(S.cues[ci].t).length : 0;
    const at = same ? o.at.map(i => i - s.from).filter(i => i >= 0 && i < n) : o.at;
    return {
      t: new Date().toISOString(), source: o.source,
      content_id: S.exp ? S.exp.content_id : 'youtube:' + S.vid, vid: S.vid,
      title: (S.exp && S.exp.title) || document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, ''),
      exp_id: S.exp ? S.exp.exp_id : null,
      vt: ci != null && S.cues[ci] ? r3(S.cues[ci].s) : null, at, ...(s ? { sentence: same ? { ...s, at: o.at } : s } : {}),
      cue_idx: ci, cue_text: ci != null && S.cues[ci] ? linesText(ci, o.cueEnd) : null,
    };
  }
  const MAX_CUE_LINES = 4;
  // The whole sentence of a line (of both, for a phrase over two), when the line is only a piece of it: { text, from }, else null.
  function sentenceOf(first, last) {
    const a = LombSentences.around(S.cues, first), own = a && { text: a.text, from: a.from };
    if (last == null || last <= first || a && a.last >= last) return own;
    const whole = i => { const x = LombSentences.around(S.cues, i); return x ? { t: x.text, next: x.last + 1 } : { t: S.cues[i] ? S.cues[i].t : '', next: i + 1 }; };
    const all = [];
    if (last - first < MAX_CUE_LINES) for (let i = first; i <= last;) { const x = whole(i); all.push(x.t); i = x.next; }
    const text = all.length ? all.join(' ') : whole(first).t + ' … ' + whole(last).t;
    return text === linesText(first, last) ? null : { text, from: a ? a.from : 0 };
  }
  function linesText(first, last) {
    if (last == null || last <= first) return S.cues[first].t;
    const t = i => (S.cues[i] ? S.cues[i].t : '');
    if (last - first < MAX_CUE_LINES) {
      const out = [];
      for (let i = first; i <= last; i++) out.push(t(i));
      return out.join(' ');
    }
    return t(first) + ' … ' + t(last);        // far-apart lines: just the ends
  }
  // What a lookup says about a saved item. gloss = the first two full definitions (kept as before);
  // short_gloss = the short standard meaning ("go; leave"); base + form_tag = the note under the word ("past of gehen").
  // The fields a saved record keeps from a lookup (core/saved.js; also used by the dashboard's Save in Suggested words).
  const glossFields = res => LombSaved.fieldsOf(res, settings.nativeLang);
  async function saveItem(o) {
    const item = Object.assign({ text: o.text, words: o.words, lang: S.audio, phrase: o.words.length > 1 && !o.at, meaning_lang: 'en' }, glossFields(o.res));
    const key = LombSaved.savedKey(S.audio, o.text, !!o.at);
    const cur = (await chrome.storage.local.get(key))[key];
    const sg = sighting(o), had = sightingIn(cur, o, sg);
    const rec = LombSaved.upsertSaved(cur, item, had ? { ...sg, cue_text: had.cue_text } : sg);
    await chrome.storage.local.set({ [key]: rec });
    if (LombSaved.needsMeaning(rec, settings.nativeLang)) chrome.runtime.sendMessage({ type: 'fillMeanings' }, () => void chrome.runtime.lastError);
    else if (LombSaved.needsTranslation(rec, settings.nativeLang)) chrome.runtime.sendMessage({ type: 'phraseSaved', key }, () => void chrome.runtime.lastError);
    return rec;
  }
  // The sighting of this very moment, or null. Since v0.96.0 a line can get its signs, and another beginning and end, after a word was saved from it.
  function sameMoment(o, line, t) {
    const i = o.cueIdx, c = i != null && S.cues[i];
    if (!c) return false;
    const inLine = LombHeard.words(c.t), pieces = o.at && (sighting(o).at || []).map(k => inLine[k]).filter(Boolean);      // a verb: its pieces here, "ruft", not "anrufen"
    return LombPunctuate.sameMoment(S.cues, i, Math.max(i, o.cueEnd || 0), pieces && pieces.length ? pieces : o.words || [o.word || o.text], line, t);
  }
  function sightingIn(rec, o, sg) {
    if (!LombSaved.isMerged(rec)) return null;
    const from = x => x.exp_id || x.vid || '';
    return rec.occurrences.find(x => LombSaved.occId(x) === LombSaved.occId(sg)) || rec.occurrences.find(x => from(x) === from(sg) && sameMoment(o, x.cue_text, x.vt)) || null;
  }
  // Save button: "☆ Save", or "★ Saved · 2×" once the form is saved. If this line is not one of
  // its sightings yet, the button stays clickable and adds it ("+ this line").
  async function syncSaveBtn(btn, o) {
    if (!btn || !o) return;
    syncFlag(btn.parentElement, o);
    const key = LombSaved.savedKey(S.audio, o.text, !!o.at);
    let rec;
    try { rec = (await chrome.storage.local.get(key))[key]; } catch (e) { return; }
    if (!btn.isConnected) return;
    showSaveState(btn, rec, o);
  }
  function showSaveState(btn, rec, o) {
    const n = rec ? (LombSaved.isMerged(rec) ? rec.save_count : 1) : 0;
    const here = !!sightingIn(rec, o, sighting(o));
    btn.classList.toggle('done', n > 0);
    btn.disabled = !!here;
    btn.textContent = !n ? tr('box.saveWord') : tr('box.saved', { n }) + (here ? '' : tr('box.addLine'));
    btn.title = tr(!n ? 'box.saveTip' : here ? 'box.savedHere' : 'box.savedElsewhere');
  }
  // Saved items from before v0.11 have no short meaning line. Look them up again in the background,
  // at most 5 a minute, and fill in base + form tag + short_gloss. A word Wiktionary does not answer
  // for (offline, not found) is left for the next page load. Lists show the full gloss until then.
  const BACKFILL_GAP = 12000;
  async function backfillShortGloss() {
    let queue;
    try {
      const all = await chrome.storage.local.get(null);
      queue = Object.keys(all).filter(k => k.startsWith('s:') && LombSaved.isMerged(all[k]) && all[k].short_gloss == null);
    } catch (e) { return; }
    for (const key of queue) {
      await new Promise(r => setTimeout(r, BACKFILL_GAP));
      if (!chrome.runtime || !chrome.runtime.id) return;           // extension reloaded: this copy is stale
      if (!settings.enabled) continue;
      try {
        const rec = (await chrome.storage.local.get(key))[key];
        if (!rec || rec.short_gloss != null) continue;              // done meanwhile (another tab, a new save)
        let res;
        if (rec.phrase) {                                            // expressions: their list title (entry)
          const term = rec.entry || rec.text, groups = await definitions(term, rec.lang);
          res = await addLocal(finishLookup({ found: groups.length > 0, phrase: true, term, groups, lemma: null, lemmaGroups: [] }), rec.lang);
        } else res = await lookup(rec.text, rec.lang);
        if (!res.found) continue;
        const f = glossFields(res);
        if (rec.gloss && LombSaved.isLiteral(f)) continue;           // a real definition is better than the parts' meanings
        const now = (await chrome.storage.local.get(key))[key];
        if (!now || now.short_gloss != null) continue;
        const next = Object.assign({}, now, {
          base: f.base, form_tag: f.form_tag, short_gloss: f.short_gloss,
          gloss: now.gloss || f.gloss, entry: now.entry || f.entry,
        }, f.meanings && !now.meanings ? { meanings: f.meanings } : {});
        await chrome.storage.local.set({ [key]: Object.assign(next, LombSaved.partsUpdate(next, f)) });
      } catch (e) {}
    }
  }
  setTimeout(backfillShortGloss, 15000);

  // ---------- word reports (core/reports.js, since v0.29.0) ----------
  // The flag saves a report at once (the word, its line, what the box showed); then a row of reasons, a field for a note,
  // and "Unflag". A flag that is on (this word in this line was reported) takes the report back, with Undo.
  // o: as for saving ({ text, res, cueIdx, … }); wi: which word of the line it is, if known.
  let reportMap = {};
  const syncBoxes = () => { if (hover.tip && hover.save) syncFlag(hover.tip, hover.save); if (pick.tip && pick.res && pick.items.length) syncFlag(pick.tip, pickSave());
    if (panelSel && spick.items.length) { if (spick.res) syncFlag(panelSel, spickSave()); } else if (panelSel && S.sel && S.selRes) syncFlag(panelSel, selSave()); };
  chrome.storage.local.get('reports').then(r => { reportMap = r.reports || {}; syncBoxes(); }).catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.reports) { reportMap = changes.reports.newValue || {}; syncBoxes(); } });
  const flagWord = o => LombSaved.flagWord(o.word || o.text, o.res && o.res.uses && o.res.uses[0]);
  const reportFor = o => { const at = w => LombReports.inLine(reportMap, S.audio, w, S.vid, sighting(o).cue_text || '') || LombReports.ofWord(reportMap, S.audio, w).find(r => r.where === 'box' && r.vid === S.vid && sameMoment(o, r.line, r.t)); return o && (at(flagWord(o)) || at(o.word || o.text)); };      // flagged as a phrase before v0.75.0
  function syncFlag(root, o) {
    const btn = root.querySelector('.lomb-flag'); if (!btn) return;
    const on = !!reportFor(o), label = tr(on ? 'box.unreport' : LombReports.isWord(flagWord(o)) ? 'box.report' : 'box.reportPhrase');
    btn.classList.toggle('on', on); btn.title = label; btn.setAttribute('aria-label', label);
  }
  const sendReport = msg => new Promise(done => chrome.runtime.sendMessage(Object.assign({ type: 'report' }, msg), x => done(chrome.runtime.lastError ? null : x)));
  // The box under the button row (one at a time).
  function reportBox(btn) {
    const row = btn.closest('.lomb-tip-foot, .lomb-sel-btns') || btn.parentElement, next = row.nextElementSibling;
    if (next && next.classList.contains('lomb-rep')) next.remove();
    const box = document.createElement('div');
    box.className = 'lomb-rep';
    row.after(box);
    return box;
  }
  async function reportWord(btn, o, wi) {
    if (!o || !o.res) return;
    btn.disabled = true;
    const old = reportFor(o);
    if (old) { await unflag(btn, old); btn.disabled = false; return; }
    const sg = sighting(o), v = getVideo(), line = sg.cue_text || '';
    // A word of a verb can be in the next piece of the sentence (since v0.95.0): then the first place of the flagged word counts.
    const at = Number.isInteger(wi) && wi >= 0 && wi < LombHeard.words(line).length ? wi : LombHeard.words(line).findIndex(x => LombHeard.wordKey(x) === LombHeard.wordKey(o.word || o.text));
    const report = { lang: S.audio, word: flagWord(o), where: 'box', line, at_word: at >= 0 ? at : null, shown: LombReports.shownOf(o.res, usesMax(o.res, !!btn.closest('.lomb-tip'))),
      vid: S.vid, title: sg.title, t: v ? r3(v.currentTime) : sg.vt };
    const r = await sendReport({ op: 'add', report });
    btn.disabled = false;
    if (!r || !r.ok) { reportBox(btn).textContent = tr('box.reportFail'); return; }
    reportMap = Object.assign({}, reportMap, { [r.id]: r.report });
    syncBoxes();
    askReason(btn, r.report, r.ask);
  }
  // ask: first the question whether flags may be sent to the Lomb team (core/flag_send.js, since v0.37.0), alone, so that it fits
  // a small player; the reasons come after the answer (said: what the answer means).
  function askReason(btn, rep, ask, said) {
    const box = reportBox(btn);
    box.dataset.rep = rep.id;
    if (ask) {
      box.innerHTML = `<div class="lomb-rep-msg"><span>⚑ ${esc(tr('flags.saved'))}</span><button class="lomb-icon" data-rep-off>${esc(tr('box.unflag'))}</button></div>` +
        `<div class="lomb-rep-ask"><b>${esc(tr('flags.ask'))}</b><p>${esc(tr('flags.what'))}</p><div class="lomb-rep-row">` +
        `<button class="lomb-icon" data-rep-send="yes">${esc(tr('flags.yes'))}</button><button class="lomb-icon" data-rep-send="no">${esc(tr('flags.no'))}</button></div></div>`;
      return;
    }
    box.innerHTML = `<div class="lomb-rep-msg"><span>⚑ ${esc(tr('box.reported'))}</span><button class="lomb-icon" data-rep-off>${esc(tr('box.unflag'))}</button></div>` +
      `<div class="lomb-rep-row">${LombReports.reasonsFor(rep.word).map(x => `<button class="lomb-icon${rep.reason === x ? ' on' : ''}" data-rep-why="${x}" aria-pressed="${rep.reason === x}">${esc(tr('rep.' + x))}</button>`).join('')}</div>` +
      `<div class="lomb-rep-row"><input class="lomb-rep-note" maxlength="1000" placeholder="${esc(tr('box.reportHint'))}">` +
      `<button class="lomb-icon" data-rep-ok>${esc(tr('box.reportOk'))}</button></div>` +
      (said || !LombReports.isWord(rep.word) ? `<div class="lomb-rep-said">${esc(said || tr('rep.phraseHere'))}</div>` : '');
    // Keys typed here are not YouTube's shortcuts (k = pause, f = full screen, …). Enter adds the note.
    const input = box.querySelector('input');
    for (const type of ['keydown', 'keyup', 'keypress']) input.addEventListener(type, e => {
      e.stopPropagation();
      if (type === 'keydown' && e.key === 'Enter') { e.preventDefault(); sendNote(box); }
    });
  }
  async function unflag(btn, rep) {
    const r = await sendReport({ op: 'remove', id: rep.id });
    if (!r || !r.ok) return;
    reportMap = LombReports.remove(reportMap, rep.id);
    syncBoxes();
    const box = reportBox(btn);
    box.innerHTML = `<div class="lomb-rep-msg"><span>${esc(tr('box.unflagged'))}</span><button class="lomb-icon">${esc(tr('undo'))}</button></div>`;
    box.querySelector('button').onclick = async e => {
      e.stopPropagation();
      const b = await sendReport({ op: 'add', report: r.report, undone: true });
      if (b && b.ok) { reportMap = Object.assign({}, reportMap, { [b.id]: b.report }); syncBoxes(); askReason(btn, b.report); }
    };
  }
  function sendNote(box) {
    const input = box.querySelector('.lomb-rep-note'), note = input ? input.value.trim() : '';
    if (!box.dataset.rep) return;
    if (note) sendReport({ op: 'note', id: box.dataset.rep, note });
    box.innerHTML = `<div class="lomb-rep-msg">⚑ ${esc(tr('box.reportNoted'))}</div>`;
  }
  // A click in the report box (in the bubble or the sidebar box). true: the click was for it.
  function reportNoteClick(e) {
    const box = e.target.closest('.lomb-rep');
    if (!box) return false;
    const why = e.target.closest('[data-rep-why]'), send = e.target.closest('[data-rep-send]');
    if (send) {
      const on = send.dataset.repSend === 'yes';
      chrome.runtime.sendMessage({ type: 'flagAnswer', on }, () => void chrome.runtime.lastError);
      const btn = box.previousElementSibling && box.previousElementSibling.querySelector('.lomb-flag'), rep = reportMap[box.dataset.rep];
      if (btn && rep) askReason(btn, rep, false, tr(on ? 'flags.thanks' : 'flags.kept'));
    } else if (e.target.closest('[data-rep-ok]')) sendNote(box);
    else if (e.target.closest('[data-rep-off]')) {
      const btn = box.previousElementSibling && box.previousElementSibling.querySelector('.lomb-flag'), rep = reportMap[box.dataset.rep];
      if (btn && rep) unflag(btn, rep);
    } else if (why) {
      const on = !why.classList.contains('on');           // a second click takes the reason back
      for (const b of box.querySelectorAll('[data-rep-why]')) { b.classList.toggle('on', on && b === why); b.setAttribute('aria-pressed', on && b === why); }
      sendReport({ op: 'reason', id: box.dataset.rep, reason: on ? why.dataset.repWhy : null });
      if (on && why.dataset.repWhy === 'other') box.querySelector('.lomb-rep-note').focus({ preventScroll: true });
    }
    return true;
  }

  async function saveAndMark(btn, o) {
    btn.disabled = true;
    try { showSaveState(btn, await saveItem(o), o); }
    catch (e) { btn.disabled = false; }
  }

  // ---------- UI: transcript panel (docked or floating, draggable) ----------
  const showsUi = () => ovOn() || sbOn();
  const wantsTrack = () => showsUi() || (chill() && !!settings.enabled);      // Chill: the captions are read, not shown
  let drag = null, resizeObs = null, resizeTimer = 0;

  function dockHost() {
    return document.querySelector('#secondary-inner') || document.querySelector('#secondary');
  }

  function ensurePanel() {
    const floating = !!settings.panelFloat;
    const host = floating ? document.body : dockHost();
    if (!host) return;
    if (!panel) buildPanel();
    if (panel.parentElement !== host) {
      if (floating) document.body.appendChild(panel); else host.prepend(panel);
    }
    placePanel();
  }

  function buildPanel() {
    panel = document.createElement('div');
    panel.className = 'lomb-panel';
    panelHead = document.createElement('div');
    panelHead.className = 'lomb-head';
    panelList = document.createElement('div');
    panelList.className = 'lomb-list';
    panelSel = document.createElement('div');
    panelSel.className = 'lomb-selbox';
    panelSaved = document.createElement('div');
    panelSaved.className = 'lomb-savedlist';
    const body = document.createElement('div');
    body.className = 'lomb-body';         // fixed-height area shared by Transcript and Saved
    body.append(panelSel, panelList, panelSaved);
    panel.append(panelHead, body);

    // Click a word or an underlined expression = definition + Save; click the time = jump there.
    // A word inside an expression opens the word; the expression is a "Part of" link away.
    panelList.addEventListener('scrollend', settle);      // the lines on the way had a guessed height
    for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) panelList.addEventListener(type, () => { aim = null; }, { passive: true });
    panelList.addEventListener('click', e => {
      const t = e.target.closest('[data-tr]'), again = e.target.closest('[data-tr-again]');
      if (t) { toggleTr(Number(t.dataset.tr)); return; }
      if (again) { const i = Number(again.dataset.trAgain); if (S.cues[i]) askTr(i); return; }
      const w = e.target.closest('.lomb-sw') || e.target.closest('.lomb-ex');
      if (w && e.shiftKey && w.classList.contains('lomb-sw')) { clearTimeout(side.timer); closeSideTip(); toggleSpick(w); return; }   // phrase picking
      if (w) { selectItem(w); return; }
      // A shift-click that misses a word (the space beside it, the time) is a missed pick:
      // don't jump the video to that line and start it playing.
      if (e.shiftKey) return;
      const row = e.target.closest('.lomb-row');
      if (row) seekToCue(Number(row.dataset.i));
    });
    // Shift-click normally extends the browser's text selection (a blue band across the transcript).
    // Stop that on words only, so picking a phrase marks just the picked words.
    // The translate buttons: Enter and Space press them and don't reach YouTube. A mouse click leaves the focus where it was,
    // so that Space still pauses the video afterwards.
    for (const type of ['keydown', 'keyup', 'keypress']) panelList.addEventListener(type, e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.lomb-tr-btn, .lomb-tr')) e.stopPropagation();
    });
    panelList.addEventListener('mousedown', e => {
      if (e.target.closest('.lomb-tr-btn, .lomb-tr button')) e.preventDefault();
      if (e.shiftKey && e.target.closest('.lomb-sw')) { e.preventDefault(); clearTextSelection(); }
    });
    // Hover an expression or a word in the sidebar = definition, without pausing.
    panelList.addEventListener('mouseover', e => {
      const w = e.target.closest('.lomb-sw') || e.target.closest('.lomb-ex');
      if (!w || !settings.hoverDict || w === side.span) return;
      clearTimeout(side.timer);
      // While a phrase is being picked, its box above the transcript stays free (as on the video).
      side.timer = setTimeout(() => { if (!spick.items.length) openSideTip(w); }, 350);
    });
    panelList.addEventListener('mouseout', e => {
      if ((e.target.closest('.lomb-sw') || e.target.closest('.lomb-ex')) && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.lomb-tip-side'))) {
        clearTimeout(side.timer);
        closeSideTip();
      }
    });
    panelSel.addEventListener('click', e => {
      const more = e.target.closest('[data-more-def]');
      if (more) {
        const box = panelSel.querySelector('.lomb-def-more');
        if (box) { box.hidden = !box.hidden; more.textContent = tr(box.hidden ? 'box.more' : 'box.less'); }
        return;
      }
      const sp = e.target.closest('[data-spick]');
      if (sp) {
        if (sp.dataset.spick === 'clear') clearSpick();
        else if (sp.dataset.spick === 'flag') { if (spick.res && !sp.disabled && !boxJustOpened()) reportWord(sp, spickSave(), spick.items[0].wi); }
        else if (spick.res && !sp.disabled && !boxJustOpened()) saveSpick(sp);
        return;
      }
      const meant = e.target.closest('[data-suggest]');
      if (meant && S.sel && !boxJustOpened()) { selectSuggested(meant.dataset.suggest); return; }
      if (reportNoteClick(e)) return;
      const b = e.target.closest('[data-sel]');
      if (!b) return;
      if (b.dataset.sel === 'flag' && S.sel && !b.disabled && !boxJustOpened()) { reportWord(b, selSave(), S.selRes?.chain?.word ? inLine(S.selRes, S.selRes.chain.main) : null); return; }
      if (b.dataset.sel === 'clear') clearSel(true);
      if (b.dataset.sel === 'expr' && S.sel && S.sel.expr && S.sel.expr.isConnected) { selectItem(S.sel.expr); return; }
      if (b.dataset.sel === 'save' && S.sel && !b.disabled && !boxJustOpened()) saveAndMark(b, selSave());
    });
    panelSaved.addEventListener('click', e => {
      if (e.target.closest('[data-undo]')) { undoDelete(); return; }
      const item = e.target.closest('[data-key]');
      const found = item && savedItems.find(x => x.key === item.dataset.key);
      if (!found) return;
      if (e.target.closest('[data-del]')) { deleteSaved(found); return; }
      if (e.target.closest('[data-more]')) {
        if (savedOpen.has(found.key)) savedOpen.delete(found.key); else savedOpen.add(found.key);
        renderSaved();
        return;
      }
      const jump = e.target.closest('[data-jump]');
      if (jump) {
        const it = found.rec.occurrences[Number(jump.dataset.jump)];
        if (!it) return;
        if (it.vid === S.vid && it.vt != null) { const v = getVideo(); if (v) { v.currentTime = it.vt; v.play().catch(() => {}); } }
        else window.open(`https://www.youtube.com/watch?v=${encodeURIComponent(it.vid)}${it.vt != null ? '&t=' + Math.floor(it.vt) + 's' : ''}`, '_blank');
      }
    });
    refreshSaved();
    panelHead.addEventListener('click', e => {
      const tab = e.target.closest('[data-tab]');
      if (tab) { S.tab = tab.dataset.tab; applyTab(); renderPanelHeader(); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'dock') { settings.panelFloat = null; saveSettings(); ensurePanel(); renderPanelHeader(); }
        if (act.dataset.act === 'hide') { settings.sidebar = false; saveSettings(); applySettings(); }
        if (act.dataset.act === 'closenews') closeNews();
        if (act.dataset.act === 'retryexpr') {
          const ix = idiomIndex.get(S.audio);
          if (ix) ix.failedAt = 0;
          S.exprList = null; renderPanelHeader(); markExpressions();
        }
        return;
      }
      if (e.target.closest('[data-toggle=autopause]')) { settings.autopause = !settings.autopause; applySettings(); }
    });
    // Drag by the title bar. Dragging a docked panel pulls it out into a floating one.
    panelHead.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.target.closest('.lomb-bar') || e.target.closest('button')) return;
      const r = panel.getBoundingClientRect();
      drag = { id: e.pointerId, px: e.clientX, py: e.clientY, x: r.left, y: r.top, w: r.width, h: r.height, moved: false };
      panelHead.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    panelHead.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        if (!settings.panelFloat) {
          settings.panelFloat = { x: drag.x, y: drag.y, w: Math.min(drag.w, 320), h: Math.min(drag.h, window.innerHeight * 0.7) };
          ensurePanel();
          renderPanelHeader();
        }
      }
      settings.panelFloat = Object.assign({}, settings.panelFloat, { x: drag.x + dx, y: drag.y + dy });
      placePanel();
    });
    const endDrag = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;
      if (moved) saveSettings();
    };
    panelHead.addEventListener('pointerup', endDrag);
    panelHead.addEventListener('pointercancel', endDrag);

    // Remember the size when a floating panel is resized from its corner.
    resizeObs = new ResizeObserver(() => {
      if (!settings.panelFloat || drag || !panel) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!settings.panelFloat || !panel) return;
        const w = Math.round(panel.offsetWidth), h = Math.round(panel.offsetHeight);
        if (w !== settings.panelFloat.w || h !== settings.panelFloat.h) {
          settings.panelFloat = Object.assign({}, settings.panelFloat, { w, h });
          saveSettings();
        }
      }, 400);
    });
    resizeObs.observe(panel);
    renderPanelList();
  }

  // Apply docked / floating position. Floating panels are kept on screen.
  function placePanel() {
    if (!panel) return;
    const f = settings.panelFloat;
    panel.classList.toggle('lomb-floating', !!f);
    if (!f) {
      panel.style.left = panel.style.top = panel.style.width = panel.style.height = '';
      return;
    }
    const w = Math.max(240, Math.min(f.w || 320, window.innerWidth - 16));
    const h = Math.max(200, Math.min(f.h || 480, window.innerHeight - 16));
    const x = Math.max(0, Math.min(f.x, window.innerWidth - Math.min(w, 120)));
    const y = Math.max(0, Math.min(f.y, window.innerHeight - 48));
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
    panel.style.width = w + 'px';
    panel.style.height = h + 'px';
  }
  window.addEventListener('resize', () => placePanel());

  function removePanel() {
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
    if (panel) panel.remove();
    closeSideTip();
    panel = panelHead = panelList = panelSel = panelSaved = null;
    panelRows = [];
    drag = null;
  }

  // Two lines since v0.65.0: the title with the language, pause and close, then the tabs. Hunt, Chill and the hunters are in the popup.
  function renderPanelHeader() {
    if (!panelHead) return;
    // Drawn again: the button with the focus keeps it.
    const at = panelHead.contains(document.activeElement) ? Object.entries(document.activeElement.dataset)[0] : null;
    const icon = (attr, sign, tip) => `<button class="lomb-icon" ${attr} title="${esc(tr(tip))}" aria-label="${esc(tr(tip))}">${sign}</button>`;
    panelHead.innerHTML =
      `<div class="lomb-bar" title="${esc(tr('side.drag'))}">` +
        `<span class="lomb-grip">⠿</span><span class="lomb-title">Lomb</span>` +
        `<span class="lomb-sub">${esc(S.track ? langName(S.audio) : tr('side.loading'))}</span>` +
        (settings.panelFloat ? `<button class="lomb-icon" data-act="dock" title="${esc(tr('side.dockTip'))}">${esc(tr('side.dock'))}</button>` : '') +
        icon(`data-toggle="autopause" aria-pressed="${!!settings.autopause}"`, '⏸', 'side.pauseTip') + icon('data-act="hide"', '✕', 'side.hideTip') +
      `</div>` + endNoteHtml() + newsHtml() +
      (S.exprList && S.exprList.error
        ? `<div class="lomb-warn" title="${esc(exprProblem())}">⚠ ${esc(tr('side.exprFail'))} <button class="lomb-icon" data-act="retryexpr">${esc(tr('side.retry'))}</button></div>` : '') +
      `<div class="lomb-tabs"><button data-tab="transcript" class="${S.tab === 'saved' ? '' : 'on'}">${esc(tr('side.transcript'))}</button>` +
      `<button data-tab="saved" class="${S.tab === 'saved' ? 'on' : ''}">${esc(tr('side.saved', { n: num(savedHere().length) }))}</button></div>`;
    if (savedLang !== S.audio) renderSaved();      // another video
    const again = at && panelHead.querySelector(`[data-${at[0]}="${CSS.escape(at[1])}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  const exprProblem = () => tr('side.exprError', { error: tr(S.exprList.error.key, S.exprList.error.vars) });

  function applyTab() {
    if (!panel) return;
    const saved = S.tab === 'saved';
    panelList.style.display = saved ? 'none' : '';
    panelSel.style.display = saved || !(S.sel || spick.items.length) ? 'none' : '';
    panelSaved.style.display = saved ? '' : 'none';
  }

  // ---------- sidebar phrase picking: shift-click words in the transcript ----------
  // Same idea as the overlay picks (words from any lines, kept as { cue, wi, word }): the box
  // above the transcript shows the phrase, its lookup and Save.
  const spick = { items: [], res: null, paused: false, seq: 0 };
  // The box opens above the transcript and pushes its lines down, so its Save button can appear right where a
  // word was just clicked. A double-click, or a quick click on the next word, must not save: Save waits a moment.
  let boxAt = -1e9;
  const boxJustOpened = () => performance.now() - boxAt < 700;
  const spickText = () => itemsText(spick.items);
  const spickSave = () => itemsSave(spick.items, spick.res, 'sidebar-phrase');

  function toggleSpick(span) {
    const row = span.closest('.lomb-row');
    if (!row) return;
    boxAt = performance.now();
    const seeded = !spick.items.length && seedFromSel();
    const first = !spick.items.length;
    // Shift-clicking the word that was just clicked only turns it into the phrase's first word.
    const again = seeded && spick.items.some(x => x.cue === Number(row.dataset.i) && x.wi === Number(span.dataset.wi));
    if (!again && !toggleItem(spick.items, Number(row.dataset.i), span) && !seeded) return;
    if (first && spick.items.length) {
      const v = getVideo();
      if (v && !v.paused) { v.pause(); spick.paused = true; }
    }
    markSpicked();
    if (!spick.items.length) clearSpick();
    else renderSpick();
  }

  // A word (or expression) opened with a plain click, then a shift-click on another word: the clicked
  // word starts the phrase, as if it had been shift-clicked too. Its box closes; if opening it paused
  // the video, the phrase takes that over (Clear / Save resumes playback).
  function seedFromSel() {
    const el = S.sel && S.selEl;
    const row = el && el.isConnected && el.closest('.lomb-row');
    if (!row) return false;
    const words = el.classList.contains('lomb-sw') ? [el] : [...el.querySelectorAll('.lomb-sw')];
    for (const w of words) toggleItem(spick.items, Number(row.dataset.i), w);
    const paused = S.selPaused;
    S.selPaused = false;
    clearSel(false);
    if (paused && spick.items.length) spick.paused = true;
    return spick.items.length > 0;
  }

  // Highlight picked words in the transcript (also after its rows are rebuilt).
  function markSpicked() {
    if (!panelList) return;
    panelList.querySelectorAll('.lomb-sw.picked').forEach(s => s.classList.remove('picked'));
    for (const x of spick.items) {
      const w = panelRows[x.cue] && panelRows[x.cue].querySelector(`.lomb-sw[data-wi="${x.wi}"]`);
      if (w) w.classList.add('picked');
    }
  }

  function clearSpick() {
    spick.items = []; spick.res = null; spick.seq++;
    markSpicked();
    if (spick.paused) {
      spick.paused = false;
      const v = getVideo();
      if (v && v.paused) v.play().catch(() => {});
    }
    renderSelBox(S.sel ? S.selRes : null);     // back to the word box if one is open, else hide
  }

  async function saveSpick(btn) {
    const o = spickSave();
    btn.disabled = true;
    try { await saveItem(o); clearSpick(); }
    catch (e) { btn.disabled = false; }
  }

  function renderSpick() {
    if (!panelSel) return;
    const text = spickText();
    const seq = ++spick.seq;
    const buttons = res => `<div class="lomb-sel-btns"><button class="lomb-save" data-spick="save" disabled>${esc(tr('box.savePhrase'))}</button>${flagBtn('data-spick="flag"', 'box.reportPhrase')}` +
      `<button class="lomb-icon" data-spick="clear">${esc(tr('box.clear'))}</button>${moreToggle(res)}</div>`;
    panelSel.innerHTML = `<div class="lomb-tip-word">${esc(text)}</div>` + lookingUp() + buttons(null);
    panelSel.style.display = '';
    applyTab();
    lookupPhrase(text).then(res => {
      if (seq !== spick.seq || !spick.items.length) return;
      spick.res = res;
      panelSel.innerHTML = renderCompact(text, res) + buttons(res);
      panelSel.style.display = '';
      applyTab();
      const btn = panelSel.querySelector('[data-spick="save"]');
      btn.disabled = !!res.stale;
      syncSaveBtn(btn, spickSave());
      syncFlag(panelSel, spickSave());
    });
  }

  // ---------- sidebar: click a word or an underlined expression ----------
  // Shows its definition in a box above the transcript, with Save.
  async function selectItem(el) {
    if (spick.items.length) clearSpick();       // a plain click ends a phrase being picked
    boxAt = performance.now();
    const row = el.closest('.lomb-row');
    const i = Number(row.dataset.i);
    const isExpr = el.classList.contains('lomb-ex');
    const text = isExpr ? el.textContent.replace(/[.,;:!?]+$/, '') : clean(el.textContent);
    if (S.selEl) S.selEl.classList.remove('sel');
    S.selEl = el; el.classList.add('sel');
    const v = getVideo();
    if (v && !v.paused) { v.pause(); S.selPaused = true; }
    closeSideTip();
    S.sel = { text, words: tokenizeRaw(text), cueIdx: i, title: isExpr ? el.dataset.title : null,
              expr: isExpr ? null : el.closest('.lomb-ex') };   // expression this word sits in, if any
    renderSelBox(null);
    const seq = ++S.selSeq;
    S.sel.ctx = isExpr ? {} : ctxOf(el, i, S.sel.expr);
    const res = isExpr ? await lookupExpr(el.dataset.title) : await lookup(text, S.audio, S.cues[i] ? S.cues[i].t : '', S.sel.ctx);
    if (seq !== S.selSeq) return;
    S.selRes = res;
    renderSelBox(res);
    logLookup(text, res, i, 'sidebar');
    selWhenTranslated(res, seq);
  }
  // "Did you mean…?" in the box: show (and let the user save) that word instead.
  async function selectSuggested(word) {
    const seq = ++S.selSeq, sel = Object.assign({}, S.sel, { text: word, words: tokenizeRaw(word), title: null, suggested: true });
    const res = await lookup(word, S.audio, '');
    if (seq !== S.selSeq) return;
    S.sel = sel; S.selRes = res;
    renderSelBox(res);
    logLookup(word, res, sel.cueIdx, 'sidebar');
    selWhenTranslated(res, seq);
  }
  const tokenizeRaw = text => [...text.matchAll(WORD_RE)].map(m => clean(m[0]));

  async function lookupExpr(title) {
    const key = S.audio + '|expr|' + title;
    if (dictCache.has(key)) return dictCache.get(key);
    const net = { failed: false };
    const groups = await definitions(title, S.audio, net);
    const res = await addLocal(finishLookup({ found: !!groups.length, phrase: true, term: title, groups, lemma: null, lemmaGroups: [] }), S.audio);
    if (!res.found && net.failed) res.failed = true;
    if (!noAnswer(res) && !res.late) dictCache.set(key, res);
    return res;
  }

  function renderSelBox(res) {
    if (!panelSel) return;
    if (!S.sel) { panelSel.style.display = 'none'; panelSel.innerHTML = ''; return; }
    const shown = S.sel.title || S.sel.text;
    const body = res ? renderCompact(shown, res)
      : `<div class="lomb-tip-word">${esc(shown)}</div>` + lookingUp();
    const note = S.sel.title && S.sel.title.toLowerCase() !== S.sel.text.toLowerCase()
      ? `<div class="lomb-tip-form">${esc(tr('box.expressionHere', { text: S.sel.text }))}</div>` : '';
    const partOf = S.sel.expr && S.sel.expr.isConnected ? exprLink(S.sel.expr.dataset.title, 'data-sel="expr"') : '';
    panelSel.innerHTML = partOf + note + body +
      `<div class="lomb-sel-btns"><button class="lomb-save" data-sel="save"${res && !res.stale ? '' : ' disabled'}>${esc(tr('box.saveWord'))}</button>` +
      (res && !res.stale ? flagBtn('data-sel="flag"') : '') +
      `<button class="lomb-icon" data-sel="clear">${esc(tr('box.close'))}</button>${moreToggle(res)}</div>`;
    if (partOf) fillExpr(panelSel, S.sel.expr.dataset.title);
    if (res) syncSaveBtn(panelSel.querySelector('[data-sel="save"]'), selSave());
    applyTab();
  }
  // "muss … gestrichen werden", muss clicked: Save and the flag are about gestrichen, as in the bubble.
  const selSave = () => {
    if (!S.sel) return null;
    const verb = S.selRes?.chain?.word, text = verb || S.sel.text;
    return Object.assign({ text, words: verb ? tokenizeRaw(verb) : S.sel.words, res: S.selRes, cueIdx: S.sel.cueIdx, source: 'sidebar' },
      S.selRes && S.cues[S.sel.cueIdx] ? piecesIn(S.selRes, S.cues[S.sel.cueIdx].t, text) : {});
  };

  function clearSel(resume) {
    if (S.selEl) S.selEl.classList.remove('sel');
    S.selEl = null; S.sel = null; S.selRes = null; S.selSeq++;
    renderSelBox(null);
    if (resume && S.selPaused) {
      S.selPaused = false;
      const v = getVideo();
      if (v && v.paused) v.play().catch(() => {});
    }
  }

  // ---------- sidebar: hover definition (no pause) ----------
  const side = { timer: 0, span: null, tip: null, seq: 0 };
  function openSideTip(span) {
    if (!span.isConnected) return;
    markVerbPair(side);
    side.span = span;
    if (!side.tip) {
      side.tip = document.createElement('div');
      side.tip.className = 'lomb-tip lomb-tip-side';
      side.tip.addEventListener('mouseleave', closeSideTip);
      side.tip.addEventListener('click', e => {
        const meant = e.target.closest('[data-suggest]');
        if (!meant || !side.span) return;
        const word = meant.dataset.suggest, seq = ++side.seq;
        lookup(word, S.audio, '').then(res => {
          if (seq !== side.seq || !side.tip) return;
          side.tip.innerHTML = renderDefinition(word, res, false);
          placeSideTip(side.span);
        });
      });
      document.body.appendChild(side.tip);
    }
    const isExpr = span.classList.contains('lomb-ex');
    const word = isExpr ? span.dataset.title : clean(span.textContent);
    const ex = isExpr ? null : span.closest('.lomb-ex');
    const partOf = () => ex ? `<div class="lomb-tip-form lomb-part-of" data-title="${esc(ex.dataset.title)}">${esc(exprLabel(ex.dataset.title))}</div>` : '';
    const seq = ++side.seq;
    side.tip.innerHTML = partOf() + `<div class="lomb-tip-word">${esc(word)}</div>` + lookingUp();
    placeSideTip(span);
    if (ex) fillExpr(side.tip, ex.dataset.title);
    const sideRow = span.closest('.lomb-row'), sideI = sideRow ? Number(sideRow.dataset.i) : -1, sideCue = S.cues[sideI];
    const ctx = isExpr ? {} : ctxOf(span, sideI, ex);
    const look = () => isExpr ? lookupExpr(word) : lookup(word, S.audio, sideCue ? sideCue.t : '', ctx);
    const draw = res => {
      if (seq !== side.seq || !side.tip) return false;
      markVerbPair(side, lit(res));
      side.tip.innerHTML = partOf() + renderDefinition(word, res, false);
      placeSideTip(span);
      return true;
    };
    look().then(res => { if (draw(res)) whenTranslated(res, look, draw); });
  }
  function placeSideTip(span) {
    if (!side.tip) return;
    // Above (or below) the whole transcript line, so the tip never covers other words of a
    // wrapped line (same reason as placeTip).
    const r = span.getBoundingClientRect();
    const line = (span.closest('.lomb-x') || span).getBoundingClientRect();
    const tw = side.tip.offsetWidth, th = side.tip.offsetHeight;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
    let top = line.top - th - 8;
    if (top < 8) top = line.bottom + 8;
    side.tip.style.left = left + 'px';
    side.tip.style.top = top + 'px';
  }
  function closeSideTip() {
    clearTimeout(side.timer);
    side.seq++;
    markVerbPair(side);
    side.span = null;
    if (side.tip) { side.tip.remove(); side.tip = null; }
  }

  // ---------- sidebar: saved list ----------
  // One row per saved word form / phrase, newest first, with how many lines it was saved from.
  // A row saved from several lines expands to list them all.
  let savedItems = [];                  // [{ key, rec }]  key = storage key(s) to delete
  const savedOpen = new Set();          // expanded rows
  let savedLang = null;                 // the language the list was drawn for
  // The tab shows the language of the video only, as My Words does (since v0.60.3).
  const savedHere = () => S.audio ? savedItems.filter(({ rec: r }) => String(r.lang || '').split('-')[0] === S.audio) : savedItems;
  let gendersAsked = false, savedAsked = false;
  // Several changes in a row (meanings filled in, the sync, a migration) are read and drawn once: the first after a moment, the others together.
  let savedTimer = null, savedAt = 0;
  function savedSoon() {
    if (savedTimer) return;
    savedTimer = setTimeout(() => { savedTimer = null; savedAt = Date.now(); refreshSaved(); }, Date.now() - savedAt > 1000 ? 30 : 400);
  }
  async function refreshSaved() {
    savedAsked = true;
    const all = await chrome.storage.local.get(null);
    const entries = Object.entries(all).filter(([k, v]) => k.startsWith('s:') && v);
    // Nouns saved before v0.13 have no gender yet, compounds saved before v0.15 no parts, and words may have no meaning in the user's language: let the background add them (once per page load). The list
    // redraws by itself when the records change.
    if (!gendersAsked && entries.some(([, v]) => LombSaved.needsFill(v) || LombSaved.needsMeaning(v, settings.nativeLang))) {
      gendersAsked = true;
      try { chrome.runtime.sendMessage({ type: 'fillGenders' }, () => void chrome.runtime.lastError); } catch (e) { /* stale page */ }
    }
    // Old one-click records not migrated yet are merged here for display (the background worker
    // migrates them on reload); deleting a merged row removes all its old keys too.
    const merged = LombSaved.mergeSaved(entries.map(([, v]) => v));
    const keysOf = new Map();
    for (const [k, v] of entries) {
      if (!v.text) continue;
      const mk = LombSaved.keyOf(v);
      (keysOf.get(mk) || keysOf.set(mk, []).get(mk)).push(k);
    }
    setTimeout(savedChanged);
    savedItems = [...merged].map(([mk, rec]) => ({ key: mk, keys: keysOf.get(mk) || [mk], rec }))
      .sort((a, b) => String(b.rec.last_saved || b.rec.t).localeCompare(String(a.rec.last_saved || a.rec.t)));
    renderSaved();
    renderPanelHeader();
  }
  // Delete a saved word / phrase (all its storage keys), with an Undo bar for a few seconds.
  let lastDeleted = null;               // { text, entries: { key: record }, timer }
  async function deleteSaved(found) {
    const entries = await chrome.storage.local.get(found.keys);
    if (lastDeleted) clearTimeout(lastDeleted.timer);
    lastDeleted = { text: found.rec.text, entries, timer: setTimeout(() => { lastDeleted = null; renderSaved(); }, 8000) };
    await chrome.storage.local.remove(found.keys);   // onChanged -> refreshSaved() -> renderSaved()
  }
  async function undoDelete() {
    if (!lastDeleted) return;
    clearTimeout(lastDeleted.timer);
    const { entries } = lastDeleted;
    lastDeleted = null;
    await chrome.storage.local.set(entries);
  }
  const undoBar = () => lastDeleted
    ? `<div class="lomb-saved-undo">${esc(tr('deleted', { text: lastDeleted.text }))}<button class="lomb-icon" data-undo>${esc(tr('undo'))}</button></div>` : '';
  const occLine = (o, i) =>
    (o.cue_text ? `<div class="lomb-saved-cue">“${esc(o.cue_text)}”</div>` : '') +
    `<div class="lomb-saved-src" data-jump="${i}" title="${esc(tr('side.play'))}">▶ ${esc(o.title || o.vid)}${o.vt != null ? ' · ' + fmtTime(o.vt) : ''}</div>`;
  // The first two meanings of a saved word, from today's lists: the background page has them. Asked once per word; the stored meaning until then.
  const savedLines = new Map(), lineKeyOf = it => (LombSaved.listKey(it) || []).join('\n');
  function askSavedLines(items) {
    const lang = String(S.audio || '').split('-')[0], todo = new Map();
    for (const { rec: it } of items) if (LombSaved.listKey(it) && !savedLines.has(lang + lineKeyOf(it))) todo.set(lang + lineKeyOf(it), LombSaved.listKey(it));
    if (!todo.size) return;
    for (const k of todo.keys()) savedLines.set(k, null);
    try {
      chrome.runtime.sendMessage({ type: 'meaningLines', lang, words: [...todo.values()] }, r => {
        if (chrome.runtime.lastError || !r || !r.lists) return;
        [...todo.keys()].forEach((k, i) => savedLines.set(k, r.lists[i] ? r.lists[i].slice(0, 2).join('; ') : null));
        if (r.lists.some(Boolean)) renderSaved();
      });
    } catch (e) { /* stale page */ }
  }
  const savedLine = it => (!LombSaved.localMeaning(it) && savedLines.get(String(S.audio || '').split('-')[0] + lineKeyOf(it))) || '';
  function renderSaved() {
    if (!panelSaved) return;
    savedLang = S.audio;
    const items = savedHere();
    askSavedLines(items);
    if (!items.length) {
      panelSaved.innerHTML = undoBar() + `<div class="lomb-saved-empty">${esc(savedItems.length ? tr('side.emptyIn', { lang: langName(S.audio) }) : tr('side.empty'))}</div>`;
      return;
    }
    panelSaved.innerHTML = undoBar() + items.map(({ key, rec: it }) => {
      const note = LombSaved.formNote(it);
      const occs = it.occurrences, n = occs.length, open = savedOpen.has(key);
      const latest = occs[n - 1];
      return `<div class="lomb-saved-item" data-key="${esc(key)}">` +
        `<div class="lomb-saved-top"><span class="lomb-saved-text">${LombSaved.nounHtml(it.text, it, true)}</span>` +
          (it.entry && !note && it.entry.toLowerCase() !== it.text.toLowerCase() ? `<span class="lomb-saved-entry">→ ${esc(it.entry)}</span>` : '') +
          (n > 1 ? `<span class="lomb-saved-count" title="${esc(tr('side.savedFrom', { n: num(n) }))}">${n}×</span>` : '') +
          `<span class="lomb-saved-lang">${esc(langName(it.lang))}</span>` +
          `<button class="lomb-icon lomb-saved-del" data-del title="${esc(tr('deleteTip', { text: it.text }))}">✕</button></div>` + LombSaved.formNoteHtml(note) +
        (LombSaved.savedMeaning(it) ? `<div class="lomb-saved-gloss" title="${esc(LombSaved.hoverText(it))}">${savedLine(it) ? esc(savedLine(it)) : LombSaved.meaningHtml(it)}</div>` : '') +
        (open
          ? `<div class="lomb-saved-occs">${occs.map((o, i) => ({ o, i })).reverse().map(({ o, i }) => `<div class="lomb-saved-occ">${occLine(o, i)}</div>`).join('')}</div>`
          : occLine(latest, n - 1)) +
        (n > 1 ? `<button class="lomb-saved-more" data-more>${esc(open ? tr('side.latestOnly') : tr('side.allLines', { n: num(n) }))}</button>` : '') +
      `</div>`;
    }).join('');
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !Object.keys(changes).some(k => k.startsWith('s:'))) return;
    if (panel || savedAsked) savedSoon();
    // Keep open Save buttons in step (e.g. saved in the overlay while the sidebar card is open).
    if (hover.tip && hover.save) syncSaveBtn(hover.tip.querySelector('[data-save]'), hover.save);
    if (panelSel && S.sel && S.selRes) syncSaveBtn(panelSel.querySelector('[data-sel="save"]'), selSave());
  });

  // ---------- translate one sentence (since v0.42.0) ----------
  // Translation belongs to the clicked row. Keep whole-sentence context for word lookup only.
  const shownTr = new Map(); // in memory for this tab only
  const trKey = i => JSON.stringify([S.vid, S.audio, settings.nativeLang, S.cues[i].s, S.cues[i].t]);      // not its number: that can change (swapCues)
  const TR_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12.9 15l-2.5-2.5c1.7-1.9 3-4.1 3.7-6.5H17V4h-7V2H8v2H1v2h11.2c-.7 1.9-1.7 3.8-3.2 5.4C8 10.300 7.300 9.200 6.700 8h-2c.7 1.600 1.700 3.200 3 4.600L2.600 17.600 4 19l5-5 3.100 3.100.8-2.100zM18.500 10h-2L12 22h2l1.100-3h4.800l1.100 3h2l-4.500-12zm-2.600 7l1.600-4.300 1.600 4.300h-3.200z"/></svg>';
  function trButton(i) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lomb-tr-btn'; b.dataset.tr = i;
    b.title = tr('side.translate'); b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = TR_ICON;
    return b;
  }
  // Draw (or take away) the translation of one row. Everything from outside goes in as plain text.
  function drawTr(i) {
    const st = shownTr.get(trKey(i)), open = !!(st && st.open), row = panelRows[i];
    if (!row) return;
    const button = row.querySelector('.lomb-tr-btn');
    if (button) button.setAttribute('aria-expanded', String(open));
    let box = row.nextElementSibling;
    if (!box || !box.classList.contains('lomb-tr')) box = null;
    if (!open) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.className = 'lomb-tr'; box.setAttribute('role', 'status'); row.after(box); }
    box.textContent = ''; box.classList.toggle('busy', !!st.busy);
    box.title = st.text ? tr('box.machine') : '';
    if (!st.error) { box.lang = st.text ? settings.nativeLang : ''; box.textContent = st.text || tr('box.translating'); return; }
    const again = document.createElement('button'), link = document.createElement('a'), what = document.createElement('span');
    what.textContent = tr('side.noTranslation');
    again.type = 'button'; again.className = 'lomb-icon'; again.dataset.trAgain = i; again.textContent = tr('side.tryAgain');
    link.className = 'lomb-icon'; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = tr('side.google');
    link.href = LombTranslate.google(S.audio, settings.nativeLang, S.cues[i].t);
    box.append(what, again, link);
  }
  function askTr(i) {
    const key = trKey(i), st = { open: true, busy: true };
    shownTr.set(key, st);
    drawTr(i);
    const done = r => {
      st.busy = false;
      if (r && r.text) st.text = r.text; else st.error = true;
      const mine = k => shownTr.get(trKey(k)) === st, at = S.cues[i] && mine(i) ? i : S.cues.findIndex((c, k) => mine(k));      // the line can have moved, or got its signs (swapCues)
      if (at >= 0) drawTr(at);
    };
    try {
      chrome.runtime.sendMessage({ type: 'translateOne', from: S.audio, to: settings.nativeLang, text: S.cues[i].t }, r => done(chrome.runtime.lastError ? null : r));
    } catch (e) { done(null); }        // Lomb was updated: this copy has lost the extension
  }
  function toggleTr(i) {
    if (!S.cues[i]) return;
    const st = shownTr.get(trKey(i));
    if (!st || (st.error && !st.open)) { askTr(i); return; }
    st.open = !st.open;
    drawTr(i);
  }

  // The words of one line, with its idioms. mark: also their marks (otherwise paintHunt does it, in steps).
  function rowText(i, mark) {
    const c = S.cues[i], on = mark && looks(), tx = document.createElement('span'); tx.className = 'lomb-x';
    const exprs = (S.expr && S.expr[i]) || [];
    let last = 0, wi = 0, host = tx, ex = null;
    const tokens = tokensOf(c.t);
    for (const m of c.t.matchAll(WORD_RE)) {
      const startEx = exprs.find(x => x.from === wi);
      if (startEx) {
        if (m.index > last) host.append(c.t.slice(last, m.index));
        ex = startEx;
        host = document.createElement('span');
        host.className = 'lomb-ex';
        host.dataset.title = ex.title;
        host.title = ex.title;
        tx.append(host);
      } else if (m.index > last) host.append(c.t.slice(last, m.index));
      const w = document.createElement('span');
      const noun = tokens[wi] ? tokens[wi].noun : null;
      w.className = 'lomb-sw';
      w.dataset.n = nounMark(noun);
      w.dataset.wi = wi;
      if (tokens[wi] && tokens[wi].sound) w.dataset.sound = 1;
      w.textContent = m[0];
      if (on) markWord(w, i, on);
      host.append(w);
      last = m.index + m[0].length;
      if (ex && wi === ex.to) { host = tx; ex = null; }
      wi++;
    }
    if (last < c.t.length) tx.append(c.t.slice(last));
    return tx;
  }

  function renderPanelList() {
    renderPanelHeader();
    if (!panelList) return;
    panelList.textContent = '';
    panelRows = [];
    S.curIdx = -1;
    toPaint = new Set();
    drawRows(panelList, panelRows, FIRST_ROWS);
    applyTab();
  }
  function makeRow(i) {
    const row = document.createElement('div');
    row.className = 'lomb-row' + (S.seen.has(i) ? ' seen' : '');
    row.dataset.i = i;
    const tm = document.createElement('span'); tm.className = 'lomb-t'; tm.textContent = fmtTime(S.cues[i].s);
    row.append(tm, rowText(i));
    if (LombTranslate.pair(S.audio, settings.nativeLang) && LombTranslate.worth(S.cues[i].t)) row.append(trButton(i));
    return row;
  }
  // The first lines at once; the rest of a film in steps of their own, like the marks (since v0.94.2).
  const FIRST_ROWS = 200, MORE_ROWS = 100;
  function drawRows(list, rows, n) {
    if (list !== panelList || rows !== panelRows) return;      // drawn anew meanwhile
    const frag = document.createDocumentFragment(), from = rows.length, to = Math.min(from + n, S.cues.length);
    for (let i = from; i < to; i++) {
      const row = makeRow(i);
      frag.appendChild(row);
      rows.push(row);
      if (from) toPaint.add(i);
    }
    list.appendChild(frag);
    if (from) paintLater(); else paintHunt();
    for (let i = from; i < to; i++) if (shownTr.has(trKey(i))) drawTr(i);
    markSpicked();
    if (S.curIdx >= from && S.curIdx < to) { const i = S.curIdx; S.curIdx = -1; highlight(i); }      // the line being watched is there now
    if (to < S.cues.length) setTimeout(() => drawRows(list, rows, MORE_ROWS), document.hidden ? 0 : 8);
  }

  function markRow(i) { const r = panelRows[i]; if (r) r.classList.add('seen'); }

  function highlight(i) {
    if (i === S.curIdx) return;
    const old = panelRows[S.curIdx];
    if (old) old.classList.remove('cur');
    S.curIdx = i;
    const row = panelRows[i];
    if (row && panelList) {
      row.classList.add('cur');
      if (!panelList.matches(':hover')) {
        aim = i;
        // A skip: the list jumps. Gliding there, it would draw all the lines on the way (since 2027-01-01).
        const top = placeOf(row), far = Math.abs(top - panelList.scrollTop) > panelList.clientHeight * 1.5;
        panelList.scrollTo({ top, behavior: far ? 'instant' : 'smooth' });
        if (far) settle();
      }
    }
  }

  function applySettings() {
    colorNouns();
    document.documentElement.classList.toggle('lomb-hide-ov', !ovOn());
    // Sidebar only, or Chill: Lomb switched the player's captions to the spoken language to get the
    // transcript, so hide them too. Logging-only mode (both switches off, not Chill) leaves the player's captions alone.
    document.documentElement.classList.toggle('lomb-hide-yt',
      !!settings.enabled && (chill() || (!ovOn() && sbOn())));     // old setting ytCaptions ignored since v0.27.4
    if (!sbOn()) removePanel();
    else if (panel) placePanel();
    ensureChillLine();
    ensureSpokenBox();
    renderPanelHeader();
  }

  // ---------- controls ----------
  function seekToCue(i) {
    const v = getVideo();
    if (!v || i < 0 || i >= S.cues.length) return;
    v.currentTime = S.cues[i].s + 0.01;
    S.apArm = -1; S.apDone = -1;
    if ((pick.items.length || spick.items.length) && v.paused) return;   // picking a phrase: step lines, stay paused
    v.play().catch(() => {});
  }

  document.addEventListener('keydown', e => {
    if (!settings.enabled || !S.active || !showsUi() || currentVid() == null || !S.cues.length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    const v = getVideo();
    if (!v) return;
    const k = e.key.toLowerCase();
    const at = lastStartedAt(v.currentTime + 0.05);
    if (k === 'a') seekToCue(at > 0 && v.currentTime - S.cues[at].s < 1 ? at - 1 : Math.max(at, 0));
    else if (k === 'd') seekToCue(at + 1);
    else if (k === 's') seekToCue(Math.max(at, 0));
    else if (k === 'q') { settings.autopause = !settings.autopause; saveSettings(); applySettings(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  // ---------- main loop ----------
  // After Lomb is reloaded or updated in chrome://extensions, this copy keeps running in an open YouTube tab but has lost
  // the extension: every chrome.* call fails. Before v0.26.4 the failed save in startVideo stopped every video switch,
  // so the old video's lines stayed on Home and on the next video until a refresh. Now the copy takes its overlay and
  // sidebar off the page and stops. Since v0.31.0 background.js puts the new Lomb into the open tabs, so no refresh is needed.
  const connected = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  let tickTimer = 0;
  function retire() {
    settings.enabled = false;                   // also ends the page messages (captions) and the key handler
    clearInterval(tickTimer);
    stopCards();                                // the new copy shows the cards now
    window.__lombContent = false;
    try { dropPicks(false); } catch (e) {}
    try { setActive(false); } catch (e) {}
    for (const el of document.querySelectorAll('.lomb-ov, .lomb-tip, .lomb-selbox, .lomb-spoken, .lomb-chillline')) el.remove();
    console.warn('[Lomb] Lomb was reloaded or updated: the old copy in this page stopped.');
  }
  document.addEventListener('lomb-new-copy', () => { if (!connected()) retire(); });
  function tick() {
    if (!connected()) { retire(); return; }
    if (!settings.enabled) return;
    const vid = currentVid();
    if (vid !== S.vid) startVideo(vid);
    if (!vid) { ensureChillLine(); ensureSpokenBox(); return; }

    if (S.active && ovOn()) ensureOverlay();
    if (S.active && sbOn()) ensurePanel();
    colorNouns();                               // the language of a new video is known a moment later
    ensureChillLine();
    ensureSpokenBox();
    askNews();

    // Ask the player for the spoken-language track until it arrives.
    if ((!S.track || !S.audio) && S.enableTries < MAX_ENABLE_TRIES && !(S.spoken && S.spoken.state === 'off') && Date.now() >= S.nextEnable) {
      S.enableTries++;
      S.nextEnable = Date.now() + 1500;
      // select = switch the player's captions to the spoken language. With overlay and
      // sidebar both off (logging only, not Chill), leave the player alone and just copy what it loads.
      sendPage({ type: 'enable', vid, select: wantsTrack(), said: S.spoken ? S.spoken.lang : null });
    }

    const v = getVideo();
    trackPlayback(v);
    if (hover.open && v && !v.paused) closeHover();   // user resumed playback (e.g. space bar)

    if (v && S.active && S.cues.length) {
      const t = v.currentTime;
      punctuate(v);                             // before the next line is drawn: it may come with its signs
      const i = cueAt(S.cues, t);
      S.onScreen = i;
      setOverlay(i >= 0 ? S.cues[i].t : '', i);
      const hi = i >= 0 ? i : lastStartedAt(t);
      if (hi >= 0) highlight(hi);
      if (settings.autopause && !v.paused) {
        if (S.apArm >= 0 && t >= S.cues[S.apArm].e - 0.08 && t < S.cues[S.apArm].e + 1.5) {
          v.pause(); S.apDone = S.apArm; S.apArm = -1;
        } else if (S.apArm >= 0 && (t < S.cues[S.apArm].s - 0.5 || t > S.cues[S.apArm].e + 1.5)) {
          S.apArm = -1;
        }
        if (i >= 0 && S.apArm < 0 && i !== S.apDone) S.apArm = i;
      }
    }
    saveExposure(false);
  }

  tickTimer = setInterval(tick, TICK_MS);
  document.addEventListener('visibilitychange', () => { if (document.hidden && settings.enabled) saveExposure(true); });
  window.addEventListener('pagehide', () => { if (settings.enabled) saveExposure(true); });
})();
