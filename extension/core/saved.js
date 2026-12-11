// Saved words and phrases: one record per word form and language.
// Shared by the site scripts (saving) and the background worker (one-time migration).
//
// Key:    s:<lang>:<form>  where <form> is the text as written, trimmed and lower-cased
//         ("wesentlich" and "wesentliche" are separate items; "Haus" and "haus" are one).
// Record: the item (text, gloss, entry, base, phrase, lang) plus `occurrences`, one per sighting
//         (line + video) the user saved it from. The per-sighting fields of the latest occurrence
//         are also copied to the top level, so readers of the old one-record-per-click format keep working.
//
// Before schema 4, every click on Save wrote a new s:<uuid> record. migrateSaved() folds those in.
(function (g) {
  'use strict';
  const SAVED_SCHEMA = 4;
  const OCC_FIELDS = ['t', 'vid', 'content_id', 'title', 'exp_id', 'vt', 'cue_idx', 'cue_text', 'source'];

  const savedForm = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim().toLowerCase();
  const savedKey = (lang, text) => `s:${lang || ''}:${savedForm(text)}`;
  const isMerged = r => !!r && Array.isArray(r.occurrences);
  const localDate = t => { const d = new Date(t); return isNaN(d) ? null : d.toLocaleDateString('en-CA'); };
  // Two sightings are the same if they come from the same viewing (or video) and the same line.
  const occId = o => `${o.exp_id || o.vid || ''}|${o.cue_text || ''}`;

  function occurrenceOf(r) {
    const o = {};
    for (const f of OCC_FIELDS) o[f] = r[f] === undefined ? null : r[f];
    return o;
  }

  const hasOccurrence = (rec, occ) => isMerged(rec) && rec.occurrences.some(o => occId(o) === occId(occ));

  // Add one sighting of an item to its record (or start the record). Returns a new record;
  // a sighting that is already there (same viewing + same line) is not added twice.
  // item: { text, words, lang, entry, gloss, phrase, base }   occ: the OCC_FIELDS of one save.
  function upsertSaved(rec, item, occ) {
    const cur = isMerged(rec) ? rec : null;
    const out = Object.assign({}, cur || {}, { schema: SAVED_SCHEMA, rec: 'saved' });
    if (!cur) {
      out.saved_id = item.saved_id || (g.crypto && g.crypto.randomUUID ? g.crypto.randomUUID() : String(Date.now()));
      out.key = savedForm(item.text);
      out.text = item.text;
      out.words = item.words || [];
      out.lang = item.lang || '';
      out.phrase = !!item.phrase;
    }
    // Fill in what an earlier save did not know (e.g. the lookup had failed then).
    for (const f of ['entry', 'gloss', 'base', 'form_tag']) if (out[f] == null) out[f] = item[f] == null ? null : item[f];
    // short_gloss: missing = never worked out (the extension fills it in), '' = looked up, nothing usable.
    if (!out.short_gloss && item.short_gloss != null) {
      out.short_gloss = item.short_gloss;
      if (item.short_gloss) { out.base = item.base == null ? null : item.base; out.form_tag = item.form_tag == null ? null : item.form_tag; }
    }
    const occs = cur ? cur.occurrences.slice() : [];
    if (!occs.some(o => occId(o) === occId(occ))) occs.push(occurrenceOf(occ));
    occs.sort((a, b) => String(a.t).localeCompare(String(b.t)));
    out.occurrences = occs;
    out.save_count = occs.length;
    out.first_saved = occs[0].t;
    out.last_saved = occs[occs.length - 1].t;
    Object.assign(out, occs[occs.length - 1]);   // latest sighting, at the top level
    out.t = out.last_saved;
    out.saved_on = localDate(out.last_saved) || out.saved_on || null;
    return out;
  }

  // An old one-click record (schema <= 3) -> the item it describes.
  function itemOfOld(r) {
    const entry = r.entry || null;
    return {
      text: r.text, words: r.words, lang: r.lang, entry, gloss: r.gloss || null, phrase: !!r.phrase,
      base: entry && savedForm(entry) !== savedForm(r.text) ? entry : null, saved_id: r.saved_id,
    };
  }

  // Merge any mix of old and new saved records into one record per key. Pure; used for display
  // (before the migration has run) and by the migration itself. -> Map(key -> record)
  function mergeSaved(records) {
    const out = new Map();
    for (const r of records) if (isMerged(r)) out.set(savedKey(r.lang, r.text), r);
    const old = records.filter(r => r && r.rec === 'saved' && !isMerged(r) && r.text)
      .sort((a, b) => String(a.t).localeCompare(String(b.t)));
    for (const r of old) {
      const k = savedKey(r.lang, r.text);
      out.set(k, upsertSaved(out.get(k), itemOfOld(r), occurrenceOf(r)));
    }
    return out;
  }

  // One-time migration in chrome.storage.local: s:<uuid> records -> s:<lang>:<form>.
  // Safe to run again: it only touches records without `occurrences`, and repeated sightings
  // are de-duplicated. New records are written before the old keys are removed.
  async function migrateSaved(store) {
    const all = await store.get(null);
    // (An old record without text cannot be keyed: it is left as it is.)
    const oldKeys = Object.keys(all).filter(k => k.startsWith('s:') && all[k] && !isMerged(all[k]) && all[k].text);
    if (!oldKeys.length) return { merged: 0, items: 0 };
    const current = Object.keys(all).filter(k => k.startsWith('s:') && isMerged(all[k])).map(k => all[k]);
    const merged = mergeSaved([...current, ...oldKeys.map(k => all[k])]);
    const touched = new Set(oldKeys.map(k => savedKey(all[k].lang, all[k].text)));
    const write = {};
    for (const k of touched) if (merged.has(k)) write[k] = merged.get(k);
    await store.set(write);
    await store.remove(oldKeys);
    return { merged: oldKeys.length, items: Object.keys(write).length };
  }

  // The meaning shown for a saved item: "<base> (<tag>): <short_gloss>", or the short gloss alone,
  // or (until the short gloss has been worked out) the full gloss.
  function savedMeaning(r) {
    if (!r) return '';
    if (r.short_gloss) return r.base ? `${r.base}${r.form_tag ? ` (${r.form_tag})` : ''}: ${r.short_gloss}` : r.short_gloss;
    return String(r.gloss || '').replace(/(?:\.mw-parser-output[^{}]*\{[^{}]*\})+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  g.LombSaved = { SAVED_SCHEMA, savedForm, savedKey, isMerged, occurrenceOf, hasOccurrence, upsertSaved, mergeSaved, migrateSaved, savedMeaning };
})(typeof globalThis !== 'undefined' ? globalThis : self);
