// The same words on every computer: joining (extension/core/sync_join.js) and the rounds of syncing (core/sync.js), with made-up
// words, storage and a drive in memory. Run: deno run --allow-read tools/test_sync.js
await import('../extension/core/i18n.js'); await import('../extension/core/lemma_es.js'); await import('../extension/core/levels.js'); await import('../extension/core/saved.js');
await import('../extension/core/my_level.js'); await import('../extension/core/suggest.js'); await import('../extension/core/heard.js'); await import('../extension/core/language_data.js');
await import('../extension/core/sync_join.js'); await import('../extension/core/sync.js');
const S = globalThis.LombSaved, J = globalThis.LombSyncJoin, Y = globalThis.LombSync, G = globalThis.LombSuggest;
let ok = 0, bad = 0;
const check = (what, yes, more) => { if (yes) ok++; else { bad++; console.log('FAIL', what, more === undefined ? '' : JSON.stringify(more).slice(0, 900)); } };
const same = (a, b) => J.canon(a) === J.canon(b), copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));

let clock = Date.parse('2026-01-10T10:00:00Z');
const iso = () => new Date(clock).toISOString(), later = (ms = 60e3) => { clock += ms; };
// The user's Google Drive. fail(op, n): called before every request, may throw.
function cloud() {
  const files = new Map(); let n = 0;
  const me = { files, reads: 0, writes: 0, fail: () => {}, newest: null };
  me.drive = {
    list: async () => { me.fail('list'); return [...files].map(([id, f]) => ({ id, name: f.name })); },
    read: async id => { me.fail('read'); me.reads++; return files.has(id) ? JSON.parse(files.get(id).text) : null; },
    write: async (name, data) => { me.fail('write'); me.writes++; const id = 'f' + ++n; files.set(id, { name, text: JSON.stringify(data) }); me.fail('written'); return id; },
    remove: async id => { me.fail('remove'); files.delete(id); },
  };
  return me;
}
// A computer: storage like chrome.storage.local, and Lomb on it.
function computer(name, c) {
  const data = {}; let kept = null, onWrite = null, onBefore = null;
  const first = async (op, keys) => { if (onBefore && onBefore.op === op && keys.includes(onBefore.key)) { const f = onBefore.f; onBefore = null; await page(f); } };
  // f: what a page does in the middle of a write. Its own writes don't count as the write to wait for.
  const page = async f => { const kept = [onBefore, onWrite]; onBefore = onWrite = null; await f(); [onBefore, onWrite] = kept; };
  const pick = keys => Object.fromEntries((keys === null ? Object.keys(data) : [].concat(keys)).filter(k => k in data).map(k => [k, copy(data[k])]));
  const store = { get: async keys => pick(keys),
    set: async o => { await first('set', Object.keys(o)); for (const [k, v] of Object.entries(o)) { data[k] = copy(v); engine.saw(k, copy(v)); } if (onWrite) { const f = onWrite; onWrite = null; await page(f); } },
    remove: async keys => { await first('remove', [].concat(keys)); for (const k of [].concat(keys)) if (k in data) { delete data[k]; engine.saw(k, undefined); } if (onWrite) { const f = onWrite; onWrite = null; await page(f); } } };
  const keep = { load: async () => copy(kept), save: async b => { kept = copy(b); }, clear: async () => { kept = null; } };
  const make = () => Y.create({ store, keep, drive: c.drive, device: name, now: () => clock, settle: 1 });
  let engine = make();
  const me = { name, data, store,
    get engine() { return engine; }, get book() { return kept; },
    restart: () => { engine = make(); }, during: f => { onWrite = f; }, justBefore: (op, key, f) => { onBefore = { op, key, f }; },
    signIn: async () => { await engine.start(); await engine.round(null); }, sync: keys => engine.round(keys === undefined ? null : keys),
    save: async (lang, text, line, more = {}) => {
      const k = S.savedKey(lang, text);
      await store.set({ [k]: S.upsertSaved(data[k], Object.assign({ text, words: [text], lang, phrase: false, meaning_lang: 'en', short_gloss: 'meaning of ' + text, gloss: 'meaning of ' + text }, more),
        { t: iso(), vid: 'v1', content_id: 'youtube:v1', title: 'T', exp_id: name + '-1', vt: 1, cue_idx: 0, cue_text: line, source: 'overlay' }) });
    },
    del: async (lang, text) => { const k = S.savedKey(lang, text), was = copy(data[k]); await store.remove(k); return () => store.set({ [k]: was }); },
    row: (lang, text) => data[S.savedKey(lang, text)],
    lines: (lang, text) => ((data[S.savedKey(lang, text)] || {}).occurrences || []).map(o => o.cue_text).sort(),
    know: (lang, word) => store.set({ known: Object.assign({}, data.known, { [lang + '|' + word]: { word, lang, at: iso(), level: '2.1', source: 'suggested', check: false } }) }),
    unknow: (lang, word) => { const m = Object.assign({}, data.known); delete m[lang + '|' + word]; return store.set({ known: m }); },
    watch: (id, vid, lang, minutes) => store.set({
      ['x:2026-01-10:' + id]: { rec: 'exposure', exp_id: id, content_id: 'youtube:' + vid, vid, watched_on: '2026-01-10', t_start: iso(), t_end: iso(), audio_lang: lang, track_lang: lang, minutes, plays: [[0, minutes * 60, 1]], ranges: [[0, minutes * 60]] },
      [`t:youtube:${vid}:${lang}:asr`]: { rec: 'track', content_id: 'youtube:' + vid, vid, lang, audio_lang: lang, kind: 'asr', fetched_at: iso(), n_cues: 2, cues: [[0, 2, 'uno ' + vid], [2, 4, 'dos ' + vid]] } }),
    level: (lang, l) => store.set({ settings: Object.assign({ enabled: true, askLang: true, askLevel: true }, data.settings, { myLevel: Object.assign({}, (data.settings || {}).myLevel, { [lang]: l }), askLevel: false }) }),
    lang: l => store.set({ settings: Object.assign({ enabled: true }, data.settings, { nativeLang: l, askLang: false }) }),
    counts: () => G.counts(G.withOthers(data.suggestStats, data.suggestOthers)),
  };
  return me;
}
// What both must have in common.
const common = m => { const out = {}; for (const [k, v] of Object.entries(m.data)) if (/^[xls]:/.test(k) || ['known', 'later', 'sugCleared'].includes(k) && Object.keys(v).length) out[k] = v; else if (k.startsWith('t:')) out[k] = v.cues;
  out.settings = { nativeLang: (m.data.settings || {}).nativeLang, myLevel: (m.data.settings || {}).myLevel || {} }; out.counts = m.counts(); return out; };
