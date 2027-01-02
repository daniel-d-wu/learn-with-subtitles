// Words saved from the video before v0.95.0 could get the next line instead of their own: the video stopped a moment after the click, already
// in the line that follows. This puts the right line back (since v0.96.1). Works on the stored caption track; nothing is fetched.
//
// Only where it is certain: a word (no phrase, no verb with several pieces) clicked in the video, whose letters are nowhere in its line, while the
// line right before, without a pause between them, has the word. Everything else stays as it is.
(function (g) {
  'use strict';
  const MAX_PAUSE = 0.5;         // seconds between the two lines
  const S = g.LombSaved, words = text => g.LombHeard.words(text).map(w => w.toLowerCase().replace(/^['’\-]+|['’\-]+$/g, ''));
  const letters = text => String(text).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const has = (line, form) => { const all = words(line), own = words(form); return own.length > 0 && all.some((_, i) => own.every((w, k) => all[i + k] === w)); };

  const isWrong = (r, o) => !!r.text && !r.phrase && !r.verb && o.source === 'overlay' && !o.at && !!o.vid && o.vt != null && !!o.cue_text
    && !!letters(r.text) && !letters(o.cue_text).includes(letters(r.text));          // signs at a word ("ich-") and spaces don't count: in doubt the line is right
  // The sighting with its own line, or null. cues: the lines as they are shown (core/sentences.js).
  function repaired(r, o, cues) {
    let i = -1;
    cues.forEach((c, k) => { if (c.t === o.cue_text && Math.abs(c.s - o.vt) < 0.1) i = k; });
    const c = cues[i - 1];
    if (i < 1 || cues[i].s - c.e > MAX_PAUSE || !has(c.t, r.text)) return null;
    const { sentence, ...rest } = o, whole = g.LombSentences.around(cues, i - 1);
    return Object.assign(rest, { vt: Math.round(c.s * 1000) / 1000, cue_idx: i - 1, cue_text: c.t }, whole ? { sentence: { text: whole.text, from: whole.from } } : {});
  }

  // Safe to run again. store: chrome.storage.local.
  async function repairLines(store) {
    const all = await store.get(null), lines = new Map();
    const cuesOf = vid => {
      if (!lines.has(vid)) lines.set(vid, Object.entries(all).filter(([k, t]) => k.startsWith('t:') && t && t.vid === vid && Array.isArray(t.cues))
        .map(([, t]) => g.LombSentences.toSentences(t.cues.map(([s, e, t]) => ({ s, e, t })), t.audio_lang || t.lang)));
      return lines.get(vid);
    };
    let checked = 0, fixed = 0;
    for (const [k, r] of Object.entries(all)) {
      if (!k.startsWith('s:') || !S.isMerged(r)) continue;
      const change = new Map();
      for (const o of r.occurrences) if (isWrong(r, o)) {
        checked++;
        for (const cues of cuesOf(o.vid)) { const next = repaired(r, o, cues); if (next) { change.set(S.occId(o), next); break; } }
      }
      if (!change.size) continue;
      const now = (await store.get(k))[k];                       // may have been deleted or saved again meanwhile
      if (!S.isMerged(now)) continue;
      const kept = now.occurrences.filter(o => !change.has(S.occId(o))), ids = new Set(kept.map(S.occId));
      for (const o of now.occurrences) {
        const next = change.get(S.occId(o)), id = next && S.occId(next);
        if (!next) continue;
        if (!ids.has(id)) { ids.add(id); kept.push(next); continue; }
        const n = kept.findIndex(x => S.occId(x) === id);           // the right line is saved too: one sighting, with the earlier date
        if (String(o.t) < String(kept[n].t)) kept[n] = Object.assign({}, kept[n], { t: o.t });
      }
      if (!now.occurrences.some(o => change.has(S.occId(o)))) continue;
      await store.set({ [k]: S.rowOf(now, kept) });
      fixed += change.size;
    }
    return { checked, fixed };
  }
  g.LombRepairLines = { repairLines };
})(typeof window !== 'undefined' ? window : globalThis);
