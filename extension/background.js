// Lomb Input: background service worker.
// Fetches dictionary entries from English Wiktionary for the hover dictionary and the expression (idiom) list.
// Only builds Wiktionary URLs itself (never fetches an arbitrary URL from a page).

try { importScripts('core/google_id.js'); } catch { /* usually not there: no signing in with Google (core/google.js) */ }
importScripts('core/i18n.js', 'core/heard.js', 'core/sentences.js', 'core/saved.js', 'core/repair_lines.js', 'core/lemma_de.js', 'core/lemma_es.js', 'core/reflexive.js', 'core/preps.js', 'core/dict.js', 'core/reading.js', 'core/marks.js', 'core/helpers.js', 'core/chains.js', 'core/levels.js', 'core/meanings.js', 'core/my_level.js', 'core/colors.js', 'core/hunters.js', 'core/suggest.js', 'core/reports.js', 'core/flag_send.js', 'core/exam.js', 'core/translate_one.js', 'core/punctuate.js', 'core/phrase_meaning.js', 'core/news.js',
  'core/language_data.js', 'core/sync_join.js', 'core/sync.js', 'core/google.js', 'core/sync_service.js');

// Offline dictionary (dict/<lang>/, see core/dict.js): files shipped inside the extension, read on demand.
const dict = LombDict.create(path => fetch(chrome.runtime.getURL('dict/' + path)).then(r => {
  if (!r.ok) throw new Error(r.status);
  return r.json();
}), lang => levelsFor(lang));

