// Who does it (since v0.93.0): ich · du · Sie · er, sie, es · wir · ihr · sie, and the same in Spanish. Only logic, no page.
//   german(o), spanish(o) -> the key of the box, or '' where the sentence doesn't make it certain. A wrong box is worse than an empty one.
// German: a pronoun or a clear subject has to stand there, and it has to fit the ending of the verb. Spanish: the ending alone may say it (hablo, hablamos).
((g) => {
  'use strict';
  const set = s => new Set(s.split(' '));
  const DE = ['ich', 'du', 'Sie', 'er', 'wir', 'ihr', 'sie'], ES = ['yo', 'tú', 'usted', 'él', 'nosotros', 'vosotros', 'ustedes', 'ellos'];

  // ---------- German ----------
  // Finite helpers -> who they can go with. 1 ich, 2 du, 3 er, 4 wir or Sie or sie, 5 ihr.
  const HELP = new Map();
  for (const [who, words] of Object.entries({
    1: 'bin habe hab werde', 2: 'bist hast wirst kannst willst musst sollst darfst magst warst hattest hättest wärst wärest würdest', 3: 'ist hat wird', 4: 'sind haben werden können wollen müssen sollen dürfen mögen waren hatten hätten wären würden', 5: 'seid habt werdet könnt wollt müsst sollt dürft mögt wart hattet hättet wärt wäret würdet',
    13: 'war hatte hätte wäre wär würde kann will muss soll darf mag',
  })) for (const w of words.split(' ')) HELP.set(w, who);
  for (const s of 'konn könn woll muss müss soll durf dürf moch möch'.split(' ')) for (const [end, who] of [['te', '13'], ['test', '2'], ['ten', '4'], ['tet', '5']]) HELP.set(s + end, who);
  const LATE = set('haben werden können müssen dürfen sollen wollen mögen'), IS_MODAL = /^(?:k[oaö]nn|w[io]ll|m[uü]ss|soll|d[aüu]rf|m[aöo](?:g|ch))/;
  const SURE = { ich: 'ich', du: 'du', wir: 'wir', er: 'er', man: 'er', wer: 'er', jemand: 'er', niemand: 'er' };
  const MAIN = /^(?:und|oder|aber|denn|sondern)$/, OPEN = /^(?:dass|weil|wenn|obwohl|ob|bevor|nachdem|damit|während|sobald|falls|als|wie|bis|da|solange|indem|sodass|wo|wann|warum|wieso|was|wohin|woher)$/;
  const ONE = set('es das dies dieses dieser diese alles etwas jeder jede jedes keiner einer eine eins der die welcher welche welches'), SOME = set('alle viele beide einige manche andere die diese welche wenige mehrere');
  const ASKS = /^(?:was|wo|wann|wie|warum|wieso|weshalb|wohin|woher|wen|wem|womit|worüber|wofür)$/;
  // "Das macht ihr Angst", "ihr gefällt das": her, not you.
  const TO_HER = set('gefallen schmecken fehlen passen gehen gelingen helfen reichen gehören tun leidtun wehtun folgen danken glauben passieren schaden nützen stehen geben sagen bringen zeigen schicken schenken erzählen erklären'), FEEL = set('angst spaß freude sorgen mut kummer mühe ärger stress hoffnung lust eindruck probleme nichts');
  const PREP = set('mit von aus bei zu nach seit gegenüber für ohne durch gegen um in an auf vor über unter neben zwischen hinter wegen trotz ab außer statt im am zum zur vom beim ins ans aufs fürs durchs ums');

  // "Mein Bruder und ich", "ich und mein Bruder": before: the words of the clause up to the verb, open: the ones before the clause.
  const pair = (me, before, open) => before[0] === 'und' && (before.length === 2 && before[1] === me && open.length > 0 || open.length === 1 && open[0] === me && before.length > 1);
  const NOW = set('heute morgen gerade jetzt immer oft hier da dort gern gerne lieber wieder eigentlich denn so eben dann danach abends morgens noch schon auch alle beide nachher später am im in zu zum zur mit den einen');

  // o: the verb's place i among the words of the line, its clause { c, p, from, raw, open }, key: the tense it was read as, more: LombVerb.forms, sets: its present and past forms, plural(c, k)
  function german({ w, line, words, x, key, v, root, more, sets, part, sign, nouns, verbs, plural }) {
    const { c, p, from, raw, open } = x, N = c.length;
    if (!raw || !key) return '';
    if (key === 'command') {
      if (c[p + 1] === 'sie' && (w === root || w === v || w === 'seien')) return 'Sie';
      const du = more.sure.has(w) || more.spoken.has(w), ihr = w === more.ihr;
      return du === ihr ? '' : du ? 'du' : 'ihr';
    }
    // 1. The word that is conjugated: the verb itself, or its helper.
    let f = -1, who = '';
    if (key === 'present' || key === 'past' || key === 'would' && (more.own.has(w) || HELP.has(w))) { f = p; who = HELP.get(w) || ending(w, key === 'past' ? 'past' : key === 'would' ? 'own' : 'present', { v, root, more, sets }); }
    else {
      if (c[p - 1] === 'zu' || key === 'base' && w !== v && w !== root) return '';
      if (part && c.some(y => /^(?:w[ie]rd|wurd|worden)/.test(y))) return '';                       // "wird gefragt": somebody else does it
      let help = c.map((y, k) => k !== p && HELP.has(y) ? k : -1).filter(k => k >= 0);
      if (help.length > 1) help = help.filter(k => !LATE.has(c[k]) || /^(?:wir|sie)$/.test(c[k + 1] || '') || k < p && !help.some(j => j !== k && !LATE.has(c[j])));
      if (help.length !== 1) return '';
      f = help[0]; who = HELP.get(c[f]);
      if (c.some((y, k) => k !== p && /^(?:lass|läss|ließ|hör|seh|sieh)/.test(y))) return '';        // "er lässt mich kochen": who cooks?
      if (!part && !IS_MODAL.test(c[f]) && !/^(?:w[ieü]rd)/.test(c[f]) && !c.some((y, k) => k !== f && LATE.has(y) && y !== 'haben' && y !== 'werden')) return '';
    }
    if (!who) return '';
    const can = { ich: /1/, du: /2/, er: /3/, wir: /4/, ihr: /5/ };
    const caps = /\p{Ll} \p{Lu}/u.test(line), rawAt = k => raw[from + k];
    const starts = k => from + k === 0 || /[.!?…:„“"»«\n]/.test(gapBefore(line, from + k));
    const noun = k => k >= 0 && k < N && k !== f && k !== p && !HELP.has(c[k]) && (caps && !starts(k) ? /^\p{Lu}\p{L}/u.test(rawAt(k)) && !/^(?:Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen)$/.test(rawAt(k)) : Object.hasOwn(nouns, c[k]) && !g.LombCase.starter(c[k]) && !g.LombCase.article(c[k]) && !PREP.has(c[k]) && !SOME.has(c[k]) && !ONE.has(c[k]));

    // "Mein Bruder und ich machen …": wir. "Du und Anna kommt mit": ihr.
    if (pair('ich', c.slice(0, f), open)) return who === '4' ? 'wir' : /1/.test(who) && c[1] === 'ich' ? 'ich' : '';
    if (pair('du', c.slice(0, f), open)) return /5/.test(who) ? 'ihr' : /2/.test(who) && c[1] === 'du' ? 'du' : '';

    // 2. ich, du, er, wir, man, wer: nothing else than who does it.
    const sure = c.map((y, k) => k !== p && Object.hasOwn(SURE, y) ? k : -1).filter(k => k >= 0);
    if (sure.length) {
      const fits = k => can[SURE[c[k]]].test(who), near = k => Math.abs(k - f) === 1 || k === 1 && OPEN.test(c[0]) && f === N - 1;
      const busy = c.some((y, k) => k !== f && k !== p && !HELP.has(y) && !noun(k) && g.LombCase.finite(y, verbs));
      const good = sure.length === 1 && !busy ? sure.filter(fits) : sure.filter(k => fits(k) && near(k));
      const got = new Set(good.map(k => SURE[c[k]]));
      return got.size === 1 ? [...got][0] : '';
    }
    if (!/[345]/.test(who)) return '';

    // The verb first ("und konnte die Tür öffnen"): who does it may be left out. Only a question is sure.
    const first = f === 0 || f === 1 && MAIN.test(c[0]);
    // … and the clause after "Wenn es regnet,", which can't leave it out.
    if (first && !(f === 0 && (sign === '?' && !open.length || OPEN.test(open[0] || '')))) return '';

    // 3. ihr: you, or her.
    const ihr = c.indexOf('ihr');
    if (ihr >= 0 && /5/.test(who)) {
      if (who === '5') return noun(ihr + 1) && ihr !== f + 1 ? '' : 'ihr';
      const now = NOW.has(c[ihr + 1]);                                                             // "Was macht ihr heute Abend?"
      if (noun(ihr + 1) || !now && noun(ihr + 2) && /(?:e|er|es|en)$/.test(c[ihr + 1])) { if (ihr > f) return ''; }
      else {
        if (TO_HER.has(root) || TO_HER.has(v) || c.some(y => FEEL.has(y))) return '';
        const rest = c.some((y, k) => k !== ihr && /^(?:sie|der|die|das|es)$/.test(y) && k < ihr);
        if (ihr === f - 1 || ihr === 1 && OPEN.test(c[0]) && f === N - 1) return rest ? '' : 'ihr';
        return ihr === f + 1 && (ASKS.test(c[0]) || sign === '?' && f === 0) && (now || !c.some((y, k) => k > ihr && noun(k))) ? 'ihr' : '';
      }
    } else if (who === '5') return '';

    // A noun that can be who does it: no preposition before it, no den, dem, des, einen.
    const subject = k => {
      if (!noun(k)) return false;
      for (let j = k - 1; j >= 0 && j > k - 5 && j !== f && !noun(j); j--) {
        if (PREP.has(c[j]) && !(j === 0 && OPEN.test(c[j]))) return false;
        if (/^(?:den|dem|des)$|^.*ein(?:en|em|es|er)$|^(?:mein|dein|sein|ihr|unser|unsr|eur|dies|jed|jen|welch)(?:en|em|es)$/.test(c[j])) return false;
      }
      return true;
    };
    const said = k => k !== f && k !== p && !(noun(k + 1) || noun(k + 2) && /(?:e|er|es|en)$/.test(c[k + 1] || '')) && !PREP.has(c[k - 1]);    // "das" alone, not "das Haus"

    // 4. er, sie, es, and every noun in the singular.
    if (/3/.test(who)) {
      // "wenn ihr das übt und euch das einprägt": er or ihr. Sure is "und meine Mutter holt euch ab", "und sie holt euch ab" (but "und das merkt euch!" is ihr), and "ich helfe ihr und Papa kocht" (ihr is her).
      const named = c.slice(0, f).some((_, k) => subject(k)) || f === 2 && c[1] === 'sie' && rawAt(1) === 'sie' && c.includes('euch'), other = Object.hasOwn(SURE, open[0] || '') && !open.some(y => OPEN.test(y));
      if (/5/.test(who) && MAIN.test(c[0]) && (c.includes('euch') || open.includes('ihr')) && !(named && (f < N - 1 || other))) return '';
      for (let k = 0; k < N; k++) {
        if (c[k] === 'sie' && !(rawAt(k) === 'Sie' && !starts(k)) || ONE.has(c[k]) && said(k)) return 'er';
        if (!subject(k)) continue;
        const code = Object.hasOwn(nouns, c[k]) ? nouns[c[k]] : '';
        if (!/^[mfn]+\+|^p/.test(code)) return 'er';
      }
      // A name at the start: "Anna kommt".
      return f === 1 && /^\p{Lu}\p{Ll}/u.test(rawAt(0)) && !g.LombCase.starter(c[0]) && !OPEN.test(c[0]) && !PREP.has(c[0]) && !g.LombCase.article(c[0]) && !Object.hasOwn(nouns, c[0]) && !/(?:s|ich|ig|en|er|end|mal|weise)$/.test(c[0]) ? 'er' : '';
    }

    // 5. wir needs its "wir". Sie and sie: only the capital tells them apart, and not at the start of a sentence.
    const they = c.map((y, k) => k !== p && y === 'sie' ? k : -1).filter(k => k >= 0);
    const many = c.some((y, k) => noun(k) ? subject(k) && plural(c, k) : SOME.has(y) && said(k) && !noun(k + 1));
    // "Ich und meine Freunde gehen": wir.
    if (MAIN.test(c[0]) && open.some(y => /^(?:ich|wir|du|ihr)$/.test(y)) && f > 1 && !they.length) return '';
    if (they.length > 1) return '';
    if (they.length) {
      const k = they[0];
      if (!caps || starts(k)) return '';
      if (rawAt(k) === 'sie') return 'sie';
      return !c.some((y, j) => j < f && j !== k && (subject(j) && plural(c, j) || SOME.has(y) && said(j))) && (Math.abs(k - f) === 1 || k === 1 && OPEN.test(c[0])) ? 'Sie' : '';
    }
    return many ? 'sie' : '';
  }
  const gapBefore = (line, n) => { const at = [...line.matchAll(g.LombHeard.WORD_RE)]; return line.slice(at[n - 1].index + at[n - 1][0].length, at[n].index); };

  // Who a form of the verb itself can go with.
  function ending(w, kind, { v, root, more, sets }) {
    if (kind === 'present') {
      if (w === v || w === root) return '4';
      const before = v.slice(0, v.length - root.length);
      if (before && w.startsWith(before)) w = w.slice(before.length);                               // einprägt: prägt
      if (w === more.ihr) return more.changed ? '5' : /[sßzx]t$/.test(w) ? '235' : '35';
      if (/e$/.test(w)) return '1';
      const first = [...sets[0]][0] || '';
      if (/st$/.test(w)) return w === first ? '23' : '2';                                          // liest: du and er
      if (/[td]$/.test(w) || w === first) return more.changed && /[sßzx]t$/.test(w) ? '23' : '3';
      return /n$/.test(w) ? '4' : '1';                                                             // "ich hab", "ich geh"
    }
    const list = kind === 'own' ? [...more.own] : [...sets[1]], base = kind === 'own' ? list.filter(y => /e$/.test(y)).sort((a, b) => a.length - b.length)[0] : list[0];
    if (!base) return '';
    const weak = w.match(/^.+t(e|est|en|et)$/);
    if (weak && kind === 'past') return { e: '13', est: '2', en: '4', et: '5' }[weak[1]];
    if (w === base || w === base + 'e') return '13';
    if (w === base + 'st' || w === base + 'est' || w === base.replace(/e$/, '') + 'st') return '2';
    if (w === base + 'n' || w === base + 'en') return '4';
    return w === base + 't' || w === base + 'et' ? '5' : '';
  }

  // ---------- Spanish ----------
  // 1 yo, 2 tú, 3 él or usted, 4 nosotros, 5 vosotros, 6 ellos or ustedes; two numbers: both. kind: 0 present, 1 past, 2 imperfect, 4 subjunctive
  const ODD = { es: '3', eres: '2', sos: '2', eri: '', eris: '', soi: '', sé: '1', he: '1', has: '2', ha: '3', hay: '3', fui: '1', fue: '3', di: '1', vi: '1', fado: '' };
  function spanishEnding(w, kind) {
    if (Object.hasOwn(ODD, w) && kind < 2) return ODD[w];
    if (/mos$/.test(w)) return '4';
    if (/(?:steis|[áaéeo]is)$/.test(w)) return '5';
    if (/ís$/.test(w)) return '';                                                                  // vivís: vos and vosotros
    if (/n$/.test(w)) return '6';
    if (kind === 1) return /stes?$/.test(w) ? '2' : /[éíei]$/.test(w) ? '1' : /[óo]$/.test(w) ? '3' : '';
    if (/s$/.test(w)) return '2';
    if (kind === 0) return /(?:o|oy)$/.test(w) ? '1' : /[aeáéy]$/.test(w) ? '3' : '';
    return /[aeáé]$/.test(w) ? '13' : '';
  }
  const HABER = new Map(Object.entries({ he: '1', has: '2', ha: '3', hemos: '4', habéis: '5', han: '6', había: '13', habías: '2', habíamos: '4', habíais: '5', habían: '6', haya: '13', hayas: '2', hayamos: '4', hayáis: '5', hayan: '6' }));
  const BEFORE = ['poder', 'querer', 'deber', 'soler', 'saber'], DET = set('el la los las un una unos unas mi mis tu tus su sus este esta estos estas ese esa esos esas aquel aquella nuestro nuestra nuestros nuestras vuestro vuestra otro otra cada mucho mucha todo toda del al');
  const ES_PREP = set('a ante con contra de desde en entre hacia hasta para por sin sobre según del al como'), SKIP = set('me te se nos os le les no ya también siempre nunca casi solo sólo'), THING = set('lo la los las');
  const TIME = /^(?:mañanas?|días?|tardes?|noches?|semanas?|mes|meses|años?|horas?|minutos?|segundos?|vez|veces|momento|rato|lunes|martes|miércoles|jueves|viernes|sábados?|domingos?|verano|invierno|otoño|primavera|siglo|parte|lado|final|principio)$/;
  const auxOf = new WeakMap();
  const aux = verbs => { if (!auxOf.has(verbs)) { const m = new Map(); for (const [v, kinds] of [...BEFORE.map(x => [x, 'inf']), ['ir', 'a'], ['tener', 'que']]) (verbs[v] || []).forEach((s, k) => { if (k !== 3) for (const w of s.split(' ')) { const e = spanishEnding(w, k); if (e && !(v === 'ir' && k === 1)) m.set(w, { e: m.has(w) && m.get(w).e !== e ? '' : e, next: kinds }); } }); auxOf.set(verbs, m); } return auxOf.get(verbs); };
  function spanish({ w, line, words, i, x, key, v, sets, nouns, verbs }) {
    const { c, p, from, raw } = x;
    if (!raw) return '';
    if (key === 'command') {
      if (w === v.replace(/r$/, 'd')) return 'vosotros';
      if (!sets[4]?.has(w)) return 'tú';
      return ({ 2: 'tú', 13: 'usted', 4: 'nosotros', 5: 'vosotros', 6: 'ustedes' })[spanishEnding(w, 4)] || '';
    }
    let who = '', f = p;
    const near = n => i - n >= 0 && !/[,;:.!?…]/.test(line.slice(...span(line, i - n, i)));
    if (key === 'perfect') { f = p - 1; who = f >= 0 && near(1) ? HABER.get(c[f]) || '' : ''; }
    else if (w === v) {
      // puedo hablar · voy a hablar · tengo que hablar
      if (/^(?:usted|ustedes|él|ella|ellos|ellas)$/.test(words[i - 1]) && aux(verbs).get(words[i - 2])?.next === 'inf') { who = aux(verbs).get(words[i - 2]).e; f = p - 2; }
      const one = aux(verbs).get(words[i - 1]), two = aux(verbs).get(words[i - 2]);
      if (one?.next === 'inf' && near(1)) { who = one.e; f = p - 1; } else if (two && two.next === words[i - 1] && near(2)) { who = two.e; f = p - 2; }
    } else {
      const all = new Set([0, 1, 2, 4].filter(k => sets[k]?.has(w)).map(k => spanishEnding(w, k)));
      if (all.size === 1) who = [...all][0];
      else if (!all.size && /[aeií]r$/.test(v) && w === v.slice(0, -1) + 'mos') who = '4';          // hablamos: now or then, but always we
      // "el trabajo", "un paso": a noun with the same letters. "la" and "los" before it may be "her" and "them".
      if (DET.has(c[p - 1]) && !(THING.has(c[p - 1]) && !Object.hasOwn(nouns, w)) || ES_PREP.has(c[p - 1]) && Object.hasOwn(nouns, w)) return '';
    }
    if (!who) return '';
    const sure = { 1: 'yo', 2: 'tú', 4: 'nosotros', 5: 'vosotros' }[who];
    if (sure) return sure;
    const stands = (...list) => c.some((y, k) => k !== p && list.includes(y) && !ES_PREP.has(c[k - 1])), many = who === '6';
    const formal = stands(many ? 'ustedes' : 'usted'), third = many ? stands('ellos', 'ellas') : stands('él', 'ella', 'quién', 'quien', 'alguien', 'nadie', 'esto', 'eso'), me = who === '13' && stands('yo');
    if (formal + third + me > 1) return '';
    if (formal) return many ? 'ustedes' : 'usted';
    if (me) return 'yo';
    const they = many ? 'ellos' : 'él';
    if (third) return they;
    // The noun right before the verb: "la casa tiene". With lo, la, los or las in between it can be what it is done to.
    const start = Math.min(f, from + p < 2 ? f : Math.max(f, 0));
    let k = start - 1;
    while (k >= 0 && SKIP.has(c[k])) k--;
    if (k < 1 || THING.has(c[k]) || !Object.hasOwn(nouns, c[k]) || TIME.test(c[k])) return '';
    const plu = /\+|^p/.test(nouns[c[k]]), d = DET.has(c[k - 1]) ? k - 1 : DET.has(c[k - 2]) && !ES_PREP.has(c[k - 1]) ? k - 2 : -1;
    return d >= 0 && plu === many && !/^(?:del|al)$/.test(c[d]) && !ES_PREP.has(c[d - 1]) && (d === 0 || d === 1) ? they : '';
  }
  const span = (line, a, b) => { const at = [...line.matchAll(g.LombHeard.WORD_RE)]; return at[a] && at[b] ? [at[a].index, at[b].index] : [0, 0]; };

  g.LombPerson = { DE, ES, german, spanish, pair };
})(globalThis);
