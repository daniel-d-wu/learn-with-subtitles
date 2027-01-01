// Saved words and phrases: one record per word form and language.
// Shared by the site scripts (saving) and the background worker (one-time migration).
//
// Key:    s:<lang>:<form>  where <form> is the text as written, trimmed and lower-cased
//         ("wesentlich" and "wesentliche" are separate items; "Haus" and "haus" are one).
// Record: the item (text, gloss, entry, base, phrase, lang) plus `occurrences`, one per sighting
//         (line + video) the user saved it from. The per-sighting fields of the latest occurrence
//         are also copied to the top level, so readers of the old one-record-per-click format keep working.
//
// Nouns may also have (since v0.13, all optional): gender "m" | "f" | "n" | "m|n" | "pl"; noun_form "plural" or "case"
// (a form without its own article, "Hauses"); noun_base, the base noun shown with the article.
//
// Spanish (since v0.18): gender "m" | "f" | "m|f"; noun_form also "diminutive" | "augmentative"; "plural" without noun_base is
// a plural-only noun (las gafas). base_alt (optional): the second verb a form belongs to ("fui": base ir, base_alt ser).
//
// Words the dictionary only knows by splitting them also have (since v0.15, optional): parts [{ word, gloss }].
// Compounds (Krämer + Brücke): short_gloss is the parts' meanings, gloss the parts with their fuller definitions.
// Separable verbs: base is "rein + fahren", and the meaning is the verb's.
//
// Words saved although the dictionary has no entry for them (since v0.16, optional): not_found true, and suggestion, the
// first "Did you mean…?" word that was offered. Both go away when the word is saved again with a meaning.
//
// meaning_lang (since v0.17): the language of short_gloss and gloss, "en".
// meanings (since v0.19, optional): the meaning in the user's language, { <lang>: { short, src, full? } }. src "dict" = from a
// dictionary in that language, "mt" = machine-translated from short_gloss. short_gloss and gloss stay English.
//
// Verbs saved with all their pieces (since v0.44.0): text and words are the pieces that lit up, in the order on screen ("ziehe mich um");
// base is the verb as a dictionary says it ("sich umziehen", "anziehen", "acordarse"), form_tag its form ("past", "infinitive", …), and
// verb the plain verb ("umziehen", "acordar"), for its level. Such a record is a word (phrase: false), with the key
// s:<lang>:<form>|verb. Older rows ("ziehe", or a phrase with the same words) stay.
// Each occurrence may also have (since v0.44.0): meant { base, form_tag, short_gloss, gender?, noun_form?, noun_base? }, what the word
// meant in that line (die Bank has two meanings), and at, the places of the pieces in the line (word indexes).
// sentence (since v0.95.0): { text, from, at? }, only when cue_text is a piece of a long sentence: the whole one, how many of its words come before
// cue_text, and the places of a verb's pieces in it (some can be outside cue_text). cue_text stays what was on screen: occId needs it. See wholeOf.
//
// Before schema 4, every click on Save wrote a new s:<uuid> record. migrateSaved() folds those in.
(function (g) {
  'use strict';
  const SAVED_SCHEMA = 4;
  const I = g.LombI18n, { t, tag } = I;                // texts in the user's language (core/i18n.js, loaded before this file)
  const OCC_FIELDS = ['t', 'vid', 'content_id', 'title', 'exp_id', 'vt', 'cue_idx', 'cue_text', 'source'];

  const NOUN_FIELDS = ['gender', 'noun_form', 'noun_base'];

  const savedForm = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim().toLowerCase()
    .replace(/^(?:\p{L}{1,5}\.\s?)+$/u, m => m.replace(/\s+/g, ''));   // "z. B." and "z.B." are one saved word
  // pieces: text is the pieces of a verb ("ziehe mich um"). Its row has a key of its own, so it never joins a phrase saved with the
  // same words, before or after.
  const savedKey = (lang, text, pieces) => `s:${lang || ''}:${savedForm(text)}${pieces && /\s/.test(savedForm(text)) ? '|verb' : ''}`;
  const keyOf = r => savedKey(r.lang, r.text, !!r.verb && !r.phrase);
  const isMerged = r => !!r && Array.isArray(r.occurrences);
  const localDate = t => { const d = new Date(t); return isNaN(d) ? null : d.toLocaleDateString('en-CA'); };
  // Two sightings are the same if they come from the same viewing (or video) and the same line.
  const occId = o => `${o.exp_id || o.vid || ''}|${o.cue_text || ''}`;

  function occurrenceOf(r) {
    const o = {};
    for (const f of OCC_FIELDS) o[f] = r[f] === undefined ? null : r[f];
    if (Array.isArray(r.at)) o.at = r.at;
    if (r.sentence && r.sentence.text) o.sentence = r.sentence;
    return o;
  }
  // Captions without punctuation: where a sentence ends is a guess there, and a guess must not decide what a word means.
  const isSure = text => /[.!?…]["'“”»)\]]*\s*$/.test(String(text || ''));
  // The line a meaning is looked up with: the whole sentence if it is a sure one.
  const lookupOf = o => { const w = wholeOf(o); return isSure(w.text) ? w : { text: String((o && o.cue_text) || ''), at: (o && o.at) || null }; };
  // The whole sentence of a sighting, and the places of the pieces of a verb in it. One from before v0.95.0, or a line that is a sentence: the line.
  function wholeOf(o) {
    const s = o && o.sentence;
    if (!s || !s.text) return { text: String((o && o.cue_text) || ''), at: (o && o.at) || null };
    return { text: String(s.text), at: s.at || (o.at ? o.at.map(i => i + (s.from || 0)) : null) };
  }

  // What a saved item meant in the line it is saved from; kept with that occurrence.
  function meantOf(item) {
    const out = {};
    for (const f of ['base', 'form_tag', 'short_gloss', ...NOUN_FIELDS]) if (item[f] != null && item[f] !== '') out[f] = item[f];
    return Object.keys(out).length ? out : null;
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
      if (item.verb && !item.phrase) out.verb = item.verb;
    }
    // Fill in what an earlier save did not know (e.g. the lookup had failed then).
    for (const f of ['entry', 'gloss', 'base', 'form_tag']) if (out[f] == null) out[f] = item[f] == null ? null : item[f];
    if (out.base_alt == null && item.base_alt && item.base === out.base) out.base_alt = item.base_alt;
    // short_gloss: missing = never worked out (the extension fills it in), '' = looked up, nothing usable.
    if (!out.short_gloss && item.short_gloss != null) {
      out.short_gloss = item.short_gloss;
      if (item.short_gloss) { out.base = item.base == null ? null : item.base; out.form_tag = item.form_tag == null ? null : item.form_tag; }
    }
    if (out.gender == null && item.gender) {
      for (const f of NOUN_FIELDS) if (item[f] != null) out[f] = item[f];
    }
    Object.assign(out, partsUpdate(out, item));
    if (hasMeaning(out) && out.meaning_lang == null && item.meaning_lang) out.meaning_lang = item.meaning_lang;
    if (hasMeaning(out)) { delete out.not_found; delete out.suggestion; }
    else if (item.not_found) { out.not_found = true; if (item.suggestion) out.suggestion = item.suggestion; }
    for (const [lang, m] of Object.entries(item.meanings || {})) Object.assign(out, withMeaning(out, Object.assign({ lang }, m)));
    const occs = cur ? cur.occurrences.slice() : [];
    if (!occs.some(o => occId(o) === occId(occ))) occs.push(Object.assign(occurrenceOf(occ), meantOf(item) ? { meant: meantOf(item) } : {}));
    return withOccurrences(out, occs);
  }
  // The fields worked out from the sentences.
  function withOccurrences(out, occs) {
    occs.sort((a, b) => String(a.t).localeCompare(String(b.t)) || (occId(a) < occId(b) ? -1 : 1));      // the same order on every computer
    out.occurrences = occs;
    out.save_count = occs.length;
    out.first_saved = occs[0].t;
    out.last_saved = occs[occs.length - 1].t;
    Object.assign(out, occurrenceOf(occs[occs.length - 1]));   // latest sighting, at the top level
    delete out.at; delete out.sentence;
    out.t = out.last_saved;
    out.saved_on = localDate(out.last_saved) || out.saved_on || null;
    return out;
  }

  // A row taken apart and put together again, to join the ones of two computers (core/sync_join.js): infoOf = all but the sentences
  // and what is worked out from them.
  const FROM_OCCS = new Set([...OCC_FIELDS, 'occurrences', 'save_count', 'first_saved', 'last_saved', 'saved_on']);
  const infoOf = r => Object.fromEntries(Object.entries(r).filter(([k]) => !FROM_OCCS.has(k)));
  const rowOf = (info, occs) => withOccurrences(Object.assign({}, info), occs.slice());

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
    for (const r of records) if (isMerged(r)) out.set(keyOf(r), r);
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

  // ---------- the meaning in the user's language ----------
  // r.meanings[<the interface language>], or null: then the English meaning is shown.
  // A meaning in English is only there for a phrase the dictionary didn't know (core/phrase_meaning.js); once it does, the dictionary's is shown.
  const localMeaning = r => (r && r.meanings && r.meanings[I.lang] && r.meanings[I.lang].short && !(I.lang === 'en' && hasMeaning(r))) ? r.meanings[I.lang] : null;
  // Worth looking for a meaning in language `to`? Also in the language of the word itself: then it is a definition.
  const needsMeaning = (r, to) => !!r && !!to && to !== 'en' && !!r.lang && !!(r.short_gloss || r.gloss) && !(r.meanings && r.meanings[to]);
  // A saved phrase without a meaning: is one in language `to` worth asking for (core/phrase_meaning.js)? Not in the phrase's own language.
  const isPhrase = r => !!r && (!!r.phrase || !r.verb && /\S\s+\S/.test(String(r.text || '')));
  const needsTranslation = (r, to) => isPhrase(r) && isMerged(r) && !hasMeaning(r) && !!to && !!r.lang && String(r.lang).split('-')[0].toLowerCase() !== to && !(r.meanings && r.meanings[to]);
  // Adds one meaning { lang, short, src, full? }. A dictionary's replaces a machine translation, not the other way round.
  function withMeaning(rec, m) {
    const old = rec.meanings || {}, had = old[m.lang];
    if (!m.short || (had && !(had.src === 'mt' && m.src === 'dict'))) return {};
    return { meanings: Object.assign({}, old, { [m.lang]: Object.assign({ short: m.short, src: m.src }, m.full ? { full: m.full } : {}) }) };
  }
  // Hover text of a meaning: the full definition; for a meaning in the user's language also the English one.
  function hoverText(r) {
    const m = localMeaning(r), english = (r && (r.gloss || r.short_gloss)) || '';
    return !m ? (r && r.gloss) || '' : [m.full, english && t('box.english', { text: english })].filter(Boolean).join('\n');
  }

  // The meaning shown for a saved item, in the user's language if there is one. Otherwise in English: the short gloss, or
  // (until that has been worked out) the full gloss. The base word is not part of it: see formNote.
  function savedMeaning(r) {
    if (!r) return '';
    if (localMeaning(r)) return localMeaning(r).short;
    if (r.short_gloss) return r.short_gloss;
    return String(r.gloss || '').replace(/(?:\.mw-parser-output[^{}]*\{[^{}]*\})+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ---------- split words: compounds (Krämer + Brücke) and separable verbs (rein + fahren) ----------
  const isSplit = r => !!r && Array.isArray(r.parts) && r.parts.length > 1;
  const isVerbSplit = r => String((r && r.base) || '').includes(' + ');
  // A compound without an entry of its own: its meaning is only the meanings of its parts.
  const isLiteral = r => isSplit(r) && !isVerbSplit(r);
  // "Krämer + Brücke", "rein + fahren"; '' for a word that is not split.
  const partsLine = r => isSplit(r) ? r.parts.map(p => p.word).join(' + ') : isVerbSplit(r) ? r.base : '';
  // "Krämer: shopkeeper (person who …) · Brücke: bridge", for the hover text.
  const partsFull = parts => parts.filter(p => p.full || p.gloss).map(p => `${p.word}: ${p.full || p.gloss}`).join(' · ');
  // A dictionary reading (see core/dict.js) -> the fields of a saved record; {} if the word was not split.
  function partFields(use) {
    if (!isSplit(use)) return {};
    const out = { parts: use.parts.map(p => ({ word: p.word, gloss: p.gloss || '' })) };
    return isLiteral(use) ? Object.assign(out, { short_gloss: use.gloss, gloss: partsFull(use.parts) }) : out;
  }
  // What a record takes over from f = { base, parts, short_gloss, gloss }: the parts, and for a compound the meaning.
  // A real meaning the record already has is kept: only "Krämer (shopkeeper) + …" (before v0.15) or nothing is replaced.
  const isGlued = r => String(r.short_gloss || '').includes(' + ');
  const noMeaning = r => !r.short_gloss && !r.gloss;
  const hasMeaning = r => !noMeaning(r);
  function partsUpdate(rec, f) {
    if (rec.parts || !isSplit(f)) return {};
    if (!isLiteral(f)) return rec.base === f.base ? { parts: f.parts } : {};
    return isGlued(rec) || noMeaning(rec) ? { parts: f.parts, short_gloss: f.short_gloss, gloss: rec.gloss || f.gloss } : {};
  }
  // The meaning as HTML: a compound's is "shopkeeper + bridge" with a small "literal"; a part without a meaning is
  // shown itself, in italics.
  // In the user's language: marked when it was translated by a machine.
  const small = text => ` <small class="lomb-g-note lomb-literal">${escHtml(text)}</small>`;
  function meaningHtml(r) {
    const m = localMeaning(r), literal = isLiteral(r) ? small(t('form.literal')) : '';
    if (m) return escHtml(m.short) + (m.short.includes(' + ') ? literal : '') + (m.src === 'mt' ? small(t('box.machine')) : '');
    return !literal ? escHtml(r && r.phrase ? savedMeaning(r) : meaningText(r)) : r.parts.map(p => p.gloss ? escHtml(p.gloss) : `<i>${escHtml(p.word)}</i>`).join(' + ') + literal;
  }

  // ---------- meanings as they are shown (since v0.75.0, ops/pm/specs/meanings-cleanup.md) ----------
  // A meaning that only says what the word is made from: "gerund of lernen", "synonym of abadía (“…”)". rest: a real meaning after it.
  const LABEL = /^(?:an? )?(gerund|agent noun|instance noun|verbal noun|nominali[sz]ation|inflection|synonym|feminine equivalent) of ([\p{L}\p{M}-]+)(?: [mfn])?(?:\s*\(.*?(?:\)|$))?(?:\s*[:;,]\s*(.*))?\.?$/iu;
  const labelOf = text => { const m = LABEL.exec(String(text || '').trim()); return m ? { tag: m[1].toLowerCase().replace('nominalisation', 'nominalization'), base: m[2], rest: (m[3] || '').trim() } : null; };
  // One meaning, short: no explanation in brackets (three words or more; "(a ball)" stays), at most four synonyms, about 80 letters, and never
  // cut off: the last part goes instead. '' when nothing whole is left.
  const MANY = 4, WIDE = 80;
  function tidy(text) {
    let x = String(text || '');
    for (let i = 0; i < 3; i++) x = x.replace(/\s*\(([^()]*)\)/g, (all, inside) => /…/.test(inside) || inside.trim().split(/\s+/).length > 2 ? '' : all.replace(/\(/g, '\u0001').replace(/\)/g, '\u0002'));
    // Left over: a bracket that is never closed, and one that was never opened ("accompanist”)", since v0.76.0).
    x = x.replace(/\s*\(.*$/, '').replace(/\s*\[[^\[\]]*$/, '').replace(/[”"]?\)/g, '').replace(/\s+/g, ' ').trim();
    const cut = /…$/.test(x), parts = [];
    for (const p of x.split(/(?<=[,;]) /)) if (parts.length && /\u0001[^\u0002]*$/.test(parts[parts.length - 1])) parts[parts.length - 1] += ' ' + p; else parts.push(p);
    if (cut) parts.pop();
    if (parts.length > MANY) parts.length = MANY;
    while (parts.length > 1 && parts.join(' ').length > WIDE) parts.pop();
    return parts.join(' ').replace(/\u0001/g, '(').replace(/\u0002/g, ')').replace(/[\s.:;,]+$/, '').trim();
  }
  // The explanation that tidy leaves out, for the small sign behind a meaning on My Words (since v0.88.0): "stadium (a venue for sporting events)" -> "a venue
  // for sporting events". raws: full definitions. It has to be the same meaning, and a whole explanation; else ''.
  function noteFor(meaning, raws) {
    const key = s => piecesIn(s).join('|'), core = s => key(s.replace(/\s*\([^()]*\)/g, '')), want = key(meaning), plain = core(meaning);
    for (const raw of raws || []) {
      const x = String(raw || '').replace(/\s*\[[^\[\]]*(\]|…?$)/g, '').replace(/^\s*(\([^()]*\)\s*[:,]?\s*)+(?=\S)/, '').trim();
      if (core(tidy(x)) !== plain) continue;            // the first one decides: "bus (vehicle)", not "bus (on a computer mainboard)"
      if (key(tidy(x)) !== want) return '';
      const notes = [...x.matchAll(/\(([^()]*)\)/g)].map(m => m[1].trim()).filter(n => n && !/…/.test(n) && n.split(/\s+/).length > 2);
      return notes.join('; ');
    }
    return '';
  }
  // No meaning twice (since v0.83.0): a line goes when everything in it already stands in another line ("to wind" next to "to wind, coil"), compared
  // without to, a, an, the. The fuller line takes the place of the first one. Another note in brackets is another meaning: "wall", "wall (social media)".
  const piecesIn = x => { const out = []; for (const p of String(x).toLowerCase().split(/[,;]/)) if (out.length && /\([^)]*$/.test(out[out.length - 1])) out[out.length - 1] += ',' + p; else out.push(p); return out.map(p => p.trim().replace(/^(to|an?|the) /, '')).filter(Boolean); };
  function once(list) {
    const out = [];
    for (const text of list) {
      const p = piecesIn(text), inside = (a, b) => a.length > 0 && a.every(x => b.includes(x));
      if (out.some(o => inside(p, o.p) || !p.length && o.text.toLowerCase() === text.toLowerCase())) continue;
      const at = out.findIndex(o => inside(o.p, p));
      if (at < 0) out.push({ text, p }); else { out[at] = { text, p }; for (let i = out.length - 1; i > at; i--) if (inside(out[i].p, p)) out.splice(i, 1); }
    }
    return out.map(o => o.text);
  }
  // Several, none twice. Are all of them cut off: spare (the short meaning), else the first without its broken end.
  function tidyAll(list, max = 4, spare = '') {
    const all = (list || []).map(x => String(x || '').trim()).filter(Boolean), out = [];
    out.push(...once(all.map(tidy).filter(Boolean)));
    if (!out.length && spare && !/…/.test(spare)) return tidyAll(spare.split(/;\s+/), max);
    if (!out.length && all.length) { const x = all[0].replace(/\s*\([^()]*\)/g, y => y.trim().split(/\s+/).length > 2 ? '' : y).trim().replace(/\s*…$/, '').replace(/(\s+(a|an|the|of|or|and|to|in|on|for|with|by|from|which|that|who|is|are|as|at))+$/i, '').replace(/[\s.:;,(]+$/, ''); if (x) out.push(x); }
    return out.slice(0, max);
  }

  // The meanings one by one: r.list (core/dict.js), or in the user's language those of that dictionary. null: they stay one line (compounds).
  // Phrases stay one line too. Verbs with sich have bullets like every other word since v0.75.0.
  function meaningList(r) {
    const m = localMeaning(r);
    if (!r || isLiteral(r) || r.phrase) return null;
    const same = I.lang === String(r.lang || '').split('-')[0];      // definitions in the learned language are kept apart by a dot (core/meanings.js, SEP)
    const parts = m ? (m.src === 'mt' || !m.full ? (same ? [m.short] : m.short.split(/;\s+/)) : m.full.split(same ? ' · ' : /;\s+/)) : r.list || String(r.short_gloss || '').split(/;\s+/);
    if (m || !r.list) { const out = tidyAll(parts); return out.length ? out : null; }
    const out = once(parts.map(x => String(x).trim()).filter(Boolean));
    return out.length ? out.slice(0, 4) : null;
  }
  // The same as text: what a My Words row shows, for the CSV and a flag.
  const meaningText = r => { const l = meaningList(r); return l ? l.join('; ') : savedMeaning(r); };
  // What to ask the dictionary for a saved record: [its base word, the short meaning it was saved with, and to find the entry when that meaning is
  // an old one (since v0.75.0): its gender, the word as saved, its line], or null.
  const lineFor = r => { const last = (r.occurrences || []).slice(-1)[0] || {}; return r.line || (!r.cue_text || r.cue_text === last.cue_text ? lookupOf(last).text : r.cue_text); };
  const listKey = r => r && r.short_gloss && !r.phrase && !isLiteral(r) ? [String(r.base || r.noun_base || r.entry || r.text || ''), r.short_gloss, String(r.gender || ''), String(r.text || ''), lineFor(r).replace(/\s+/g, ' ').slice(0, 600)] : null;
  // As bullet points, at most max; one meaning has no bullet.
  function bulletsHtml(r, max = 4) {
    const list = meaningList(r), m = localMeaning(r);
    if (!list) return meaningHtml(r);
    const mt = m && m.src === 'mt' ? small(t('box.machine')) : '';
    return list.length < 2 ? escHtml(list[0]) + mt : `<ul class="lomb-means">${list.slice(0, max).map((x, i, all) => `<li>${escHtml(x)}${i === all.length - 1 ? mt : ''}</li>`).join('')}</ul>`;
  }

  // The meanings in an opened word on My Words (since v0.88.0): a dot also for a single one, and a small sign with the explanation where there is one.
  // notes: { meaning: explanation } from the dictionary (core/dict.js notesOf); without it from the definition it was saved with.
  function meaningsHtml(r, notes, max = 4) {
    const list = meaningList(r), m = localMeaning(r), mt = m && m.src === 'mt' ? small(t('box.machine')) : '';
    const sign = x => { const note = m ? '' : notes && Object.hasOwn(notes, x) ? notes[x] : noteFor(x, [r.gloss]); return note ? ` <button type="button" class="mean-note" data-note="${escHtml(note)}" aria-label="${escHtml(t('open.note', { text: note }))}">i</button>` : ''; };
    return `<ul class="lomb-means">${list ? list.slice(0, max).map((x, i, all) => `<li>${escHtml(x)}${sign(x)}${i === all.length - 1 ? mt : ''}</li>`).join('') : `<li>${meaningHtml(r)}</li>`}</ul>`;
  }

  // The line under a word: what it is a form of, and what it is made of ("pl. of die Krämerbrücke · Krämer + Brücke").
  // mark: put around each word in it that is the base form (formNoteBold).
  const same = x => x;
  const formNote = (r, mark = same) => !r ? '' : [baseNote(r, mark), isLiteral(r) ? partsLine(r) : ''].filter(Boolean).join(' · ');
  // For a word that is not in its base form: "past participle of verpacken", "comparative of eng",
  // "form of gehen", nouns "pl. of das Haus" / "form of das Haus"; '' for a base form.
  // r = { text, base, form_tag, gender, noun_form, noun_base } (a saved record has these fields).
  function baseNote(r, mark) {
    const noun = r.noun_form ? nounParts(r, '', mark).note : '';
    if (noun) return noun;
    if (!r.base || savedForm(r.base) === savedForm(r.text)) {
      const label = labelOf(r.short_gloss);                        // "gerund of lernen" is no meaning: it stands here, small
      return label && !label.rest ? t('form.of', { tag: tag(label.tag), base: mark(label.base) }) : '';
    }
    if (isVerbSplit(r)) return r.base;                                                // "reinfahren": rein + fahren
    if (r.form_tag === 'infinitive') return mark(r.base);                                    // "mich wehren": sich wehren
    const vars = { tag: tag(r.form_tag), base: mark(r.base) };
    if (/^from /.test(r.form_tag || '')) return vars.tag;                             // "dámelo": from da + me + lo
    if (MADE_FROM[r.form_tag]) return t(MADE_FROM[r.form_tag], { noun: mark(r.base) });      // "rapidísimo": very rápido
    if (r.base_alt) return t('form.or', { note: t('form.of', vars), base: mark(r.base_alt) });   // "fui": preterite of ir · or ser
    return t(/^with /.test(r.form_tag || '') ? 'form.ofWith' : 'form.of', vars);      // "Ich fange … an": form of anfangen (with “an”)
  }
  // The same for the CSV, in a word or two, always in English (CSV values stay as stored): "past participle", "plural", "case form", "compound", "form"; '' for a base form.
  const formName = r => isLiteral(r) ? 'compound' : !formNote(r) ? '' : r.form_tag || { plural: 'plural', case: 'case form' }[r.noun_form] || 'form';
  // "Wiedersehen": short for auf Wiedersehen; "zuhause": also written zu Hause (core/dict.js).
  const MADE_FROM = { diminutive: 'form.small', augmentative: 'form.big', superlative: 'form.very', 'short form': 'form.short', 'one word': 'form.oneWord' };
  const formNoteHtml = note => note ? `<div class="lomb-g-note lomb-form-note">${escHtml(note)}</div>` : '';

  // The same line for My Words, with the base form in bold ("past participle of <b>nachhaken</b>"), a noun's also in its gender's color.
  // Words are marked with two signs no text has, and become <b> after the rest is escaped.
  function formNoteBold(r) {
    const cls = r && r.noun_form ? nounParts(r).cls : '';
    return formNoteHtml(formNote(r, x => '\u0001' + x + '\u0002')).replaceAll('\u0001', cls ? `<b><span class="${cls}">` : '<b>').replaceAll('\u0002', cls ? '</span></b>' : '</b>');
  }

  // ---------- nouns: article + gender color ----------
  // Spanish: el / la, plural los / las. Feminine nouns with a stressed a- at the start take "el" in the singular
  // (el agua), still in the color of "la": the color shows the gender. noun = the word itself, for that rule.
  const ARTICLE = { de: { m: 'der', f: 'die', n: 'das', pl: 'die' }, es: { m: 'el', f: 'la' } };
  const PLURAL = { de: { m: 'die', f: 'die', n: 'die', pl: 'die' }, es: { m: 'los', f: 'las' } };
  const langOf = lang => ARTICLE[String(lang || 'de').split('-')[0].toLowerCase()] ? String(lang || 'de').split('-')[0].toLowerCase() : 'de';
  const elWithF = (gender, lang, noun) => gender === 'f' && langOf(lang) === 'es' && !!g.LombLemmaEs && g.LombLemmaEs.elWithF(noun);
  const articlesOf = (gender, lang, noun, plural) => String(gender || '').split('|')
    .map(x => [elWithF(gender, lang, noun) && !plural ? 'el' : (plural ? PLURAL : ARTICLE)[langOf(lang)][x], x]).filter(([a]) => a);
  const articleOf = (gender, lang, noun, plural) => [...new Set(articlesOf(gender, lang, noun, plural).map(x => x[0]))].join('/');
  const escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // A dictionary reading (see core/dict.js) -> the noun fields of a saved record; {} if it is not a noun.
  function nounFields(use) {
    if (!use || use.pos !== 'noun' || !use.gender) return {};
    const out = { gender: use.gender };
    if (use.nounForm) { out.noun_form = use.nounForm; out.noun_base = use.nounBase || null; }
    return out;
  }
  // The reading a saved item means, when its gender is worked out later. Only if the first reading is a
  // noun. Nouns spelled the same with other genders (die Leiter = ladder, der Leiter = leader): the one whose
  // meaning shares most words with the saved meaning. Saved with the meaning of another kind of word
  // ("Gehen wir?", go) = not the noun.
  function nounReading(rec, uses) {
    if (!uses || !uses[0] || uses[0].pos !== 'noun') return null;
    const nouns = uses.filter(u => u.pos === 'noun' && u.gender);
    if (!nouns.length) return null;
    const words = s => new Set((String(s || '').toLowerCase().match(/\p{L}{2,}/gu) || []).filter(w => !/^(to|of|or|an|the|and|in|on|for)$/.test(w)));
    const known = words((rec.short_gloss || '') + ' ' + (rec.gloss || ''));
    const score = u => [...words(u.gloss + ' ' + (u.senses || []).join(' '))].filter(w => known.has(w)).length;
    const best = nouns.reduce((a, b) => score(b) > score(a) ? b : a);
    return uses.some(u => u.pos !== 'noun' && score(u) > score(best)) ? null : best;
  }
  // What to show for a word: f = { gender, noun_form, noun_base, lang } -> { article, note, cls }. No lang = German.
  //   "die" + Häuser, note "pl. of das Haus"; Hauses (no article), note "form of das Haus"; Leute, note "pl."
  //   "las" + canciones, note "pl. of la canción"; "el" + cafecito, note "small form of el café"
  function nounParts(f, text, mark = same) {
    const lang = f && f.lang, noun = text || (f && f.text);
    if (!f || !articleOf(f.gender, lang)) return { article: '', note: '', cls: '' };
    // Two genders (der/das Mittag): the color of the first one (Dan, 2026-12-21; gray before v0.28.1). x: plural-only (die Leute), no color since v0.74.0.
    const first = String(f.gender).split('|')[0];
    const cls = /^[mfn]$/.test(first) ? 'lomb-g-' + first : 'lomb-g-x';
    const base = f.noun_base ? `${articleOf(f.gender, lang, f.noun_base)} ${mark(f.noun_base)}` : '';
    if (f.noun_form === 'plural') return { article: articleOf(f.gender, lang, '', true), note: base && t('form.nounPlural', { noun: base }), cls };
    if (MADE_FROM[f.noun_form]) return { article: articleOf(f.gender, lang, noun), note: base && t(MADE_FROM[f.noun_form], { noun: base }), cls };
    if (f.noun_form === 'case') return { article: '', note: base && t('form.nounCase', { noun: base }), cls };
    return { article: articleOf(f.gender, lang, noun), note: f.gender === 'pl' ? t('form.pl') : '', cls };
  }
  // The word as HTML: article and word in the gender's color, then the small note. Not a noun: just the word.
  // formsBelow: "pl. of das Haus" is left out here, because it is shown under the word (formNote).
  // Spanish nouns with both genders (el/la estudiante): each article in its own color.
  // inBox: the hover box, with room to say what "pl." at a plural-only noun means (die Leute).
  function nounHtml(text, f, formsBelow, inBox) {
    const p = nounParts(f, text);
    if (!p.cls) return escHtml(text);
    const both = langOf(f.lang) === 'es' && String(f.gender).includes('|');
    const article = both && p.article ? articlesOf(f.gender, f.lang, text, f.noun_form === 'plural').map(([a, x]) => `<span class="lomb-g-${x}">${a}</span>`).join('/') : p.article;
    return `<span class="lomb-g ${p.cls}">${article ? article + ' ' : ''}${escHtml(text)}</span>` +
      (p.note && !(formsBelow && f.noun_form) ? ` <small class="lomb-g-note">${escHtml(inBox && f.gender === 'pl' && !f.noun_form ? t('form.onlyPlural') : p.note)}</small>` : '');
  }

  // Fill in the gender of nouns saved before it was stored. lookup(lang, word, line) -> core/dict.js answer.
  // Records whose reading is not a noun are left as they are. Safe to run again. A word that cannot be
  // looked up is skipped, and tried again on the next run.
  const needsGender = r => !!r && !r.phrase && !r.verb && r.gender == null && !!r.text && !!r.lang;
  async function fillGenders(store, lookup) {
    const all = await store.get(null);
    const todo = Object.keys(all).filter(k => k.startsWith('s:') && isMerged(all[k]) && needsGender(all[k]));
    let filled = 0, failed = 0;
    for (const k of todo) {
      const r = all[k], latest = r.occurrences[r.occurrences.length - 1] || {};
      const lang = String(r.lang).split('-')[0].toLowerCase();        // "de-DE" -> "de"
      let res = null;
      try { res = await lookup(lang, r.text, lookupOf(latest).text); } catch (e) { failed++; continue; }
      const f = res && res.found ? nounFields(nounReading(r, res.uses)) : {};
      if (!f.gender) continue;
      const now = (await store.get(k))[k];       // may have been deleted or saved again meanwhile
      if (!now || now.gender != null) continue;
      if (f.noun_form === 'plural' && now.base == null) f.base = f.noun_base;
      if (f.noun_form === 'plural' && !f.noun_base) delete f.base;
      await store.set({ [k]: Object.assign({}, now, f) });
      filled++;
    }
    return { checked: todo.length, filled, failed };
  }

  // Fill in the parts of split words saved before they were stored. Like fillGenders: offline, safe to run again.
  const needsParts = r => !!r && !r.phrase && !r.verb && !r.parts && !!r.text && !!r.lang && (isGlued(r) || isVerbSplit(r) || noMeaning(r));
  async function fillParts(store, lookup) {
    const all = await store.get(null);
    const todo = Object.keys(all).filter(k => k.startsWith('s:') && isMerged(all[k]) && needsParts(all[k]));
    let filled = 0, failed = 0;
    for (const k of todo) {
      const r = all[k], latest = r.occurrences[r.occurrences.length - 1] || {};
      let use = null;
      try {
        const res = await lookup(String(r.lang).split('-')[0].toLowerCase(), r.text, lookupOf(latest).text);
        use = res && res.found ? res.uses[0] : null;
      } catch (e) { failed++; continue; }
      const now = use && (await store.get(k))[k];          // may have been deleted or saved again meanwhile
      const f = now ? partsUpdate(now, Object.assign({ base: use.base }, partFields(use))) : {};
      if (!f.parts) continue;
      const next = Object.assign({}, now, f);
      delete next.not_found; delete next.suggestion;
      await store.set({ [k]: next });
      filled++;
    }
    return { checked: todo.length, filled, failed };
  }
  // Compounds saved before a split had to be believable ("Gabungen" = Gabon + gene): looked up again. A split the dictionary
  // still makes is kept; otherwise the invented meaning goes, and the word gets what the dictionary says now: another
  // reading, or "not in dictionary" with a suggestion. The word and its occurrences stay. Safe to run again.
  // Since v0.84.0 a word that only our own lists refuse (res.maybe) stays as it was saved. renew(to, use): the new meaning in language `to`, or null;
  // then the translation it was saved with stays. It goes when the word isn't found any more, or is a name.
  async function recheckCompounds(store, lookup, suggest, renew = async () => null) {
    const all = await store.get(null), names = r => (r.parts || []).map(p => `${p.word}:${p.gloss || ''}`).join('+');     // the meaning of a part too (since v0.84.0): Fleischgericht is no court
    const todo = Object.keys(all).filter(k => k.startsWith('s:') && isMerged(all[k]) && !all[k].phrase && langOf(all[k].lang) === 'de' && !isVerbSplit(all[k]) && (isLiteral(all[k]) || isGlued(all[k])));
    let changed = 0, failed = 0;
    for (const k of todo) {
      const r = all[k], latest = r.occurrences[r.occurrences.length - 1] || {};
      let res = null, meant = [];
      try {
        res = await lookup('de', r.text, lookupOf(latest).text);
        if (res && res.available && !res.found) meant = await suggest('de', r.text);
      } catch (e) { res = null; }
      if (!res || !res.available) { failed++; continue; }
      if (!res.found && res.maybe) continue;
      const use = res.found ? res.uses[0] : null;
      if (use && isLiteral(use) && (!r.parts || names(use) === names(r))) continue;       // without parts: fillParts adds them
      const meanings = {};
      if (use && use.pos !== 'name') for (const [to, m] of Object.entries(r.meanings || {})) {
        const { lang, ...fresh } = await renew(to, use).catch(() => null) || {};
        meanings[to] = fresh.short ? fresh : m;
      }
      const now = (await store.get(k))[k];                                                // may have been deleted or saved again meanwhile
      if (!now || names(now) !== names(r) || now.short_gloss !== r.short_gloss) continue;
      const next = Object.assign({}, now), own = now.gloss && !now.gloss.includes(' + ') && !(now.parts || []).some(p => now.gloss.includes(p.word + ': ')) ? now.gloss : '';
      for (const f of ['parts', 'base', 'base_alt', 'form_tag', 'gender', 'noun_form', 'noun_base', 'meanings', 'not_found', 'suggestion']) delete next[f];
      Object.assign(next, use
        ? Object.assign({ base: use.base || null, form_tag: use.tag && use.tag !== 'compound' ? use.tag : null, short_gloss: use.gloss || '', gloss: own || (use.senses || []).slice(0, 2).join('; ') || use.gloss || null }, nounFields(use), partFields(use), own ? { gloss: own } : {})
        : Object.assign({ base: null, form_tag: null, short_gloss: '', gloss: own || null }, own ? {} : { not_found: true }, !own && meant[0] ? { suggestion: meant[0].word } : {}));
      if (Object.keys(meanings).length) next.meanings = meanings;
      await store.set({ [k]: next });
      changed++;
    }
    return { checked: todo.length, changed, failed };
  }
  // Records the background worker can complete from the offline dictionary ({ type: 'fillGenders' }).
  const needsFill = r => needsGender(r) || needsParts(r);

  // ---------- verbs with several pieces ("ziehe mich um") ----------
  // use: a dictionary reading with `pair`, the word indexes of its pieces. The verb as a dictionary says it, and the plain verb.
  const pairName = u => (u.self ? u.self + ' ' : '') + u.base;
  // The word a flag ⚑ is about (since v0.75.0): of a verb with sich (se) the verb as the dictionary has it, whatever its form was in the line
  // ("ziehe mich um": umziehen), so it is a word and not a phrase. u: the reading that is shown. Everything else as it is.
  const flagWord = (text, u) => u && u.pair && (u.self || /^\S+[aeií]rse$/.test(u.base || '')) ? plainVerb(u) : text;
  const plainVerb = u => !u.self && /[aeií]rse$/.test(u.base) ? u.base.slice(0, -2) : u.base;      // acordarse: acordar
  // What Save keeps from a line: { text, words, at }, or null for a word that stands alone. words: the line's words.
  function piecesOf(res, words) {
    const use = res && res.found && res.uses && res.uses[0], got = use && use.pair ? use.pair.map(i => words[i]) : [];
    return got.length > 1 && got.every(Boolean) ? { text: got.join(' '), words: got, at: use.pair } : null;
  }

  // An offline answer of the background worker ({ type: 'dict' }, found) -> the same shape as a live lookup, so Save, the
  // Saved lists and the word box work unchanged. Used by the YouTube page and the dashboard bridge.
  function fromOffline(off) {
    const p = off.uses[0];
    const group = u => ({ pos: u.pos, defs: (u.senses || []).map(text => ({ text })) });
    const formOf = !!(p.base && p.base.toLowerCase() !== off.word.toLowerCase());
    return {
      found: true, source: 'offline', via: off.via, term: off.word, uses: off.uses,
      groups: off.uses.map(group).filter(x => x.defs.length),
      lemma: formOf ? p.base : null,
      lemmaGroups: formOf ? [group(p)].filter(x => x.defs.length) : [],
      useLemma: formOf,
      formLine: formOf ? `${p.tag || 'form'} of ${p.base}` : '',
      formTag: formOf ? p.tag || null : null,
      short: p.gloss || '',
      needs: off.needs || null,                  // "Needs: auf + accusative", for the box only (core/preps.js); never saved
      chain: off.chain || null,                  // "must be …" and what looks almost the same, for the box only (core/chains.js); never saved
      here: off.here || null,                    // "will do", for the box only (core/helpers.js); never saved
    };
  }
  // The fields a saved record keeps from a lookup (fromOffline, or a live lookup of the YouTube page): the meaning, the
  // base word, the noun, the compound's parts, the meaning in the user's language (native). Needs core/gloss.js.
  // Used by the YouTube page's Save and by the dashboard's Save in Suggested words (dashboard_bridge.js).
  function fieldsOf(res, native) {
    res = res || {};
    const shown = res.useLemma ? res.lemmaGroups : res.groups || [];
    const senses = (shown || []).flatMap(x => x.defs).filter(d => g.LombGloss.isSense(d.text) || res.phrase);
    const noun = res.found && res.uses ? nounFields(res.uses[0]) : {};
    const plural = noun.noun_form === 'plural' ? noun.noun_base : null;
    const u = res.uses ? res.uses[0] : res, m = u && u.local && u.local.lang === native ? u.local : null;
    const meant = (res.suggest || [])[0];
    const pair = res.found && res.uses && u.pair ? { gloss: (u.senses || []).slice(0, 2).join('; ') || u.gloss || null, entry: pairName(u), base: pairName(u), form_tag: u.tag || null, verb: plainVerb(u) } : {};
    return Object.assign({
      gloss: senses.length ? senses.slice(0, 2).map(d => d.text).join('; ') : null,
      entry: res.found ? (res.useLemma ? res.lemma : res.term) : null,
      base: res.found && res.useLemma ? res.lemma : plural,   // "energiereicher" -> "energiereich"
      base_alt: res.found && res.uses ? res.uses[0].orBase || null : null,    // "fui": base ser, base_alt ir
      form_tag: res.found ? res.formTag || null : null,       // past, comparative, … (not case/gender)
      short_gloss: res.found ? res.short || '' : '',           // '' = looked up, nothing usable
    }, pair, res.found !== false || res.phrase || res.failed || res.stale ? {} : Object.assign({ not_found: true }, meant ? { suggestion: meant.word } : {}),   // a word the dictionary does not have
      noun,                                                                    // gender, noun_form, noun_base
      m ? { meanings: { [m.lang]: Object.assign({ short: m.short, src: m.src }, m.full ? { full: m.full } : {}) } } : {},
      res.found && res.uses ? partFields(res.uses[0]) : {});   // compounds: parts, and the meaning made of them
  }

  g.LombSaved = { labelOf, tidy, once, tidyAll, occId, wholeOf, lookupOf, isSure, infoOf, rowOf, keyOf, pairName, plainVerb, flagWord, piecesOf, fromOffline, fieldsOf, localMeaning, needsMeaning, isPhrase, needsTranslation, withMeaning, hoverText, isLiteral, partsLine, partsFull, partFields, partsUpdate, meaningHtml, meaningList, meaningText, listKey, bulletsHtml, meaningsHtml, noteFor, needsParts, fillParts, recheckCompounds, needsFill, nounFields, nounParts, nounHtml, articleOf, elWithF, needsGender, fillGenders, SAVED_SCHEMA, savedForm, savedKey, isMerged, occurrenceOf, hasOccurrence, upsertSaved, mergeSaved, migrateSaved, savedMeaning, formNote, formTag: tag, formName, formNoteHtml, formNoteBold };
})(typeof globalThis !== 'undefined' ? globalThis : self);
