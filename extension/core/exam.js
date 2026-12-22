// Exam tags (since v0.30.0, ops/pm/specs/lomb-tiers-and-exam-tag.md): "Exam word · A1", next to the tier's label, and a column of All words.
// The data (dict/exam_tags_de.json) is private and usually not there: it is in .gitignore, never published and never in a release.
// Without the file nothing is shown and nothing fails. Loaded by background.js only; pages get the tags of words they show, never the list.
//
// create({ tags: { word: [level, source] } }).tagOf(base) -> { level: 'A1', est } or null. est: from our own rule ("rule"), not on a list.
// Keys are base words in their own spelling (Arm, arm). If a spelling is missing, capitals are ignored when only one key matches.
(function (g) {
  'use strict';
  function create(data) {
    const tags = data.tags || {}, folded = new Map();
    for (const k of Object.keys(tags)) { const f = k.toLowerCase(); folded.set(f, folded.has(f) ? null : k); }
    return { tagOf(base) {
      const w = String(base || '').trim(), key = Object.hasOwn(tags, w) ? w : folded.get(w.toLowerCase());
      return key ? { level: tags[key][0], est: tags[key][1] === 'rule' } : null;
    } };
  }
  g.LombExam = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
