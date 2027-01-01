// Suggested words (ops/pm/specs/chill-mode-and-suggested-words.md, since v0.28.0; which words and how many: sub-levels.md, since v0.59.0).
// Shared by the YouTube script (end-of-video note), the background worker (the note's count) and the
// dashboard (the Suggested words tab), so that all of them pick the same words.
//
// The modes themselves: core/hunters.js. A viewing keeps 'hunt' (Vocabulary Hunter was on), 'standard' (it was off) or 'chill'.
// Storage (see ops/shared/data_contract.md):
//   known   { "de|brücke": { word, lang, at, level, source: 'suggested', check } }   "I know it" (check: ~1 in 5, a later meaning check)
//   later   { "de|brücke": { at, level } }                                          "Not now": hidden for 7 days from `at`
//   suggestStats { seen: { de: { "brücke": "2.1" } }, answers: { de: { "2.1": { known, saved, later } } } }
//            seen = words really displayed on My Words at least once, with their step (shown per step = how many of them have it)
//   sugCleared { de: "2026-12-26T…" }  "Clear all suggestions" (since v0.55.2): only videos started after it give suggestions
//   level is the step ("3.1"). Before v0.30.0 it was "B1.1" …: migrateLevels() changes those once.
(function (g) {
  'use strict';
  const LATER_MS = 7 * 24 * 3600 * 1000, CHECK_PART = 0.2;
  const SHOW = 10;                               // at most so many words per video; "Show more" adds as many again
  const TWICE = 2;                               // heard so often, in any form: a word worth learning
  const levelGroups = () => g.LombLevels.GROUPS;  // 1.1 … 5.3 (Rare is no tier); core/levels.js, read when needed
  const wordKey = (lang, word) => lang + '|' + String(word).toLowerCase();

  // The steps suggested for a level, the user's own first: that step and the next one. Level 1 is 1.2 (1.1 are the 300 most common
  // words). After 5.3 comes nothing (rare words are never suggested).
  function groupsFor(level) {
    const all = levelGroups(), at = all.indexOf(level === '1' ? '1.2' : level);
    return at < 0 ? null : all.slice(at, at + 2);
  }
  const isLater = (later, key, now) => { const x = later && later[key]; return !!x && now - Date.parse(x.at) < LATER_MS; };

  // The suggested words of each video, newest video first.
  //   exps, tracks: all viewing and track records (as for LombHeard.perDay). Hunt viewings and cleared ones give no words, but they
  //   count for how often a word was heard, as in "Times heard".
  //   listFor(lang) -> LombLevels list or null; levelFor(lang) -> the user's level or null.
  //   saved: the saved records; known, later, cleared (sugCleared): the stored maps; now: ms.
  // A word is in one video only, the newest it was heard in. The ones heard most often come first; a video's first SHOW words heard at
  // least twice are its list. A word answered after the video keeps its place there, unseen, so that a list can be finished: when all
  // of it is answered, the video goes, except the words opened on the page with "Show more" (opened: a Set of their keys): they stay
  // until they are answered too. While a language has fewer than SHOW such words, the newest video is filled up with words heard once.
  // -> [{ content_id, vid, lang, title, at, first: how many of the words are open, the rest is behind "Show more",
  //       words: [{ word (base form), key, level (from the list), form, line, s, times }] }]
  function forVideos({ exps, tracks, listFor, levelFor, saved, known, later, cleared, opened, now }) {
    const langs = new Map();
    for (const x of exps) {
      if (!x) continue;
      const lang = g.LombHeard.langOf(x, g.LombHeard.trackOf(x, tracks[x.content_id]));
      if (!langs.has(lang)) { const list = listFor(lang), steps = list && groupsFor(levelFor(lang)); langs.set(lang, list && steps ? { list, steps, all: [], some: [] } : null); }
      const l = langs.get(lang);
      if (!l) continue;
      l.all.push(x);
      const at = cleared && cleared[lang];
      if (x.mode !== 'hunt' && !(at && String(x.t_start || x.t_end || x.watched_on || '') <= at)) l.some.push(x);
    }
    const out = [];
    for (const [lang, l] of langs) if (l && l.some.length) out.push(...forLanguage(lang, l, { tracks, saved, known, later, opened, now }));
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }
  function forLanguage(lang, { list, steps, all, some }, { tracks, saved, known, later, opened, now }) {
    // The words of a line at these steps. A word is looked up once, a line that comes again (the same video on another day) too.
    const found = new Map(), lines = new Map();
    const lookUp = (form, noun) => {
      const id = form + (noun === null ? '' : noun ? '#n' : '#l');
      let f = found.get(id);
      if (f === undefined) {
        const l = list.find(form, { noun });
        found.set(id, f = l && l.source === 'rank' && l.base && steps.includes(l.group) ? { level: l, key: wordKey(lang, l.base) } : null);      // no Rare, names, numbers, estimates
      }
      return f;
    };
    const wordsIn = text => {
      let w = lines.get(text);
      if (!w) { w = []; for (const { word, noun, sound } of g.LombHeard.tokens(text)) { const f = !sound && lookUp(word, noun); if (f) w.push({ form: word, level: f.level, key: f.key }); } lines.set(text, w); }
      return w;
    };
    const forms = new Map(), times = new Map(), videos = new Map(), days = g.LombHeard.perDay(all, tracks);
    for (const { lines } of days) for (const { cue, heard } of lines) if (heard) for (const { key, form, level } of wordsIn(cue[2])) {
      times.set(key, (times.get(key) || 0) + 1);
      if (!forms.has(key)) forms.set(key, new Map());
      const lower = form.toLowerCase();
      const noun = lang === 'de' && /^\p{Lu}/u.test(level.base);
      forms.get(key).set(lower, noun ? lower[0].toUpperCase() + lower.slice(1) : lower);
    }
    for (const { day, content_id, last: x, lines } of some.length === all.length ? days : g.LombHeard.perDay(some, tracks)) {
      const at = String(x.t_end || x.t_start || day);
      const v = videos.get(content_id) || videos.set(content_id, { content_id, vid: x.vid || String(content_id).replace(/^youtube:/, ''), lang, title: x.title || '', at: '', words: new Map() }).get(content_id);
      if (at > v.at) { v.at = at; if (x.title) v.title = x.title; }
      for (const { cue: [s, , text], heard } of lines) if (heard) for (const { form, level, key } of wordsIn(text)) {
        const w = v.words.get(key);
        if (!w || day < w.first[0] || (day === w.first[0] && s < w.first[1])) v.words.set(key, { word: level.base, key, level, form, line: text, s, first: [day, s] });
      }
    }
    // When a word was answered or saved, in ms; -Infinity if nobody knows; undefined = still open.
    const answered = new Map(), answer = (key, at) => { const ms = Date.parse(at), was = answered.get(key); answered.set(key, Math.min(was === undefined ? Infinity : was, isNaN(ms) ? -Infinity : ms)); };
    for (const s of saved || []) {
      if (s.lang !== lang || !s.text) continue;
      const l = s.verb ? list.find(s.verb, { noun: false }) : list.find(s.text, { noun: s.text === s.text.toLowerCase() ? false : s.gender ? true : null });
      const key = wordKey(lang, l && l.base ? l.base : s.verb || s.text), occs = s.occurrences || [];
      if (occs.length) for (const o of occs) answer(key, o.t); else answer(key, s.t);
    }
    const newest = [...videos.values()].sort((a, b) => b.at.localeCompare(a.at)), placed = new Set(), often = new Set(), out = [];
    for (const v of newest) for (const key of v.words.keys()) {
      if (times.get(key) >= TWICE) often.add(key);
      if (known && known[key]) answer(key, known[key].at);
      if (isLater(later, key, now)) answer(key, later[key].at);
    }
    let fill = often.size < SHOW;
    for (const v of newest) {
      const end = Date.parse(v.at) || 0, mine = [];
      for (const w of v.words.values()) {
        const at = answered.get(w.key);
        if (placed.has(w.key) || (at !== undefined && at < end)) continue;              // answered before this video: nothing to do with it
        placed.add(w.key);
        mine.push(Object.assign(w, { times: times.get(w.key), forms: [...forms.get(w.key).values()].filter(f => f.toLowerCase() !== w.word.toLowerCase() && f.toLowerCase() !== w.form.toLowerCase()), done: at !== undefined }));
      }
      mine.sort((a, b) => b.times - a.times || steps.indexOf(a.level.group) - steps.indexOf(b.level.group) || a.level.sort - b.level.sort || a.level.rank - b.level.rank);
      const heardTwice = mine.filter(w => w.times >= TWICE).length, size = Math.min(SHOW, fill ? mine.length : heardTwice);
      if (mine.length) fill = false;                                                    // only the newest video with words
      const own = mine.slice(0, size).filter(w => !w.done), rest = mine.slice(size).filter(w => !w.done), isOpen = w => !!opened && opened.has(w.key);
      const open = [...own, ...rest.filter(isOpen)];
      if (open.length) out.push(Object.assign(v, { first: open.length, words: [...open, ...(own.length ? rest.filter(w => !isOpen(w)) : [])].map(({ first, done, ...w }) => w) }));
    }
    return out;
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
  // suggestStats with the counts of the user's other computers added (suggestOthers: { <computer>: { <lang>: { seen, answers } } },
  // since v0.57.2, core/sync_join.js). A word shown on two computers counts once.
  function withOthers(stats, others) {
    if (!others || !Object.keys(others).length) return stats || null;
    let s = { seen: {}, answers: {} };
    const add = (lang, { seen, answers }) => {
      s.seen[lang] = Object.assign({}, seen, s.seen[lang]);
      for (const [group, a] of Object.entries(answers || {})) for (const [answer, n] of Object.entries(a)) s = countAnswer(s, lang, group, answer, n || 0);
    };
    for (const lang of new Set([...Object.keys((stats && stats.seen) || {}), ...Object.keys((stats && stats.answers) || {})])) add(lang, { seen: ((stats.seen || {})[lang]), answers: (stats.answers || {})[lang] });
    for (const langs of Object.values(others)) for (const [lang, part] of Object.entries(langs)) add(lang, part);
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

  // Labels from before v0.30.0 (A1 … C1.3) -> steps, in known, later and suggestStats. A word is looked up again (find(lang, word) ->
  // its step or null), which also tells 1.1 from 1.2; without a lookup B1.1 … C1.3 are 3.1 … 5.3, A1 and A2 the last step.
  // The answer counts of B1.1 … C1.3 keep their numbers. Those of A1 and A2 have no words: the answers still on record (known, later,
  // saved from a suggestion: savedWords(lang) -> [word]) say which step they were, the rest goes to the step most of the words
  // shown with that label have. Returns { known, later, suggestStats } with what changed, or null.
  const isOld = x => /^[ABC][12](\.\d)?$/.test(String(x));
  function migrateLevels({ known, later, suggestStats }, find, savedWords = () => []) {
    const plain = x => ({ A1: '1.2', A2: '2.2' })[x] || g.LombLevels.fromOld(x);
    const stepOf = (lang, word, old) => { const s = find(lang, word), f = plain(old); return s && (old === 'A1' || old === 'A2') && s[0] === f[0] ? s : f; };
    const out = {}, was = { known: {}, later: {} };
    for (const [name, map] of [['known', known], ['later', later]]) for (const [key, r] of Object.entries(map || {})) {
      if (!r || !isOld(r.level)) continue;
      const [lang, word] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)], level = stepOf(lang, word, r.level);
      ((was[name][lang + r.level] = was[name][lang + r.level] || {})[level] = (was[name][lang + r.level][level] || 0) + 1);
      out[name] = Object.assign(out[name] || Object.assign({}, map), { [key]: Object.assign({}, r, { level }) });
    }
    const st = suggestStats || {}, olds = [...Object.values(st.seen || {}).flatMap(m => Object.values(m)), ...Object.values(st.answers || {}).flatMap(m => Object.keys(m))].some(isOld);
    if (olds) {
      const next = { seen: {}, answers: {} }, shown = {};
      for (const [lang, words] of Object.entries(st.seen || {})) {
        next.seen[lang] = {};
        for (const [w, old] of Object.entries(words)) {
          const step = next.seen[lang][w] = isOld(old) ? stepOf(lang, w, old) : old;
          if (isOld(old)) (shown[lang + old] = shown[lang + old] || {})[step] = (shown[lang + old][step] || 0) + 1;
        }
      }
      for (const [lang, groups] of Object.entries(st.answers || {})) {
        const mine = next.answers[lang] = {}, add = (step, answer, n) => { if (n > 0) (mine[step] = mine[step] || { known: 0, saved: 0, later: 0 })[answer] += n; };
        for (const [old, a] of Object.entries(groups)) for (const answer of ['known', 'saved', 'later']) {
          let left = a[answer] || 0;
          if (old === 'A1' || old === 'A2') {
            const by = answer === 'saved' ? {} : Object.assign({}, was[answer][lang + old]);
            if (answer === 'saved') for (const w of savedWords(lang)) { const s = find(lang, w); if (s && s[0] === plain(old)[0]) by[s] = (by[s] || 0) + 1; }
            for (const [step, n] of Object.entries(by)) { const k = Math.min(n, left); add(step, answer, k); left -= k; }
            const most = Object.entries(shown[lang + old] || {}).sort((x, y) => y[1] - x[1])[0];
            add(most ? most[0] : plain(old), answer, left);
          } else add(isOld(old) ? plain(old) : old, answer, left);
        }
      }
      out.suggestStats = next;
    }
    return Object.keys(out).length ? out : null;
  }

  g.LombSuggest = { SHOW, migrateLevels, LATER_MS, wordKey, groupsFor, isLater, forVideos, linkOf, knownRecord, countAnswer, addSeen, withOthers, counts };
})(typeof globalThis !== 'undefined' ? globalThis : self);
