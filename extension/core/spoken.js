// Which language is spoken in a video without automatic subtitles (since v0.63.4)? Normally the automatic track says it: YouTube makes it
// from the sound. Without one there are only uploaded subtitles, and any of them can be a translation. Then:
//   1. what the user said about this video counts (chrome.storage.local, `spoken`: { "<vid>": { lang: "de" | "-", at } }, "-" = another language)
//   2. else the language of title and description, if Chrome is sure of it, Lomb has word levels for it and the video has subtitles in it
//   3. else the user is asked
// Only logic, no page. Used by sites/youtube/youtube.js. Nothing is sent anywhere: chrome.i18n.detectLanguage works on the computer.
(function (g) {
  'use strict';
  const SHARE = 70, KEEP = 500, OTHER = '-';
  const base = c => String(c || '').split('-')[0].toLowerCase();
  // Title and description without links, addresses, hashtags and times, which are in no language.
  const textOf = (title, description) => (String(title || '') + '\n' + String(description || '').slice(0, 1500))
    .replace(/https?:\/\/\S+|www\.\S+|\S+@\S+|[#@]\S+|\d+(:\d+)+/g, ' ').replace(/[ \t]+/g, ' ').trim();
  // found: the answer of chrome.i18n.detectLanguage -> a language code or null
  function sure(found) {
    const top = found && found.isReliable && (found.languages || []).slice().sort((a, b) => b.percentage - a.percentage)[0];
    return top && top.percentage >= SHARE ? base(top.language) : null;
  }
  // tracks: language codes of the uploaded subtitles; said: the stored answer for this video; learn: the languages Lomb has levels for;
  // native: the user's own language, not asked about. -> { state: 'user' | 'title' | 'ask' | 'off', lang, choices } or null (nothing to do)
  function decide({ tracks, said, found, learn, native }) {
    const have = new Set((tracks || []).map(base)), can = learn.filter(l => have.has(l)), guess = sure(found);
    const choices = can.filter(l => l !== native || l === guess);
    if (said === OTHER) return { state: 'off', lang: null, choices: can };
    if (said && can.includes(said)) return { state: 'user', lang: said, choices: can };
    if (guess && can.includes(guess)) return { state: 'title', lang: guess, choices: can };
    return choices.length ? { state: 'ask', lang: null, choices } : null;
  }
  // The stored answers with one more; the oldest go when there are very many.
  function remember(map, vid, lang, at) {
    const all = Object.entries(Object.assign({}, map, { [vid]: { lang, at } }));
    return Object.fromEntries(all.sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, KEEP));
  }
  g.LombSpoken = { decide, sure, textOf, remember, OTHER };
})(typeof globalThis !== 'undefined' ? globalThis : self);
