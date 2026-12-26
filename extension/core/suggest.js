// Modes and Suggested words (ops/pm/specs/chill-mode-and-suggested-words.md, since v0.28.0; order and "Show more" by
// lomb-tiers-and-exam-tag.md, since v0.30.0).
// Shared by the YouTube script (mode, end-of-video note), the popup (mode), the background worker (the note's count) and the
// dashboard (the Suggested words tab), so that all of them pick the same words.
//
// Modes: settings.mode = 'hunt' | 'standard' | 'chill', one for all languages. Before v0.28.0 there was only settings.hunt.
// Storage (see ops/shared/data_contract.md):
//   known   { "de|brücke": { word, lang, at, level, source: 'suggested', check } }   "I know it" (check: ~1 in 5, a later meaning check)
//   later   { "de|brücke": { at, level } }                                          "Not now": hidden for 7 days from `at`
//   suggestStats { seen: { de: { "brücke": "2.1" } }, answers: { de: { "2.1": { known, saved, later } } } }
//            seen = words really displayed on My Words at least once, with their step (shown per step = how many of them have it)
//   sugCleared { de: "2026-12-26T…" }  "Clear all suggestions" (since v0.55.2): only videos started after it give suggestions
//   level is the step ("3.1"). Before v0.30.0 it was "B1.1" …: migrateLevels() changes those once.
(function (g) {
  'use strict';
  const MODES = ['hunt', 'standard', 'chill'];
  // What Hunt marks, any mix, for each learning language: settings.hunts = { de: ["word", "gender"] } (since v0.45.0). Not set: only
  // the words at the user's level, as before. word: Word Hunter · gender: Der-Die-Das Hunter · verb: Verb Hunter · saved: ★.
  const HUNTS = ['word', 'gender', 'verb', 'saved'];
  const huntsOf = (s, lang) => { const l = s && s.hunts && Object.hasOwn(s.hunts, lang) ? s.hunts[lang] : null; return Array.isArray(l) ? HUNTS.filter(x => l.includes(x)) : ['word']; };
  const withHunt = (s, lang, id, on) => Object.assign({}, s && s.hunts, { [lang]: HUNTS.filter(x => x === id ? on : huntsOf(s, lang).includes(x)) });
  // The switches as HTML, for the popup and the sidebar: each name in its own look. level: the user has one (Word Hunter needs it).
  const text = key => g.LombI18n.t(key), LOOK = { Der: 'm', Die: 'f', Das: 'n', El: 'm', La: 'f' };
  const TEXTS = { word: ['hunt.word', 'hunt.wordLine'], gender: ['hunt.gender', 'hunt.genderLine'], verb: ['hunt.verb', 'hunt.verbLine'], saved: ['hunt.saved', 'hunt.savedLine'] };
  const huntName = (id, lang) => {
    const name = text(id === 'gender' && lang === 'es' ? 'hunt.genderEs' : TEXTS[id][0]);
    return id === 'gender' ? name.replace(/\b(Der|Die|Das|El|La)\b/g, w => `<i class="lomb-hn-${LOOK[w]}">${w}</i>`) : `<i class="lomb-hn-${id}">${name}</i>`;
  };
  const huntRows = (s, lang, level) => HUNTS.map(id => ({ id, on: huntsOf(s, lang).includes(id), name: huntName(id, lang), line: text(id === 'word' && !level ? 'pop.huntNoLevel' : TEXTS[id][1]) }));
  const modeOf = s => s && MODES.includes(s.mode) ? s.mode : s && s.hunt === true ? 'hunt' : 'standard';
  const LATER_MS = 7 * 24 * 3600 * 1000, CHECK_PART = 0.2;
  // The settings a mode sets when it is chosen. Hunt is about seeing words, so it brings the subtitles and the sidebar back when
  // they were off (Dan, since v0.31.0); both can be switched off again after that.
  const modeSettings = m => Object.assign({ mode: m }, m === 'hunt' ? { overlay: true, sidebar: true } : {});
  const SHOW = 10;                               // words shown per video at first, and added by "Show more"
  const levelGroups = () => g.LombLevels.GROUPS;  // 1.1 … 5.3 (Rare is no tier); core/levels.js, not needed for modeOf (popup)
  const wordKey = (lang, word) => lang + '|' + String(word).toLowerCase();

  // The steps suggested for a tier, in the order they are shown: your own tier, one tier up, one tier down. Tier 1 is split:
  // "own" is 1.2 and "down" is 1.1. Above Tier 5 there is nothing (rare words are never suggested).
  function groupsFor(tier) {
    const steps = g.LombLevels.stepsOf, n = Number(tier);
    if (!steps(tier).length) return null;
    return [n === 1 ? ['1.2'] : steps(n), steps(n + 1), n === 1 ? ['1.1'] : steps(n - 1)];
  }
  const isLater = (later, key, now) => { const x = later && later[key]; return !!x && now - Date.parse(x.at) < LATER_MS; };

  // The suggested words of each video, newest video first.
  //   exps, tracks: the viewing and track records (as for LombHeard.perDay); Hunt viewings give none.
  //   listFor(lang) -> LombLevels list or null; levelFor(lang) -> the user's level or null.
  //   saved: [{ lang, text }]; known, later, cleared (sugCleared): the stored maps; now: ms.
  // All of a video's words, in order; the page shows the first SHOW and "Show more".
  // -> [{ content_id, vid, lang, title, at, words: [{ word (base form), key, level (from the list), form, line, s, videos }] }]
  function forVideos({ exps, tracks, listFor, levelFor, saved, known, later, cleared, now }) {
    const gone = x => { const at = cleared && cleared[g.LombHeard.langOf(x, g.LombHeard.trackOf(x, tracks[x.content_id]))]; return !!at && String(x.t_start || x.t_end || x.watched_on || '') <= at; };
    const out = [], ok = exps.filter(x => x && x.mode !== 'hunt' && !gone(x));
    const savedBases = new Set();
    for (const s of saved || []) {
      const list = listFor(s.lang); if (!list || !s.text) continue;
      const l = s.verb ? list.find(s.verb, { noun: false }) : list.find(s.text, { noun: s.text === s.text.toLowerCase() ? false : s.gender ? true : null });
      savedBases.add(wordKey(s.lang, l && l.base ? l.base : s.verb || s.text));
    }
    const videos = new Map(), vidsOf = new Map();          // content_id -> { …, words: Map }, base key -> Set of videos
    for (const { day, lang, content_id, last: x, lines } of g.LombHeard.perDay(ok, tracks)) {
      const list = listFor(lang); if (!list) continue;
      const at = String(x.t_end || x.t_start || day);
      const v = videos.get(content_id) || videos.set(content_id, { content_id, vid: x.vid || String(content_id).replace(/^youtube:/, ''), lang, title: x.title || '', at: '', words: new Map() }).get(content_id);
      if (at > v.at) { v.at = at; if (x.title) v.title = x.title; }
      for (const { cue: [s, , text], heard } of lines) {
        if (!heard) continue;
        for (const { word: form, noun } of g.LombHeard.tokens(text)) {
          const l = list.find(form, { noun });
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
      const turn = w => gs.findIndex(steps => steps.includes(w.level.group));
      const words = [...v.words.values()].filter(w => turn(w) >= 0 && !savedBases.has(w.key) && !(known && known[w.key]) && !isLater(later, w.key, now))
        .map(w => Object.assign(w, { videos: (vidsOf.get(w.key) || new Set()).size }))
        .sort((a, b) => turn(a) - turn(b) || a.level.sort - b.level.sort || a.level.rank - b.level.rank || b.videos - a.videos);     // in each: most common first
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
  // suggestStats with the counts of the user's other computers added (suggestOthers: { <computer>: { <lang>: { seen, answers } } },
  // since v0.56.0, core/sync_join.js). A word shown on two computers counts once.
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

  g.LombSuggest = { HUNTS, huntsOf, withHunt, huntRows, SHOW, migrateLevels, MODES, modeOf, modeSettings, LATER_MS, wordKey, groupsFor, isLater, forVideos, linkOf, knownRecord, countAnswer, addSeen, withOthers, counts };
})(typeof globalThis !== 'undefined' ? globalThis : self);
