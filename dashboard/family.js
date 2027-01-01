// A saved word opens on My Words (since v0.47.0): everything the user heard of it, before and after saving it. Only logic, no page and no dictionary: index.html hands in
// the heard lines, the base words and the marks of the lines (from the extension, core/marks.js; the example words bring theirs along).
//
//   stems(lang, base)      the plain verbs whose forms can be part of it: "sich umziehen" -> umziehen, ziehen
//   collect(o)             -> { forms: [{ text, n, refs, lines }], others: Map(base -> times heard), split }
//     o: { lang, base, noun, refs, baseOf(word, noun), marksOf(text) }
//       noun    German: true = the noun (das Essen), false = not the noun (essen), null = either
//       refs    heard lines [{ text, at, … }], one object for each line and day
//       A ref with `own` ([[a, b], …], dashboard/lines.js) is a whole sentence, heard only at these places.
//       marksOf [{ base, at }] = the verbs in several pieces in a line, or null = not known
//     forms: the most often heard first; n = how often; lines = different sentences with it, the newest first
//     others: verbs in several pieces that took the word with them ("ziehe … um" is no "ziehen")
//     split: the pieces of a split verb as heard most, "ruft … an"
//   sameKind(…)            is "seinen" a form of the opened sein (since v0.63.3)?
//   start(saves)           -> { save, line }: the earliest save of a word and the sentence it was saved from (since v0.57.3)
//   separable(base, isVerb)  "rufen … an" for a verb that is surely separable, else ''
//   plurals(base, keys)      the ones that are the word's own plural (not "manitos" for "mano")
//   compoundPlural(o)        the plural of a word made of two parts, from its last one: Gartenstuhl, Gartenstühle (since v0.90.0)
//   related(base, others)    other standard forms to link to
(g => {
  'use strict';
  const lc = s => String(s || '').toLowerCase();
  const plain = b => b.startsWith('sich ') ? b.slice(5) : /[aeií]rse$/.test(b) ? b.slice(0, -2) : b;
  // Particles that always split off. über, um, unter, durch, wieder … can stay (übersetzen, wiederholen): only what was heard counts there.
  const SPLIT = 'zurück zusammen weiter fest statt teil fern nach her hin los mit vor weg auf aus bei ab an ein zu'.split(' ');
  // The long ones first (since v0.79.0): herausgehen is "gehen … heraus", not "ausgehen … her".
  const LONG = ('herab hinab heran heraus herein herauf herunter herüber herum herbei hervor hinaus hinein hinauf hinunter hinüber hinzu hinweg hindurch vorbei voraus voran vorüber vorweg vorher einher zuvor ' +
    'drauflos hierher hierhin dorthin darunter abhanden anheim aufeinander auseinander beieinander beiseite bekannt bereit bestehen bevor bloß breit dabei daher dahin dahinter daneben daran darauf dar davon davor dazu dazwischen dicht drauf durcheinander empor entgegen entlang entzwei feil fertig fort frei fremd gegenüber gering gerade gleich ' +
    'glatt groß gut heilig heim hier hoch hinterher hängen inne irre kahl kaputt kehrt kennen klar klein krank kund kurz lahm leer leicht locker matt mobil nahe nieder näher offen preis quer rauf raus rein rum runter rüber satt schief schlapp schlecht schön selig sicher stand stark stehen still stumm tot ' +
    'umher verloren vonstatten wach wahr warm weich wert wohl zugute zunichte zurecht zuteil zuwider überein überhand übrig').split(' ').sort((a, b) => b.length - a.length);
  // Spoken: raus- is heraus-, runter- is herunter-. The full form of a word or particle for the verb v, else the word as it is.
  const CLIPPED = /^(ran|raus|rein|rauf|runter|rüber|rum)/;
  const full = (w, v) => { const c = (CLIPPED.exec(w) || [])[1]; return c && v.startsWith('he' + c) ? 'he' + w : w; };
  const PARTICLE = [...SPLIT, 'herunter', 'hinunter', 'heraus', 'hinaus', 'herein', 'hinein', 'herum', 'herauf', 'hinauf', 'vorbei', 'voraus', 'wieder', 'durch', 'unter', 'über', 'um'];
  const isVerbName = (lang, b) => lang === 'es' ? /[aeií]r(se)?$/.test(b) : /(en|ern|eln|tun)$/.test(b);

  function stems(lang, base) {
    const b = lc(base), out = new Set([b, plain(b)]);
    if (lang === 'de' && isVerbName('de', b)) for (const p of PARTICLE) { const v = plain(b); if (v.startsWith(p) && v.length > p.length + 2) out.add(v.slice(p.length)); }
    return [...out];
  }

  function collect({ lang, base, noun = null, refs, baseOf, marksOf, bar }) {
    const want = lc(base), forms = new Map(), others = new Map(), splits = new Map(), read = new Map();
    // What each line has of it is worked out once per text: the same line comes back on other days.
    const inLine = ref => {
      const text = ref.text, old = !ref.x || g.LombHeard.countsLabels(ref.x), mine = ref.own && (x => ref.own.some(([a, b]) => x >= a && x < b)), key = (old ? '-' : '+') + (ref.own ? ref.own.join() : '') + text;       // old: words in a sound label still count
      if (read.has(key)) return read.get(key);
      const words = g.LombHeard.tokens(text, mine), matches = [...text.matchAll(g.LombHeard.WORD_RE)], pairs = marksOf(text) || [], out = [], taken = new Set();
      for (const p of pairs) {
        for (const i of p.at) taken.add(i);
        const b = lc(p.base), pieces = p.at.map(i => words[i] && words[i].word);
        if (!pieces.every(Boolean)) continue;
        if (b === want && noun !== true) out.push({ text: lc(pieces.join(' ')), at: p.at }); else out.push({ other: b, at: p.at });
        const v = plain(b), last = lc(pieces[pieces.length - 1]);       // "sticht … raus" too
        if (b === want && lang === 'de' && pieces.length > 1 && v.startsWith(full(last, v))) { const s = lc(pieces.find(x => !/^(mich|mir|dich|dir|sich|uns|euch)$/i.test(x))) + ' … ' + last; out[out.length - 1].split = s; }
      }
      words.forEach((w, i) => {
        if (w.sound && !old || mine && !mine(matches[i].index)) return;
        if (taken.has(i) || lang === 'de' && noun !== null && w.noun !== null && w.noun !== noun) return;
        if (baseOf(g.LombHeard.wordKey(w.word), lang === 'de' ? w.noun : null) === want) out.push({ text: lang === 'de' && (noun === true || w.noun) ? w.word : lc(w.word), at: [i] });
      });
      if (bar) {
        const lower = words.map(w => lc(w.word));
        for (const x of out) if (!x.other) {
          const prefix = text.slice(0, matches[x.at[0]].index);
          x.observe = () => bar.hit(x.text, lower, x.at, true, prefix, text);
        }
      }
      // Where its main word stands: in a whole sentence only what was heard counts.
      for (const x of out) x.place = matches[x.at.find(i => !/^(?:mich|mir|dich|dir|sich|uns|euch|me|te|se|nos|os)$/i.test(words[i].word)) ?? x.at[0]].index;
      const here = mine ? out.filter(x => mine(x.place)) : out;
      read.set(key, here);
      return here;
    };
    for (const ref of new Set(refs)) for (const x of inLine(ref)) {
      if (x.other) { others.set(x.other, (others.get(x.other) || 0) + 1); continue; }
      if (x.split) splits.set(x.split, (splits.get(x.split) || 0) + 1);
      // A noun's line says its box too: "die Küche" can be nominative or accusative.
      const got = x.observe?.(), text = got?.text || x.text, box = got?.box || '', who = got?.who || '';
      const k = lc(text), id = k + '|' + box + '|' + who, f = forms.get(id) || forms.set(id, { text, box, who, n: 0, byText: new Map() }).get(id);
      if (text === k) f.text = text;                                       // "Zieht" at the start of a sentence is "zieht"
      f.n++;
      const had = f.byText.get(ref.text);
      if (!had || String(ref.at) > String(had.at)) f.byText.set(ref.text, Object.assign({}, ref, { hits: x.at }));
    }
    const newest = (a, b) => String(b.at).localeCompare(String(a.at)) || (b.s || 0) - (a.s || 0);
    const list = [...forms.values()].map(f => ({ text: f.text, ...(f.box ? { box: f.box } : {}), ...(f.who ? { who: f.who } : {}), n: f.n, lines: [...f.byText.values()].sort(newest) }));
    // The noun itself has a capital, also where its form was only seen in a line without one.
    list.sort((a, b) => b.n - a.n || newest(a.lines[0], b.lines[0]));
    const split = [...splits].sort((a, b) => b[1] - a[1])[0];
    return { forms: list, others, split: split ? split[0] : '' };
  }

  // ---------- one row per base word (since v0.61.0) ----------
  // The base word a saved form is listed under on My Words, or null: then under itself. It is the one of the meaning it was saved
  // with, so "fließend" (fluent) stays, and "aufgeladen" goes to aufladen. Nothing stored changes.
  // Not: forms of pronouns and articles ("mir" means "to me", not "I"), words whose base is several words or isn't sure (zuhause, fui),
  // small ones (perrito), and participles and plurals that are words of their own (betrunken, Schulden).
  // noun: its noun fields; ownBase(text, isNoun): the base word in the list of levels, lower case.
  const SMALL_WORDS = {
    de: new Set('ich du er sie es wir ihr der die das dieser jener welcher wer was man sich ein eine kein mein dein sein unser euer jeder derselbe'.split(' ')),
    es: new Set('yo tú él ella ello nosotros vosotros ellos ellas usted el la lo un uno una me te se mi tu su este ese aquel que quien cual'.split(' ')),
  };
  const OWN_WORDS = { de: new Set(['aufgeschlossen', 'unterlagen']), es: new Set() };             // the dictionary only knows them as forms
  function rowBase(lang, s, noun, ownBase) {
    if (s.phrase) return null;
    if (s.verb) return s.base && !s.base.includes(' + ') ? s.base : s.verb;
    if (noun && /^(diminutive|augmentative)$/.test(noun.noun_form || '')) return null;
    const base = noun && noun.noun_base || s.base, form = lc(s.text);
    if (!base || lc(base) === form || /\s/.test(base) || s.base_alt) return null;
    // The dictionary also uses sein for a possessive. Only verbal inflections go under "to be".
    if (lang === 'de' && lc(base) === 'sein' && /^(bin|bist|ist|sind|seid|war|warst|waren|wart|gewesen|sei|seist|seien|seiet|wär|wäre|wärest|wärst|wären|wäret|wärt|seiend)$/.test(form)) return 'sein';
    if (SMALL_WORDS[lang] && SMALL_WORDS[lang].has(lc(base)) || OWN_WORDS[lang] && OWN_WORDS[lang].has(form)) return null;
    if ((/participle|plural/.test(s.form_tag || '') || noun && noun.noun_form === 'plural') && ownBase(s.text, !!(noun && noun.gender)) === form) return null;
    return base;
  }

  // sein (to be: bin, war, gewesen) and sein (his: seine, seinen) are one spelling, two words. Does a form belong to the opened one?
  // isVerb: the opened one is the verb; verbs: the verbs the form can belong to. "sein" itself can be either.
  const sameKind = (lang, base, isVerb, form, verbs) => !(SMALL_WORDS[lang] && SMALL_WORDS[lang].has(lc(base))) || lc(form) === lc(base) || ((verbs || []).includes(lc(base)) || lang === 'de' && base === 'sein' && lc(form) === 'wär') === !!isVerb;

  function start(saves) {
    const at = s => String(s.first_saved || s.last_saved || ''), save = [...saves || []].filter(at).sort((a, b) => at(a).localeCompare(at(b)))[0] || null;
    return { save, line: save && (save.occurrences || [])[0] || null };
  }

  function separable(base, isVerb) {
    const v = plain(lc(base)), p = [...LONG, ...SPLIT].find(x => v.startsWith(x) && isVerb(v.slice(x.length)));
    return p && v !== 'bevormunden' && isVerbName('de', v) ? v.slice(p.length) + ' … ' + p : '';
  }
  const bare = s => lc(s).normalize('NFD').replace(/\p{M}/gu, '');
  // Longer than the word (Küche, Küchen), or with another ending of the same length (Datum, Daten).
  const plurals = (base, keys) => keys.filter(k => base.endsWith('z') && bare(k) === bare(base).slice(0, -1) + 'ces' || bare(k).startsWith(bare(base)) || k.length <= base.length + 1 && bare(k).startsWith(bare(base).slice(0, Math.max(2, base.length - 2))));
  // A word of two parts that the dictionary lacks: the last part gives the plural, when its gender is the same, it has only one, and words with it mostly have one.
  // o: { base, gender, genderOf(word), pluralsOf(word), rarely(word), known(word) }
  const LINKS = ['', 's', 'es', 'n', 'en', 'e', 'er', 'ns'];
  function compoundPlural({ base, gender, genderOf, pluralsOf, rarely, known }) {
    if (/^[mfn]$/.test(gender)) for (let i = 3; i <= base.length - 4; i++) {
      const head = base.slice(0, i), tail = base.slice(i);
      if (genderOf(tail) !== gender || !LINKS.some(x => head.endsWith(x) && head.length - x.length > 2 && known(head.slice(0, head.length - x.length)))) continue;
      const all = rarely(tail) ? [] : pluralsOf(tail);                     // the longest last part decides
      return all.length === 1 ? head + all[0] : '';
    }
    return '';
  }
  // umziehen and sich umziehen; from "ziehen" also umziehen, anziehen …, heard as "ziehe … um".
  function related(base, others) {
    const b = lc(base), v = plain(b);
    return [...others].filter(([o]) => o !== b && (plain(o) === v || PARTICLE.some(p => plain(o) === p + v))).sort((x, y) => y[1] - x[1]).map(([o]) => o);
  }
  // Correct older saved dictionary results for display without rewriting the records.
  function displayParts(s) {
    if (!s.parts?.some(p => lc(p.word) === 'medien' && p.gloss === 'the mediae consonants')) return s;
    const parts = s.parts.map(p => lc(p.word) === 'medien' ? { ...p, gloss: 'media' } : p);
    return { ...s, parts, short_gloss: s.short_gloss?.replace('the mediae consonants', 'media'),
      gloss: s.gloss?.replace('the mediae consonants', 'media') };
  }

  // Records arrive newest save first. Keep the base spelling too when multiple forms were saved.
  function savedAs(lang, base, records) {
    const unique = new Map();
    for (const r of records) {
      const key = lc(r.text);
      if (unique.has(key)) continue;
      const words = r.text.split(/\s+/), last = words.at(-1);
      const split = lang === 'de' && r.verb && words.length > 1 && lc(r.verb).startsWith(lc(last));
      unique.set(key, split ? words.slice(0, -1).join(' ') + ' … ' + last : r.text);
    }
    if (unique.size === 1 && unique.has(lc(base))) return '';
    const forms = [...unique.values()];
    return forms.length > 3 ? forms.slice(0, 2).join(', ') + ' +' + (forms.length - 2) : forms.join(', ');
  }

  // A saved sentence can also be in the viewing history. Only that history counts hearings.
  function heardRows(forms, from) {
    const rows = new Map(), key = x => g.LombSaved.savedForm(x.text) + '|' + (x.box || '') + (x.who ? '|' + x.who : '');
    const newest = (a, b) => String(b?.at || '').localeCompare(String(a?.at || '')) || (b?.s || 0) - (a?.s || 0);
    for (const f of forms) rows.set(key(f), { text: f.text, box: f.box, who: f.who, n: f.n, saved: f.saved, line: f.lines[0] });
    for (const s of from) {
      // Its sentence is gone or says nothing: with the same form that was heard.
      const k = s.box ? key(s) : [...rows.keys()].find(x => x.startsWith(key(s))) || key(s), row = rows.get(k) || { text: s.text, box: s.box, who: s.who, n: 0 };
      row.saved = true;
      row.name ||= s.name;
      if (!row.line || newest(s.line, row.line) < 0) row.line = s.line;
      rows.set(k, row);
    }
    return [...rows.values()].sort((a, b) => Number(!!b.saved) - Number(!!a.saved) || newest(a.line, b.line));
  }

  g.LombFamily = { LONG, displayParts, savedAs, heardRows, rowBase, sameKind, stems, collect, start, separable, full, plurals, compoundPlural, related, plain, isVerbName };
})(typeof globalThis !== 'undefined' ? globalThis : self);