const equal = (what, a, b) => check(what, same(common(a), common(b)), [a, b].map(m => Object.keys(common(m))));

for (const [lang, one, two, line] of [['de', 'Brücke', 'gehen', 'Die Brücke ist lang.'], ['es', 'puente', 'andar', 'El puente es largo.']]) {
  const T = s => lang + ': ' + s, c = cloud(), a = computer('aaa', c), b = computer('bbb', c);
  await a.lang('en'); await a.level(lang, '3'); await a.watch('a1', 'v1', lang, 5); await a.save(lang, one, line); later(); await a.know(lang, two);
  await a.store.set({ suggestStats: G.countAnswer(G.addSeen(null, lang, { [two]: '2.1' }), lang, '2.1', 'known', 1) });
  const before = copy(a.data);
  await a.signIn();
  check(T('the first sync changes nothing on the first computer'), same(before, a.data), a.data);
  later(); await b.store.set({ settings: { enabled: true, nativeLang: 'es', askLang: true, askLevel: true, sidebar: false } }); await b.signIn();
  equal(T('a new computer has the same'), a, b);
  check(T('level and language came along and are not asked again'), b.data.settings.myLevel[lang] === '3' && b.data.settings.nativeLang === 'en' && !b.data.settings.askLang && !b.data.settings.askLevel, b.data.settings);
  check(T('the sidebar setting stays on each computer'), b.data.settings.sidebar === false && !('sidebar' in a.data.settings));
  check(T('counts: once'), b.counts()[lang]['2.1'].known === 1 && b.counts()[lang]['2.1'].shown === 1 && !b.data.suggestStats, b.counts());
  // Test 1: both ways
  later(); await b.save(lang, one, 'x2'); await b.sync(); await a.sync();
  check(T('a change on the second shows up on the first'), same(a.lines(lang, one), [line, 'x2'].sort()) && a.row(lang, one).save_count === 2 && a.row(lang, one).last_saved === iso(), a.row(lang, one));
  equal(T('both the same'), a, b);
  // Test 5: ten times without a change
  const still = [copy(a.data), copy(b.data)], writes = c.writes, reads = c.reads;
  for (let i = 0; i < 10; i++) { later(); await a.sync(); await b.sync(); }
  check(T('ten rounds without a change change nothing'), same(still, [a.data, b.data]) && c.writes === writes && c.reads - reads <= 1, [c.writes - writes, c.reads - reads]);
  // Test 2: both offline, the same word
  later(); await a.save(lang, 'neu', 'on a'); later(); await b.save(lang, 'neu', 'on b', { short_gloss: '', gloss: null });
  await a.sync(); await b.sync(); await a.sync();
  check(T('saved on both: one row, both sentences, with its meaning'), [a, b].every(m => same(m.lines(lang, 'neu'), ['on a', 'on b']) && m.row(lang, 'neu').short_gloss === 'meaning of neu'), a.row(lang, 'neu'));
  equal(T('both the same after that'), a, b);
  // Test 3: deleting while the other is offline, and Undo
  later(); const undo = await a.del(lang, 'neu'); await a.sync(); later(); await b.sync();
  check(T('deleted on both'), !a.row(lang, 'neu') && !b.row(lang, 'neu'));
  for (let i = 0; i < 3; i++) { later(); await b.sync(); await a.sync(); }
  check(T('it stays deleted'), !a.row(lang, 'neu') && !b.row(lang, 'neu'));
  later(); await undo(); await a.sync(); await b.sync();
  check(T('Undo brings it back on both'), same(a.lines(lang, 'neu'), ['on a', 'on b']) && same(b.lines(lang, 'neu'), ['on a', 'on b']), b.row(lang, 'neu'));
  later(); await a.del(lang, 'neu'); later(); await b.save(lang, 'neu', 'saved again'); await a.sync(); await b.sync(); await a.sync();
  check(T('deleted on one, saved again on the other: the new sentence stays'), same(a.lines(lang, 'neu'), ['saved again']) && same(b.lines(lang, 'neu'), ['saved again']), [a.lines(lang, 'neu'), b.lines(lang, 'neu')]);
  // I know it, taken back
  later(); await b.unknow(lang, two); await b.sync(); await a.sync();
  check(T('a Known mark removed on one is removed on both'), !Object.keys(a.data.known).length && !Object.keys(b.data.known).length);
  // Newest level
  later(); await a.level(lang, '4'); later(); await b.level(lang, '5'); await a.sync(); await b.sync(); await a.sync();
  check(T('the newest level'), a.data.settings.myLevel[lang] === '5' && b.data.settings.myLevel[lang] === '5');
  // Counts: one part per computer
  later(); await b.store.set({ suggestStats: G.countAnswer(b.data.suggestStats, lang, '2.1', 'saved', 1) }); await a.store.set({ suggestStats: G.countAnswer(a.data.suggestStats, lang, '2.1', 'known', 1) });
  for (let i = 0; i < 4; i++) { later(); await a.sync(); await b.sync(); }
  check(T('counts are added up, not doubled'), [a, b].every(m => m.counts()[lang]['2.1'].known === 2 && m.counts()[lang]['2.1'].saved === 1), [a.counts(), b.counts()]);
  // The same video on both: two viewings, one track, uploaded once
  later(); await a.watch('a2', 'v9', lang, 3); await b.watch('b2', 'v9', lang, 4); await a.sync(); await b.sync(); await a.sync();
  const tracks = [...c.files.values()].filter(f => f.name.includes('.t.')).flatMap(f => Object.keys(JSON.parse(f.text).items)).filter(k => k.includes('v9'));
  check(T('the same video on both: two viewings, its captions uploaded once'), Object.keys(a.data).filter(k => k.startsWith('x:')).length === 3 && tracks.length === 1, tracks);
  equal(T('both the same with videos'), a, b);
  // Test 8: remove a language, on every computer; the other language stays
  const other = lang === 'de' ? 'es' : 'de';
  await a.save(other, 'algo', 'otra'); await a.watch('a3', 'v3', other, 2); later(); await a.sync(); await b.sync(); later();
  const plan = LombLanguageData.plan(copy(a.data), lang); await a.store.set(plan.update); await a.store.remove(plan.remove); await a.sync(); later(); await b.sync(); later(); await a.sync();
  check(T('a removed language is gone on both, the other stays'), [a, b].every(m => !Object.keys(m.data).some(k => k.startsWith('s:' + lang)) && m.row(other, 'algo') && !(m.data.settings.myLevel || {})[lang] && !m.counts()[lang]
    && Object.keys(m.data).filter(k => /^[xt]:/.test(k)).length === 2), [Object.keys(b.data), b.counts()]);
  check(T('and its captions and lines are gone from the copy'), ![...c.files.values()].some(f => f.text.includes('uno v1') || f.text.includes(line)), [...c.files.values()].map(f => f.name));
  // Sign out, delete words, sign in: the first sync only adds
  later(); await a.del(other, 'algo'); await a.sync(); await b.engine.stop(); later(); await b.signIn(); await a.sync();
  check(T('signed in again: a word this computer still has comes back, it is not deleted'), a.row(other, 'algo') || !b.row(other, 'algo'));
}

