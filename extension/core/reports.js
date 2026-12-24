// Word reports (since v0.29.0): the flag ⚑ next to a word says "something is wrong with this word" (meaning, gender,
// level, …). A report keeps the word, the line it was in, what Lomb showed for it and an optional note. Reports are kept
// in chrome.storage.local under `reports` ({ [id]: report }), and go into the popup's Export JSONL (one line each,
// rec: 'report'), for the developer: tools/read_reports.js. No list on My Words since v0.32.0. If the user agreed, they are also sent to
// the Lomb team's inbox, without the video (core/flag_send.js, since v0.37.0; it keeps `inbox` on each report).
//
// Only the background worker writes `reports` (one change at a time); the YouTube page and the My Words bridge send it
// { type: 'report', op, … }. Loaded by background.js, the YouTube page, the My Words bridge and the My Words page.
//
// report = { id, at, lang, word, where, line, at_word, shown, vid, title, t, reason, note, sent, ext }
//   reason    'definition' (wrong definition) | 'no_definition' (Lomb shows none; since v0.32.1) | 'not_word' (not a real word) | 'other' | null (not said; before v0.29.3)
//             a line: 'literal' (translated too literally) | 'translation' (wrong translation) | 'caption' (the subtitle itself is wrong) | 'other' | null
//   where     'box' (word box on YouTube) | 'line' (a whole subtitle line, since v0.33.0, on My Words since v0.37.0, there without trans; word is '') | 'suggested' | 'saved' | 'phrases' | 'words' (My Words tabs)
//   line      the line the word was in (the subtitle line, or the example line on My Words)
//   at_word   which word of the line it is (index, as core/heard.js splits it), or null
//   shown     what Lomb showed: { readings: [{ pos, gloss, base, gender, local }], meaning, gender, level, missing }
//   only where 'line': trans (the translation shown), by ('lomb' | 'youtube' | '' none), native (its language), whole (the full sentence it translates, when
//             the line is a piece of one; since v0.34.0), before / after (the lines
//             around it), kind (YouTube's track kind, 'asr' = automatic), joined (Lomb had whole sentences, not YouTube's pieces)
//   t         seconds into the video, or null; note: the user's words (may be empty); sent: when it went into a file, or null
(function (g) {
  'use strict';
  const MAX = 500, NOTE = 1000;
  const WHERE = ['box', 'line', 'suggested', 'saved', 'phrases', 'words'];
  const REASONS = ['definition', 'no_definition', 'not_word', 'other'];
  const LINE_REASONS = ['literal', 'translation', 'caption', 'other'];
  const reasonsFor = where => where === 'line' ? LINE_REASONS : REASONS;
  const reasonOf = (x, where) => reasonsFor(where).includes(x) ? x : null;
  const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
  const strOrNull = (s, n) => typeof s === 'string' && s ? s.slice(0, n) : null;
  const num = x => Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null;
  const okLang = l => typeof l === 'string' && /^[a-z]{2,3}$/.test(l);
  const okId = id => typeof id === 'string' && /^[\w-]{6,60}$/.test(id);

  // What the word box showed, from a lookup answer (core/saved.js fromOffline, or a live Wiktionary answer).
  function shownOf(res) {
    if (!res || !res.found) return { readings: [], meaning: '', gender: null, level: null, missing: true };
    const level = res.level && res.level.group ? res.level.group : null;
    if (res.uses && res.uses.length) {
      const readings = res.uses.slice(0, 5).map(u => ({ pos: str(u.pos, 30), gloss: str(u.gloss, 300), base: strOrNull(u.base, 80),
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
    const meaning = str((g.LombSaved && g.LombSaved.savedMeaning(f)) || f.short_gloss || f.gloss, 300);
    return { readings: [], meaning, gender: strOrNull(f.gender, 10), level: strOrNull(level, 10), missing: !meaning };
  }

  // A clean report from what a page sent (never trusts its shape).
  function make(f, now = new Date(), id = null) {
    if (!f || !okLang(f.lang)) return null;
    const whole = f.where === 'line';
    if (whole ? !str(f.line, 600).trim() : typeof f.word !== 'string' || !f.word.trim() || f.word.length > 200) return null;
    const sh = f.shown && typeof f.shown === 'object' ? f.shown : {};
    const readings = Array.isArray(sh.readings) ? sh.readings.slice(0, 5).map(r => ({ pos: str(r && r.pos, 30), gloss: str(r && r.gloss, 300),
      base: strOrNull(r && r.base, 80), gender: strOrNull(r && r.gender, 10), local: strOrNull(r && r.local, 300) })) : [];
    return Object.assign({
      id: okId(id) ? id : okId(f.id) ? f.id : (g.crypto && g.crypto.randomUUID ? g.crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2, 10)),
      at: typeof f.at === 'string' && !isNaN(Date.parse(f.at)) ? f.at : now.toISOString(),
      lang: f.lang, word: whole ? '' : f.word.trim(), where: WHERE.includes(f.where) ? f.where : 'box',
      line: str(f.line, 600), at_word: Number.isInteger(f.at_word) && f.at_word >= 0 ? f.at_word : null,
      shown: { readings, meaning: str(sh.meaning, 300), gender: strOrNull(sh.gender, 10), level: strOrNull(sh.level, 10), missing: !!sh.missing },
      vid: typeof f.vid === 'string' && /^[\w-]{1,40}$/.test(f.vid) ? f.vid : null, title: str(f.title, 300), t: num(f.t),
      reason: reasonOf(f.reason, f.where), note: str(f.note, NOTE), sent: typeof f.sent === 'string' && !isNaN(Date.parse(f.sent)) ? f.sent : null, ext: str(f.ext, 20),
    }, whole ? { trans: str(f.trans, 1000), by: f.by === 'lomb' || f.by === 'youtube' ? f.by : '', native: okLang(f.native) ? f.native : null,
      whole: str(f.whole, 600), before: str(f.before, 600), after: str(f.after, 600), kind: str(f.kind, 20), joined: !!f.joined } : {});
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
  const setReason = (map, id, reason) => !map || !map[id] ? map : Object.assign({}, map, { [id]: Object.assign({}, map[id], { reason: reasonOf(reason, map[id].where) }) });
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

  const ofLine = (map, lang, vid, line) => list(map).find(r => r.where === 'line' && r.lang === lang && r.vid === vid && r.line === str(line, 600)) || null;

  // The reports of a sentence wherever it was flagged (My Words shows it without its video).
  const ofText = (map, lang, line) => list(map).filter(r => r.where === 'line' && r.lang === lang && r.line === str(line, 600));

  g.LombReports = { MAX, WHERE, REASONS, LINE_REASONS, reasonsFor, setReason, ofWord, inLine, ofLine, ofText, shownOf, shownOfFields, make, add, setNote, remove, markSent, list, lines };
})(typeof globalThis !== 'undefined' ? globalThis : self);
