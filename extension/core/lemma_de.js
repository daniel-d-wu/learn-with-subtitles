// German word-shape rules for finding a word's dictionary entry when the word as written has none.
// Pure text helpers (no dictionary access, no DOM); core/dict.js tries their guesses against the dictionary
// in order and keeps the first that exists. Examples of what each rule catches:
//   spoken:      geht's -> geht, hab -> habe, nich -> nicht
//   separable:   ranzuhalten -> ran + halten (zu-infinitive), rangehalten -> ran + gehalten -> ranhalten,
//                mitkommt -> mit + kommt -> mitkommen; ran- / rein- / raus- also tried as heran- / herein- / heraus-
//   endings:     größeren -> groß (adjective / noun endings, umlaut undone)
//   compounds:   Krämerbrücke -> Krämer + Brücke, Hotelzimmern -> Hotel + Zimmer (joining letters s, es, n, en, e, er)
//   separated:   "Ich halte mich ran." -> halten + ran -> ranhalten (the particle at the end of the clause)
//   similar:     gabungen -> begabungen (what a caption error may stand for; see suggest() in core/dict.js)
(function (g) {
  'use strict';

  // Spoken / short forms that dictionaries list under another spelling.
  const SPOKEN = { __proto__: null,
    nich: 'nicht', net: 'nicht', is: 'ist', ham: 'haben', hamma: 'haben', nen: 'einen', ne: 'eine', nem: 'einem',
    ner: 'einer', grad: 'gerade', vielleich: 'vielleicht', jetz: 'jetzt', isses: 'ist es', gehts: 'geht',
  };

  // Separable verb prefixes, longest first so "heraus" is tried before "her".
  const PREFIXES = [
    'auseinander', 'zusammen', 'entgegen', 'gegenüber', 'beisammen', 'zurück', 'weiter', 'wieder', 'vorbei', 'voraus',
    'voran', 'hinaus', 'hinein', 'hinauf', 'hinunter', 'hinüber', 'hinweg', 'heraus', 'herein', 'herauf', 'herunter',
    'herüber', 'heran', 'herum', 'herbei', 'hervor', 'daran', 'darauf', 'davon', 'dazu', 'dabei', 'daher', 'dahin',
    'empor', 'nieder', 'kaputt', 'kennen', 'fertig', 'runter', 'rüber', 'durch', 'nach', 'fest', 'fort', 'frei', 'hoch',
    'statt', 'teil', 'rauf', 'raus', 'rein', 'ran', 'rum', 'los', 'mit', 'vor', 'weg', 'hin', 'her', 'ab', 'an', 'auf',
    'aus', 'bei', 'ein', 'zu', 'um', 'da', 'dar',
  ];
  // Colloquial short prefixes and their full forms ("ranhalten" is listed, but "rangucken" may only be "herangucken").
  const CLIPPED = { __proto__: null, ran: 'heran', rein: 'herein', raus: 'heraus', rauf: 'herauf', runter: 'herunter', rüber: 'herüber', rum: 'herum' };
  // Particles that can stand alone at the end of a clause ("Er kommt heute mit.").
  const PARTICLES = new Set(PREFIXES.filter(p => !['da', 'dar', 'kennen', 'statt', 'teil', 'fertig', 'kaputt', 'frei', 'fest'].includes(p)));

  PARTICLES.add('hinzu').add('zurecht');
  // Words that are mostly something else ("Das ist klar.", "Er sitzt unter dem Baum."): a particle only with these verbs.
  // Left out on purpose, as both readings are common: "Ich komme gleich", "Das Bild liegt schief". Some more only with the words that goesWith asks for.
  const ONLY_WITH = { __proto__: null,
    statt: 'finden', teil: 'nehmen haben', kennen: 'lernen', dar: 'stellen bieten legen reichen bringen', kaputt: 'gehen machen',
    unter: 'gehen bringen kommen tauchen kriegen ordnen mischen jubeln schlüpfen stellen',
    fest: 'halten stellen legen stehen nehmen machen setzen sitzen stecken binden kleben hängen nageln schrauben klammern frieren schreiben',
    frei: 'haben geben lassen nehmen halten machen kommen stellen sprechen', fertig: 'machen bringen stellen kriegen', klar: 'machen stellen kommen',
    fern: 'sehen halten bleiben', schief: 'gehen laufen', still: 'halten stehen sitzen legen', gleich: 'setzen stellen',
    schwer: 'fallen', leicht: 'fallen', bereit: 'stellen', bekannt: 'geben', übrig: 'bleiben', heim: 'gehen', da: 'stehen',
  };
  for (const p in ONLY_WITH) ONLY_WITH[p] = new Set(ONLY_WITH[p].split(' '));
  // Can this word end a clause as the second piece of a verb, and of this verb? words: of the clause.
  const endsClause = word => PARTICLES.has(word) || word in ONLY_WITH;
  const some = (words, list) => words.some(w => list.split(' ').includes(w));
  // "Ich habe morgen frei", "Er hat zwei Tage frei": time off. Only words like these between the pieces, so not "hat zwei Zimmer frei".
  const TIME_OFF = /^(ich|du|er|sie|es|wir|ihr|man|alle|beide|heute|morgen|gestern|übermorgen|früh|jetzt|dann|da|immer|nie|oft|manchmal|selten|endlich|auch|nur|schon|wieder|mal|ja|doch|halt|eigentlich|leider|nicht|sogar|erst|am|an|im|in|bis|ab|seit|um|zu|über|der|den|dem|ein|eine|einen|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|\d+|paar|diese[nrsm]?|nächste[nrsm]?|letzte[nrsm]?|jede[nrsm]?|ganze[nr]?|halbe[nr]?|tage?n?|\p{L}*tags?|mittwochs?|sonnabends?|wochen?|wochenenden?|monate?n?|jahre?n?|\p{L}*stunden?|abends?|uhr|weihnachten|ostern|silvester|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|sommer|winter|herbst|frühling)$/u;
  // "er geht ins heim", "in ein neues heim", "er nimmt den größten teil": right after an article it is the noun. Automatic subtitles write it small.
  // Not "am ende heim", "zum essen heim", "mit ihr heim".
  const ADJ = '( (neu|alt|groß|klein|ander|eigen|ganz|erst|zweit|dritt|letzt|nächst|best|größt|kleinst|meist)en)*';
  const AS_NOUN = new RegExp('(^| )((ins|das|dieses|jedes)( \\S+e)*|((k|m|d|s)?ein|unser|euer|in ihr)( \\S+es)*|(im|zum|vom|am|beim|de[mn]|diese[mn]|((k|m|d|s)?ein|unser|eur|ihr)e[mn])' + ADJ + ')$');
  // "Das Gericht spricht sie frei": is sie the one who is acquitted, or the one who speaks ("Heute spricht sie frei")? It is the object when
  // something else is clearly the subject. A name or one word alone ("Anna spricht sie frei") looks like an adverb, so that stays open.
  const NOM = '(ich|du|er|man|wir|wer|jemand|niemand|keiner)', NOUN = '(der|die|das|(k|m|d|s)?eine?|unsere?|eure?|ihre?|diese[rs]?|jede[rs]?|alle)( \\p{L}+){1,3}';
  const SUBJECT = new RegExp('^(' + NOM + '|' + NOUN + ')$', 'u'), SUBJECT_BEFORE = new RegExp('(^| )' + NOM + '$|(?<!(^| )(für|ohne|gegen|um|durch|über|auf|an))(^| )sie$|^((und|oder|aber|denn|ich (glaube|denke|hoffe|meine|weiß)) )?' + NOUN + '$', 'u');
  // Not subjects: a time ("die ganze Zeit"), and what can be spoken freely ("das Gedicht spricht sie frei").
  const NO_SUBJECT = /(zeit|weile|minuten?|nacht|nächte|morgen|abende?|male?|rede|texte?|gedichte?|vortrag|vorträge|rolle|predigt|monolog|dialog|einleitung|begrüßung|sätze?|worte?|wörter|lang|bisschen|hier|dort|nach|danach|später|vorher|gegenüber|entlang|zufolge|zuliebe|oben|unten|hinten|vorne?)$/u;
  function sieIsObject(words) {
    const v = words.findIndex(w => /^(spreche?n?|sprichs?t|sprecht|sprach(e?n|s?t)?|spräche?n?)$/.test(w)), sie = words.indexOf('sie', v + 1);
    if (v < 0 || sie < 0 || some(words, 'sehr so zu ganz völlig')) return false;
    if (/^(spreche|sprichst|sprecht|sprachst|spracht)$/.test(words[v])) return true;                    // ich, du, ihr
    const fits = (part, form) => { const last = part[part.length - 1] || ''; return form.test(part.join(' ')) && !NO_SUBJECT.test(last) && !TIME_OFF.test(last.replace(/^(ich|du|er|sie|man|wir)$/, '-')); };
    if (fits(words.slice(0, v), SUBJECT_BEFORE)) return true;
    if (sie > v + 1) return fits(words.slice(v + 1, sie), SUBJECT);                                      // "Heute spricht das Gericht sie frei"
    return words[sie + 1] === 'der' && fits(words.slice(sie + 1), SUBJECT);                              // "Heute spricht sie der Richter frei"
  }
  function goesWith(particle, base, words) {
    if (PARTICLES.has(particle)) return true;
    if (!ONLY_WITH[particle]?.has(base)) return false;
    if ((particle === 'heim' || particle === 'teil') && AS_NOUN.test(words.join(' ').toLowerCase())) return false;
    // "Das Gericht spricht ihn frei", not "Er spricht sehr frei". "Man schreibt das fest", not "Er schreibt sehr fest".
    if (base === 'sprechen' && !some(words, 'mich dich ihn uns euch') && !words.some(w => /^angeklagte/.test(w)) && !sieIsObject(words)) return false;
    if (base === 'schreiben' && /^(so|sehr|zu)$/.test(words[words.length - 1])) return false;
    // "Er stand allein da", "Wie stehe ich jetzt da?", not "Das Auto steht noch da", which is there.
    if (particle === 'da') return !some(words, 'noch schon immer') && some(words, 'wie allein alleine gut besser schlecht dumm blöd doof mit ohne nackt hilflos sprachlos einfach nur bloß starr regungslos plötzlich');
    // "Das fällt mir schwer", "Es fällt leicht": hard, easy for someone. Not "Der Schnee fällt leicht", which comes down.
    if (base === 'fallen') { const v = words.findIndex(w => /^(fall|fäll|fiel)/.test(w)); return some(words, 'mir dir ihm ihnen uns euch es') || words[v + 1] === 'ihr' || words[v - 1] === 'das' || words[v + 1] === 'das' && v + 2 >= words.length; }
    if (particle === 'gleich') return words.includes('mit') && !some(words, 'mich dich sich uns euch');      // equal, not soon
    if (particle === 'frei' && base === 'haben') return words.slice(words.findIndex(w => /^(hab|has?t|hatt|hätt)/.test(w)) + 1).every(w => TIME_OFF.test(w));
    return true;
  }

  // Words starting with a prefix: [{ prefix, rest }], longest prefix first; the rest must be a plausible word.
  function splitPrefix(word) {
    const w = word.toLowerCase();
    return PREFIXES.filter(p => w.startsWith(p) && w.length - p.length >= 3).map(p => ({ prefix: p, rest: w.slice(p.length) }));
  }

  // Guesses for spoken spellings, in order. -> [{ word, via }]
  function spoken(word) {
    const w = word.toLowerCase(), out = [];
    const m = w.match(/^(.+?)['’](s|n|ne|nen|m)$/);           // geht's, wie's, hab'n
    if (m) out.push({ word: m[1], via: 'contraction' });
    if (SPOKEN[w]) out.push({ word: SPOKEN[w], via: 'spoken form' });
    if (/[^aeiouäöü]$/.test(w) && w.length >= 3) out.push({ word: w + 'e', via: 'spoken form' });   // hab -> habe, glaub -> glaube
    return out;
  }

  // Adjective / noun / verb endings, longest first, with and without umlaut. -> [stem, ...]
  const ENDINGS = ['esten', 'ester', 'estem', 'estes', 'este', 'sten', 'ster', 'stem', 'stes', 'ste', 'eren', 'erem',
    'eres', 'ere', 'ern', 'er', 'en', 'em', 'es', 'est', 'et', 'st', 'e', 'n', 's', 't'];
  const deUmlaut = s => s.replace(/äu/g, 'au').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
  function stems(word) {
    const w = word.toLowerCase(), out = [];
    for (const e of ENDINGS) {
      if (!w.endsWith(e) || w.length - e.length < 3) continue;
      const s = w.slice(0, -e.length);
      out.push(s);
      const d = deUmlaut(s);
      if (d !== s) out.push(d);
    }
    return [...new Set(out)];
  }

  // Joining letters between the parts of a compound ("Arbeit-s-zimmer", "Kinder-garten").
  const LINKERS = ['', 's', 'es', 'n', 'en', 'e', 'er', 'ns'];
  // Ways to split a compound: tails from longest to shortest (min 3 letters: "Bahnhofs-klo"), heads min 3 letters,
  // each head also without a joining letter. -> [{ head, tail }]
  function compoundSplits(word) {
    const w = word.toLowerCase(), out = [];
    for (let i = 3; i <= w.length - 3; i++) {
      const head = w.slice(0, i), tail = w.slice(i);
      for (const l of LINKERS) {
        if (l && !head.endsWith(l)) continue;
        const h = l ? head.slice(0, -l.length) : head;
        if (h.length >= 3) out.push({ head: h, tail });
      }
    }
    return out;
  }

  // Use the same token indexes as the two renderers, including abbreviations.
  // A particle can also end the first half of a coordinated sentence.
  function verbClause(line, word, at) {
    const tokens = [...line.matchAll(g.LombHeard?.WORD_RE || /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)];
    const words = tokens.map(m => m[0].toLowerCase());
    const w = word.toLowerCase();
    if (!Number.isInteger(at)) {
      at = words.indexOf(w);
      if (at !== words.lastIndexOf(w)) return null;
    }
    if (at < 0 || words[at] !== w) return null;
    function boundary(i) {
      const left = tokens[i], right = tokens[i + 1];
      return /[.,;:!?…–—"„“”()]/u.test(line.slice(left.index + left[0].length, right.index)) ||
        (PARTICLES.has(words[i]) || left[0] === words[i] && words[i] in ONLY_WITH && (/^(statt|teil|dar|unter)$/.test(words[i]) || words[i] === 'da' && !/^(dort|hier|drüben)$/.test(words[i + 2]) || /^(ich|du|er|sie|es|wir|ihr|das|der|die|dann)$/.test(words[i + 2]))) &&     // not "stellt es klar und deutlich dar"
        /^(und|oder|aber|denn|sondern|weil|dass)$/.test(words[i + 1]);
    }
    let first = at, last = at;
    while (first > 0 && !boundary(first - 1)) first--;
    while (last + 1 < words.length && !boundary(last)) last++;
    if (last === first || !endsClause(words[last])) return null;
    return { at, first, last, words, tokens };
  }

  // "Sie ruft ihren Bruder, der am See wohnt, heute an.": the line without a relative clause in the middle, once for each one.
  // from, to: its first and last word; end: its last word, which has to be a verb (core/dict.js looks).
  const RELATIVE = /^(der|die|das|den|dem|deren|dessen|denen|welche[rsnm]?|wo)$/, BEFORE_RELATIVE = /^(an|auf|aus|bei|für|hinter|in|mit|nach|neben|über|um|unter|von|vor|zu|zwischen|durch|gegen|ohne)$/;
  function withoutRelative(line) {
    const t = [...line.matchAll(g.LombHeard?.WORD_RE || /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)], out = [];
    const gap = i => t[i + 1] ? line.slice(t[i].index + t[i][0].length, t[i + 1].index) : '.';
    for (let a = 1; a < t.length - 2; a++) {
      if (!/^,\s*$/.test(gap(a - 1)) || !(RELATIVE.test(t[a][0]) || BEFORE_RELATIVE.test(t[a][0]) && RELATIVE.test(t[a + 1][0]))) continue;
      let b = a;
      while (b < t.length - 1 && !/[.,;:!?…–—"„“”()]/u.test(gap(b))) b++;
      if (b - a < 2 || b >= t.length - 1 || !/^,\s*$/.test(gap(b)) || t[b][0] !== t[b][0].toLowerCase()) continue;
      // A clause of its own, or a second verb later on.
      if (/^(der|die|das|sie|dann|als)$/.test(t[b + 1][0]) || t.slice(b + 1).some((x, i, all) => /^(und|oder|aber|denn|sondern|weil|dass|wenn|ob|damit|ich|du|er|es|wir|ihr|man)$/.test(x[0]) && i < all.length - 1)) continue;
      out.push({ line: line.slice(0, t[a - 1].index + t[a - 1][0].length) + ' ' + line.slice(t[b + 1].index), from: a, to: b, end: t[b][0] });
    }
    return out;
  }

  // Spellings a caption error may stand for: a missing prefix, one letter off, umlaut or ß written differently.
  const LOST_PREFIXES = ['be', 'ge', 'ver', 'er', 'zer', 'ent', 'emp', 'miss'];
  const LETTERS = 'abcdefghijklmnopqrstuvwxyzäöüß';
  const SWAPS = [['ä', 'a'], ['ö', 'o'], ['ü', 'u'], ['ß', 'ss']];
  function similar(word) {
    const w = word.toLowerCase(), out = new Set(LOST_PREFIXES.map(p => p + w));
    for (let i = 0; i <= w.length; i++) {
      const a = w.slice(0, i), b = w.slice(i);
      for (const c of LETTERS) { out.add(a + c + b); if (b) out.add(a + c + b.slice(1)); }
      if (b) out.add(a + b.slice(1));
      if (b.length > 1) out.add(a + b[1] + b[0] + b.slice(2));
      for (const [x, y] of SWAPS) for (const [from, to] of [[x, y], [y, x]]) if (b.startsWith(from)) out.add(a + to + b.slice(from.length));
    }
    out.delete(w);
    return [...out];
  }

  g.LombLemmaDe = { similar, SPOKEN, PREFIXES, CLIPPED, PARTICLES, endsClause, goesWith, splitPrefix, spoken, stems, deUmlaut, compoundSplits, verbClause, withoutRelative };
})(typeof globalThis !== 'undefined' ? globalThis : self);