for (const lang of ['de', 'es']) { // "Clear all suggestions" counts on every computer, and so does its Undo.
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c), T = s => lang + ': ' + s, at = m => (m.data.sugCleared || {})[lang], both = async () => { later(); await a.sync(); later(); await b.sync(); later(); await a.sync(); };
  const early = iso(); await b.store.set({ sugCleared: { [lang]: early } }); later(); const late = iso(); await a.store.set({ sugCleared: { [lang]: late } }); later(); await a.signIn(); later(); await b.signIn(); await both();
  check(T('cleared on both before the first sync: the later time'), at(a) === late && at(b) === late, [at(a), at(b)]);
  later(); const third = iso(); await b.store.set({ sugCleared: { [lang]: third, xx: third } }); await both(); check(T('cleared on one: cleared on both'), at(a) === third && a.data.sugCleared.xx === third, a.data.sugCleared);
  later(); await a.store.set({ sugCleared: { [lang]: late, xx: third } }); await both(); check(T('Undo on the other computer counts too'), at(a) === late && at(b) === late && b.data.sugCleared.xx === third, b.data.sugCleared);
  later(); await b.store.set({ sugCleared: { xx: third } }); await both(); check(T('Undo of the first time: gone on both'), !at(a) && !at(b) && a.data.sugCleared.xx === third, a.data.sugCleared);
}
{ // The first sync never deletes, whatever the copy says.
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c);
  await a.save('de', 'Haus', 'Z1'); await a.save('de', 'Baum', 'Z1'); await b.save('de', 'Haus', 'Z2'); Object.assign(b.data, copy(Object.fromEntries(Object.entries(a.data).filter(([k]) => k.includes('baum')))));
  await a.signIn(); later(); await a.del('de', 'Haus'); await a.del('de', 'Baum'); await a.sync(); later();
  await b.signIn(); await a.sync();
  check('first sync: deleted elsewhere, still here: stays, on both', [a, b].every(m => m.row('de', 'Baum') && same(m.lines('de', 'Haus'), ['Z2'])), [a.data, b.data]);
}
{ // Stopped at every possible request, on either side: nothing lost, nothing twice.
  for (let stop = 1; stop < 40; stop++) {
    const c = cloud(), a = computer('aaa', c), b = computer('bbb', c); let left = stop;
    for (const w of ['eins', 'zwei', 'drei']) { await a.save('de', w, 'A ' + w); await b.save('de', w, 'B ' + w); }
    await a.watch('a1', 'v1', 'de', 1); await b.watch('b1', 'v2', 'de', 1);
    c.fail = () => { if (--left === 0) throw Object.assign(Error('offline'), { kind: 'offline' }); };
    for (const m of [a, b, a, b]) { later(); try { if (!m.book) await m.signIn(); else await m.sync(); } catch (e) { if (e.kind !== 'offline') throw e; m.restart(); } }
    c.fail = () => {}; later(); await a.sync(); await b.sync(); await a.sync();
    const good = [a, b].every(m => ['eins', 'zwei', 'drei'].every(w => same(m.lines('de', w), ['A ' + w, 'B ' + w])) && Object.keys(m.data).filter(k => k.startsWith('x:')).length === 2);
    check('internet lost at request ' + stop, good && same(common(a), common(b)), common(a));
  }
}
{ // A page saves in the very moment another computer's change is written.
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c);
  await a.save('de', 'Haus', 'Z1'); await a.signIn(); await b.signIn(); later(); await a.save('de', 'Haus', 'Z2'); await a.know('de', 'gut'); await a.sync();
  const old = copy(b.data[S.savedKey('de', 'Haus')]); later(10e3);
  b.during(async () => { b.data[S.savedKey('de', 'Haus')] = old; await b.save('de', 'Haus', 'Z3'); });     // it had read the row before
  await b.sync(); await b.sync(); await a.sync();
  check('saved in the same moment: all three sentences on both', [a, b].every(m => same(m.lines('de', 'Haus'), ['Z1', 'Z2', 'Z3'])), [a.lines('de', 'Haus'), b.lines('de', 'Haus')]);
  later(); await a.know('de', 'neu'); await a.sync(); later(10e3); const was = copy(b.data.known); await b.sync(); later(100); b.data.known = was; await b.know('de', 'alt'); later(5000);
  await b.sync(['known']); await a.sync();
  check('a list overwritten right after: nothing counts as deleted', [a, b].every(m => same(Object.keys(m.data.known).sort(), ['de|alt', 'de|gut', 'de|neu'])), [a.data.known, b.data.known]);
}
for (const [lang, word] of [['de', 'Brücke'], ['es', 'puente']]) { // … or in the moment just before it (found by the Quality Engineer).
  const key = S.savedKey(lang, word), settled = async (a, b) => { for (let i = 0; i < 3; i++) { later(); await b.sync(); later(); await a.sync(); } };
  const two = async () => { const c = cloud(), a = computer('aaa', c), b = computer('bbb', c); await a.save(lang, word, 'Z1'); await a.signIn(); later(); await b.signIn(); later(); return [a, b]; };
  { const [a, b] = await two(); await a.del(lang, word); await a.sync(); later();
    b.justBefore('remove', key, () => b.save(lang, word, 'Z2')); await b.sync(); await settled(a, b);
    check(lang + ': saved just before another computer\'s deletion: only the new sentence, on both', [a, b].every(m => same(m.lines(lang, word), ['Z2'])), [a.lines(lang, word), b.lines(lang, word)]); }
  { const [a, b] = await two(); await a.del(lang, word); await a.sync(); later(); const was = copy(b.data[key]);
    b.justBefore('remove', key, async () => { await b.store.remove(key); await b.store.set({ [key]: was }); }); await b.sync(); await settled(a, b);
    check(lang + ': the same row written again adds nothing: it stays deleted', [a, b].every(m => !m.row(lang, word)), [a.lines(lang, word), b.lines(lang, word)]); }
  { const [a, b] = await two(); await a.save(lang, word, 'Z2'); await a.sync(); later();
    b.justBefore('set', key, () => b.save(lang, word, 'Z3')); await b.sync(); await settled(a, b);
    check(lang + ': saved just before another computer\'s sentence is written: all three, on both', [a, b].every(m => same(m.lines(lang, word), ['Z1', 'Z2', 'Z3'])), [a.lines(lang, word), b.lines(lang, word)]); }
  { const [a, b] = await two(); await a.del(lang, word); later(); await a.save(lang, word, 'Z2'); await a.sync(); later();
    b.justBefore('set', key, () => b.save(lang, word, 'Z3')); await b.sync(); await settled(a, b);
    check(lang + ': the deleted sentence does not come back with the new one', [a, b].every(m => same(m.lines(lang, word), ['Z2', 'Z3'])), [a.lines(lang, word), b.lines(lang, word)]); }
  { const [a, b] = await two(); await a.know(lang, 'x1'); await a.sync(); later(); await b.know(lang, 'x0'); await b.sync(); later(); await a.unknow(lang, 'x1'); await a.sync(); later();
    b.justBefore('set', 'known', () => b.know(lang, 'x2')); await b.sync(); await settled(a, b);
    check(lang + ': a Known mark set in that moment stays', [a, b].every(m => Object.keys(m.data.known).includes(lang + '|x2')), [a.data.known, b.data.known]); }
}
for (const [lang, word] of [['de', 'Brücke'], ['es', 'puente']]) { // Deleted in the moment a change of another computer is written, or right after (found by the Quality Engineer).
  const key = S.savedKey(lang, word), rounds = async (a, b) => { for (let i = 0; i < 5; i++) { later(); await b.sync(); later(); await a.sync(); } };
  const arriving = async (more = async () => {}) => { const c = cloud(), a = computer('aaa', c), b = computer('bbb', c); await a.save(lang, word, 'Z1'); await a.know(lang, 'x1'); await a.signIn(); later(); await b.signIn(); later();
    await a.save(lang, word, 'Z2'); await a.know(lang, 'x2'); await more(a, b); await a.sync(); later(10e3); return [a, b]; };
  const gone = (what, a, b, lines = []) => check(lang + ': ' + what, [a, b].every(m => same(m.lines(lang, word), lines)), [a.lines(lang, word), b.lines(lang, word)]);
  const marks = (what, a, b, list) => check(lang + ': ' + what, [a, b].every(m => same(Object.keys(m.data.known).sort(), list.map(w => lang + '|' + w))), [a, b].map(m => Object.keys(m.data.known)));
  { const [a, b] = await arriving(); let saw = 0; b.during(async () => { saw = b.lines(lang, word).length; await b.del(lang, word); }); await b.sync();
    check(lang + ': deleted right after the new sentence was written: gone at once', saw === 2 && !b.row(lang, word), b.lines(lang, word)); await rounds(a, b); gone('… and on both for good', a, b); }
  { const [a, b] = await arriving(); b.justBefore('set', key, () => b.del(lang, word)); await b.sync(); await rounds(a, b); gone('deleted just before: only the sentence that was not known yet', a, b, ['Z2']); }
  { const [a, b] = await arriving(); b.during(async () => { await b.del(lang, word); await b.save(lang, word, 'Z3'); }); await b.sync(); await rounds(a, b); gone('deleted and saved again in that moment: only the new one', a, b, ['Z3']); }
  { const [a, b] = await arriving(); b.during(async () => { await (await b.del(lang, word))(); }); await b.sync(); await rounds(a, b); gone('deleted and Undo in that moment: all there', a, b, ['Z1', 'Z2']); }
  { const [a, b] = await arriving(); await b.sync(); later(1000); await b.del(lang, word); await b.sync(); await rounds(a, b); gone('deleted a second after it came', a, b); }
  { const [a, b] = await arriving(); await b.sync(); later(1000); await b.del(lang, word); await b.save(lang, word, 'Z3'); await b.sync(); await rounds(a, b); gone('deleted and saved again a second after it came', a, b, ['Z3']); }
  { const [a, b] = await arriving(); await b.del(lang, word); await b.sync(); await rounds(a, b); gone('deleted before the round: only the sentence that was not known yet', a, b, ['Z2']); }
  for (const w of ['x1', 'x2']) {
    { const [a, b] = await arriving(); b.during(() => b.unknow(lang, w)); await b.sync(); await rounds(a, b); marks('a Known mark taken back in that moment: ' + w, a, b, ['x1', 'x2'].filter(x => x !== w)); }
    { const [a, b] = await arriving(); await b.sync(); later(1000); await b.unknow(lang, w); await b.sync(['known']); await rounds(a, b); marks('… and a second later: ' + w, a, b, ['x1', 'x2'].filter(x => x !== w)); }
  }
  { const [a, b] = await arriving(); b.justBefore('set', 'known', () => b.unknow(lang, 'x1')); await b.sync(); await rounds(a, b); marks('… and just before', a, b, ['x2']); }
  { const [a, b] = await arriving(); const old = copy(b.data.known); b.during(() => { delete old[lang + '|x1']; return b.store.set({ known: old }); }); await b.sync(); await rounds(a, b); marks('… by a page that did not know the new mark yet: that one stays', a, b, ['x2']); }
  { const other = lang === 'de' ? 'es' : 'de', [a, b] = await arriving(a => a.level(other, '3')); b.justBefore('set', 'settings', () => b.level(lang, '4')); await b.sync(); await rounds(a, b);
    check(lang + ': two languages\' levels set in the same moment: both stay', [a, b].every(m => m.data.settings.myLevel[lang] === '4' && m.data.settings.myLevel[other] === '3'), [a.data.settings, b.data.settings]); }
  { const [a, b] = await arriving(a => a.watch('a1', 'v1', lang, 2)), x = 'x:2026-01-10:a1'; b.during(() => b.store.remove([x])); await b.sync(); const at = x in b.data; await rounds(a, b);
    check(lang + ': a viewing removed in that moment stays removed', !at && !(x in a.data) && !(x in b.data)); }
}
{ // Uploaded, but never confirmed, and Chrome restarted: a word deleted after that stays deleted.
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c); await a.signIn(); await b.signIn(); later(); await b.know('de', 'gut'); await b.sync(); later();
  let there = false; c.fail = op => { if (op === 'written') { there = [...c.files.values()].some(f => f.text.includes('Z5')); throw Object.assign(Error(), { kind: 'offline' }); } };
  await a.save('de', 'Haus', 'Z4'); a.during(() => a.save('de', 'Haus', 'Z5')); await a.sync().catch(() => {}); c.fail = () => {}; a.restart(); later(); await a.del('de', 'Haus');
  for (let i = 0; i < 3; i++) { later(); await a.sync(); later(); await b.sync(); }
  check('uploaded without a confirmation, then deleted: stays deleted', there && !a.row('de', 'Haus') && !b.row('de', 'Haus'), [there, a.lines('de', 'Haus'), b.lines('de', 'Haus')]);
}
{ // Files are tidied up, and a third computer still gets everything.
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c), d = computer('ddd', c);
  await a.signIn(); await b.signIn();
  for (let i = 0; i < 50; i++) { later(); await a.save('es', 'palabra' + i, 'L' + i); await a.sync(); if (i % 7 === 0) await b.sync(); }
  await b.sync(); await d.signIn();
  check('at most ' + Y.LIMIT + ' files with changes', c.files.size <= Y.LIMIT + 1, c.files.size);
  check('after tidying up everybody has all 50', [a, b, d].every(m => Object.keys(m.data).filter(k => k.startsWith('s:')).length === 50));
}
{ // The copy was deleted; a newer Lomb; a change is not everything again.
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c);
  await a.save('de', 'Haus', 'Z1'); await a.signIn(); await b.signIn(); await b.save('de', 'Tür', 'Z2'); await b.sync(); later(30 * 60e3);
  await a.engine.wipe(); let kind = null; try { await b.sync(); } catch (e) { kind = e.kind; }
  check('the copy was deleted: noticed, the words stay', kind === 'gone' && b.row('de', 'Haus') && b.row('de', 'Tür') && !c.files.size, kind);
  await a.engine.stop(); later(); await a.signIn(); c.files.set('n1', { name: 'lomb2.zzz.d.1.gz', text: '{}' }); const n = c.writes; await a.save('de', 'Dach', 'Z'); kind = null;
  try { await a.sync(); } catch (e) { kind = e.kind; }
  check('files of a newer Lomb: stops and writes nothing', kind === 'update' && c.writes === n, kind);
  c.files.delete('n1'); c.files.set('n2', { name: 'lomb1.zzz.d.1.gz', text: JSON.stringify({ format: 1, items: { 's:de:x': { o: 5 }, 'x:1': 'no', 'x:2': [1, null], 'zz:1': [1, 2], 's:de:y': { o: { a: [5, { t: 'x' }] } }, 'known': [3, 4] } }) });
  await a.sync(); check('nonsense in a file is ignored', !Object.keys(a.data).some(k => ['s:de:x', 'x:1', 'x:2', 'zz:1', 's:de:y'].includes(k)));
  const text = [...c.files.values()].filter(f => f.name.includes('.aaa.')).pop().text; check('only the change is sent', text.includes('Dach') && !text.includes('Haus'), text);
}
{ // Chance: three computers do random things in random order. In the end all are the same, and no sentence is lost that nobody deleted.
  let seed = +(globalThis.Deno.args[0] || 7); const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  for (let game = 0; game < 40; game++) {
    const c = cloud(), all = ['aaa', 'bbb', 'ddd'].map(n => computer(n, c)), words = ['Haus', 'Tür', 'gehen', 'puente'], added = new Map(), dropped = []; let n = 0;
    const drop = async (m, w) => { for (const l of m.lines('de', w)) { added.delete(l); dropped.push([l, w]); } if (m.row('de', w)) await m.del('de', w); };
    for (const m of all) { if (rnd(2)) { await m.save('de', words[rnd(4)], 'before ' + m.name); } }
    const start = new Map(all.map(m => [m, copy(m.data)]));
    for (const m of all) { later(); await m.signIn(); }
    for (let i = 0; i < 40; i++) {
      later(5000 + rnd(60) * 1000); const m = all[rnd(3)], w = words[rnd(4)], op = rnd(10);
      if (op < 4) { const line = 'S' + n++; added.set(line, w); await m.save('de', w, line); }
      else if (op === 4) await drop(m, w);
      else if (op === 5) await m.know('de', w); else if (op === 6) await m.unknow('de', w); else if (op === 7) m.restart();
      else { if (!rnd(3)) { const line = 'S' + n++, k = S.savedKey('de', w), at = ['set', 'remove'][rnd(2)]; m.justBefore(at, k, async () => { added.set(line, w); await m.save('de', w, line); }); }
        const what = rnd(6); if (what < 3) m.during(what < 2 ? () => drop(m, w) : async () => { const line = 'S' + n++; added.set(line, w); await m.save('de', w, line); });
        try { c.fail = () => { if (!rnd(12)) throw Object.assign(Error(), { kind: 'offline' }); }; await m.sync(); } catch (e) { if (e.kind !== 'offline') throw e; } finally { c.fail = () => {}; m.justBefore(); m.during(null); } }
    }
    for (let r = 0; r < 3; r++) for (const m of all) { later(); await m.sync(); }
    const left = [...added].filter(([line, w]) => !all[0].lines('de', w).includes(line));
    check('game ' + game + ': all the same', same(common(all[0]), common(all[1])) && same(common(all[0]), common(all[2])), Object.keys(Object.assign({}, ...all.map(m => m.data))).filter(k => !all.every(m => same(m.data[k], all[0].data[k]))).map(k => [k, all.map(m => [m.lines('de', k.slice(5)), m.book.items[k]])]));
    check('game ' + game + ': no sentence lost', !left.length, left);
    const back = dropped.filter(([line, w]) => all[0].lines('de', w).includes(line));
    check('game ' + game + ': nothing deleted came back', !back.length, back);
  }
}
// ---------- Lomb's ID at Google: a file of its own, never in the repository ----------
{
  const code = Deno.readTextFileSync('extension/core/google.js');
  const ready = id => { const w = { LOMB_GOOGLE_ID: id }; new Function('window', code)(w); return w.LombGoogle.ready; };
  check('no ID: not ready', [undefined, '', '  ', 5].every(id => ready(id) === false));
  check('an ID: ready', ready('made-up') === true);
  check('google_id.js is ignored by git', /^google_id\.js$/m.test(Deno.readTextFileSync('.gitignore').replaceAll('\r', '')));
  const found = [], look = dir => { for (const f of Deno.readDirSync(dir)) { const p = dir + '/' + f.name; if (f.isDirectory) { if (f.name !== 'dict' && f.name !== 'data') look(p); } else if (/\.(js|json|html|md)$/.test(f.name) && f.name !== 'google_id.js' && /\d-?\w*\.apps\.googleusercontent\.com/.test(Deno.readTextFileSync(p))) found.push(p); } };
  for (const d of ['extension', 'dashboard', 'tests', 'tools']) look(d);
  check('no ID in any other file', !found.length, found);
}
// The whole sentence of a saved word (since v0.95.0) goes along with it, next to sightings from before.
{
  const c = cloud(), a = computer('aaa', c), b = computer('bbb', c), k = S.savedKey('de', 'Koffer');
  const at = (day, line, more = {}) => ({ t: `2026-01-0${day}T10:00:00.000Z`, vid: 'v' + day, content_id: 'youtube:v' + day, title: 'T', exp_id: 'e' + day, vt: 1, cue_idx: 0, cue_text: line, source: 'overlay', ...more });
  const item = { text: 'Koffer', words: ['Koffer'], lang: 'de', phrase: false, short_gloss: 'suitcase', gloss: 'suitcase' }, sentence = { text: 'Der Koffer, den sie gestern gekauft hat, steht im Flur.', from: 0 };
  await a.store.set({ [k]: S.upsertSaved(null, item, at(1, 'Der Koffer,', { sentence })) });
  await b.store.set({ [k]: S.upsertSaved(null, item, at(2, 'Mein Koffer ist schwer.')) });
  await a.signIn(); later(); await b.signIn(); later(); await a.sync(); later(); await b.sync();
  check('sentence: both computers have the same row', same(a.row('de', 'Koffer'), b.row('de', 'Koffer')), [a.row('de', 'Koffer'), b.row('de', 'Koffer')]);
  check('sentence: it came along, the old sighting has none', same(b.row('de', 'Koffer').occurrences.map(o => o.sentence || null), [sentence, null]), b.row('de', 'Koffer').occurrences);
  await b.store.set({ [k]: S.upsertSaved(b.row('de', 'Koffer'), item, at(3, 'Wo ist der Koffer?')) }); later(); await b.sync(); later(); await a.sync();
  check('sentence: still there after a change on the other computer', same(a.row('de', 'Koffer').occurrences.map(o => o.sentence || null), [sentence, null, null]), a.row('de', 'Koffer').occurrences);
}

console.log(ok + ' passed, ' + bad + ' failed');
if (bad) Deno.exit(1);
