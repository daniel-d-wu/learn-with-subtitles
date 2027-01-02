// Use the same language attribution as My Words, including regional codes
// and older viewings that only carry a caption language. No storage access here.
(() => {
  const base = code => String(code || '').split('-')[0].toLowerCase();
  function plan(all, lang) {
    if (typeof lang !== 'string' || !/^[a-z]{2,8}$/.test(lang)) throw Error('Invalid language');
    const remove = [], update = {}, tracks = Object.create(null);
    const protectedTracks = new Set(), matched = new Set(), sessions = new Set();
    const entries = Object.entries(all);
    let views = 0, saves = 0;
    for (const [key, r] of entries) {
      if (key.startsWith('t:') && r?.rec === 'track') (tracks[r.content_id] ??= []).push(r);
    }
    for (const [key, r] of entries) {
      if (!key.startsWith('x:') || r?.rec !== 'exposure') continue;
      const track = LombHeard.trackOf(r, tracks[r.content_id]);
      if (LombHeard.langOf(r, track) !== lang) {
        if (track) protectedTracks.add(track);
        continue;
      }
      if (track) matched.add(track);
      if (r.exp_id) sessions.add(r.exp_id);
      remove.push(key);
      views++;
    }
    for (const [key, r] of entries) {
      if (key.startsWith('t:') && r?.rec === 'track' && !protectedTracks.has(r) &&
          (matched.has(r) || base(r.audio_lang || r.lang) === lang)) remove.push(key);
      if (key.startsWith('l:') && r?.rec === 'lookup' &&
          (base(r.audio_lang) === lang || (!r.audio_lang && sessions.has(r.exp_id)))) remove.push(key);
      if (key.startsWith('s:') && r?.rec === 'saved' && base(r.lang) === lang) {
        remove.push(key);
        saves++;
      }
    }
    for (const key of remove.filter(k => k.startsWith('t:'))) for (const k of ['p:', 'punct:']) if (all[k + key.slice(2)]) remove.push(k + key.slice(2));        // the patterns found in it, its punctuation
    // Only write maps that actually changed. Never clear global settings.
    function without(map, match) {
      if (!map) return map;
      const keys = Object.keys(map).filter(k => match(k, map[k]));
      if (!keys.length) return map;
      const next = { ...map };
      for (const k of keys) delete next[k];
      return next;
    }
    for (const key of ['known', 'later', 'sugCleared', 'reports']) {
      const next = without(all[key], (k, r) => base(key === 'reports' ? r?.lang : k.split('|')[0]) === lang);
      if (next !== all[key]) update[key] = next;
    }
    for (const key of ['seen', 'answers']) {
      const map = all.suggestStats?.[key], next = without(map, k => base(k) === lang);
      if (next !== map) (update.suggestStats ??= { ...all.suggestStats })[key] = next;
    }
    // The counts of the user's other computers (core/sync_join.js).
    const others = all.suggestOthers, left = others && Object.fromEntries(Object.entries(others).map(([dev, m]) => [dev, without(m, k => base(k) === lang)]));
    if (others && Object.keys(others).some(dev => left[dev] !== others[dev])) update.suggestOthers = left;
    const levels = all.settings?.myLevel, myLevel = without(levels, k => base(k) === lang);
    if (myLevel !== levels) update.settings = { ...all.settings, myLevel };
    return { remove, update, views, saves };
  }
  globalThis.LombLanguageData = { plan };
})();
