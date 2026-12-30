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
  function governed(prefix, before) {
    const clause = prefix.toLowerCase().split(/[,.!?;:\n]|\b(?:aber|denn|sondern|dass|weil|wenn|obwohl)\b/).at(-1);
    return (prefix ? clause.match(/\p{L}+/gu) || [] : before).some(helper);
  }
  const aux = new Set(['haben','sein','werden'].flatMap(v => [v, ...irregular[v].join(' ').split(' ')]));
  const subjects = /^(ich|du|er|sie|es|wir|ihr|man|das|wer|jemand|niemand)$/;
  const make = (key, example, hint) => ({ key, example, hint, counts: new Map() });
  function record(piece, label) {
    if (piece) piece.counts.set(label, (piece.counts.get(label) || 0) + 1);
  }

  function verb(lang, base, data, split) {
    const de = lang === 'de', v = g.LombFamily.plain(base);
    const particle = de && (split || g.LombFamily.separable(v, x => Object.hasOwn(data.verbs, x))).split(' … ')[1];
    const root = particle && v.startsWith(particle) ? v.slice(particle.length) : v;
    const forms = x => Object.hasOwn(irregular, x) && de ? irregular[x] : Object.hasOwn(data.verbs, x) ? data.verbs[x] : null;
    const all = forms(v), simple = forms(root) || all;
    if (!simple) return null;
    const keys = de ? ['present','past','perfect','would'].slice(0, simple.length) : ['present','past','imperfect','perfect','subjunctive'];
    const sets = keys.map((key,i) => new Set([simple[i], all?.[i]].filter(Boolean).join(' ').split(' ').filter(Boolean)));
    const pieces = [make('base', base), ...keys.map((key,i) => {
      const part = key === 'perfect', word = ((part ? all : simple)?.[i] || '').split(' ')[0];
      const reflex = base !== v;
      const example = !word ? '' : de ? word + (reflex ? ' sich' : '') + (particle && !part ? ' … ' + particle : '') : (reflex ? 'se ' : '') + word;
      return make(key, example);
    })];
    function hit(text, words, at, count = true, prefix = '') {
      const i = at.find(j => !/^(sich|mich|mir|dich|dir|uns|euch|me|te|se|nos|os)$/.test(words[j]));
      let w = words[i]?.replace(/['’]s$/, '');
      if (!w) return;
      if (de) w = g.LombFamily.full(w, v);                                   // raussticht: heraussticht
      const before = words.slice(Math.max(0,i-3), i), near = [...before, ...words.slice(i+1,i+3)];
      let key;
      if (w === v || w === base || w === root || particle && w === particle + 'zu' + root) {
        key = de && !before.includes('zu') && near.some(x => /^(wir|sie)$/.test(x)) && !governed(prefix, before) && !words.slice(i+1,i+3).some(helper) ? 'present' : 'base';
      } else {
        const match = keys.filter((k,j) => sets[j].has(w));
        if (match.length === 1) key = match[0];
        else if (de && match.includes('perfect') && match.includes('present')) {
          if (words.some(x => aux.has(x))) key = 'perfect';
          else if (near.some(x => subjects.test(x) && !/^(ich|du|wir)$/.test(x))) key = 'present';
        }
      }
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

  function noun(lang, base, gender, plurals, same) {
    const de = lang === 'de', name = de ? base[0].toUpperCase() + base.slice(1) : base;
    const labels = { m:['der','den','dem'], f:['die','der'], n:['das','dem'] };
    const cases = { m:['nom','acc','dat'], f:['nomAcc','dat'], n:['nomAcc','dat'] };
    const pieces = de ? labels[gender].map((k,i) => make(k, k + ' ' + name, cases[gender][i])) : [make('singular', name)];
    const plural = plurals[0] || (same ? base : '');
    if (plural) pieces.push(make('plural', de ? 'die ' + plural[0].toUpperCase() + plural.slice(1) : plural));
    if (pieces.length < 2) return null;
    function hit(text, words, at, count = true, prefix = '') {
      const i = at[0], w = text.toLowerCase();
      let key = plurals.includes(w) || de && plurals.some(p => p + 'n' === w) || same && w === base + 'n' ? 'plural' : !de && w === base ? 'singular' : '';
      let cue = '';
      // Weak masculine nouns share their oblique singular with the plural.
      const weak = de && gender === 'm' && plurals.includes(w) && (w === base + 'n' || w === base + 'en');
      if (weak) key = '';
      if (!key && de && i >= 0) {
        const number = prefix.match(/(?:^|\s)(\d+)\s*$/);
        if ((same || weak) && number && Number(number[1]) > 1) { key = 'plural'; cue = number[1]; }
        for (let j = i-1; !key && j >= 0 && j >= i-3; j--) {
          const a = words[j];
          if (weak && a === 'den') {
            if (!/^(mit|von|aus|bei|zu|nach|seit|gegenüber)$/.test(words[j-1])) return text;
            key = 'plural';
          } else if ((same || weak) && pluralCue.test(a)) key = 'plural';
          else key = article(gender, a);
          if (key) cue = a;
          else if (!/(e|en|em|er|es|sehr|ganz|wirklich)$/.test(a) || /^(haben|werden|waren|sind|sie|heute)$/.test(a)) break;
        }
      }
      if (weak && !key) key = 'plural';
      const piece = pieces.find(p => p.key === key);
      if (count) record(piece, cue || text);
      return piece ? piece.example : text;
    }
    return { pieces, hit, noun: true };
  }

  function create(lang, base, gender, plurals, data, split) {
    if (!data || !base) return null;
    if (/^[mfn]$/.test(gender)) return noun(lang, base, gender, plurals, data.same.has(base));
    return gender ? null : verb(lang, base, data, split);
  }
  g.LombBar = { create };
})(globalThis);