// Word levels (dict/levels_<lang>.json, see core/levels.js): read once, at the first lookup in that language.
const LEVEL_LANGS = new Set(['de', 'es']), levels = new Map();
function levelsFor(lang) {
  if (!LEVEL_LANGS.has(lang)) return Promise.resolve(null);
  if (!levels.has(lang)) levels.set(lang, fetch(chrome.runtime.getURL(`dict/levels_${lang}.json`)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(j => LombLevels.create(j, lang)).catch(e => { levels.delete(lang); console.warn('Lomb: word levels not loaded', e); return null; }));
  return levels.get(lang);
}
const helpers = LombHelpers.create(dict);               // the first line of the box for werden, würde, haría …
const marks = LombMarks.create(dict, levelsFor);      // Hunt mode: genders, verbs in pieces, base words
// Exam tags (core/exam.js): private data that is usually not there. German only.
let exams = null;
const examsFor = lang => lang !== 'de' ? Promise.resolve(null) : exams = exams || fetch(chrome.runtime.getURL('dict/exam_tags_de.json'))
  .then(r => r.ok ? r.json() : null).then(j => j && LombExam.create(j)).catch(() => null);
// The level of a looked-up word. The dictionary's first reading helps with forms the level list does not have.
function levelOf(list, word, res) {
  if (!list) return null;
  const use = res && res.found ? res.uses[0] : null, inDict = !!use && res.via !== 'compound';
  if (use && use.pair) word = LombSaved.plainVerb(use);                     // "mich" in "ziehe mich um": the level of umziehen
  const base = use && /\s/.test(use.base || '') ? use.word : use && (use.base || use.word);     // "Wiedersehen", short for a phrase: the word itself
  const noun = inDict && use.pos !== 'name' ? use.pos === 'noun' : null;      // die Tat, not tat (tun)
  const level = list.find(word, { noun, base: inDict ? base : null, known: inDict && use.pos !== 'name' && use.pos !== 'numeral' });
  if ((!use || use.pos === 'name') && level && level.source === 'compound') return null;            // not a word we know, or a town like Blumenberg: no guessed level either
  if (level && base && noun !== null) level.look = base;                    // the reading's own spelling, for the exam tag: der Arm, arm
  return level;
}
// The answer to { type: 'dict' }: the lookup, the word's level, and "Did you mean…?" words when nothing was found.
// The readings are put in order for the line by core/reading.js: ctx = { at, expr } from the page. The dictionary
// gives a few more readings than are shown, so that the one the line means can come first.
const CANDIDATES = 5;
// A piece of "muss … repariert werden" (core/chains.js, since v0.76.0): the box is about its full verb, reparieren, with what the chain does.
async function answer(lang, word, line, ctx = {}) {
  const chain = await chainAt(lang, line, ctx).catch(() => null);
  if (!chain) return answerWord(lang, word, line, ctx);
  if (chain.word === null) return Object.assign(await answerWord(lang, word, line, ctx), { chain });
  const out = await answerWord(lang, chain.word, line, Object.assign({}, ctx, { at: chain.main, expr: '' }));
  let use = out.found && out.uses.filter(u => u.pos === 'verb' && (u.pair || lower(u.base || u.word) === chain.base)).sort((a, b) => !!b.pair - !!a.pair)[0];
  if (!use) {                                                // "gekocht": its own entry hides kochen
    const to = await nativeLang(), own = await helpers.ofBase(lang, chain.word, chain.base);
    if (!own) return answerWord(lang, word, line, ctx);
    const res = await meanings.addTo({ available: true, found: true, word: chain.word, uses: await dict.withList(lang, [own]), via: 'word' }, lang, to);
    use = res.uses[0];
    out.level = levelOf(await levelsFor(lang), chain.word, res);
    Object.assign(out, { found: true });
  }
  if (chain.passive && use.list) use.list = helpers.withObject(lang, use);
  return Object.assign(out, { uses: [use], chain, here: null, needs: null });
}
const lower = s => String(s).toLowerCase();
// { name, says, not, at, main, base, word }: word = the full verb as it stands in the line, null when the piece pointed at is the verb itself.
async function chainAt(lang, line, ctx) {
  if (!Number.isInteger(ctx.at) || lang !== 'de' && lang !== 'es') return null;
  const c = (await marks.chains(lang, line, ctx.continues)).find(x => x.at.includes(ctx.at));
  if (!c) return null;
  const words = LombHeard.words(line), to = await nativeLang();
  const verb = c.base ? await helpers.verbIn(lang, words, line, c, ctx.continues, to, u => soon(meanings.ofUse(lang, to, u))) : null;
  return Object.assign(LombChains.tell(lang, to, c, words, verb && verb.v), { at: c.at, wish: c.also >= 0, passive: c.kind !== 'c', main: c.main, base: c.base && lower(c.base), word: c.main === c.i ? null : words[c.main] });
}
// Waits for a translation no longer than the meanings do.
const soon = p => Promise.race([p, new Promise(done => setTimeout(() => done(null), 700))]);
async function answerWord(lang, word, line, ctx) {
  const [found, list, to, exam] = await Promise.all([dict.lookup(lang, word, line, false, CANDIDATES, ctx.at, ctx.continues), levelsFor(lang), nativeLang(), examsFor(lang)]);
  const keep = LombDict.MAX_USES, base = { lang, word, line, at: ctx.at, expr: ctx.expr, keep };
  const res = !found.found ? found : Object.assign({}, found, { uses: await dict.withList(lang, LombReading.choose(found.uses, base).uses) });
  const out = await meanings.addTo(Object.assign({}, res, { level: levelOf(list, word, res), suggest: res.available && !res.found ? await dict.suggest(lang, word) : [] }), lang, to);
  if (out.found) out.level = levelOf(list, word, out);       // of the reading that is shown first
  // What wird, würde, haría … do in this line.
  const here = out.found && await helpers.here(lang, word, line, ctx.at, ctx.continues, to, u => soon(meanings.ofUse(lang, to, u))).catch(() => null);
  if (here) out.here = here;
  const needs = out.found && await needsOf(lang, line, ctx, out.uses[0]).catch(() => null);
  if (needs) out.needs = needs;
  const tag = exam && out.level ? exam.tagOf(out.level.look) : null;
  if (tag) out.level.exam = tag;
  return out;
}

// "Needs: auf + accusative" (core/preps.js): the preposition the verb has in this line, else the ones it always needs. pair = the pieces
// of the verb and its preposition in this line. Only when a verb is pointed at.
async function needsOf(lang, line, ctx, use) {
  if (lang !== 'de' && lang !== 'es') return null;
  const hits = Number.isInteger(ctx.at) ? (await marks.preps(lang, line, ctx.continues)).filter(p => p.at.includes(ctx.at) && p.i !== ctx.at) : [];
  if (hits.length) return { list: hits.map(p => [p.prep, p.kase]), pair: hits.length === 1 ? hits[0].at : null };
  if (!use || use.pos !== 'verb') return null;
  const base = String(use.base || use.word || '').toLowerCase(), list = LombPreps.needs(await dict.prepsOf(lang, (use.self ? use.self + ' ' : '') + base));
  return list.length ? { list, pair: null } : null;
}

// ---------- meanings in the user's language (core/meanings.js) ----------
const nativeLang = async () => LombI18n.nativeOf((await chrome.storage.local.get('settings')).settings || { nativeLang: 'en' }, navigator.language);
// Chrome's on-device translator runs in a hidden page (translate/translate.html). Storage: mt = { es: true } for the languages
// downloaded in the popup, m:<lang>:<English text> = a translation, so that each meaning is translated once.
const MT_KEY = 'mt', translating = new Map();
function translate(text, to) {
  const key = `m:${to}:${text}`;
  if (!translating.has(key)) translating.set(key, translateNew(key, text, to).catch(() => null).finally(() => translating.delete(key)));
  return translating.get(key);
}
async function translateNew(key, text, to) {
  const stored = await chrome.storage.local.get([key, MT_KEY]);
  if (stored[key]) return stored[key];
  if (!(stored[MT_KEY] || {})[to] || !chrome.offscreen) return null;
  await openTranslator();
  const r = await new Promise(done => chrome.runtime.sendMessage({ type: 'mt', text, to }, x => done(chrome.runtime.lastError ? null : x)));
  if (r && r.gone) await chrome.storage.local.set({ [MT_KEY]: Object.assign({}, stored[MT_KEY], { [to]: false }) });   // Chrome removed the language pack: the popup offers it again
  await noteProblem(r && r.text ? '' : !r ? 'no answer from the translator page' : r.gone ? `language pack "${to}": ${r.state || 'not there'}` : r.error || 'empty translation');
  if (!r || !r.text) return null;
  await chrome.storage.local.set({ [key]: r.text });
  return r.text;
}
// The last problem of the translator, shown in the popup (storage key mtProblem). It goes away with the next translation that works.
let problem = null;
async function noteProblem(text) {
  if (problem === null) problem = (await chrome.storage.local.get('mtProblem')).mtProblem || '';
  if (text === problem) return;
  problem = text;
  if (text) { console.warn('Lomb: translator:', text); await chrome.storage.local.set({ mtProblem: text }); } else await chrome.storage.local.remove('mtProblem');
}
let opening = null;
async function openTranslator() {
  if (await chrome.offscreen.hasDocument()) return;
  opening = opening || chrome.offscreen.createDocument({ url: 'translate/translate.html', reasons: ['WORKERS'],
    justification: 'Runs the built-in on-device translator, which is not available in a service worker.' }).finally(() => { opening = null; });
  await opening;
}
const meanings = LombMeanings.create({ dict, translate });
// How many suggested words one video has. Which ones they are depends on everything heard (core/suggest.js), all from storage.
async function suggestCount(content_id, lang) {
  const [all, list] = await Promise.all([chrome.storage.local.get(null), levelsFor(lang)]);
  if (!list) return 0;
  LombMyLevel.set((all.settings || {}).myLevel);
  const exps = [], tracks = {}, saved = [];
  for (const v of Object.values(all)) {
    if (!v || typeof v !== 'object') continue;
    if (v.rec === 'exposure') exps.push(v);
    else if (v.rec === 'track') (tracks[v.content_id] = tracks[v.content_id] || []).push(v);
    else if (v.rec === 'saved') saved.push(v);
  }
  const vids = LombSuggest.forVideos({ exps, tracks, listFor: l => l === lang ? list : null, levelFor: LombMyLevel.myLevelFor,
    saved, known: all.known, later: all.later, cleared: all.sugCleared, now: Date.now() });
  const v = vids.find(x => x.content_id === content_id);
  return v ? v.first : 0;                    // as many as My Words shows at first
}

// Records from before v0.30.0 have levels (A1 … C1.3): once to steps (core/suggest.js). The words are looked up in the lists again.
async function migrateTiers() {
  const keys = ['settings', 'known', 'later', 'suggestStats'], OLD = /"[ABC][12](\.\d)?"/;
  if (!OLD.test(JSON.stringify(await chrome.storage.local.get(keys)))) return;             // every start but the first
  const lists = { de: await levelsFor('de'), es: await levelsFor('es') };
  if (!lists.de || !lists.es) return;
  const find = (lang, word) => { const l = lists[lang] && lists[lang].find(word); return l && l.group !== 'Rare' ? l.group : null; };
  const all = await chrome.storage.local.get(null);                                         // read last: nothing slow between this and set()
  const saved = lang => Object.values(all).filter(r => r && r.rec === 'saved' && r.lang === lang && (r.occurrences || []).some(o => o.source === 'suggested')).map(r => r.text);
  const out = LombSuggest.migrateLevels(all, find, saved) || {};
  const s = all.settings || {}, mine = LombMyLevel.clean(s.myLevel);
  if (s.myLevel && JSON.stringify(mine) !== JSON.stringify(s.myLevel)) out.settings = Object.assign({}, s, { myLevel: mine });
  if (Object.keys(out).length) await chrome.storage.local.set(out);
}
const tiers = migrateTiers().catch(e => console.warn('Lomb: changing levels to tiers failed', e));

// Saved words that have no meaning in the user's language yet. One run at a time; a later call waits and runs again.
let filling = Promise.resolve();
const fillMeanings = () => filling = filling.then(async () => meanings.fillSaved(chrome.storage.local, await nativeLang()))
  .then(r => { if (r.filled) console.log(`Lomb: added meanings in the user's language to ${r.filled} saved words`); })
  .catch(e => console.warn('Lomb: adding meanings failed', e));

// Saved words: fold old one-record-per-click saves (s:<uuid>) into one record per word form.
// Runs on install, on every extension reload/update and on browser start, and when YouTube or the dashboard opens
// with saved words that have no gender or no parts yet ({ type: 'fillGenders' }). One run at a time.
let migrating = null;
const migrate = () => migrating || (migrating = runMigration().finally(() => { migrating = null; }));
const runMigration = () => LombSaved.migrateSaved(chrome.storage.local)
  .then(r => { if (r.merged) console.log(`Lomb: merged ${r.merged} saved records into ${r.items} items`); })
  .catch(e => console.warn('Lomb: saved-word migration failed', e))
  // Words that were saved with the line after theirs (before v0.95.0).
  .then(() => LombRepairLines.repairLines(chrome.storage.local))
  .then(r => { if (r.fixed) console.log(`Lomb: gave ${r.fixed} saved words their own line`); })
  .catch(e => console.warn('Lomb: repairing lines failed', e))
  // Invented compound meanings saved before v0.20.1 ("Gabungen" = Gabon + gene) are checked again.
  .then(() => LombSaved.recheckCompounds(chrome.storage.local, dict.lookup, dict.suggest, (to, use) => meanings.ofUse('de', to, use)))
  .then(r => { if (r.changed) console.log(`Lomb: corrected ${r.changed} saved compounds`); })
  .catch(e => console.warn('Lomb: checking saved compounds failed', e))
  // Then the gender of nouns saved before v0.13 (der / die / das).
  .then(() => LombSaved.fillGenders(chrome.storage.local, dict.lookup))
  .then(r => { if (r.filled) console.log(`Lomb: added the gender of ${r.filled} saved nouns`); })
  .catch(e => console.warn('Lomb: adding genders failed', e))
  // And the parts of compounds saved before v0.15 (Krämer + Brücke).
  .then(() => LombSaved.fillParts(chrome.storage.local, dict.lookup))
  .then(r => { if (r.filled) console.log(`Lomb: added the parts of ${r.filled} saved words`); })
  .catch(e => console.warn('Lomb: adding word parts failed', e))
  .then(() => { fillMeanings(); });
chrome.runtime.onInstalled.addListener(migrate);
// The user's language (settings.nativeLang, since v0.17). A new install starts with the browser's language and the popup asks
// once (askLang); an update keeps the language chosen before v0.17 (secondLang), which was English unless changed.
// Hunt and Chill, and the hunters switched on (core/hunters.js, since v0.58.0): settings from before are changed once, here.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const stored = (await chrome.storage.local.get('settings')).settings;
  const next = Object.assign({}, reason === 'install' && !stored ? LombHunters.fresh() : LombHunters.upgrade(stored));
  if (!LombI18n.isLang(next.nativeLang)) {
    const fresh = reason === 'install' && !next.secondLang;
    next.nativeLang = fresh ? LombI18n.fromBrowser(navigator.language) : LombI18n.isLang(next.secondLang) ? next.secondLang : 'en';
    if (fresh) next.askLang = next.askLevel = true;      // the popup asks for the language, then for the level (core/my_level.js)
    if (next.enabled === undefined) next.enabled = true;
    delete next.secondLang;
  }
  if (JSON.stringify(next) !== JSON.stringify(stored)) await chrome.storage.local.set({ settings: next });
});
chrome.runtime.onStartup.addListener(migrate);
// "New in Lomb" (core/news.js): what an update brought, for the sidebar. One change at a time. A new install shows nothing.
let newsQueue = Promise.resolve();
function changeNews(fn) {
  const p = newsQueue.then(async () => {
    const was = (await chrome.storage.local.get('news')).news, { state, id = null } = fn(was);
    if (JSON.stringify(state) !== JSON.stringify(was)) await chrome.storage.local.set({ news: state });
    return { id };
  });
  newsQueue = p.catch(() => {});
  return p;
}
// Is the Lomb icon hidden behind the puzzle piece? An older Chrome can't tell: then nobody is asked to pin it.
const hiddenIcon = async () => { try { return (await chrome.action.getUserSettings()).isOnToolbar === false; } catch (e) { return false; } };
chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  if (reason === 'update' && previousVersion) changeNews(s => ({ state: LombNews.updated(s, previousVersion, chrome.runtime.getManifest().version) }));
});
// Installed, updated or reloaded while YouTube or My Words is open: put Lomb into those tabs, so nobody has to refresh them
// (YouTube since v0.31.0, My Words since v0.55.1: until then its flags and buttons did nothing before a refresh).
// Chrome does this by itself only for pages opened later. The old copy in the tab takes itself off (youtube.js, retire; dashboard_bridge.js, connected).
const intoOpenTabs = () => Promise.all(['https://www.youtube.com/*', 'https://daniel-d-wu.github.io/learn-with-subtitles/*'].map(intoTabsOf));
async function intoTabsOf(url) {
  for (const tab of await chrome.tabs.query({ url })) {
    if (tab.discarded) continue;                 // loads fresh when it is opened
    const target = { tabId: tab.id };
    try {
      for (const s of chrome.runtime.getManifest().content_scripts.filter(s => s.matches.includes(url))) {
        if (s.css) await chrome.scripting.insertCSS({ target, files: s.css });
        await chrome.scripting.executeScript({ target, files: s.js, world: s.world || 'ISOLATED' });
      }
    } catch (e) { console.warn('Lomb: could not start in an open tab, it needs a refresh', e); }
  }
}
chrome.runtime.onInstalled.addListener(intoOpenTabs);

