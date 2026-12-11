// Dictionary text helpers: is a definition line a "form of" another word, which grammar tag to show,
// and the short standard meaning line (`short_gloss`) shown in Saved lists and on top of tooltips.
// Pure functions on plain text (no DOM), shared by the site scripts; see core/saved.js for storage.
(function (g) {
  'use strict';

  // "inflection of X", "first/third-person singular preterite of X", "plural of X", ...
  // ("comparative degree of schön" counts too.)
  const FORM_OF = /\b(inflection|form|plural|singular|participle|preterite|past tense|present tense|present|past|subjunctive(?: I| II)?|imperative|comparative(?: degree)?|superlative(?: degree)?|genitive|dative|accusative|nominative|diminutive|feminine|masculine|neuter|alternative spelling|alternative form|obsolete spelling|contraction) of\b/i;

  // Words that only describe grammar. A line made only of these ("strong genitive plural",
  // "first/third-person singular") is not a meaning.
  const GRAMMAR = new Set((
    'strong weak mixed nominative genitive dative accusative vocative masculine feminine neuter common ' +
    'singular plural dual first second third person present past preterite perfect future ' +
    'subjunctive indicative imperative participle infinitive gerund supine comparative superlative positive degree ' +
    'case cases gender genders predicative attributive definite indefinite article form forms active passive'
  ).split(' '));
  // Filler that appears in tag lines but is also a real meaning on its own ("the", "of", "all").
  const FILLER = new Set('i ii and or of the all zu short long'.split(' '));
  const isGrammarOnly = text => {
    const toks = String(text || '').toLowerCase().split(/[\s/,;:+()\-–]+/).filter(Boolean);
    return !toks.length || (toks.every(t => GRAMMAR.has(t) || FILLER.has(t)) && toks.some(t => GRAMMAR.has(t)));
  };
  const isFormOf = text => FORM_OF.test(String(text || ''));
  // A real sense: not "form of X", and some phrase in it is more than grammar tags
  // ("nominative masculine singular definite article, the" counts, for "the").
  const isSense = text => !!text && !isFormOf(text) && !!firstPhrase(text);

  // Tag shown next to the base word, read from the words before "of" in the form-of line
  // ("first/third-person singular preterite of gehen"), or after the colon in
  // "inflection of machen: first/third-person singular preterite …".
  // Only these; case, gender, strong/weak are left out.
  function formTag(formLine) {
    const line = String(formLine || '');
    const m = line.match(/^(.*?)\bof\b/i);
    let head = (m ? m[1] : '').toLowerCase();
    if (/^\s*inflection\s*$/.test(head)) head = (line.split(':').slice(1).join(':') || '').toLowerCase();
    if (/past participle|perfect participle/.test(head)) return 'past participle';
    if (/\bpreterite\b|\bpast\b|\bimperfect\b/.test(head)) return 'past';
    if (/\bsuperlative\b/.test(head)) return 'superlative';
    if (/\bcomparative\b/.test(head)) return 'comparative';
    // Nouns only: not adjective endings ("strong … plural") or verb persons ("second-person plural").
    if (/\bplural\b/.test(head) && !/\b(strong|weak|mixed)\b|person/.test(head)) return 'plural';
    return null;
  }

  // First phrase of one sense: notes in [] and () removed, cut at the first ";" or ",", "to " dropped.
  function firstPhrase(sense) {
    let t = String(sense || '').replace(/^\s*as an? [^:]{1,40}:\s*/i, '');   // "As a copulative verb: to be"
    for (let i = 0; i < 3; i++) t = t.replace(/\[[^\[\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ');
    // The first phrase that is not just grammar ("nominative masculine singular definite article; the" -> "the").
    for (let p of t.split(/[;,]/)) {
      p = p.replace(/\s+/g, ' ').trim()
        .replace(/^to\s+(?=\S)/i, '')                                     // "to throw" -> "throw"
        .replace(/^[\s.:–-]+|[\s.:–-]+$/g, '');
      if (p && !isGrammarOnly(p)) return p;
    }
    return '';
  }

  // Cut at a word boundary to about `max` characters.
  function cap(s, max) {
    if (s.length <= max) return s;
    const cut = s.slice(0, max + 1).replace(/[\s;,]+\S*$/, '');
    return (cut || s.slice(0, max)).replace(/[;,\s]+$/, '') + '…';
  }

  // senses: definition texts in order (across parts of speech). -> "steep; gruff" or ''.
  // Senses that describe usage rather than give a meaning ("forms the present perfect of …",
  // "Used to indicate dates …") are only used when the word has nothing else.
  const USAGE_NOTE = /^\s*(forms|used|indicates|expresses|denotes|introduces|marks)\b/i;
  function shortGloss(senses, max = 40) {
    const real = senses.filter(isSense);
    const meanings = real.filter(s => !USAGE_NOTE.test(s));
    const parts = [];
    for (const s of meanings.length ? meanings : real) {
      const p = firstPhrase(s);
      if (p && !parts.some(x => x.toLowerCase() === p.toLowerCase())) parts.push(p);
      if (parts.length === 2) break;
    }
    return cap(parts.join('; '), max);
  }

  // The line shown for a saved item or on top of a tooltip: "gehen (past): go; leave" or "steep; gruff".
  function meaningLine(base, tag, short) {
    if (!short) return '';
    return base ? `${base}${tag ? ` (${tag})` : ''}: ${short}` : short;
  }

  g.LombGloss = { FORM_OF, isGrammarOnly, isFormOf, isSense, formTag, firstPhrase, shortGloss, meaningLine };
})(typeof globalThis !== 'undefined' ? globalThis : self);
