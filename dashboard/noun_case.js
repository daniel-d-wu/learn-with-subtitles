// Which case is a German noun in (since v0.91.0)? Only what the sentence makes certain: a wrong box is worse than an empty one. Only logic, no page.
//   read(o) -> { number: 'singular' | 'plural' | '', case: 'nom' | 'acc' | 'dat' | 'gen' | '', cue }       '' = not certain; cue = the article or word it was read from
//     o: { line, words: its words in lower case, i: the noun's place, gender: m f n, forms: { base, plural, weak, adj, gens }, nouns: the list of genders, verbs: the word table }
// Three steps: the cases the article and the noun's own ending allow; what a preposition leaves of them; and for "die Küche", "das Haus", "Kinder"
// (nominative or accusative) who does it in the same clause. Anything that could be read in two ways stays open.
((g) => {
  'use strict';
  const set = s => new Set(s.split(' '));
  const DAT = set('mit von aus bei zu nach seit außer gegenüber ab samt'), ACC = set('für ohne durch gegen um pro'), GEN = set('wegen trotz statt anstatt innerhalb außerhalb aufgrund anhand mithilfe angesichts bezüglich dank während');
  const BOTH = set('in an auf über unter vor hinter neben zwischen'), PREP = new Set([...DAT, ...ACC, ...GEN, ...BOTH, 'bis', 'als', 'wie', 'entlang']);
  const JOINED = { im: 'in em', am: 'an em', zum: 'zu em', vom: 'von em', beim: 'bei em', zur: 'zu er', ins: 'in as', ans: 'an as', aufs: 'auf as', fürs: 'für as', durchs: 'durch as', ums: 'um as', übers: 'über as', vors: 'vor as', unters: 'unter as', hinters: 'hinter as' };
  const THE = { der: 'er', die: 'e', das: 'as', den: 'en', dem: 'em', des: 'es' }, SPOKEN = { n: 'ein', ne: 'eine', nen: 'einen', nem: 'einem', ner: 'einer' };
  // What each ending can be: number, gender, case. ein-words have no ending in two places.
  const all = s => s.split(' ').map(x => x.split('.'));
  const ENDS = {
    er: all('s.m.nom s.f.dat s.f.gen p.-.gen'), e: all('s.f.nom s.f.acc p.-.nom p.-.acc'), en: all('s.m.acc p.-.dat'), em: all('s.m.dat s.n.dat'), as: all('s.n.nom s.n.acc'),
    es: all('s.m.gen s.n.gen'), '': all('s.m.nom s.n.nom s.n.acc'), any: all('p.-.nom p.-.acc p.-.dat p.-.gen'),
  };
  const NUMBER = /^(?:zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|\p{L}+zehn|\p{L}*zwanzig|\p{L}*(?:ß|z)ig|\p{L}*hundert|\p{L}*tausend|[2-9]|[1-9]\d+|paar)$/u;
  const MANY = /^(viele|wenige|einige|mehrere|beide|manche|alle|andere|verschiedene|sämtliche|solche|etliche)(n|r)?$/;
  // -> { ends, one, many } of an article or a word like it
  function article(w) {
    if (Object.hasOwn(THE, w)) return { end: THE[w], the: true };
    const x = Object.hasOwn(SPOKEN, w) ? SPOKEN[w] : w, own = x.match(/^(ein|kein|mein|dein|sein|ihr|unser|unsr|euer|eur)(e|er|en|em|es)?$/);
    if (own) { const end = own[2] || ''; return end === 'er' ? { end: 'er', own: true, one: own[1] === 'ein', never: 'm' } : { end, own: true, one: own[1] === 'ein' }; }
    const this_ = x.match(/^(dies|jed|jen|welch)(e|er|en|em|es)$/);
    if (this_) return { end: this_[2] === 'es' ? 'as' : this_[2], one: this_[1] === 'jed', also: this_[2] === 'es' ? 'es' : '' };
    const many = x.match(MANY);
    if (many) return { end: many[2] === 'n' ? 'en' : many[2] === 'r' ? 'er' : 'e', many: true };
    return NUMBER.test(x) ? { end: 'any', many: true } : null;
  }

  const AUX = { haben: 'habe hab hast hat haben habt hatte hattest hatten hattet hätte hättest hätten hättet', sein: 'bin bist ist sind seid war warst waren wart wäre wär wärst wären wärt', werden: 'werde wirst wird werden werdet wurde wurdest wurden wurdet würde würdest würden würdet' };
  const auxOf = new Map(Object.entries(AUX).flatMap(([v, s]) => s.split(' ').map(w => [w, v])));
  const MODAL = /^(?:kann|kannst|können|könnt|konnte|konntest|konnten|könnte|könntest|könnten|will|willst|wollen|wollt|wollte|wolltest|wollten|muss|musst|müssen|müsst|musste|musstest|mussten|müsste|müsstest|müssten|soll|sollst|sollen|sollt|sollte|solltest|sollten|darf|darfst|dürfen|dürft|durfte|durften|dürfte|mag|magst|mögen|mögt|mochte|möchte|möchtest|möchten|möchtet)$/;
  // Verbs that take the dative, or often do. With these neither "nominative" nor "accusative" is certain from the subject alone.
  const DATIVE = set('helfen danken folgen gehören gefallen passen schmecken glauben vertrauen trauen antworten begegnen fehlen gratulieren schaden dienen drohen gelingen misslingen passieren geschehen genügen nützen nutzen verzeihen vergeben widersprechen zuhören zusehen zuschauen zustimmen auffallen einfallen leidtun wehtun ähneln gehorchen entsprechen missfallen ausweichen weichen zuwinken winken zulächeln beitreten beistehen entkommen entgehen entstammen erliegen unterliegen kündigen nachgehen nachlaufen angehören beibringen raten abraten zuraten befehlen verbieten erlauben');
  const GIVE = set('geben zeigen schenken erklären erzählen sagen bringen schicken leihen empfehlen versprechen anbieten bieten schreiben reichen überreichen senden verkaufen kaufen mitteilen beweisen wünschen nehmen abnehmen stehlen klauen vorstellen vorlesen gönnen verdanken widmen machen');
  const COPULA = set('sein werden bleiben heißen'), CALL = set('nennen gelten scheinen wirken dauern kosten wiegen messen betragen');
  // They have no object: what stands beside them is who does it.
  const ALONE = set('schlafen kommen gehen weinen lachen warten arbeiten laufen leben wohnen sterben stehen liegen sitzen fehlen passieren funktionieren bellen schreien tanzen schwimmen fliegen fallen wachsen blühen existieren verschwinden steigen sinken leuchten brennen gehören gefallen schmecken passen reichen klappen beginnen enden aufhören anfangen stattfinden klingeln quietschen zittern frieren einschlafen aufwachen aufstehen ankommen abfahren explodieren platzen klingen riechen stinken scheinen regnen fahren reisen rennen springen kleben hängen bleiben erscheinen entstehen ausfallen umfallen');
  const NOW = set('bin bist seid war wart'), TIME = /^(?:.*(?:tag|nacht|woche|monat|jahr|stunde|minute|sekunde|abend|morgen|mittag|wochenende)|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|frühling|sommer|herbst|winter|mal|zeit|weile|moment|augenblick|jahrhundert|jahrzehnt|euro|dollar|cent|prozent|grad|meter|kilometer|zentimeter|millimeter|kilo|kilogramm|gramm|liter|stück|schritt|runde|stufe|treppe|straße|weg|strecke|seite|hälfte|menge|art|weise)$/;
  // Who can only be the subject, and who else could be it.
  const WHO = set('ich du er wir man wer'), MAYBE = set('sie es ihr das dies dieser diese dieses jener was welche welcher welches jemand niemand jeder jede jedes keiner keine einer eine eins alles nichts etwas alle viele beide einige manche andere die der mehrere wenige');
  const OPENS = /^(?:aber|denn|sondern|dass|weil|wenn|obwohl|ob|bevor|nachdem|damit|während|sobald|falls|und|oder|sowie|als|wie|da|bis|solange|indem|sodass)$/, SUB = /^(?:dass|weil|wenn|obwohl|ob|bevor|nachdem|damit|sobald|falls|solange|indem|sodass|als|da|bis|während|wie)$/;
  const ADVERB = /^(?:sehr|ganz|wirklich|richtig|echt|total|besonders|so|ziemlich|recht|wahnsinnig|unglaublich|extrem|absolut|zu|furchtbar|schön|relativ|wunderbar|fast|etwa|ungefähr|rund)$/;
  const NOT_ADJ = set('haben werden waren sind heute morgen gestern immer wieder gerne ihnen unter über aber oder ohne wegen neben zwischen hinter habe hatte hatten hätte wurde wurden würde würden bitte danke alle viele ihre meine deine seine unsere eure keine eine diese jede welche leider später früher lieber weiter bisher vorher nachher mehrere');

  // Small words that are also forms of rare verbs (heuen, fasten, mehren): never the verb of the clause.
  const SMALL = set('heute morgen gestern gerade eben immer wieder weiter weit lange laut leise fast mehr sicher lieber bitte danke gerne hier da dort oben unten alle alles ganz recht recken genau gleich bald schon noch nur auch nicht nie sehr so doch ja nein mal eine einen meine deine seine ihre unsere eure keine warm kalt sauber kaputt krank neu alt gut schön klar offen ruhig schnell langsam voll leer trocken nass leicht schwer wahr zusammen dann jetzt nun selbst sogar also etwa statt rund lang quer los rein raus runter rauf hoch hin her an auf aus ab zu mit vor nach um');
  // Who is none of these, and not a noun we know, can be a name: "Peter mag die Lehrerin".
  const STARTS = set('heute morgen gestern dann jetzt hier da dort danach deshalb deswegen darum trotzdem außerdem manchmal oft bald plötzlich eigentlich gerade schließlich zuerst endlich immer wo wann warum wieso weshalb wohin woher so doch ja nein also nun leider vielleicht natürlich bestimmt sicher wahrscheinlich hoffentlich zum später früher vorher nachher draußen drinnen oben unten hinten vorne links rechts überall nirgendwo mir dir ihm ihnen uns euch mich dich ihn nachts morgens abends mittags montags sonntags damals inzwischen mittlerweile normalerweise meistens selten nie niemals auch nur noch schon sonst dafür dagegen damit daneben darin darauf darunter dahinter davor dazu dabei davon dadurch daraus daran hierbei nebenan zuhause wirklich tatsächlich übrigens wieder irgendwann irgendwo einmal erst zuletzt kaum');
  // Every form of every verb in the table -> its verbs. Made once.
  const tables = new WeakMap();
  function tableOf(verbs) {
    if (!verbs) return new Map();
    if (tables.has(verbs)) return tables.get(verbs);
    const out = new Map(), add = (w, v, kind) => { if (w) (out.get(w) || out.set(w, []).get(w)).push([v, kind]); };
    for (const v in verbs) { add(v, v, 'inf'); verbs[v].forEach((forms, k) => { for (const w of forms.split(' ')) add(w, v, k === 2 ? 'part' : 'fin'); }); }
    tables.set(verbs, out);
    return out;
  }

  // The clause of word i: between signs and words that open the next one.
  function clauseOf(line, words, i) {
    const at = [...line.matchAll(g.LombHeard.WORD_RE)], gap = k => line.slice(at[k].index + at[k][0].length, at[k + 1]?.index ?? line.length);
    const sign = k => /[,;:.!?…\n–—()"„“”«»¿¡]/.test(gap(k));
    // "Wo hast du denn den Kuchen gekauft?": inside a question "denn" opens nothing.
    const opens = k => OPENS.test(words[k]) && !(words[k] === 'denn' && k > 0 && !sign(k - 1) && /^[^.!…]*?\?/.test(line.slice(at[i].index)));
    let from = i, to = i;
    // "als die Mutter": the word before the noun's own article opens the clause.
    while (from > 0 && !sign(from - 1) && !(from < i && opens(from))) from--;
    while (to < words.length - 1 && !sign(to) && !opens(to + 1)) to++;
    return { from, to, raw: at.map(m => m[0]), comma: from > 0 && /,/.test(gap(from - 1)), gap, open: opens(from) ? words[from] : '' };
  }

  function read({ line, words, i, gender, forms, nouns, verbs }) {
    const none = { number: '', case: '', cue: '' }, c = clauseOf(line, words, i);
    if (c.raw.length !== words.length || !words[i]) return none;
    const table = tableOf(verbs), caps = c.raw.some((w, k) => k > 0 && /^\p{Lu}/u.test(w) && w !== 'Sie') && line !== line.toUpperCase();
    const nounAt = k => k >= 0 && k < words.length && (caps && k > 0 && !/[.!?…:]/.test(c.gap(k - 1)) ? /^\p{Lu}\p{L}/u.test(c.raw[k]) && !/^(?:Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen)$/.test(c.raw[k]) : Object.hasOwn(nouns, words[k]) && !/\?$/.test(nouns[words[k]]) && !article(words[k]) && !PREP.has(words[k]));

    // ---- 1. the article, the adjectives between, and the noun's own form ----
    let j = i - 1, art = null, adjectives = [], verbal = -1, at = i;                      // at: where the whole group starts
    for (; j >= c.from && i - j < 6; j--) {
      const w = words[j];
      if (Object.hasOwn(JOINED, w)) break;
      // "zwei große Hunde", "die zwei Hunde", "meine beiden Hunde": the outer one says more.
      const a = article(w);
      if (a) {
        if (/^ihr$/.test(w) && j > c.from && /^(?:hab|habt|seid|wollt|könnt|müsst|sollt|dürft|mögt)$|[^aeiou]t$/.test(words[j - 1]) && !nounAt(j - 1)) return none;       // "habt ihr Hunger": you
        if (!art || art.end === 'any' || art.many) { art = a; art.word = w; at = j; if (a.end === 'any' || a.many) continue; }
        break;
      }
      if (art || ADVERB.test(w) && !PREP.has(w)) { if (art) break; at = j; continue; }
      if (nounAt(j) || PREP.has(w) || NOT_ADJ.has(w) || w.length < 4 || !/(?:e|en|em|er|es)$/.test(w)) break;
      // "lange", "liebe" are verbs too: adjectives only behind an article.
      if (verbal < 0 && table.get(w)?.some(([, kind]) => kind !== 'part') && !/(?:ig|lich|isch|bar|sam|los|voll|haft)/.test(w)) verbal = adjectives.length;
      adjectives.push(w); at = j;
    }
    if (!art && !(j >= c.from && Object.hasOwn(JOINED, words[j])) && verbal >= 0) { adjectives = adjectives.slice(0, verbal); at = i - adjectives.length; }
    const before = at - 1 >= c.from ? words[at - 1] : '', joined = Object.hasOwn(JOINED, before) ? JOINED[before].split(' ') : null;
    if (joined) { if (art) return none; art = { end: joined[1], word: before }; at--; }
    const w = words[i], { base, plural, weak, adj, gens } = forms, cand = new Set();
    const fits = (n, cs) => {
      if (n === 's') {
        if (adj) return gender === 'f' && (cs === 'dat' || cs === 'gen' ? w === base + 'n' : w === base);
        if (cs === 'gen' && gender !== 'f') return weak && (w === weak || w === weak + 's') || gens.has(w) || w === base + 's' || w === base + 'es' || /[sxzß]$/.test(base) && w === base;
        if (weak) return cs === 'nom' ? w === base : w === weak;
        return w === base;
      }
      if (!plural) return adj && w === base + 'n';
      if (cs === 'dat') return w === (/[ns]$/.test(plural) ? plural : plural + 'n') || !/[ns]$/.test(plural) && /[aiou]$/.test(plural) && w === plural;
      return w === plural;
    };
    const ends = art ? [...ENDS[art.end], ...(art.also ? ENDS[art.also] : [])] : [...ENDS.any, ...['nom', 'acc', 'dat'].map(x => ['s', gender, x])];
    for (const [n, gen, cs] of ends) {
      if (n === 's' && (gen !== gender || art?.many || art?.never === gen) || n === 'p' && (art?.one && art.end !== 'any') || !fits(n, cs)) continue;
      if (!art && cs === 'gen') continue;                                    // "die Farbe frischer Äpfel": rare, stays open
      cand.add(n + '.' + cs);
    }
    // The ending of an adjective has to fit, else the article belongs to something else ("dem Bruder Geld").
    if (art && !art.many && adjectives.length) {
      const want = art.own && !art.end ? gender === 'm' ? 'er' : 'es' : art.end === 'en' || art.end === 'em' || art.end === 'es' || art.end === 'er' && gender !== 'm' ? 'en' : null;
      if (want && !adjectives.every(x => x.endsWith(want)) || art.end === 'e' && adjectives.every(x => x.endsWith('en'))) { if (want) return none; for (const x of [...cand]) if (x[0] === 's') cand.delete(x); }
      else if (art.end === 'e' && adjectives.every(x => !x.endsWith('en'))) for (const x of [...cand]) if (x[0] === 'p' && !art.many) cand.delete(x);
    } else if (!art && adjectives.length) {
      const end = adjectives[0].match(/(en|em|er|es|e)$/)[1];
      for (const x of [...cand]) { const [n, cs] = x.split('.'); if (!(end === 'e' ? n === 'p' && cs !== 'dat' || n === 's' && gender === 'f' && cs !== 'dat' : end === 'en' ? n === 'p' && cs === 'dat' || n === 's' && gender === 'm' && cs === 'acc' : end === 'em' ? n === 's' && gender !== 'f' && cs === 'dat' : end === 'er' ? n === 's' && (gender === 'm' && cs === 'nom' || gender === 'f' && cs === 'dat') : n === 's' && gender === 'n' && cs !== 'dat')) cand.delete(x); }
    }
    const cue = art ? joined ? before : c.raw[words.indexOf(art.word, at)]?.toLowerCase() || art.word : c.raw[i];
    const done = list => { const n = new Set(list.map(x => x[0])), one = list.length === 1 ? list[0].split('.')[1] : ''; return { number: n.size === 1 ? n.has('s') ? 'singular' : 'plural' : '', case: one, cue }; };
    const only = f => [...cand].filter(x => f(x.split('.')[1], x[0]));
    const open = () => ({ ...done([...cand]), case: '' });
    if (!cand.size) return none;

    // ---- 2. a preposition right before the group ----
    const p = joined ? joined[0] : at - 1 >= 0 && !/[,;:.!?…]/.test(c.gap(at - 1)) ? words[at - 1] : '', bare = !art && !adjectives.length;
    if (p === 'als' || p === 'wie' || p === 'statt' || p === 'bis') { if (!(SUB.test(c.open) && at - 1 === c.from && p !== 'statt')) return open(); }
    // Without signs "Mach das Licht an die Kinder wollen lesen" is two sentences: "an" belongs to "mach".
    else if (PREP.has(p) && !joined && nounAt(at - 2) && words.slice(i + 1).some((x, k) => !nounAt(i + 1 + k) && !article(x) && (auxOf.has(x) || MODAL.test(x) || table.get(x)?.some(([, kind]) => kind === 'fin'))) && !/[.,!?;:]/.test(line.trim().slice(0, -1)) && words.slice(0, at - 1).some(x => (table.get(x) || table.get(x + 'e') || []).some(([y]) => Object.hasOwn(verbs, p + y)))) return open();
    else if (DAT.has(p) && !(p === 'zu' && adjectives.length && !art)) { const x = only(cs => cs === 'dat'); return x.length ? done(x) : open(); }
    else if (ACC.has(p)) { const x = only(cs => cs === 'acc'); if (x.length) return done(x); return p === 'um' ? done(only(cs => cs === 'dat')) : open(); }
    else if (GEN.has(p)) { const x = only(cs => cs === 'gen'); return x.length && p !== 'während' || art?.end === 'es' ? done(x) : open(); }
    else if (BOTH.has(p)) { const x = only(cs => cs === 'acc' || cs === 'dat'); return x.length === 1 && !bare ? done(x) : open(); }
    // "die Tür aufzuhalten", "die Tür zu öffnen": what is done to it, never who does it.
    if (!PREP.has(p) && /^(?:auf|an|aus|ab|ein|mit|vor|zu|weg|los|zurück|nach|um|durch|her|hin|fest|weiter)\p{L}*zu\p{L}+n$/u.test(words[i + 1] || '') || !PREP.has(p) && words[i + 1] === 'zu' && table.has(words[i + 2])) return cand.size === 1 ? done([...cand]) : open();
    if (GEN.has(words[i + 1]) && /wegen/.test(words[i + 1])) return open();

    // ---- 3. no preposition ----
    const inside = [];
    for (let k = c.from; k <= c.to; k++) if (k < at || k > i) inside.push(k);
    const lemmas = new Map(inside.filter(k => !nounAt(k) || k === 0).map(k => [k, table.get(words[k]) || []]));
    const has = names => [...lemmas.values()].some(l => l.some(([v]) => names.has(v) || [...names].some(n => n.endsWith(v) && n.length > v.length && words[c.to] === n.slice(0, -v.length))));
    const dative = has(DATIVE), give = has(GIVE), prevNoun = at > c.from && nounAt(at - 1);
    const last = words[c.to], tail = c.to > i ? c.to : -1;
    // "die Leute, die Hunde haben": who, not the article.
    const finiteEnd = tail > 0 && (auxOf.has(last) || MODAL.test(last) || (table.get(last) || []).some(([, kind]) => kind !== 'part'));
    if (art?.the && at === c.from && c.comma && finiteEnd && nounAt(c.from - 1)) return open();
    // "mit dem Hund und der Katze": what holds for the first one is not read.
    const joins = /^(?:und|oder|sowie)$/.test(c.open) && at - 1 === c.from;

    if (art?.end === 'es') return done(only(cs => cs === 'gen'));
    // "Es gibt keine Küche", "es gibt zwei Küchen": always the accusative.
    if (inside.some(k => /^(?:gibt|gab|gäbe)$/.test(words[k]) && inside.some(x => Math.abs(x - k) < 3 && /^(?:es|['’]?s)$/.test(words[x])) || /^(?:gibt|gab)['’]s$/.test(words[k])) && only(cs => cs === 'acc').length === 1) return done(only(cs => cs === 'acc'));
    if (art?.end === 'er') {
      const own = only(cs => cs !== 'gen'), gen = only(cs => cs === 'gen');
      if (!own.length) return prevNoun || /^(?:einer|eine|eins|eines|einem|einen|keiner|keine|jeder|jede|jedes|viele|einige|manche|beide)$/.test(before) ? done(gen) : open();
      if (own[0] === 's.nom') return prevNoun && gen.length ? open() : done(own);
      if (prevNoun) return !dative && !give && gen.length && !TIME.test(words[at - 1]) ? done(gen) : open();
      return (dative || give) && !joins ? done(own) : open();
    }
    if (cand.size === 1) {
      const [x] = cand;
      // "Ich habe ein Koffer": said quickly for "einen".
      if (x === 's.nom' && art && !art.end && inside.some(k => WHO.has(words[k])) && !inside.some(k => auxOf.get(words[k]) === 'sein')) return open();
      if (x === 's.nom' && !art) { /* a bare "Student": below */ } else return done([x]);
    }
    if (art?.end === 'en') return dative || give || joins ? open() : done(only((cs, n) => n === 's'));          // den Studenten, den Wagen
    if (only(cs => cs === 'dat').length) { if (dative || give) return open(); for (const x of only(cs => cs === 'dat')) cand.delete(x); if (/n$/.test(w) && !art && plural === w && joins) return open(); }
    for (const x of only(cs => cs === 'gen')) cand.delete(x);
    if (!cand.size || new Set([...cand].map(x => x[0])).size > 1) return open();
    const many = [...cand][0][0] === 'p', nom = only(cs => cs === 'nom'), acc = only(cs => cs === 'acc');
    if (TIME.test(many && plural ? base : w) || TIME.test(base)) return open();

    // The verbs of the clause. Only one may be finite; the others are its participle or infinitive.
    // A word that opens the clause ("sondern") is never its verb.
    const verbAt = [...lemmas].filter(([k, l]) => !(k === c.from && c.open) && (auxOf.has(words[k]) || MODAL.test(words[k]) || l.length && !article(words[k]) && !PREP.has(words[k]) && !ADVERB.test(words[k]) && !WHO.has(words[k]) && !MAYBE.has(words[k]) && !SMALL.has(words[k]))).map(([k]) => k);
    const isAux = k => auxOf.has(words[k]), isHelp = k => isAux(k) || MODAL.test(words[k]);
    const kinds = k => new Set((lemmas.get(k) || []).map(([, kind]) => kind));
    const helps = verbAt.filter(isHelp), others = verbAt.filter(k => !isHelp(k));
    let verb = -1, main = [];
    if (helps.length === 1 && others.every(k => kinds(k).has('part') || kinds(k).has('inf')) && others.length < 2) { verb = helps[0]; main = others; if (isAux(verb) && auxOf.get(words[verb]) === 'haben' && main.length && !kinds(main[0]).has('part')) return open(); }
    else if (!helps.length && others.length === 1 && (kinds(others[0]).has('fin') || /en$|ern$|eln$/.test(words[others[0]]))) { verb = others[0]; main = others; }
    if (verb < 0) return open();
    const v = words[verb], mainOf = new Set(main.flatMap(k => lemmas.get(k).map(([x]) => x))), aux = auxOf.get(v), particle = c.to > i && c.to !== verb ? last : '';
    const lonely = [...mainOf].length > 0 && [...mainOf].every(x => ALONE.has(x) || ALONE.has(particle + x));

    // who: "ich stelle meine Stühle raus". Never a second possible object or subject in between.
    const who = inside.find(k => WHO.has(words[k]) || words[k] === 'ihr' && !nounAt(k + 1) && /t$/.test(v) && Math.abs(k - verb) === 1);
    const apart = /^(?:runter|rauf|hoch|entlang|lang|los|leid|satt|wert|gewohnt|weg|schuldig)$/;
    if ((aux === 'sein' || aux === 'werden' && v !== 'werden') && !main.length || [...mainOf].length && [...mainOf].every(x => x === 'bleiben' || x === 'heißen')) {
      // "Das ist die Küche": both are nominative.
      return inside.some(k => apart.test(words[k])) && (who !== undefined || at !== c.from) ? open() : done(nom);
    }
    if (dative && !lonely || [...mainOf].some(x => CALL.has(x) || COPULA.has(x))) return open();
    if (who !== undefined) {
      // One clause without a comma ("ich glaube die Kinder schlafen") has two finite verbs and is out already. Two nouns are fine: one of them has a preposition or isn't read.
      if (lonely || aux === 'sein' || aux === 'werden' && main.length && kinds(main[0]).has('part') && !kinds(main[0]).has('inf') || joins) return open();
      return main.length || aux === 'haben' || MODAL.test(v) ? done(acc) : open();
    }
    // The noun is the only one that can do it, and the verb fits.
    const plain = v.replace(/['’]s$/, ''), isPl = /(?:en|ern|eln|n)$/.test(plain) && plain !== 'bin', isSg = isHelp(verb) ? !/(?:st|en|bin|habe|hab|seid|habt)$/.test(plain) && !/^(?:sind|werde|könnt|wollt|müsst|dürft|sollt)$/.test(plain) : !/(?:st|en|n)$/.test(plain) && !/^.*[^t]e$/.test(plain);
    if (!(plain === 'sind' ? many : many ? isPl : isSg && plain !== 'sind')) return open();
    if (joins && verb !== i + 1) return open();
    // "wenn man nur Ruhe und Entspannung will": the second of two things, not who wants them.
    const earlier = c.from > 0 ? clauseOf(line, words, c.from - 1) : null;
    if (/^(?:und|oder|sowie|aber|sondern)$/.test(c.open) && at - 1 === c.from && verb === i + 1 && !lonely && (verb === c.to || SUB.test(earlier.open))) return open();
    for (const k of inside) {
      if (k === verb || main.includes(k)) continue;
      const x = words[k];
      // "die Katze" and "viele alte Häuser" are read with their noun; "alle mögen …" stands alone.
      let q = k + 1;
      while (q <= c.to && !nounAt(q) && !isHelp(q) && q !== verb && !article(words[q]) && /(?:e|en|er|es|em)$/.test(words[q])) q++;
      if (MAYBE.has(x) && !(article(x) && nounAt(q))) { if (!many || /^(?:sie|die|diese|alle|viele|beide|einige|manche|andere|welche|mehrere|wenige|ihr)$/.test(x)) return open(); }
      if (k === 0 && !Object.hasOwn(nouns, x)) { if (many || STARTS.has(x) || SMALL.has(x) || PREP.has(x) || Object.hasOwn(JOINED, x) || article(x) || OPENS.test(x) || lemmas.get(k)?.length || k + 1 !== verb && /(?:e|en|er|es|em)$/.test(x)) continue; return open(); }
      if (!nounAt(k)) continue;
      // Another noun: out of question with a preposition, with dem, den or des, or in the other number.
      let a = k - 1, said = '', prep = false;
      while (a >= c.from && a > k - 5 && !nounAt(a) && a !== verb && !(a >= at && a <= i)) { if (PREP.has(words[a]) && !(a === c.from && SUB.test(words[a])) || Object.hasOwn(JOINED, words[a])) { prep = true; break; } if (article(words[a])) said = words[a]; a--; }
      if (prep || /^(?:dem|den|des)$|^.*ein(?:em|en|es)$|^(?:dies|jed|jen|welch|mein|dein|sein|ihr|unser|unsr|eur)(?:em|en)$/.test(said)) continue;
      if (/^(?:heute|gestern|morgen|übermorgen|vorgestern)$/.test(words[k - 1] || '') && TIME.test(x)) continue;
      const code = Object.hasOwn(nouns, x) ? nouns[x] : '', plu = /\+|^p/.test(code), sing = /^[mfn]+\??$/.test(code);
      if (many ? sing && !article(said)?.many && !NUMBER.test(words[k - 1] || '') && !/^(?:zwei|drei|viele|alle|beide|keine)$/.test(said) && !(said && /e$/.test(said) && !code.startsWith('f')) : plu && !sing) continue;
      return open();
    }
    const first = at === c.from || at === c.from + 1 && !!c.open, sub = SUB.test(c.open);
    const ending = verb === c.to, infinitive = !isHelp(verb) && kinds(verb).has('inf');
    if (sub) return ending || helps.length && verb > i ? done(nom) : open();
    if (verb > i) {
      if (!first) return open();                                             // "morgen die Kinder abholen"
      // "Die Betten machen": nobody does it. "Die Kinder spielen im Garten": they do. "die Fenster öffnen": only with more behind it.
      if (infinitive && (ending || g.LombFamily.separable(v, y => Object.hasOwn(verbs, y))) && !lonely) return open();
      if (infinitive && verb !== i + 1) return open();
      if (!isHelp(verb) && !infinitive && !kinds(verb).has('fin')) return open();
      return done(nom);
    }
    // The verb first: a question, or "Mach die Tür zu" and "… und macht die Tür zu".
    // "Es ist klein und hat eine große Auswahl", "Hat eine große Auswahl.": who does it is left out. Sure only in a question, or after a clause like "Wenn es regnet, …".
    const leads = verb === c.from || verb === c.from + 1 && !!c.open, asks = !c.open && !c.comma && /^[^.!…]*\?/.test(c.gap(c.to)), after = !c.open && c.comma && SUB.test(earlier.open) && earlier.from === 0;
    if (isHelp(verb)) return leads && !asks && !after ? open() : done(nom);
    if (verb === c.from || verb === c.from + 1 && !!c.open) return open();
    return many || lonely ? done(nom) : open();
  }
  // Is w a finite form of some verb ("spielt", "ging"; not "heute")?
  const finite = (w, verbs) => auxOf.has(w) || MODAL.test(w) || !SMALL.has(w) && !ADVERB.test(w) && (tableOf(verbs).get(w) || []).some(([, kind]) => kind === 'fin');
  g.LombCase = { read, article, clauseOf, finite, starter: w => STARTS.has(w) || SMALL.has(w) };
})(globalThis);