const UA = 'LombInput/0.5 (personal language-learning browser extension)';

const URLS = {
  // Structured definitions, keyed by language code ("experimental" Wikimedia endpoint).
  def: t => `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(t)}`,
  // Full page HTML (MediaWiki core REST API): fallback if the endpoint above stops working.
  html: t => `https://en.wiktionary.org/w/rest.php/v1/page/${encodeURIComponent(t)}/html`,
  // Category members, e.g. "German idioms|<continue token>" (expression list).
  cat: t => {
    const [cat, cont] = t.split('|');
    return `https://en.wiktionary.org/w/api.php?action=query&list=categorymembers&cmnamespace=0&cmlimit=500&format=json` +
      `&cmtitle=${encodeURIComponent('Category:' + cat)}${cont ? '&cmcontinue=' + encodeURIComponent(cont) : ''}`;
  },
};

// Word reports (core/reports.js): only written here, one change at a time. op: add (a new report, or one put back by Undo),
// note (the user's words), remove, sent (they went into an export file), forget (a language is removed from this browser).
// What the inbox for flags has to know goes along in the same change (core/flag_send.js, since v0.37.0).
let reportQueue = Promise.resolve();
function reportOp(msg) {
  const run = async () => {
    const st = await chrome.storage.local.get(['reports', 'flagInbox']), map = st.reports || {};
    let next = map, rep = null, inbox = LombFlags.stateOf(st.flagInbox), ask = false;
    if (msg.op === 'add') { rep = LombReports.make(Object.assign({}, msg.report, { ext: chrome.runtime.getManifest().version })); if (!rep) return { ok: false };
      if (!msg.undone && map[rep.id]) return { ok: true, id: rep.id, report: map[rep.id], ask: false };       // My Words asked again: it is already kept
      ({ map: next, inbox } = LombFlags.back(LombReports.add(map, rep), inbox, rep.id));
      rep = next[rep.id];
      ask = !msg.undone && LombFlags.isWord(rep) && LombFlags.mayAsk(inbox);      // a phrase is not sent                     // the page shows the question then
      if (ask) inbox.asked++;
    }
    else if (msg.op === 'note' && map[msg.id]) next = LombFlags.changed(LombReports.setNote(map, msg.id, msg.note), msg.id);
    else if (msg.op === 'reason' && map[msg.id]) next = LombFlags.changed(LombReports.setReason(map, msg.id, msg.reason), msg.id);
    else if (msg.op === 'remove' && map[msg.id]) { rep = map[msg.id]; next = LombReports.remove(map, msg.id); inbox = LombFlags.forget(inbox, [rep]); }
    else if (msg.op === 'forget') {
      const mine = Object.values(map).filter(r => String(r.lang).split('-')[0] === msg.lang);
      next = mine.reduce((m, r) => LombReports.remove(m, r.id), map);
      inbox = LombFlags.forget(inbox, mine);
    }
    else if (msg.op === 'sent' && Array.isArray(msg.ids)) next = LombReports.markSent(map, msg.ids.slice(0, LombReports.MAX), new Date().toISOString());
    else return { ok: false };
    await chrome.storage.local.set({ reports: next, flagInbox: inbox });
    if (msg.op !== 'sent') flags.soon();
    return { ok: true, id: rep && rep.id, report: rep, ask };
  };
  return inReportQueue(run);
}
function inReportQueue(run) {
  const p = reportQueue.then(run);
  reportQueue = p.catch(() => {});
  return p;
}
// Sends the flags, if the user agreed. Lomb's background is not always running: what is left waits for its next start.
const flags = LombFlags.sender({
  native: () => nativeLang(),
  change: fn => inReportQueue(async () => {
    const st = await chrome.storage.local.get(['reports', 'flagInbox']), was = { map: st.reports || {}, inbox: LombFlags.stateOf(st.flagInbox) }, now = fn(was), set = {};
    if (now.map !== was.map) set.reports = now.map;
    if (now.inbox !== was.inbox) set.flagInbox = now.inbox;
    if (Object.keys(set).length) await chrome.storage.local.set(set);
    return now.out;
  }),
});
flags.poke();
// The answer to "Send your flags to the Lomb team?", or the switch in Settings on My Words.
const flagAnswer = on => inReportQueue(async () => {
  const inbox = LombFlags.stateOf((await chrome.storage.local.get('flagInbox')).flagInbox);
  await chrome.storage.local.set({ flagInbox: Object.assign(inbox, { on, fails: 0, next: 0 }) });
  flags.soon();
  return { ok: true };
});

