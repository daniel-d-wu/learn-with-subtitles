// The reading chooser: which reading of a word the subtitle line means, so that it is shown first.
//
// A word can be read several ways: "Wiedersehen" is a reunion (noun) or goodbye (interjection), "Morgen" is morning or
// "good morning", der See is a lake and die See the sea. The dictionary (core/dict.js) lists the readings in its own order;
// choose() puts them in order for the line, with general signals (except for the German command and particle sprich):
//
//   expression  the word is part of an expression found in the line ("Auf Wiedersehen"): a reading that is short for it
//   grammar     the words around it: an article before it = a noun, "ich" before it = a verb, a word standing alone
//               ("Wiedersehen!") = an interjection, …  (German and Spanish rules, below)
//   order       the dictionary's order, as a small tie-breaker
//
// Each signal adds points to a reading; the readings are sorted by their points. Weights are in W, tuned on Wiktionary's
// example sentences (tools/eval_readings.js: how often the first reading is the one the sentence means).
//
// choose(uses, ctx) -> { uses, why }  (uses: the readings in order, at most ctx.keep; why: per reading, the signals that counted)
//   ctx = { lang, word, line, at?, expr?, keep? }
//   at          which word of the line it is (index among the words, as the page splits them); else the first one written so
//   expr        the expression the word is part of ("auf Wiedersehen"), if one was found in the line
(function (g) {
  'use strict';

  const W = {
    order: 0.4,          // per place in the dictionary's order
    expr: 3,             // a reading that is short for the expression the word is in
    alone: 2.5,          // a word standing alone ("Wiedersehen!", "Tschüss, Wiedersehen.") reads as an interjection
    det: 2,              // after an article: a noun (or an adjective), not a verb
    weakDet: 1,          // after der / die / das, which can also be pronouns ("das ist", "die kommen")
    subject: 1.5,        // after a subject pronoun ("ich", "yo"): a verb
    inverted: 1.5,       // German: first in the sentence and a pronoun after it ("Gehen wir?"): a verb
    infinitive: 1,       // "zu" + -en, "para" + -ar: a verb
    clauseEnd: 1,        // German: an infinitive or participle at the end of a clause with a modal, haben or werden: a verb
    clauseEndSein: 0.5,  // the same with sein, where it is often an adjective ("ist bekannt")
    objectInf: 1,        // German: a lowercase -en word ending its clause right after a noun ("keinen Flug buchen"): a verb
    prep: 1.5,           // after a preposition: not a verb
    imperative: 1.5,     // a command form that is not first in its clause
    theOrThat: 1,        // German: der, die, das, den, dem, des before a noun: the article; otherwise the pronoun ("Das ist gut")
    prepEnd: 1,          // a preposition needs a word after it
  };

  const WORD_RE = g.LombHeard.WORD_RE;                         // as the page splits a line into words (core/heard.js, loaded first)
  const BOUNDARY = /[.!?…:;,"„“”«»()\[\]–—]/;                   // between two words: they are not read together
  const SENTENCE = /[.!?…:]/;
  const lc = s => String(s || '').toLowerCase();
  const clean = s => String(s || '').replace(/^[-'’"„“]+|[-'’"“”]+$/g, '');

  // Kinds of reading the grammar signals talk about.
  const KIND = {
    noun: 'N', name: 'N', verb: 'V', adjective: 'A', adverb: 'A', interjection: 'I', phrase: 'I', proverb: 'I',
    pronoun: 'F', preposition: 'F', conjunction: 'F', determiner: 'F', article: 'F', particle: 'F', numeral: 'F', contraction: 'F', postposition: 'F',
  };
  const kind = u => KIND[u.pos] || 'F';

  const words = s => s.split(' ');
  const inflect = (stems, ends) => stems.flatMap(s => ends.map(e => s + e));
  const DE = {
    det: new Set([...words('ein kein mein dein sein ihr unser euer'), ...inflect(words('ein kein mein dein sein ihr unser eur unsr'), words('e en em er es')),
      ...inflect(words('dies jen jed welch manch solch'), words('er e en em es')),
      ...words('dem des den zum zur beim im am vom ins ans aufs durchs fürs übers unters vors hinters alle viele einige wenige mehrere beide')]),
    weakDet: new Set(words('der die das')),
    subject: new Set(words('ich du er sie es wir ihr man')),
    prep: new Set(words('mit von für in auf an aus bei nach über unter vor hinter neben zwischen durch gegen ohne um seit bis trotz während wegen gegenüber außer entlang innerhalb außerhalb')),
    // Modals, haben and werden: a participle or infinitive at the end of their clause is a verb. Not sein: "ist bekannt",
    // "bin verbunden" are mostly adjectives.
    aux: new Set(words('kann kannst können könnt konnte konnten könnte könnten muss musst müssen müsst musste mussten müsste will willst wollen wollt wollte wollten soll sollst sollen sollt sollte sollten darf darfst dürfen dürft durfte dürfte mag möchte möchten möchtest werde wirst wird werden werdet würde würden würdest wurde wurden habe hast hat haben habt hatte hatten hätte hätten')),
    sein: new Set(words('bin bist ist sind seid war warst waren wart wäre wären')),
    conj: new Set(words('und oder aber denn dass daß weil wenn ob als damit obwohl bevor nachdem während sondern sobald falls')),
  };
  const ES = () => g.LombLemmaEs;
  const ES_DET = new Set(words('el la los las un una unos unas del al este esta estos estas ese esa esos esas aquel aquella aquellos aquellas mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra cada otro otra otros otras algún alguna algunos algunas ningún ninguna mucho mucha muchos muchas poco poca pocos pocas'));
  const ES_INF_BEFORE = new Set(words('a de para sin por al tras hasta antes después'));
  const ES_PREP = new Set(words('en con sobre bajo entre hacia desde contra según durante mediante'));

  // The line around the word: the words just before and after it (null across punctuation), and whether it stands alone.
  function around(line, word, at) {
    const toks = [...String(line || '').matchAll(WORD_RE)].map(m => ({ w: clean(m[0]), s: m.index, e: m.index + m[0].length }));
    const want = lc(clean(word));
    let i = Number.isInteger(at) && toks[at] && lc(toks[at].w) === want ? at : toks.findIndex(t => lc(t.w) === want);
    if (i < 0) return null;
    const gap = (a, b) => String(line).slice(a, b);
    const before = i > 0 ? gap(toks[i - 1].e, toks[i].s) : '';
    const after = i < toks.length - 1 ? gap(toks[i].e, toks[i + 1].s) : '';
    const prev = i > 0 && !BOUNDARY.test(before) ? lc(toks[i - 1].w) : null;
    const next = i < toks.length - 1 && !BOUNDARY.test(after) ? toks[i + 1].w : null;
    // The clause: the words up to the last punctuation before it.
    let c = i;
    while (c > 0 && !BOUNDARY.test(gap(toks[c - 1].e, toks[c].s))) c--;
    const tok = toks[i].w;
    let e = i;
    while (e < toks.length - 1 && !BOUNDARY.test(gap(toks[e].e, toks[e + 1].s))) e++;
    const ahead = toks.slice(i + 1, e + 1);
    // The word before, as written, when it is not the first of its sentence (where every word is capitalized).
    const prevAsWritten = prev !== null && !(i - 1 === 0 || SENTENCE.test(i > 1 ? gap(toks[i - 2].e, toks[i - 1].s) : '')) ? toks[i - 1].w : null;
    return {
      tok, prev, next, prevAsWritten, clarification: want === 'sprich' && (/^\s*[:,]/.test(after) ||
        /,\s*$/.test(before) && /^\s+(?:nicht\s+nur\b|mit\s+[^,.!?]+,)/i.test(String(line).slice(toks[i].e))), clause: toks.slice(c, i).map(t => lc(t.w)), first: c === i,
      start: i === 0 || SENTENCE.test(before) || (c === i && /["„“«]/.test(before)),
      alone: prev === null && next === null,
      ahead: ahead.map(t => t.w),                            // the words after it, up to the next punctuation
      lower: tok === tok.toLowerCase(),
    };
  }

  // Points per kind of reading from the words around it: { N: 2, V: -2, … } and the names of the rules that counted.
  function grammar(lang, x) {
    const pts = {}, why = [];
    const add = (rule, k, n) => { pts[k] = (pts[k] || 0) + n; if (!why.includes(rule)) why.push(rule); };
    if (x.alone) { add('alone', 'I', W.alone); }
    else if (x.prev || x.next) add('not alone', 'I', -W.alone / 2);
    if (lang === 'de') {
      const p = x.prev;
      if (p && DE.det.has(p)) { add('article', 'N', W.det); add('article', 'A', W.det / 2); add('article', 'V', -W.det); add('article', 'I', -W.det); }
      // der / die / das: an article before a noun, or before an adjective and its noun; otherwise maybe a pronoun ("Das mit …").
      else if (p && DE.weakDet.has(p) && !x.lower) { add('article', 'N', W.weakDet); add('article', 'I', -W.weakDet); }
      else if (p && DE.weakDet.has(p) && x.next && !/^\p{Ll}/u.test(x.next)) add('article', 'A', W.weakDet);
      // A subject pronoun that starts its clause (or follows a conjunction): the verb comes next. Not "musst du mal".
      const subjectFirst = x.clause.length === 1 || (x.clause.length >= 2 && DE.conj.has(x.clause[x.clause.length - 2]));
      if (p && DE.subject.has(p) && x.lower && subjectFirst) add('subject', 'V', W.subject);
      if (p === 'zu' && x.lower && /e?n$/.test(x.tok)) add('zu + infinitive', 'V', W.infinitive);
      if (p && DE.prep.has(p)) { add('preposition', 'V', -W.prep); add('preposition', 'N', W.prep / 3); }
      if (x.start && !x.lower && x.next && DE.subject.has(lc(x.next))) add('verb first', 'V', W.inverted);
      // An infinitive (-en) or a participle (ge…t / ge…en, …iert) at the end of a clause with a modal, haben or werden.
      const verbShape = /en$/.test(x.tok) || /^(\p{L}{0,6})?ge\p{L}{2,}(t|en)$/u.test(x.tok) || /iert$/.test(x.tok);
      const end = !x.next || /^(?:und|oder|aber|denn|sondern)$/.test(x.next);          // "hat den Zug genannt und …": often without a comma
      if (x.lower && end && verbShape && x.clause.some(w => DE.aux.has(w))) add('clause end', 'V', W.clauseEnd);
      else if (x.lower && end && verbShape && x.clause.some(w => DE.sein.has(w))) add('clause end', 'V', W.clauseEndSein);
      // An object noun, then an infinitive at the end of the clause ("keinen Flug buchen", "ein Hotel buchen"). German nouns are
      // capitalized; an adjective after its noun would need sein first (caught above). The clause also ends at "und", "oder", …
      if (x.lower && (!x.next || DE.conj.has(lc(x.next))) && /en$/.test(x.tok) && x.prevAsWritten && /^\p{Lu}/u.test(x.prevAsWritten) && !x.clause.some(w => DE.sein.has(w))) add('object + infinitive', 'V', W.objectInf);
    }
    if (lang === 'es') {
      const p = x.prev, E = ES();
      if (p && ES_DET.has(p)) { add('article', 'N', W.det); add('article', 'A', W.det / 4); add('article', 'V', -W.det); add('article', 'I', -W.det); }
      else if (p && E && E.BEFORE_VERB.has(p)) { add('subject', 'V', W.subject); add('subject', 'N', -W.subject / 2); }
      if (p && ES_INF_BEFORE.has(p) && /(ar|er|ir|ír)(se)?$/.test(lc(x.tok))) add('infinitive', 'V', W.infinitive);
      else if (p && (ES_PREP.has(p) || ES_INF_BEFORE.has(p))) add('preposition', 'V', -W.prep);
    }
    return { pts, why };
  }
  // Signals for one part of speech: [the rule's name, points] or null.
  const THE = new Set(words('der die das den dem des'));
  function byPos(x, pos) {
    if (THE.has(lc(x.tok)) && (pos === 'article' || pos === 'pronoun')) {
      // "das Auto", "das neue Auto", "das sehr alte Auto"; not "Das ist Peter", "das hat Anna gesagt".
      const n = x.ahead.findIndex(w => /^\p{Lu}/u.test(w)), between = x.ahead.slice(0, n < 0 ? 0 : n);
      const article = n >= 0 && n <= 3 && between.every((w, i) => /(e|en|er|es|em)$/.test(w) ? !DE.det.has(lc(w)) && !DE.subject.has(lc(w)) && !DE.aux.has(lc(w)) : i < n - 1 && !DE.aux.has(lc(w)) && !DE.sein.has(lc(w)) && !DE.subject.has(lc(w)) && !DE.prep.has(lc(w)));
      return article === (pos === 'article') ? [article ? 'before a noun' : 'no noun after it', W.theOrThat] : null;
    }
    if (pos === 'preposition' && x.next === null && !x.alone) return ['nothing after it', -W.prepEnd];
    return null;
  }
  // Spanish nouns after an article: the reading of the article's gender ("el capital" = money, "la capital" = city).
  function esGender(x, u) {
    const E = ES();
    if (!E || !x.prev || u.pos !== 'noun' || !u.gender) return 0;
    const want = E.ARTICLES.m.has(x.prev) ? (E.elWithF(x.tok) ? 'f' : 'm') : E.ARTICLES.f.has(x.prev) ? 'f' : null;
    if (!want) return 0;
    return String(u.gender).split('|').includes(want) ? 0.5 : -0.5;
  }

  function choose(uses, ctx = {}) {
    const keep = ctx.keep || uses.length;
    if (!uses || uses.length < 2) return { uses: (uses || []).slice(0, keep), why: (uses || []).map(() => []) };
    const lang = ctx.lang, x = ctx.line ? around(ctx.line, ctx.word || uses[0].word, ctx.at) : null;
    // "Sprich!" is a command. In "viel Geld, sprich: tausend Euro" it introduces a clarification.
    const sprich = lang === 'de' && lc(ctx.word || uses[0].word) === 'sprich';
    const command = sprich && (!x || !x.clarification && (x.start || /^(bitte|und|oder|dann|jetzt)$/.test(x.prev) ||
      /^(bitte|mal|mit|über|lauter|langsamer|deutlich|nicht|doch)$/i.test(x.next)));
    if (sprich) uses = uses.map(u => {
      if (u.pos === 'particle') return { ...u, gloss: 'in other words; that is' };
      if (u.pos === 'verb' && u.base === 'sprechen') return { ...u, tag: 'imperative', gloss: 'speak! / talk! (imperative of sprechen)' };
      return u;
    });
    const gr = x ? grammar(lang, x) : { pts: {}, why: [] };
    const expr = lc(ctx.expr);
    const scored = uses.map((u, i) => {
      const why = [];
      let pts = -W.order * i;
      if (sprich && (command ? u.base === 'sprechen' : u.pos === 'particle')) { pts += 10; why.push('sprich'); }
      const k = gr.pts[kind(u)];
      if (k) { pts += k; why.push(...gr.why); }
      if (lang === 'es' && x) { const gp = esGender(x, u); if (gp) { pts += gp; why.push('gender'); } }
      const own = lang === 'de' && x ? byPos(x, u.pos) : null;
      if (own) { pts += own[1]; why.push(own[0]); }
      // A command form ("mal!" = paint!) comes first in its clause; elsewhere it is another reading ("musst du mal …").
      if (x && !x.first && /imperative/.test(u.tag || '')) { pts -= W.imperative; why.push('not a command'); }
      if (expr && (lc(u.base) === expr || lc(u.word) === expr)) { pts += W.expr; why.push('expression'); }
      return { u, i, pts, why };
    });
    // Keep the linked verb first from either half, then rank the ordinary meanings.
    const linked = u => u.self ? 2 : u.pair ? 1 : 0;        // "ziehe mich um": sich umziehen before umziehen
    scored.sort((a, b) => linked(b.u) - linked(a.u) || b.pts - a.pts || a.i - b.i);
    return { uses: scored.slice(0, keep).map(s => s.u), why: scored.slice(0, keep).map(s => s.why) };
  }

  g.LombReading = { choose, around, W };
})(typeof globalThis !== 'undefined' ? globalThis : self);
