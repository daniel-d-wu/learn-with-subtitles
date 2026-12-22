// Modes and Suggested words (ops/pm/specs/chill-mode-and-suggested-words.md, since v0.28.0).
// Shared by the YouTube script (mode, end-of-video note), the popup (mode), the background worker (the note's count) and the
// dashboard (the Suggested words tab), so that all of them pick the same words.
//
// Modes: settings.mode = 'hunt' | 'standard' | 'chill', one for all languages. Before v0.28.0 there was only settings.hunt.
// Storage (see ops/shared/data_contract.md):
//   known   { "de|brücke": { word, lang, at, level, source: 'suggested', check } }   "I know it" (check: ~1 in 5, a later meaning check)
//   later   { "de|brücke": { at, level } }                                          "Not now": hidden for 7 days from `at`
//   suggestStats { seen: { de: { "brücke": "B1.2" } }, answers: { de: { "B1.2": { known, saved, later } } } }
//            seen = words shown on the dashboard at least once (shown per group = how many of them have that group)
(function (g) {
  'use strict';
  const MODES = ['hunt', 'standard', 'chill'];
  const modeOf = s => s && MODES.includes(s.mode) ? s.mode : s && s.hunt === true ? 'hunt' : 'standard';
  const LATER_MS = 7 * 24 * 3600 * 1000, CHECK_PART = 0.2;
  const levelGroups = () => g.LombLevels.GROUPS;  // A1 … C1.3 (Rare is no level); core/levels.js, not needed for modeOf (popup)
  const wordKey = (lang, word) => lang + '|' + String(word).toLowerCase();

  // The groups suggested for a level: the Hunt range, plus the group just below and just above it (one word each).
  function groupsFor(level) {
    const range = g.LombLevels.huntGroups(level);
    if (!range.length) return null;
    const lo = levelGroups().indexOf(range[0]), hi = levelGroups().indexOf(range[range.length - 1]);
    return { range, below: levelGroups()[lo - 1] || null, above: levelGroups()[hi + 1] || null };
  }
  const isLater = (later, key, now) => { const x = later && later[key]; return !!x && now - Date.parse(x.at) < LATER_MS; };

  // The suggested words of each video, newest video first.
  //   exps, tracks: the viewing and track records (as for LombHeard.perDay); Hunt viewings give none.
  //   listFor(lang) -> LombLevels list or null; levelFor(lang) -> the user's level or null.
  //   saved: [{ lang, text }]; known, later: the stored maps; now: ms.
  // -> [{ content_id, vid, lang, title, at, words: [{ word (base form), key, level (from the list), form, line, s, videos }] }]
  function forVideos({ exps, tracks, listFor, levelFor, saved, known, later, now }) {
    const out = [], ok = exps.filter(x => x && x.mode !== 'hunt');
    const savedBases = new Set();
    for (const s of saved || []) {
      const list = listFor(s.lang); if (!list || !s.text) continue;
      const l = list.find(s.text);
      savedBases.add(wordKey(s.lang, l && l.base ? l.base : s.text));
    }
    const videos = new Map(), vidsOf = new Map();          // content_id -> { …, words: Map }, base key -> Set of videos
    for (const { day, lang, content_id, last: x, lines } of g.LombHeard.perDay(ok, tracks)) {
      const list = listFor(lang); if (!list) continue;
      const at = String(x.t_end || x.t_start || day);
      const v = videos.get(content_id) || videos.set(content_id, { content_id, vid: x.vid || String(content_id).replace(/^youtube:/, ''), lang, title: x.title || '', at: '', words: new Map() }).get(content_id);
      if (at > v.at) { v.at = at; if (x.title) v.title = x.title; }
      for (const { cue: [s, , text], heard } of lines) {
        if (!heard) continue;
        for (const form of g.LombHeard.words(text)) {
          const l = list.find(form);
          if (!l || l.source !== 'rank' || !levelGroups().includes(l.group) || !l.base) continue;     // no Rare, names, numbers, estimates
          const key = wordKey(lang, l.base);
          (vidsOf.get(key) || vidsOf.set(key, new Set()).get(key)).add(content_id);
          const w = v.words.get(key), first = [day, s];
          if (!w || first[0] < w.first[0] || (first[0] === w.first[0] && s < w.first[1])) v.words.set(key, { word: l.base, key, level: l, form, line: text, s, first });
        }
      }
    }
    for (const v of videos.values()) {
      const gs = groupsFor(levelFor(v.lang));
      if (!gs) continue;
      const free = [...v.words.values()].filter(w => !savedBases.has(w.key) && !(known && known[w.key]) && !isLater(later, w.key, now))
        .map(w => Object.assign(w, { videos: (vidsOf.get(w.key) || new Set()).size }));
      const order = (a, b) => a.level.sort - b.level.sort || a.level.rank - b.level.rank || b.videos - a.videos;     // by level, then how common
      const inRange = free.filter(w => gs.range.includes(w.level.group));
      const one = group => group ? free.filter(w => w.level.group === group).sort(order).slice(0, 1) : [];
      const words = [...inRange, ...one(gs.below), ...one(gs.above)].sort(order);
      if (words.length) out.push(Object.assign(v, { words: words.map(({ first, ...w }) => w) }));
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }

  // youtube.com/watch?v=<id>&t=<seconds - 2>
  const linkOf = (vid, s) => `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}&t=${Math.max(0, Math.floor(s - 2))}s`;

  // The record of an "I know it" answer.
  const knownRecord = (word, lang, level, at, random = Math.random) => ({ word, lang, at, level, source: 'suggested', check: random() < CHECK_PART });

  // suggestStats with one answer added (n = 1) or taken back (n = -1).
  function countAnswer(stats, lang, group, answer, n) {
    const s = Object.assign({ seen: {}, answers: {} }, stats || {});
    s.answers = Object.assign({}, s.answers);
    const byGroup = s.answers[lang] = Object.assign({}, s.answers[lang]);
    const c = byGroup[group] = Object.assign({ known: 0, saved: 0, later: 0 }, byGroup[group]);
    c[answer] = Math.max(0, (c[answer] || 0) + n);
    return s;
  }
  // suggestStats with words marked as shown; null if nothing is new.
  function addSeen(stats, lang, words) {
    const s = Object.assign({ seen: {}, answers: {} }, stats || {});
    const mine = Object.assign({}, s.seen[lang]);
    let added = false;
    for (const [w, group] of Object.entries(words || {})) if (!mine[w] && levelGroups().includes(group)) { mine[w] = group; added = true; }
    if (!added) return null;
    s.seen = Object.assign({}, s.seen, { [lang]: mine });
    return s;
  }
  // Per language and group: { shown, known, saved, later }.
  function counts(stats) {
    const out = {};
    for (const [lang, words] of Object.entries((stats && stats.seen) || {})) for (const group of Object.values(words)) {
      const c = ((out[lang] = out[lang] || {})[group] = out[lang][group] || { shown: 0, known: 0, saved: 0, later: 0 });
      c.shown++;
    }
    for (const [lang, groups] of Object.entries((stats && stats.answers) || {})) for (const [group, a] of Object.entries(groups)) {
      const c = ((out[lang] = out[lang] || {})[group] = out[lang][group] || { shown: 0, known: 0, saved: 0, later: 0 });
      c.known += a.known || 0; c.saved += a.saved || 0; c.later += a.later || 0;
    }
    return out;
  }

  g.LombSuggest = { MODES, modeOf, LATER_MS, wordKey, groupsFor, isLater, forVideos, linkOf, knownRecord, countAnswer, addSeen, counts };
})(typeof globalThis !== 'undefined' ? globalThis : self);