// One sentence of the sidebar, only after a click on its button (core/translate_one.js).
const translator = {
  count: { get: () => chrome.storage.local.get('translateCount').then(r => r.translateCount), set: v => chrome.storage.local.set({ translateCount: v }) },
  today: () => { const d = new Date(), two = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; },
};
const translateOne = LombTranslate.create(translator);
// Signs for automatic subtitles that have none, only while "Add missing punctuation" is on (core/punctuate.js, since v0.96.0).
const punctuate = LombPunctuate.create({ today: translator.today,
  count: { get: () => chrome.storage.local.get('punctCount').then(r => r.punctCount), set: v => chrome.storage.local.set({ punctCount: v }) } });
const askPunctuation = async (lang, words) => {
  const { settings } = await chrome.storage.local.get('settings');
  return settings && settings.punctuation === true ? punctuate(lang, words) : { error: 'day' };
};
// The meaning of a saved phrase the dictionary doesn't know: only the phrase and the two languages are sent (core/phrase_meaning.js, since v0.81.0).
const phrases = LombPhraseMeaning.create({ store: chrome.storage.local, ask: translateOne, native: nativeLang, today: translator.today });

async function patternsOf(id) {
  const track = (await chrome.storage.local.get('t:' + id))['t:' + id], lang = track && String(track.audio_lang || track.lang || '').split('-')[0].toLowerCase();
  if (!track || !Array.isArray(track.cues) || !LEVEL_LANGS.has(lang)) return null;
  const rec = { rec: 'patterns', v: LombMarks.PATTERNS, lang, n: track.cues.length, f: track.fetched_at || null, hits: [] };
  for (let i = 0; i < track.cues.length; i += 50) {
    const some = track.cues.slice(i, i + 50).map(c => String(c[2] || ''));
    const got = await Promise.all(some.map(t => t && t.length <= 2000 ? marks.patterns(lang, t, !/[.,;:!?…]["”“»«]?\s*$/.test(t)) : []));
    got.forEach((hits, n) => { for (const h of hits) rec.hits.push([i + n, ...h]); });
  }
  await chrome.storage.local.set({ ['p:' + id]: rec });
  return rec;
}

// The same words on every computer (core/sync_service.js, since v0.57.2). Does nothing for someone who hasn't signed in.
const sync = LombSyncService.create({ chrome,
  before: async () => { await tiers; await LombSaved.migrateSaved(chrome.storage.local); },
  came: patch => { if (patch.set.settings || Object.keys(patch.set).some(k => k.startsWith('s:'))) fillMeanings(); },
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  flags.poke();
  if (sync.message(msg, sender, sendResponse)) return true;
  if (msg && msg.type === 'syncReady') { sendResponse(sync.ready); return; }        // is signing in offered at all? (tests/modes.js)
  if (msg && msg.type === 'news' && typeof msg.vid === 'string' && msg.vid.length <= 100) {
    hiddenIcon().then(hidden => changeNews(s => LombNews.pick(LombNews.pin(s, hidden), msg.vid, { lang: msg.lang, native: msg.native }))).then(sendResponse).catch(() => sendResponse({ id: null }));
    return true;
  }
  // Chill has no sidebar: one line, once, for whoever was in Chill when the modes moved into the icon. With how to pin it, if it is hidden.
  if (msg && msg.type === 'chillNews') {
    hiddenIcon().then(async hidden => {
      const { id } = await changeNews(s => LombNews.waiting(s, 'icon-menu') ? { state: LombNews.close(s, 'icon-menu'), id: 'icon-menu' } : { state: s });
      sendResponse({ ids: id ? hidden ? [id, LombNews.PIN.id] : [id] : [] });
    }).catch(() => sendResponse({ ids: [] }));
    return true;
  }
  if (msg && msg.type === 'newsClose' && typeof msg.id === 'string') { changeNews(s => ({ state: LombNews.close(s, msg.id) })).then(sendResponse).catch(() => sendResponse({})); return true; }
  if (msg && msg.type === 'punctuate') { askPunctuation(msg.lang, msg.words).then(sendResponse).catch(() => sendResponse({ error: 'later' })); return true; }
  if (msg && msg.type === 'translateOne') { translateOne(msg.from, msg.to, msg.text).then(sendResponse); return true; }
  if (msg && msg.type === 'phraseSaved' && typeof msg.key === 'string' && msg.key.startsWith('s:')) { phrases.saved(msg.key).catch(() => {}); return; }
  if (msg && msg.type === 'oldPhrases' && LEVEL_LANGS.has(msg.lang)) { phrases.older(msg.lang); return; }          // My Words, the page Saved phrases
  if (msg && msg.type === 'flagAnswer' && typeof msg.on === 'boolean') { flagAnswer(msg.on).then(sendResponse).catch(() => sendResponse({ ok: false })); return true; }
  if (msg && msg.type === 'report' && ['add', 'note', 'reason', 'remove', 'sent', 'forget'].includes(msg.op)) {
    reportOp(msg).then(sendResponse).catch(e => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  if (msg && msg.type === 'fillGenders') {     // the page redraws when the records change (storage.onChanged)
    migrate().then(() => sendResponse({ ok: true }));
    return true;
  }
  // The language was changed, a word was saved without a meaning in it, or the translator was downloaded.
  if (msg && msg.type === 'fillMeanings') { fillMeanings().then(() => sendResponse({ ok: true })); return true; }
  if (msg && msg.type === 'mtIdle') { if (chrome.offscreen) chrome.offscreen.closeDocument().catch(() => {}); return; }
  // The meaning of one word or expression that was not looked up in the offline dictionary.
  if (msg && msg.type === 'local' && /^[a-z]{2,3}$/.test(msg.lang || '') && typeof msg.word === 'string' && msg.word.length <= 200 && typeof msg.gloss === 'string') {
    nativeLang().then(to => meanings.addTo({ uses: [{ word: msg.word, pos: String(msg.pos || '').toLowerCase(), gloss: msg.gloss.slice(0, 300) }] }, msg.lang, to))
      .then(r => sendResponse({ local: r.uses[0].local || null, late: !!r.late })).catch(() => sendResponse({}));
    return true;
  }
  if (msg && msg.type === 'dict' && /^[a-z]{2,3}$/.test(msg.lang || '') && typeof msg.word === 'string' && msg.word.length <= 80) {
    const ctx = { continues: msg.continues === true, at: Number.isInteger(msg.at) && msg.at >= 0 ? msg.at : undefined, expr: typeof msg.expr === 'string' ? msg.expr.slice(0, 120) : '' };
    answer(msg.lang, msg.word, typeof msg.line === 'string' ? msg.line.slice(0, 600) : '', ctx)
      .then(sendResponse)
      .catch(() => sendResponse({ available: false }));
    return true;
  }
  // The sidebar's tab Saved and My Words: today's meanings of each saved word [word, stored short meaning, gender, text, line] (LombSaved.listKey),
  // or null (then the stored one is shown).
  // In the order of the dictionary's files, so that each file is read once.
  if (msg && msg.type === 'meaningLines' && /^[a-z]{2}$/.test(msg.lang || '') && Array.isArray(msg.words) && msg.words.length <= 20000) {
    const lists = msg.words.map(() => null), notes = msg.words.map(() => null), ok = x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && x[0].length <= 80 && x[1].length <= 400;
    const todo = msg.words.map((x, i) => [x, i]).filter(([x]) => ok(x)).sort((a, b) => a[0][0].toLowerCase() < b[0][0].toLowerCase() ? -1 : 1);
    (async () => {
      for (let i = 0; i < todo.length; i += 40) await Promise.all(todo.slice(i, i + 40).map(async ([x, at]) => { const [, , gender, text, line] = x.map(y => typeof y === 'string' ? y.slice(0, 600) : ''); lists[at] = await dict.savedList(msg.lang, x[0], x[1], x.length > 2 ? { gender, text, line } : null); const own = lists[at] || x[1].includes(';') ? null : [x[1]];            // no list: the saved meaning itself, when its explanation is known
        notes[at] = await dict.notesOf(msg.lang, x[0], lists[at] || own); if (own && notes[at]) lists[at] = own; }));
      sendResponse({ lists, notes });
    })().catch(() => sendResponse({ lists: [] }));
    return true;
  }
  // My Words: the exam tags of the words in its list, for the Exam word column. has: the private file is there.
  if (msg && msg.type === 'exams' && Array.isArray(msg.words)) {
    // level: one word whose word level the page Exam words wants too (since v0.89.0).
    const one = typeof msg.level === 'string' && msg.level.length <= 80 ? levelsFor(msg.lang).then(l => l && l.find(msg.level)) : null;
    Promise.all([examsFor(msg.lang), one]).then(([x, level]) => sendResponse({ has: !!x, level: x && level || null, tags: x ? msg.words.slice(0, 20000).filter(w => typeof w === 'string' && w.length <= 80).map(w => [w, x.tagOf(w)]).filter(([, e]) => e) : [] }));
    return true;
  }
  // My Words: the exam tag of the word whose card is open (core/exam.js; null without the private file).
  if (msg && msg.type === 'exam' && typeof msg.word === 'string' && msg.word.length <= 80) {
    examsFor(msg.lang).then(x => sendResponse({ exam: x ? x.tagOf(msg.word) : null }));
    return true;
  }
  // Hunt mode: the step of each word of a video, at once (core/levels.js; forms count through their base word),
  // and the base word of each form from the list (for the words answered "I know it", core/suggest.js).
  if (msg && msg.type === 'levels' && LEVEL_LANGS.has(msg.lang) && Array.isArray(msg.words) && msg.words.length <= 20000) {
    levelsFor(msg.lang).then(list => {
      const groups = {}, bases = {};
      for (const w of msg.words) if (typeof w === 'string' && w.length <= 80) {
        const l = list && list.find(w);
        groups[w] = l ? l.group : null;
        if (l && l.source === 'rank' && l.base && l.base.toLowerCase() !== w) bases[w] = l.base.toLowerCase();
        // Tat / tat: the same letters are another word. Only where it differs: "tat#n" = the noun, "tat#l" = in lower case.
        for (const [end, noun] of [['#n', true], ['#l', false]]) {
          const x = list && list.find(w, { noun });
          if (!x || !l || !x.base || x.base.toLowerCase() === String(l.base).toLowerCase()) continue;
          groups[w + end] = x.group; bases[w + end] = x.base.toLowerCase();
        }
      }
      sendResponse({ groups, bases });
    }).catch(() => sendResponse({ groups: {} }));
    return true;
  }
  // Hunt mode: the marks of some lines of a video (core/marks.js), [{ t: text, c: goes on in the next line }], and base words for ★.
  if (msg && msg.type === 'marks' && LEVEL_LANGS.has(msg.lang) && Array.isArray(msg.lines) && msg.lines.length <= 100) {
    const line = l => l && typeof l.t === 'string' && l.t.length <= 2000 ? marks.line(msg.lang, l.t, l.c === true, msg.verbs === true ? 'verbs' : undefined) : null;
    Promise.all(msg.lines.map(line)).then(lines => sendResponse({ lines })).catch(() => sendResponse({}));
    return true;
  }
  if (msg && msg.type === 'bases' && LEVEL_LANGS.has(msg.lang) && Array.isArray(msg.words) && msg.words.length <= 1000) {
    const words = msg.words.filter(w => typeof w === 'string' && w.length <= 80);
    Promise.all([marks.bases(msg.lang, words), msg.verbs === true ? marks.verbs(msg.lang, words.filter(w => !w.includes('#'))) : undefined])
      .then(([bases, verbs]) => sendResponse({ bases, verbs })).catch(() => sendResponse({}));
    return true;
  }
  // My Words, the filter Pattern (since v0.48.0): what one video has of each pattern. Worked out once, kept under p:<track>.
  if (msg && msg.type === 'patterns' && typeof msg.id === 'string' && msg.id.length <= 200) {
    patternsOf(msg.id).then(rec => sendResponse({ rec })).catch(() => sendResponse({}));
    return true;
  }
  // The end-of-video note: how many suggested words this video has, counted like the dashboard does (core/suggest.js).
  if (msg && msg.type === 'suggestCount' && LEVEL_LANGS.has(msg.lang) && typeof msg.content_id === 'string' && msg.content_id.length <= 100) {
    suggestCount(msg.content_id, msg.lang).then(n => sendResponse({ n })).catch(() => sendResponse({ n: 0 }));
    return true;
  }
  if (msg && msg.type === 'bundled' && /^[a-z]{2,3}$/.test(msg.lang || '')) {   // expression list shipped in lists/
    fetch(chrome.runtime.getURL(`lists/${msg.lang}.json`))
      .then(async r => sendResponse({ status: r.status, body: r.ok ? await r.text() : '' }))
      .catch(() => sendResponse({ status: 0, body: '' }));
    return true;
  }
  if (!msg || msg.type !== 'wikt' || !URLS[msg.kind] || typeof msg.term !== 'string' || msg.term.length > 300) return;
  fetch(URLS[msg.kind](msg.term), { headers: { 'Api-User-Agent': UA } })
    .then(async r => sendResponse({ status: r.status, body: r.ok ? await r.text() : '' }))
    .catch(() => sendResponse({ status: 0, body: '' }));
  return true; // async response
});
