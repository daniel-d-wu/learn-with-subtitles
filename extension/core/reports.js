// Word reports (since v0.29.0): the flag ⚑ next to a word says "something is wrong with this word" (meaning, gender,
// level, …). A report keeps the word, the line it was in, what Lomb showed for it and an optional note. Reports are kept
// in chrome.storage.local under `reports` ({ [id]: report }), and go into the popup's Export JSONL (one line each,
// rec: 'report'), for the developer: tools/read_reports.js. No list on My Words since v0.32.0. If the user agreed, they are also sent to
// the Lomb team's inbox, without the line and the video (core/flag_send.js, since v0.37.0; it keeps `inbox` on each report).
//
// Only the background worker writes `reports` (one change at a time); the YouTube page and the My Words bridge send it
// { type: 'report', op, … }. Loaded by background.js, the YouTube page, the My Words bridge and the My Words page.
//
// report = { id, at, lang, word, where, line, at_word, shown, vid, title, t, reason, note, sent, ext }
//   reason    'definition' (wrong definition) | 'no_definition' (Lomb shows none; since v0.32.1) | 'not_word' (not a real word) | 'other' | null (not said; before v0.29.3)
//   where     'box' (word box on YouTube) | 'suggested' | 'saved' | 'phrases' | 'words' (My Words tabs)
//   line      the line the word was in (the subtitle line, or the example line on My Words)
//   at_word   which word of the line it is (index, as core/heard.js splits it), or null
//   shown     what Lomb showed: { readings: [{ pos, gloss, base, gender, local }], meaning, gender, level, missing }
//   Until v0.39.1 whole sentences could be flagged too: where 'line', word '', with trans, by, native, whole, before, after, kind, joined.
//   Such records stay as they are, here and in the export file; nothing new is made of that kind.
//   t         seconds into the video, or null; note: the user's words (may be empty); sent: when it went into a file, or null
(function (g) {
  'use strict';
  const MAX = 500, NOTE = 1000;
  const WHERE = ['box', 'suggested', 'saved', 'phrases', 'words'];
  const REASONS = ['definition', 'no_definition', 'not_word', 'other'];
  // Only a single word is sent to the Lomb team (since v0.40.0): a phrase can be a whole subtitle line. Phrases can be flagged again
  // since v0.53.0; such a flag stays on the user's computer and in the export (core/flag_send.js), and the box says so.
  // One word means: letters with ' or - between them, or an abbreviation core/heard.js knows ("z.B."). Two words held together by a dash,
  // a dot or a sign you can't see are a phrase.
  const ONE = /^[\p{L}\p{M}][\p{L}\p{M}'’\-]*$/u;
  function isWord(x) {
    if (typeof x !== 'string') return false;
    const w = x.trim(), known = g.LombHeard && !/\s/.test(w) ? g.LombHeard.words(w) : [];
    return ONE.test(w) || (known.length === 1 && known[0] === w);
  }
  const reasonsFor = word => isWord(word) ? REASONS : REASONS.filter(x => x !== 'not_word');
  const reasonOf = x => REASONS.includes(x) ? x : null;
  const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
  const strOrNull = (s, n) => typeof s === 'string' && s ? s.slice(0, n) : null;
  const num = x => Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null;
  const okLang = l => typeof l === 'string' && /^[a-z]{2,3}$/.test(l);
  const okId = id => typeof id === 'string' && /^[\w-]{6,60}$/.test(id);

  // What the word box showed, from a lookup answer (core/saved.js fromOffline, or a live Wiktionary answer).
  // max: how many meanings of each reading the box had.
  function shownOf(res, max = 4) {
    if (!res || !res.found) return { readings: [], meaning: '', gender: null, level: null, missing: true };
    const level = res.level && res.level.group ? res.level.group : null;
    if (res.uses && res.uses.length) {
      const readings = res.uses.slice(0, 5).map(u => ({ pos: str(u.pos, 30), gloss: str(u.list ? u.list.slice(0, max).join('; ') : u.gloss, 300), base: strOrNull(u.self ? u.self + ' ' + u.base : u.base, 80),
        gender: strOrNull(u.gender, 10), local: u.local && u.local.short ? str(u.local.short, 300) : null }));
      return { readings, meaning: readings[0].gloss, gender: readings[0].gender, level, missing: false };
    }
    const grp = (res.useLemma ? res.lemmaGroups : res.groups) || [], first = grp[0] && grp[0].defs && grp[0].defs[0];
    const meaning = str(res.short || (first && first.text), 300);
    return { readings: grp.slice(0, 3).map(x => ({ pos: str(x.pos, 30), gloss: str(x.defs && x.defs[0] && x.defs[0].text, 300), base: strOrNull(res.lemma, 80), gender: null, local: null })),
      meaning, gender: null, level, missing: false };
  }
  // What a My Words row or card showed: a saved record or the fields from core/saved.js fieldsOf.
  function shownOfFields(f, level) {
    f = f || {};
    const meaning = str((g.LombSaved && g.LombSaved.meaningText(f)) || f.short_gloss || f.gloss, 300);
    // A verb with sich (se): which one it is stands in base, the word of the flag is the verb alone (since v0.75.0).
    const self = f.verb && /^sich \S+$|^\S+[aeií]rse$/.test(f.base || '');
    return { readings: self ? [{ pos: 'verb', gloss: meaning, base: str(f.base, 80), gender: null, local: null }] : [], meaning, gender: strOrNull(f.gender, 10), level: strOrNull(level, 10), missing: !meaning };
  }

  // A clean report from what a page sent (never trusts its shape).
  function make(f, now = new Date(), id = null) {
    if (!f || !okLang(f.lang)) return null;
    if (typeof f.word !== 'string' || !f.word.trim() || f.word.length > 200) return null;
    const sh = f.shown && typeof f.shown === 'object' ? f.shown : {};
    const readings = Array.isArray(sh.readings) ? sh.readings.slice(0, 5).map(r => ({ pos: str(r && r.pos, 30), gloss: str(r && r.gloss, 300),
      base: strOrNull(r && r.base, 80), gender: strOrNull(r && r.gender, 10), local: strOrNull(r && r.local, 300) })) : [];
    return {
      id: okId(id) ? id : okId(f.id) ? f.id : (g.crypto && g.crypto.randomUUID ? g.crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2, 10)),
      at: typeof f.at === 'string' && !isNaN(Date.parse(f.at)) ? f.at : now.toISOString(),
      lang: f.lang, word: f.word.trim(), where: WHERE.includes(f.where) ? f.where : 'box',
      line: str(f.line, 600), at_word: Number.isInteger(f.at_word) && f.at_word >= 0 ? f.at_word : null,
      shown: { readings, meaning: str(sh.meaning, 300), gender: strOrNull(sh.gender, 10), level: strOrNull(sh.level, 10), missing: !!sh.missing },
      vid: typeof f.vid === 'string' && /^[\w-]{1,40}$/.test(f.vid) ? f.vid : null, title: str(f.title, 300), t: num(f.t),
      reason: reasonOf(f.reason), note: str(f.note, NOTE), sent: typeof f.sent === 'string' && !isNaN(Date.parse(f.sent)) ? f.sent : null, ext: str(f.ext, 20),
    };
  }

  // Changes to the map (each returns a new map; the oldest reports go past MAX).
  function add(map, rep) {
    const next = Object.assign({}, map);
    if (!rep) return next;
    next[rep.id] = rep;
    const ids = Object.keys(next);
    if (ids.length > MAX) ids.sort((a, b) => String(next[a].at).localeCompare(String(next[b].at))).slice(0, ids.length - MAX).forEach(id => delete next[id]);
    return next;
  }
  const setNote = (map, id, note) => !map || !map[id] ? map : Object.assign({}, map, { [id]: Object.assign({}, map[id], { note: str(note, NOTE) }) });
  const setReason = (map, id, reason) => !map || !map[id] ? map : Object.assign({}, map, { [id]: Object.assign({}, map[id], { reason: reasonOf(reason) }) });
  function remove(map, id) { const next = Object.assign({}, map); delete next[id]; return next; }
  function markSent(map, ids, at) {
    const next = Object.assign({}, map);
    for (const id of ids || []) if (next[id] && !next[id].sent) next[id] = Object.assign({}, next[id], { sent: at });
    return next;
  }
  const list = map => Object.values(map || {}).filter(r => r && r.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  // The lines for the export file: every report kept, newest first.
  const lines = map => list(map).map(r => Object.assign({ rec: 'report' }, r));

  // The reports of a word (any line, for My Words), or of the word in one line of one video (the word box).
  const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  const ofWord = (map, lang, word) => list(map).filter(r => r.lang === lang && same(r.word, word));
  const inLine = (map, lang, word, vid, line) => ofWord(map, lang, word).find(r => r.where === 'box' && r.vid === vid && r.line === str(line, 600)) || null;

  g.LombReports = { MAX, WHERE, REASONS, isWord, reasonsFor, setReason, ofWord, inLine, shownOf, shownOfFields, make, add, setNote, remove, markSent, list, lines };
})(typeof globalThis !== 'undefined' ? globalThis : self);
