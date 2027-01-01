// A counter lives only for one opened word. The family reader feeds it known hits,
// including repetitions, before it collapses duplicate sentences.
((g) => {
  const irregular = {
    sein: ['ist bin bist sind seid', 'war warst waren wart', 'gewesen', 'wäre wär wärst wärest wären wärt wäret'],
    haben: ['hat habe hast habt', 'hatte hattest hatten hattet', 'gehabt', 'hätte hättest hätten hättet'],
    werden: ['wird werde wirst werdet', 'wurde wurdest wurden wurdet ward', 'geworden worden', 'würde würdest würden würdet'],
    können: ['kann kannst könnt', 'konnte konntest konnten konntet', 'gekonnt', 'könnte könntest könnten könntet'],
    müssen: ['muss musst müsst', 'musste musstest mussten musstet', 'gemusst', 'müsste müsstest müssten müsstet'],
    dürfen: ['darf darfst dürft', 'durfte durftest durften durftet', 'gedurft', 'dürfte dürftest dürften dürftet'],
    mögen: ['mag magst mögt', 'mochte mochtest mochten mochtet', 'gemocht', 'möchte möchtest möchten möchtet'],
    sollen: ['soll sollst sollt', 'sollte solltest sollten solltet', 'gesollt'],
    wollen: ['will willst wollt', 'wollte wolltest wollten wolltet', 'gewollt']
  };
  // A finite helper can govern an infinitive across several intervening words.
  const helpers = new Set((
    'kann kannst können könnt will willst wollen wollt muss musst müssen müsst ' +
    'soll sollst sollen sollt darf darfst dürfen dürft mag magst mögen mögt ' +
    'lasse lassen lasst lässt lass ließ ließest ließt ließen ließet ließe ' +
    'werde wirst wird werden werdet werdest'
  ).split(' '));
  const helper = w => helpers.has(w) || /^(?:konn|könn|woll|muss|müss|soll|durf|dürf|moch|möch)t(?:e|est|en|et)$/.test(w)
    || /^(?:wurd|würd)(?:e|est|en|et)$/.test(w);
  // Which words belong to the clause of word i (since v0.79.0): up to a sign or a word that starts the next clause. -> { c: words, p: place of i in it, cut: the line stops here without a sign }
  const START = /^(?:aber|denn|sondern|dass|weil|wenn|obwohl|ob|bevor|nachdem|damit|während|sobald|falls|und|oder|pero|porque|que|si|cuando|aunque|sino|pues|y|e|o)$/;
  function clauseOf(line, words, i) {
    const at = [...line.matchAll(g.LombHeard.WORD_RE)], same = at.length === words.length;
    const sign = k => same && /[,;:.!?…\n–—()"„“”«»¿¡]/.test(line.slice(at[k].index + at[k][0].length, at[k + 1]?.index ?? line.length));
    let from = i, to = i;
    while (from > 0 && !START.test(words[from]) && !sign(from - 1)) from--;
    while (to < words.length - 1 && !START.test(words[to + 1]) && !sign(to)) to++;
    return { c: words.slice(from, to + 1), p: i - from, from, cut: to === words.length - 1 && !sign(to), raw: same ? at.map(m => m[0]) : null, open: before(from, sign, words, line, at, same) };
  }
  // What came before the clause in the same sentence, back to a word like "weil": "ich muss einkaufen (und die Kinder abholen)".
  const JOIN = /^(?:und|oder|sondern)$/, MAIN = /^(?:und|oder|sondern|aber|denn)$/;
  function before(from, sign, words, line, at, same) {
    let k = from;
    const ends = j => same && /[.!?…\n:;]/.test(line.slice(at[j].index + at[j][0].length, at[j + 1]?.index ?? line.length));
    while (k > 0 && !ends(k - 1)) { k--; if (START.test(words[k]) && !MAIN.test(words[k])) break; }
    return words.slice(k, from);
  }
  const HAVE = new Set(('habe hab hast hat haben habt hatte hattest hatten hattet hätte hättest hätten hättet bin bist ist sind seid war warst waren wart wäre wär wärst wärest wären').split(' '));
  const PASSIVE = /^(?:worden|wurde|wurdest|wurden|wurdet|wird|wirst|werde|werdet|werden)$/;
  // These take a plain infinitive at the end: "wir gehen essen", "ich höre sie singen".
  const GO = /^(?:geh(?:e|st|t|en)?|ging(?:st|en|t)?|komm(?:e|st|t|en)?|fähr(?:st|t)|fahren?|bleib(?:e|st|t|en)?|blieb(?:en)?|lern(?:e|st|t|en)|h[öi]lf(?:t|st|e|en)?|helfen?|hör(?:e|st|t|en)|sehen?|sieht|siehst|sah(?:en)?)$/;
  const DATIVE = /^(?:mit|von|aus|bei|zu|nach|seit|gegenüber)$/;
  const PREP = /^(?:mit|von|aus|bei|zu|nach|seit|gegenüber|für|ohne|durch|gegen|um|in|an|auf|vor|über|unter|neben|zwischen|hinter|wegen|trotz)$/;
  const MANY = /^(?:die|diese|alle|viele|beide|einige|manche|mehrere|welche|keine|meine|deine|seine|ihre|unsere|eure|andere|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwanzig|hundert|\d+)$/;

  const make = (key, example, hint) => ({ key, example, hint, counts: new Map() });
  function record(piece, label) {
    if (piece) piece.counts.set(label, (piece.counts.get(label) || 0) + 1);
  }

  function verb(lang, base, data, split, nouns) {
    const de = lang === 'de', v = g.LombFamily.plain(base);
    const particle = de && (split || g.LombFamily.separable(v, x => Object.hasOwn(data.verbs, x))).split(' … ')[1];
    const root = particle && v.startsWith(particle) ? v.slice(particle.length) : v;
    const forms = x => Object.hasOwn(irregular, x) && de ? irregular[x] : Object.hasOwn(data.verbs, x) ? data.verbs[x] : null;
    const all = forms(v) || forms(base), simple = forms(root) || all;                   // arrepentirse: the dictionary only has it with se
    if (!simple) return null;
    const keys = de ? ['present','past','perfect','would'].slice(0, simple.length) : ['present','past','imperfect','perfect','subjunctive'];
    const sets = keys.map((key,i) => new Set([simple[i], all?.[i]].filter(Boolean).join(' ').split(' ').filter(Boolean)));
    const reflex = base !== v;
    const pieces = [make('base', base), ...keys.map((key,i) => {
      // The first form is the example; a group that starts with a space has none (tools/build_bar.js).
      const part = key === 'perfect', word = ((part ? all : simple)?.[i] || '').split(' ')[0];
      const example = !word ? '' : part ? (de && reflex ? 'sich ' : '') + word : de ? word + (reflex ? ' sich' : '') + (particle ? ' … ' + particle : '') : (reflex ? 'se ' : '') + word;
      return make(key, example);
    })];
    // Can the word at k be a plural noun that does something: "die Kinder", "Kinder", not "mit Kindern"?
    const plural = (c, k) => {
      const code = c[k] && nouns && Object.hasOwn(nouns, c[k]) ? nouns[c[k]] : '';
      if (!/^[mfn]+\+|^p/.test(code) && !(MANY.test(c[k - 1] || '') && data.pl?.[c[k]] === c[k])) return false;
      for (let j = k - 1; j >= 0 && j >= k - 3; j--) if (PREP.test(c[j]) || /^(?:den|der|dem)$/.test(c[j])) return false;
      return !code.endsWith('?') || MANY.test(c[k - 1] || '') || MANY.test(c[k - 2] || '');
    };
    function german(w, words, at, i, line) {
      const { c, p, cut, open } = clauseOf(line, words, i);
      const mine = new Set(at), start = i - p, rest = c.filter((x, k) => !mine.has(k + start)), before = c.slice(0, p), after = c.slice(p + 1).filter((x, k) => !mine.has(start + p + 1 + k));
      const last = !after.length, one = rest.some(x => /^(?:ich|du|er|es|man|wer|jemand|niemand)$/.test(x));
      // "sein Bruder" is no helper; "muss gewesen sein" ends with it.
      const have = rest.some(x => HAVE.has(x)) || rest.at(-1) === 'sein' && rest.some(helper), modal = rest.some(x => helper(x) && !/^(?:wurde|wurdest|wurden|wurdet)$/.test(x));
      const isPart = sets[2].has(w), plain = w === v || w === base || w === root;
      // A plural noun right before the verb is who does it: always after "weil"; else only as the first thing said ("die Kinder spielen", not "morgen die Kinder abholen").
      const sub = START.test(before[0] || '') && !MAIN.test(before[0]), lead = START.test(before[0] || '') ? before.slice(1) : before;
      const first = plural(c, p - 1) && (sub || lead.slice(0, -1).every(x => MANY.test(x) || /(?:e|en)$/.test(x) && !/^(?:heute|gerne|morgen|zusammen|zwischen|neben|ohne|mitten)$/.test(x)) && (lead.length > 1 || !last));
      const we = rest.includes('wir') || !one && (after[0] === 'sie' || before.at(-1) === 'sie' && (p === 1 || START.test(before[0])) || START.test(before[0] || '') && before.includes('sie') && last)
        || !one && (first || plural(c, p + 1) || plural(c, p + 2) && MANY.test(c[p + 1]) || MANY.test(before[0] || '') && /^(?:die|alle|viele|beide|einige|manche)$/.test(before[0]) && (p === 1 || last && before[0] === 'die')
          || START.test(before[0] || '') && last && before.some((x, k) => plural(c, k)));
      if (particle && w === particle + 'zu' + root || plain && before.at(-1) === 'zu') return 'base';
      if (plain) {
        // Looks like the base form: bekommen, vergessen.
        if (isPart && (rest.some(x => /^(?:worden|wurde|wurdest|wurden|wurdet)$/.test(x)) || have && (!modal || /^(?:haben|sein)$/.test(after[0] || '')))) return 'perfect';
        if (modal) return 'base';
        // "Ich muss einkaufen und die Kinder abholen": the helper stands before "und". Without one it stays open who does it: "im Bett liegen und Bücher lesen".
        if (last && !have && !rest.includes('wir') && open.length && !sub) {
          const joined = JOIN.test(before[0] || ''), helped = open.some(x => helper(x) && !/^(?:wurde|wurdest|wurden|wurdet)$/.test(x));
          if (isPart && open.some(x => HAVE.has(x)) && !helped) return joined ? 'perfect' : '';
          if (helped) return joined ? 'base' : '';
          if (joined && before.at(-1) !== 'sie' && !(START.test(open[0]) && !MAIN.test(open[0]))) return '';
        }
        if (have) return !isPart && last && rest.some(x => /^(?:bin|bist|ist|sind|seid|war|waren)$/.test(x)) ? 'base' : '';      // "er ist einkaufen"
        if (last && p > 0 && rest.some(x => GO.test(x))) return 'base';
        return we ? 'present' : '';                                           // not sure: no piece
      }
      const match = keys.filter((k, j) => sets[j].has(w));
      if (!match.length && rest.includes('ich') && sets[0].has(w + 'e')) return 'present';                       // "ich hab", "ich geh"
      if (match.length < 2) return match[0] || '';
      if (match.includes('perfect')) {
        if (have || rest.some(x => PASSIVE.test(x))) return 'perfect';
        if (match.includes('past')) return we ? 'past' : '';
        const near = [...c.slice(Math.max(0, p - 3), p), ...c.slice(p + 1, p + 3)], who = near.some(x => /^(?:er|sie|es|ihr|man|das|wer|jemand|niemand)$/.test(x));
        // At the end of a clause with "weil", the helper may follow on the next line.
        if (last && START.test(before[0] || '') && !/^(?:und|oder|aber|denn|sondern)$/.test(before[0])) return cut ? '' : 'present';
        return who && !rest.includes('ich') || p > 0 && !last && !/^(?:schon|noch|gerade|nie|immer)$/.test(before.join(' ')) ? 'present' : '';
      }
      return '';
    }
    function hit(text, words, at, count = true, prefix = '', line = '') {
      const i = at.find(j => !/^(sich|mich|mir|dich|dir|uns|euch|me|te|se|nos|os)$/.test(words[j]));
      let w = words[i]?.replace(/['’]s$/, '');
      if (!w) return;
      if (de) w = g.LombFamily.full(w, v);                                   // raussticht: heraussticht
      let key;
      if (de) key = german(w, words, at, i, line || words.join(' '));
      else if (w === v || w === base) key = 'base';
      else { const match = keys.filter((k, j) => sets[j].has(w)); if (match.length === 1) key = match[0]; }
      // A first-person ending with a third-person subject may be reported speech.
      if (de && key === 'present' && w.endsWith('e') && /^(er|sie|es|man)$/.test(words[i-1])) return;
      if (count) record(pieces.find(p => p.key === key), text);
    }
    return { pieces, hit };
  }

  const pluralCue = /^(die|diese|welche|keine|meine|deine|seine|ihre|unsere|eure|viele|mehrere|einige|alle|beide|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwanzig|hundert|[2-9]|[1-9]\d+)$/;
  const contractions = { im:'dem', am:'dem', zum:'dem', vom:'dem', beim:'dem', zur:'der', ins:'das', ans:'das', aufs:'das', fürs:'das', durchs:'das' };
  const endings = { m: { '':'der', er:'der', en:'den', em:'dem' }, f: { e:'die', er:'der' }, n: { '':'das', es:'das', em:'dem' } };
  const short = { n:'ein', ne:'eine', nen:'einen', nem:'einem', ner:'einer' };
  function article(gender, token) {
    if (Object.hasOwn(contractions, token)) return contractions[token];
    if (/^(der|die|das|den|dem)$/.test(token)) return token;
    const w = Object.hasOwn(short, token) ? short[token] : token;
    const m = w.match(/^(ein|kein|mein|dein|sein|ihr|unser|euer|eur|dies|jed|welch)(e|em|er|en|es)?$/);
    return m && endings[gender][m[2] || ''];
  }

  // der-nouns that take -n or -en in den and dem: den Studenten, dem Herrn. By their ending and a list; the plural has to end the same way.
  const WEAK = /(?:e|ent|ant|ist|loge|[ts]at|omat|dat|krat|kat|iat|rat|naut|oid|peut|and|ast|lyst|path|holik|kadett|kalif|leopard|rekrut|vasall|barbar|zar|depp|jeck|schultheiß|mohr|et|it|ot|oph|nom|graph|graf|ekt|urg|arch|mensch|herr|bär|held|nachbar|bauer|fürst|prinz|narr|christ|spatz|hirt|kamerad|tyrann|ungar|bayer|elefant|diamant|rebell|veteran)$/;
  // The dictionary has no plural for these: den Zeugen, die Zeugen. And three without one: den Glauben.
  const ALONE = new Set(('abstinent biograph bundestagspräsident bürge chefdirigent dechant disponent dramaturg elephant exhibitionist familienmensch franke frauenheld freiherr infant kammerherr klarinettist lette mage ' +
    'orientale perfektionist photograph rappe recke revolverheld saxophonist schirmherr schütze sklave telegraph türke violinist virologe volksheld zeuge').split(' '));
  // die Vermisste, der Vermissten; das Gute, dem Guten: adjectives used as a noun. die Härte, das Finale … are not.
  const ADJ = /(?:jährige|haarige|gläubige|pflichtige|willige|ständige|süchtige|sexuelle|ellektuelle|geborene|storbene|wachsende|stehende|erziehende|überlebende|anwesende|arbeitende|studierende|(?:^|[^e])lernende|lehrende|kommende|reisende|spielende|angestellte|beschäftigte|behinderte|bekannte|verwandte|verletzte|vermisste|beteiligte|begünstigte|benachteiligte|berechtigte|eingeweihte|fangene|gelehrte|geliebte|gesandte|geschworene|infizierte|inhaftierte|vorgesetzte|unterlegene|gefallene|abgeordnete|angeklagte|begabte|bedienstete|gestaltete|alliierte|deutsche|umgekehrte|irdische|ische|deutige|dige|lose|liche|untote)$|^(?:adlige|alte|angehörige|arme|asoziale|blaue|blinde|brünette|dunkle|ehemalige|farbige|freie|ganze|gerade|geistliche|gleiche|große|grüne|gute|halbe|heilige|immaterielle|indigene|innere|interne|jugendliche|kleine|kranke|kriminelle|letztere|linke|miese|mobile|neue|oppositionelle|pinke|professionelle|rechte|rechtsradikale|reiche|rote|schwangere|schwarze|schöne|stumme|tote|vielfache|böse|diverse|andere)$/;
  const ONE = /^(?:(?:aber)?glaube|friede)$/;
  function weakForm(base, plural) {
    if (ONE.test(base)) return base + 'n';
    if (!plural && ALONE.has(base)) plural = base + (/herr$|e$/.test(base) ? 'n' : 'en');
    if (/herr$/.test(base)) return base + 'n';
    const w = base + (base.endsWith('e') || /(?:nachbar|bauer|ungar|bayer)$/.test(base) ? 'n' : 'en');
    return w === plural && WEAK.test(base) && !/(?:see$|mast$|staat|salat|zitat|format|apparat)$/.test(base) ? w : '';
  }
  // The ending of an adjective between the article and the noun: ein guter, der gute, den guten. "Bruder" in "dem Bruder Geld" doesn't fit.
  const between = (a, key, gender) => /^(?:n|ein|kein|mein|dein|sein|ihr|unser|euer)$/.test(a) ? gender === 'm' ? 'er' : 'es' : key === 'den' || key === 'dem' || key === 'der' && gender === 'f' ? 'en' : 'e';
  const ADVERB = /^(?:sehr|ganz|wirklich|richtig|echt|total|besonders|so|ziemlich|recht|wahnsinnig|unglaublich|extrem|absolut|zu|unheimlich|furchtbar|schön|relativ|wunderbar)$/;

  // amigo has amigas and amigos: its own is amigos. californio, with only californias in the list, gets none.
  const bare = w => w.normalize('NFD').replace(/\u0301/g, '');
  function spanishPlural(base, plurals) {
    const b = bare(base), want = b.endsWith('z') ? b.slice(0, -1) + 'ces' : b + (/[aeiou]$/.test(b) ? 's' : 'es');
    return plurals.find(p => bare(p) === want) || plurals.find(p => !/as$/.test(p) || /as?$/.test(base)) || '';
  }

  function noun(lang, base, gender, plurals, data, nouns) {
    const de = lang === 'de', cap = w => de ? w[0].toUpperCase() + w.slice(1) : w, name = cap(base);
    const same = data.same.has(base) && !(data.none?.has(base) && !plurals.length), plural = data.pl && Object.hasOwn(data.pl, base) ? data.pl[base] : (de ? plurals[0] : spanishPlural(base, plurals)) || (same ? base : de && gender === 'm' && ALONE.has(base) ? weakForm(base, '').replace(/herrn$/, 'herren') : ''), alike = de && (same || plural === base);
    const adj = de && gender !== 'm' && ADJ.test(base), oblique = adj ? base + 'n' : de && gender === 'm' ? weakForm(base, plural) : '';
    const labels = { m:['der','den','dem'], f:['die','der'], n:['das','dem'] };
    const cases = { m:['nom','acc','dat'], f:['nomAcc','dat'], n:['nomAcc','dat'] };
    const pieces = de ? labels[gender].map((k,i) => make(k, k + ' ' + (oblique && i ? cap(oblique) : name), cases[gender][i])) : [make('singular', name)];
    if (plural) pieces.push(make('plural', de ? 'die ' + cap(plural) : plural));
    if (pieces.length < 2) return null;
    // The article that belongs to the noun at i, looking left inside the clause.
    function find(text, words, i, line, many) {
      const { c, p, from, raw } = clauseOf(line, words, i);
      const capitals = raw && /^\p{Lu}/u.test(raw[i]) || raw && raw.some((x, k) => k && /^\p{Lu}/u.test(x));
      const skipped = [];
      for (let j = p - 1; j >= 0 && j >= p - 5; j--) {
        const a = c[j], n = raw ? raw[from + j] : a, first = from + j === 0;
        if (many && pluralCue.test(a) && !skipped.some(x => !x.endsWith('en') && !x.endsWith('e'))) return { key: 'plural', cue: a };
        const key = article(gender, a);
        if (key) {
          if (/^(?:n|ein|kein|mein|dein|sein|ihr|unser|euer|eur)$/.test(a) && gender === 'f') return null;
          if (!skipped.every(x => x.endsWith(between(a, key, gender)))) return null;
          // "Ich gebe ihr Kaffee": her, not the article.
          if (a === 'ihr' && j > 0 && !START.test(c[j - 1]) && !HAVE.has(c[j - 1]) && !PREP.test(c[j - 1])) return null;
          return { key, cue: a, prep: c[j - 1] || '' };
        }
        if (ADVERB.test(a)) continue;
        const isNoun = !first && capitals ? /^\p{Lu}/u.test(n) : nouns && Object.hasOwn(nouns, a) && !/\?$/.test(nouns[a]);
        if (isNoun || !/(?:e|en|em|er|es)$/.test(a) || a.length < 4 || /^(?:haben|werden|waren|sind|heute|morgen|gestern|immer|wieder|gerne|ihnen|unter|über|aber|oder|ohne|wegen|neben|zwischen|hinter)$/.test(a)) return null;
        skipped.push(a);
      }
      return null;
    }
    function hit(text, words, at, count = true, prefix = '', line = '') {
      const i = at[0], w = text.toLowerCase(), full = line || (prefix || words.slice(0, i).join(' ') + ' ') + text;
      const own = plurals.find(p => p === w) || de && plurals.find(p => p + 'n' === w), weak = oblique && w === oblique;
      let key = !weak && (own || de && plural && (w === plural || w === plural + 'n') && plural !== base || alike && w === base + 'n') ? 'plural' : !de && w === base ? 'singular' : '', cue = '';
      if (!key && de && i >= 0) {
        const number = prefix.match(/(?:^|\s)(\d+)\s*$/);
        if ((alike || weak) && number && Number(number[1]) > 1) { key = 'plural'; cue = number[1]; }
        else {
          const got = find(text, words, i, full, alike || weak);
          if (got) {
            ({ key, cue } = got);
            // "mit den Studenten" is the plural, "ich helfe den Studenten" can be: only "den" without either is sure.
            // der Vermisste is a man; die, der and den Vermissten: the woman in the dative, or several.
            if (adj && (weak ? cue === 'den' : key !== labels[gender][0])) key = weak ? 'plural' : '';
            else if (cue === 'den' && (weak || alike && gender === 'n')) key = DATIVE.test(got.prep) ? 'plural' : weak && words.some(x => /^(?:helf|hilf|half|dank|gefall|gefäll|gehör|folg|antwort|zeig|geb|gib|gab|erklär|erzähl|sag)/.test(x)) ? '' : weak ? 'den' : 'plural';
            if (weak && !adj && key === 'der') key = '';
          } else if (weak && w !== plural) key = '';
          else if (weak && (i === 0 || !/^(?:des|der|eines|jeden)$/.test(words[i - 1]) && !/en$|er$|em$|es$/.test(words[i - 1]))) key = 'plural';
        }
      }
      const piece = pieces.find(p => p.key === key);
      if (count) record(piece, cue || text);
      // Two plurals (Worte, Wörter): each under its own form.
      if (key === 'plural' && own && own !== plural) return de ? 'die ' + cap(own) : own;
      return piece ? piece.example : text;
    }
    return { pieces, hit, noun: true };
  }

  // nouns: the page's list of genders, to know a noun without its capital.
  function create(lang, base, gender, plurals, data, split, nouns) {
    if (!data || !base) return null;
    if (/^[mfn]{2,}$/.test(gender)) gender = data.first?.[base] || gender[0];                    // Mensch, Teil: the first one in the dictionary
    if (/^[mfn]$/.test(gender)) return noun(lang, base, gender, plurals, data, nouns);
    return gender ? null : verb(lang, base, data, split, nouns);
  }
  g.LombBar = { create };
})(globalThis);
