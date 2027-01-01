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
    // "Wo hast du denn den Kuchen gekauft?": inside a question "denn" opens nothing.
    const opens = k => START.test(words[k]) && !(words[k] === 'denn' && k > 0 && !sign(k - 1) && endOf(line, words, i) === '?');
    let from = i, to = i;
    while (from > 0 && !opens(from) && !sign(from - 1)) from--;
    while (to < words.length - 1 && !opens(to + 1) && !sign(to)) to++;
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
  // What ends the sentence of word i: "." "!" "?", or '' where the line stops without one.
  const endOf = (line, words, i) => { const at = [...line.matchAll(g.LombHeard.WORD_RE)]; return at.length === words.length ? (/[.!?…]/.exec(line.slice(at[i].index)) || [''])[0] : ''; };
  const HAVE = new Set(('habe hab hast hat haben habt hatte hattest hatten hattet hätte hättest hätten hättet bin bist ist sind seid war warst waren wart wäre wär wärst wärest wären').split(' '));
  const PASSIVE = /^(?:worden|wurde|wurdest|wurden|wurdet|wird|wirst|werde|werdet|werden)$/;
  // These take a plain infinitive at the end: "wir gehen essen", "ich höre sie singen".
  const GO = /^(?:geh(?:e|st|t|en)?|ging(?:st|en|t)?|komm(?:e|st|t|en)?|fähr(?:st|t)|fahren?|bleib(?:e|st|t|en)?|blieb(?:en)?|lern(?:e|st|t|en)|h[öi]lf(?:t|st|e|en)?|helfen?|hör(?:e|st|t|en)|sehen?|sieht|siehst|sah(?:en)?)$/;
  const PREP = /^(?:mit|von|aus|bei|zu|nach|seit|gegenüber|für|ohne|durch|gegen|um|in|an|auf|vor|über|unter|neben|zwischen|hinter|wegen|trotz)$/;
  const MANY = /^(?:die|diese|alle|viele|beide|einige|manche|mehrere|welche|keine|meine|deine|seine|ihre|unsere|eure|andere|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwanzig|hundert|\d+)$/;

  // Here the past is said as often as the perfect (war, hatte, konnte): a main piece that counts. The PM adds more after counting.
  const PAST_MAIN = new Set('sein haben werden können müssen dürfen sollen wollen mögen'.split(' '));
  const rare = piece => piece && Object.assign(piece, { rare: true });
  const make = (key, example) => ({ key, example, counts: new Map() });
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
    const more = de ? g.LombVerb.forms(v, root, simple) : null;
    const made = [make('base', base), ...keys.map((key,i) => {
      // The first form is the example; a group that starts with a space has none (tools/build_bar.js).
      const part = key === 'perfect', word = ((part ? all : simple)?.[i] || '').split(' ')[0];
      const example = !word ? '' : part ? (de && reflex ? 'sich ' : '') + word : de ? word + (reflex ? ' sich' : '') + (particle ? ' … ' + particle : '') : (reflex ? 'se ' : '') + word;
      return make(key, example);
    })];
    // Since v0.92.0: command, past perfect and would for every verb, in this order. Rare ones don't count, and wait behind "Rarer forms".
    const by = Object.fromEntries(made.map(p => [p.key, p])), tail = particle ? ' … ' + particle : '', part = (all?.[2] || '').split(' ')[0];
    const people = (de ? g.LombPerson.DE : g.LombPerson.ES).map(k => make(k, k));
    const pieces = !de ? [...made, make('command', reflex ? '' : g.LombVerb.spanishExample(v, (simple[0] || '').split(' ')[0]))] : [
      by.base, by.present, ...(PAST_MAIN.has(v) ? [by.past] : []), by.perfect,
      ...(g.LombVerb.MODAL.has(v) ? [] : [make('command', more.du + tail)]), ...(by.would ? [by.would] : []),
      ...(PAST_MAIN.has(v) ? [] : [rare(by.past)]), rare(make('pluperfect', part && (g.LombVerb.usesSein(v, root, particle) ? 'war ' : 'hatte ') + part)),
      ...(by.would ? [] : [rare(make('would', more.ownShown ? more.ownShown + tail : 'würde ' + v))]),
    ].filter(Boolean);
    // Can the word at k be a plural noun that does something: "die Kinder", "Kinder", not "mit Kindern"?
    const plural = (c, k) => {
      const code = c[k] && nouns && Object.hasOwn(nouns, c[k]) ? nouns[c[k]] : '';
      if (!/^[mfn]+\+|^p/.test(code) && !(MANY.test(c[k - 1] || '') && data.pl?.[c[k]] === c[k])) return false;
      for (let j = k - 1; j >= 0 && j >= k - 3; j--) if (PREP.test(c[j]) || /^(?:den|der|dem)$/.test(c[j])) return false;
      return !code.endsWith('?') || MANY.test(c[k - 1] || '') || MANY.test(c[k - 2] || '');
    };
    // "die mit Häusern bebaute Insel", "renovierte Häuser sind teuer": the participle tells more about the noun behind it. "Anna besuchte Freunde" stays the past.
    const noun = (c, k, raw, from) => !!c[k] && !HAVE.has(c[k]) && !helper(c[k]) && (k > 0 && raw && raw[from + k] !== c[k] && /^\p{Lu}/u.test(raw[from + k]) || !!nouns && Object.hasOwn(nouns, c[k]) && !PREP.test(c[k]) && !g.LombCase.article(c[k]));
    function describes(w, c, p, raw, from) {
      if (!(all?.[2] || '').split(' ').some(x => x && (w === x + 'e' || w === x + 'en'))) return false;
      let k = p + 1;
      while (k < c.length && k < p + 4 && !noun(c, k, raw, from) && /(?:e|en)$/.test(c[k]) && !g.LombCase.article(c[k])) k++;
      if (!noun(c, k, raw, from) || /^(?:ich|du|er|sie|es|wir|ihr|man|wer)$/.test(c[p - 1] || '')) return false;
      if (c.some((x, j) => j !== p && g.LombCase.finite(x, data.verbs) && !noun(c, j, raw, from))) return true;      // another verb already says what happens
      for (let j = p - 1; j >= 0; j--) {
        if (PREP.test(c[j]) || /^(?:im|am|zum|zur|vom|beim|ins|ans)$/.test(c[j])) { if (j === p - 1 || !c.slice(j + 1, p).some((x, n) => noun(c, j + 1 + n, raw, from))) return true; continue; }
        if (g.LombCase.article(c[j])) return !noun(c, p - 1, raw, from) || PREP.test(c[j + 1]);
      }
      return p === 0;
    }
    function german(w, words, at, i, line) {
      const { c, p, cut, open, from, raw } = clauseOf(line, words, i), next = !cut && /^(?:damit|da)$/.test(words[from + c.length] || '') && !/[,;:.!?…]\s*$/.test(line.slice(0, [...line.matchAll(g.LombHeard.WORD_RE)][from + c.length]?.index));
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
        // "Mein Bruder und ich machen Pizza", "Ich und mein Bruder machen Pizza".
        if (g.LombPerson.pair('ich', before, open) && !have && !modal && !open.some(helper)) return 'present';
        // "Der Turm bleibt erhalten", "soll erhalten bleiben": how it is.
        if (isPart && rest.some(x => /^(?:ge)?bl(?:ei|ie)b/.test(x))) return '';
        // Looks like the base form: bekommen, vergessen.
        if (isPart && (rest.some(x => /^(?:worden|wurde|wurdest|wurden|wurdet)$/.test(x)) || have && (!modal || /^(?:haben|sein)$/.test(after[0] || '')))) return 'perfect';
        if (modal) return rest.some(x => /^würde(?:st|n|t)?$/.test(x)) ? rest.filter(helper).length === 1 ? 'would' : 'base' : 'base';
        // "Ich muss einkaufen und die Kinder abholen": the helper stands before "und". Without one it stays open who does it: "im Bett liegen und Bücher lesen".
        // "Wir sparen und erhalten damit den Turm": "damit" without a comma goes on with the same sentence, so this isn't the end.
        if (next && open.length && JOIN.test(before[0] || '')) return '';
        if (last && !have && !rest.includes('wir') && open.length && !sub) {
          const joined = JOIN.test(before[0] || ''), helped = open.some(x => helper(x) && !/^(?:wurde|wurdest|wurden|wurdet)$/.test(x));
          if (isPart && open.some(x => HAVE.has(x)) && !helped) return joined ? 'perfect' : '';
          // "Wir lassen alles liegen und gehen": lassen alone says nothing about what follows.
          if (helped) return joined && !open.some(x => /^würde/.test(x)) && open.some(x => helper(x) && !/^l(?:asse|äss|ieß)/.test(x)) ? 'base' : '';
          if (joined && before.at(-1) !== 'sie' && !(START.test(open[0]) && !MAIN.test(open[0]))) return '';
        }
        if (have) return !isPart && last && rest.some(x => /^(?:bin|bist|ist|sind|seid|war|waren)$/.test(x)) ? 'base' : '';      // "er ist einkaufen"
        if (last && p > 0 && rest.some(x => GO.test(x))) return 'base';
        return we ? 'present' : '';                                           // not sure: no piece
      }
      const match = keys.filter((k, j) => sets[j].has(w));
      if (!match.length && rest.includes('ich') && sets[0].has(w + 'e')) return 'present';                       // "ich hab", "ich geh"
      if (match.length < 2) return match[0] === 'past' && describes(w, c, p, raw, from) ? '' : match[0] || '';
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
      const full = line || words.join(' '), x = clauseOf(full, words, i), sign = endOf(full, words, i);
      if (de) {
        const { c, p, raw, open } = x, mine = new Set(at.map(j => j - x.from)), keep = c.map((_, k) => k).filter(k => k === p || !mine.has(k) || /^(?:dich|dir|euch|mich|mir)$/.test(c[k]));
        const own = raw ? raw.slice(x.from, x.from + c.length) : null;
        key = g.LombVerb.command({ w, c: keep.map(k => c[k]), p: keep.indexOf(p), raw: own && keep.map(k => own[k]), caps: full !== full.toLowerCase() && /\p{Ll} \p{Lu}/u.test(full), open, sign, f: more, v, root, particle, reflex });
        if (key === null) key = german(w, words, at, i, full);
        const rest = c.filter((_, k) => !mine.has(k) && k !== p);
        if (!key && more.own.has(w)) key = 'would';
        // hatte or war with the participle. "War geschlossen" says how it was: no piece. "Hätte gewartet", "wäre gegangen" count as would.
        if (key === 'perfect') {
          const has = rest.filter(y => HAVE.has(y)), is = /^(?:bin|bist|ist|sind|seid|sein)$/, had = has.filter(y => /^(?:hatte|war)/.test(y));
          const would = has.filter(y => /^(?:hätt|wär)/.test(y));
          // "Er hätte gelesen und nichts gesagt": the helper stands before "und".
          if (rest.some(y => /^würde/.test(y)) || !has.length && JOIN.test(c[0]) && open.some(y => /^(?:hätt|wär|würd)/.test(y))) key = '';
          else if (would.length) key = has.length === would.length && !rest.some(helper) && (would.every(y => y.startsWith('hätt')) || rest.includes('worden') || g.LombVerb.usesSein(v, root, particle)) ? 'would' : '';
          else if (had.length) key = has.length > had.length ? '' : had.every(y => y.startsWith('hatte')) || rest.includes('worden') || g.LombVerb.usesSein(v, root, particle) ? 'pluperfect' : '';
          // "Der Laden ist geschlossen", "muss geschlossen sein": how it is. Only "ist gegangen" and "ist gebaut worden" say what happened.
          else if ((has.length ? has.every(y => is.test(y)) : rest.at(-1) === 'sein') && !rest.includes('worden') && !g.LombVerb.usesSein(v, root, particle)) key = '';
        }
      } else if ((key = g.LombVerb.spanishCommand({ w, c: x.c, p: x.p, sign, v, present: (simple[0] || '').split(' ')[0], subjunctive: sets[4] || new Set() }))) { /* said as a command */ }
      else if (w === v || w === base) key = 'base';
      else { const match = keys.filter((k, j) => sets[j].has(w)); if (match.length === 1) key = match[0]; }
      // A first-person ending with a third-person subject may be reported speech.
      if (de && key === 'present' && w.endsWith('e') && /^(er|sie|es|man)$/.test(words[i-1])) return;
      const piece = pieces.find(p => p.key === key);
      if (count) record(piece, text);
      // Who does it (since v0.93.0), also where the tense stays open (hablamos).
      const o = { w, line: full, words, i, x, key: piece ? key : '', v, root, more, sets, sign, nouns: nouns || {}, verbs: data.verbs };
      const who = de ? g.LombPerson.german({ ...o, part: sets[2].has(w) && key !== 'base', plural }) : g.LombPerson.spanish(o);
      if (count) record(people.find(p => p.key === who), text);
      return { text, box: piece ? key : '', who };
    }
    return { pieces, people, hit };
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
  // amigo has amigas and amigos: its own is amigos. californio, with only californias in the list, gets none.
  const bare = w => w.normalize('NFD').replace(/\u0301/g, '');
  function spanishPlural(base, plurals) {
    const b = bare(base), want = b.endsWith('z') ? b.slice(0, -1) + 'ces' : b + (/[aeiou]$/.test(b) ? 's' : 'es');
    return plurals.find(p => bare(p) === want) || plurals.find(p => !/as$/.test(p) || /as?$/.test(base)) || '';
  }

  const CASES = ['nom', 'acc', 'dat', 'gen'], THE = { m: 'der den dem des', f: 'die die der der', n: 'das das dem des', p: 'die die den der' };
  // German: two bars, singular and plural, each with its cases (since v0.91.0). The genitive is rare: it doesn't count. Which box a line fills says dashboard/noun_case.js.
  function noun(lang, base, gender, plurals, data, nouns) {
    const de = lang === 'de', cap = w => de ? w[0].toUpperCase() + w.slice(1) : w, name = cap(base);
    const same = data.same.has(base) && !(data.none?.has(base) && !plurals.length), plural = data.pl && Object.hasOwn(data.pl, base) ? data.pl[base] : (de ? plurals[0] : spanishPlural(base, plurals)) || (same ? base : de && gender === 'm' && ALONE.has(base) ? weakForm(base, '').replace(/herrn$/, 'herren') : '');
    if (!de) {
      const pieces = [make('singular', name), ...(plural ? [make('plural', plural)] : [])];
      const hit = (text, words, at, count = true) => {
        const w = text.toLowerCase(), own = plurals.find(p => p === w) || w === plural && plural !== base, piece = pieces.find(p => p.key === (own ? 'plural' : w === base ? 'singular' : ''));
        if (count) record(piece, text);
        return { text: typeof own === 'string' && own !== plural ? own : piece ? piece.example : text, box: piece?.key || '' };
      };
      return pieces.length < 2 ? null : { pieces, hit, noun: true };
    }
    const adj = gender !== 'm' && ADJ.test(base), weak = gender === 'm' ? weakForm(base, plural) : '';
    const gens = new Set(gender === 'f' || !nouns ? [] : ['s', 'es', 'ses', 'ns', 'ens'].map(x => base + x).filter(w => Object.hasOwn(nouns, w) && (nouns[w].split('-')[1] || '').replace('?', '').toLowerCase() === base));
    // des Glaubens, des Namens; and for a word whose genitive isn't in the list: -s, but not after s, x or z (Rhythmus, Bus: left open).
    const genitive = gender === 'f' ? base : weak ? weak + (/(?:name|glaube|gedanke|buchstabe|friede|wille|funke|same|haufe)$/.test(base) ? 's' : '') : [...gens][0] || (/[sxzß]$/.test(base) ? '' : base + 's');
    const dat = p => p + (/[ns]$/.test(p) || /[aiou]$/.test(p) ? '' : 'n');
    const box = (number, c, k, form) => Object.assign(make(number[0] + '.' + c, form && THE[number === 'plural' ? 'p' : gender].split(' ')[k] + ' ' + cap(form)), { group: number, case: c, the: THE[number === 'plural' ? 'p' : gender].split(' ')[k], minor: c === 'gen' });
    const pieces = CASES.map((c, k) => box('singular', c, k, adj && k > 1 ? base + 'n' : k === 3 ? genitive : weak && k ? weak : base));
    if (plural) pieces.push(...CASES.map((c, k) => box('plural', c, k, k === 2 ? dat(plural) : plural)));
    function hit(text, words, at, count = true, prefix = '', line = '') {
      const w = text.toLowerCase(), full = line || (prefix || words.slice(0, at[0]).join(' ') + ' ') + text, own = plurals.find(p => p === w) || plurals.find(p => p + 'n' === w) || plural;
      const got = g.LombCase.read({ line: full, words: line ? words : g.LombHeard.words(full).map(x => x.toLowerCase()), i: at[0], gender, forms: { base, plural: own, weak, adj, gens }, nouns, verbs: data.verbs });
      const piece = got.case && pieces.find(p => p.key === got.number[0] + '.' + got.case);
      if (!piece) return { text, box: (got.number[0] || '') + '.?' };
      if (count) record(piece, got.cue);
      // Two plurals (Worte, Wörter): each under its own form.
      return { text: piece.group === 'plural' && own !== plural ? piece.the + ' ' + cap(w) : piece.example || piece.the + ' ' + cap(w), box: piece.key };
    }
    return { pieces, hit, noun: true, groups: plural ? ['singular', 'plural'] : ['singular'] };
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
