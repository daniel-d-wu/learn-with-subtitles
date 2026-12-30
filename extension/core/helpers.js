// What werden, würde, hätte, wäre and könnte do in this line (since v0.49.0): "wird müde" = becomes, "wird gemacht" = is being done,
// "wird es machen" = will do, "würde es kaufen" = would buy. Spanish: haría, sería, tendría. Runs in the background worker.
// Shown as the first line of the hover box. Nothing is guessed: if the line does not show clearly which one it is, the answer is null
// and the box stays as it was.
//
// create(dict, levels).here(lang, word, line, at, continues, to, local) -> Promise of { text, unreal, pair } or null
//   to = the user's language; local(use) -> Promise of the verb's meaning in that language, or null
//   unreal: "(not real)" goes after the text; pair = the places of the helper and its verb in the line
(function (g) {
  'use strict';
  const set = s => new Set(s.split(' ')), lc = w => w.toLowerCase();
  const NOW = set('werde wirst wird werdet werden'), PAST = set('wurde wurdest wurden wurdet'), WOULD = set('würde würdest würden würdet'),
    HAVE = set('hätte hättest hätten hättet'), BE = set('wäre wärst wärest wären wärt wäret'), COULD = set('könnte könntest könnten könntet');
  const MODAL = set('kann kannst können könnt konnte konntest konnten konntet könnte könntest könnten könntet muss musst müssen müsst musste mussten müsste müssten ' +
    'soll sollst sollen sollt sollte sollten solltest will willst wollen wollt wollte wollten darf darfst dürfen dürft durfte durften dürfte dürften mag mögen möchte möchtest möchten');
  const TWO = set('können müssen sollen wollen dürfen mögen lassen haben gehen bleiben lernen');          // "wird machen können", "schwimmen gehen": two verbs, no short name
  const WITH_SEIN = set('gehen kommen fahren laufen fliegen reisen bleiben sein werden passieren geschehen sterben fallen steigen springen schwimmen wachsen aufstehen einschlafen aufwachen verschwinden gelingen begegnen folgen');
  const ADJECTIVE = set('bekannt berühmt beliebt verrückt erwachsen betrunken verliebt vertraut bewusst erfahren');      // participles by their looks
  const SAID = /(^|[^\p{L}])(sag(t|te|ten|en|e)|gesagt|mein(t|te|ten)|gemeint|dachte|dachten|gedacht|glaubte|wusste|erzählte?|fragte|ob)(?!\p{L})/iu;
  const PREP = /^(in|im|ins|an|am|ans|auf|bei|beim|mit|nach|von|vom|vor|aus|für|um|über|unter|durch|gegen|ohne|bis|seit|hinter|neben|zwischen|während|wegen)$/;

  // ---------- the verb in the user's language ----------
  const OWN = { __proto__: null, 'de machen': 'do', 'de tun': 'do', 'de sein': 'be', 'de haben': 'have', 'de benutzen': 'use', 'de nutzen': 'use', 'de prüfen': 'check', 'de bebauen': 'build on', 'es hacer': 'do', 'es ser': 'be', 'es estar': 'be', 'es tener': 'have', 'es decir': 'say', 'es ir': 'go', 'es venir': 'come' };
  // The passive: verbs whose first meaning with an object is another one than the dictionary's order says, and verbs that keep theirs ("es wird abgestimmt").
  const OBJECT = { __proto__: null, 'de annehmen': 'accept' }, STAYS = new Set(['de abstimmen', 'de achten', 'es rezar']);
  const OWN_IN = { __proto__: null, 'es stimmen': 'ser correcto', 'es sein': 'ser', 'es haben': 'tener', 'es machen': 'hacer', 'es tun': 'hacer' };       // the user's language, the verb
  const PARTICIPLE = Object.assign(Object.create(null), Object.fromEntries(('be been,beat beaten,become become,begin begun,bend bent,bet bet,bite bitten,blow blown,break broken,bring brought,build built,burst burst,buy bought,' +
    'catch caught,choose chosen,come come,cost cost,cut cut,deal dealt,dig dug,do done,draw drawn,drink drunk,drive driven,eat eaten,fall fallen,feed fed,feel felt,fight fought,find found,flee fled,fly flown,forbid forbidden,' +
    'forget forgotten,forgive forgiven,freeze frozen,get got,give given,go gone,grow grown,hang hung,have had,hear heard,hide hidden,hit hit,hold held,hurt hurt,keep kept,know known,lay laid,lead led,leave left,lend lent,let let,lie lain,light lit,lose lost,' +
    'make made,mean meant,meet met,pay paid,put put,quit quit,read read,ride ridden,ring rung,rise risen,run run,say said,see seen,seek sought,sell sold,send sent,set set,sew sewn,shake shaken,shine shone,shoot shot,show shown,shut shut,sing sung,' +
    'sink sunk,sit sat,sleep slept,slide slid,speak spoken,spend spent,spin spun,split split,spread spread,stand stood,steal stolen,stick stuck,strike struck,swear sworn,sweep swept,swim swum,swing swung,take taken,teach taught,tear torn,' +
    'tell told,think thought,throw thrown,understand understood,wake woken,wear worn,weep wept,win won,withdraw withdrawn,write written,overcome overcome,undo undone,rebuild rebuilt').split(',').map(x => x.split(' '))));
  const DOUBLE = /^(stop|plan|drop|ban|fit|grab|hug|rob|rub|ship|shop|skip|slip|step|tap|trap|trim|wrap|chat|admit|commit|permit|refer|prefer|occur|control|cancel|equip|nod|beg|plug|jog|mop|zip|sip|tip|chop|clap|pin|scan|stir)$/;
  // "build up" -> "built up"
  const done = v => {
    if (v === 'give birth') return 'born';
    const [w, ...rest] = v.split(' ');
    const p = PARTICIPLE[w] || (DOUBLE.test(w) ? w + w.slice(-1) + 'ed' : /e$/.test(w) ? w + 'd' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ied' : w + 'ed');
    return [p, ...rest].join(' ');
  };
  const ES_STEM = { __proto__: null, hacer: 'har', decir: 'dir', poder: 'podr', poner: 'pondr', querer: 'querr', saber: 'sabr', salir: 'saldr', tener: 'tendr', venir: 'vendr', haber: 'habr', caber: 'cabr', valer: 'valdr' };
  const ES_DONE = { __proto__: null, hacer: 'hecho', decir: 'dicho', ver: 'visto', poner: 'puesto', escribir: 'escrito', volver: 'vuelto', abrir: 'abierto', romper: 'roto', morir: 'muerto', cubrir: 'cubierto', resolver: 'resuelto', describir: 'descrito', descubrir: 'descubierto', devolver: 'devuelto' };
  const esVerb = v => { const [w, ...rest] = v.split(' '), self = /[aeií]rse$/.test(w), inf = self ? w.slice(0, -2) : w; return /[aeií]r$/.test(inf) ? { inf, self, rest: rest.length ? ' ' + rest.join(' ') : '' } : null; };
  const esDone = x => (ES_DONE[x.inf] || (/ar$/.test(x.inf) ? x.inf.slice(0, -2) + 'ado' : /[aeo][eií]r$/.test(x.inf) ? x.inf.slice(0, -2) + 'ído' : x.inf.slice(0, -2) + 'ido')) + x.rest;

  // kind: what the helper does; v: the verb, one meaning, in language `to`; be: am, is, are, was, were.
  function say(to, kind, v, be) {
    if (to === 'en') {
      switch (kind) {
        case 'becomes': return be === 'is' ? 'becomes' : 'become';
        case 'became': return 'became';
        case 'would become': case 'to become': case 'would be': case 'would like': return kind;
        case 'would have': return kind;
        case 'passive': return `${be} being ${done(v)}`;
        case 'was': return `${be} ${done(v)}`;
        case 'will be': case 'would be done': case 'could be': case 'be': case 'to be': return `${kind === 'would be done' ? 'would be' : kind} ${done(v)}`;
        case 'will': case 'would': case 'could': case 'should': case 'would like to': return `${kind} ${v}`;
        case 'would have done': return `would have ${done(v)}`;
        case 'there would be': return kind;
      }
      return null;
    }
    if (to === 'es') {
      const fixed = { becomes: 'se vuelve; se hace', became: 'se volvió; se hizo', 'would become': 'se volvería', 'to become': 'volverse; hacerse', 'would be': 'sería; estaría', 'would have': 'tendría', 'would like': 'querría' }[kind];
      if (fixed) return fixed;
      const x = v && esVerb(v);
      if (!x) return null;
      const se = x.self ? 'se ' : '';
      switch (kind) {
        case 'passive': return x.self ? null : `es ${esDone(x)}`;
        case 'was': return x.self ? null : `fue ${esDone(x)}`;
        case 'will be': case 'would be done': case 'could be': case 'be': case 'to be':
          return x.self ? null : `${{ 'will be': 'será', 'would be done': 'sería', 'could be': 'podría ser' }[kind] || 'ser'} ${esDone(x)}`;
        case 'will': return `va a ${v}`;
        case 'would like to': return `querría ${v}`;
        case 'could': return `podría ${v}`;
        case 'would': return `${se}${ES_STEM[x.inf] || x.inf.replace(/ír$/, 'ir')}ía${x.rest}`;
        case 'would have done': return `${se}habría ${esDone(x)}`;
      }
      return null;
    }
    if (to === 'de') {
      const fixed = { 'would be': 'wäre', 'would have': 'hätte', 'would like': 'würde gern', 'there would be': 'es gäbe' }[kind];
      if (fixed) return fixed;
      return v && /n$/.test(v.split(' ').pop()) && { would: `würde ${v}`, could: `könnte ${v}`, should: `sollte ${v}` }[kind] || null;
    }
    return null;
  }

  function create(dict, levels) {
    const probe = async (lang, w) => (await dict.probe(lang, w)) || [];
    const isAdjective = async w => ADJECTIVE.has(w) || (await probe('de', w)).some(u => u[1] === 'adjective');
    // The verb a word is, as an infinitive and as a participle.
    async function formsOf(token) {
      const w = lc(token), l = token === w ? (await probe('de', w)).filter(u => u[1] === 'verb') : [];
      const r = await dict.lookup('de', w, '', false, 5), whole = !l.length && token === w && r.found && r.uses.find(u => u.pos === 'verb');     // "umgezogen": not every one has its own line
      const adjective = (await probe('de', w)).some(u => u[1] === 'adjective' && u[4]);                        // jungen: of jung, not "to give birth"
      const inf = !adjective && l.find(u => u[0] === w && u[2]), part = l.find(u => u[5] === 'past participle' || !u[2] && u[4] !== w && (/^(be|ver|er|ent|emp|zer|miss|ge).*(t|en)$/.test(w) || /.iert$/.test(w)));
      const base = part ? part[4] : whole && whole.tag === 'past participle' ? whole.base : null;
      const same = !!inf && /^(be|ver|er|ent|emp|zer|miss|über|unter|wider)/.test(w) && !!(await probe('de', w)).some(u => u[1] === 'adjective' || u[5] === 'past participle') || /^(vergessen|bekommen|erhalten|verlassen|gefallen|behalten|betreten|erfahren|vergeben|verraten|enthalten|empfangen|entlassen|überfahren|unterhalten)$/.test(w);
      return { inf: inf || same ? w : null, part: ADJECTIVE.has(w) ? null : base || (same ? w : null) };
    }

    async function german(word, line, at, continues) {
      const c = g.LombReflexive.clauseOf(line, at), { tokens, words, first, last } = c, w = words[at], tok = i => tokens[i][0];
      if (tok(at) !== w && at > first) return null;                                                      // die Würde
      const open = continues && last === words.length - 1;                                                // the verb may still come in the next line
      const ends = line.slice(tokens[last].index + tok(last).length).trim()[0] === '?';
      const unreal = !ends && !SAID.test(line.slice(0, tokens[at].index));
      const plural = /en$/.test(w) || /t$/.test(w) && w !== 'wird', be = w === 'werde' ? 'am' : PAST.has(w) ? (/[nt]$/.test(w) ? 'were' : 'was') : plural ? 'are' : 'is';
      const forms = new Map();
      const form = async i => { if (!forms.has(i)) forms.set(i, i < first || i > last ? {} : await formsOf(tok(i))); return forms.get(i); };
      const hit = (kind, i, base, more = {}) => Object.assign({ kind, be, main: i, base, at: [at, i] }, more);
      const other = test => { for (let i = first; i <= last; i++) if (i !== at && test(words[i])) return i; return -1; };

      if (w === 'geworden') return (at > first && !(await form(at - 1)).part && (await isAdjective(words[at - 1]) || /^\p{Lu}/u.test(tok(at - 1)))) ? { kind: 'became', be: 'was', at: [at] } : null;
      if (w === 'worden') {
        const p = at > first && (await form(at - 1)).part, h = other(x => /^(ist|sind|bin|bist|seid|war|waren)$/.test(x));
        return p && h >= 0 ? hit('was', at - 1, p, { be: /^(sind|seid|waren|bist)$/.test(words[h]) ? 'were' : 'was', at: [at - 1, at] }) : null;
      }
      // "muss gemacht werden", "wird gemacht werden", "um gemacht zu werden", "will Arzt werden"
      if (w === 'werden' && at > first) {
        const zu = words[at - 1] === 'zu', before = at - (zu ? 2 : 1), h = other(x => MODAL.has(x) || NOW.has(x) || WOULD.has(x));
        if (zu || h >= 0 && (at === last || h === last)) {
          if (before < first || h >= 0 && h === before) return null;
          const p = (await form(before)).part, x = h >= 0 ? words[h] : '', all = h >= 0 && !zu ? [h, before, at] : [before, at];
          if (p) return hit(zu ? 'to be' : NOW.has(x) ? 'will be' : WOULD.has(x) ? 'would be done' : COULD.has(x) ? 'could be' : 'be', before, p, { at: all });
          return zu && (await isAdjective(words[before]) || /^\p{Lu}/u.test(tok(before))) ? { kind: 'to become', at: [at] } : null;
        }
      }

      // The verb stands at the end of the clause, or right before the helper ("…, dass es gemacht wird").
      const end = at === last ? at - 1 : last;
      if (end < first) return null;
      const f = await form(end), near = await form(end - 1), two = TWO.has(words[end]) && end - 1 >= first && end - 1 !== at && !!(near.inf || near.part) && !/^(in|am|im|ins)$/.test(words[end - 1]);
      const zu = words[end - 1] === 'zu' || words[end] === 'zu';
      // No other verb in the clause: a verb in the middle ("Das wird gemacht in Berlin") is not clear.
      const alone = async () => { for (let i = first; i <= last; i++) { if (i === at || g.LombReflexive.NO_VERB.has(words[i])) continue; if (MODAL.has(words[i]) || NOW.has(words[i]) || /^(zu|haben|sein|worden|geworden)$/.test(words[i])) return false; const x = await form(i); if ((x.inf || x.part) && !(await isAdjective(words[i]) && !x.part)) return false; } return true; };
      // "müde", "Lehrer", "zum Problem": what somebody becomes. "Das wird toll" is more a "will be".
      const what = async () => {
        if (other(x => /^(das|dies|was|wie|so|nichts)$/.test(x)) >= 0) return false;
        if (/^\p{Lu}/u.test(tok(end))) { for (let i = end - 1; i >= first && i > end - 4 && i !== at; i--) if (PREP.test(words[i])) return false; if (at === last) return end > first; const who = i => /^(ich|du|er|sie|es|wir|ihr|man|wer)$/.test(words[i] || ''); for (let i = first; i <= at + 1 && i < end; i++) if (i !== at && (who(i) || i < at && i > first && /^\p{Lu}/u.test(tok(i)))) return true; return false; }        // "Dann wird unsere Stadt …": the subject, not what it becomes
        return (await probe('de', words[end])).some(u => u[1] === 'adjective' && u[0] === words[end]) && !NOT_WHAT.has(words[end]);
      };
      if (two || zu) return null;
      if (NOW.has(w)) {
        if (words[end] === 'werden' && at !== end) return near.part ? hit('will be', end - 1, near.part, { at: [at, end - 1, end] }) : null;
        if (f.inf && f.part) return null;                                                                 // "wird vergessen": will forget, is forgotten
        if (f.inf) return hit('will', end, f.inf);
        if (f.part) return hit('passive', end, f.part);
        return !open && await alone() && await what() ? { kind: 'becomes', be, at: [at] } : null;
      }
      if (PAST.has(w)) return f.part ? hit('was', end, f.part) : !f.inf && !open && await alone() && await what() ? { kind: 'became', be, at: [at] } : null;
      if (WOULD.has(w)) {
        if (words[end] === 'werden') return near.part ? hit('would be done', end - 1, near.part, { at: [at, end - 1, end], unreal }) : null;
        return f.inf ? other(x => /^gerne?$/.test(x)) >= 0 && !ends ? hit('would like to', end, f.inf) : hit('would', end, f.inf, { unreal }) : null;
      }
      if (COULD.has(w)) return words[end] === 'werden' ? (near.part ? hit('could be', end - 1, near.part, { at: [at, end - 1, end] }) : null) : f.inf ? hit('could', end, f.inf) : null;
      if (HAVE.has(w) || BE.has(w)) {
        if (f.part && !(f.inf && words[end] !== f.part)) {
          const sein = [...WITH_SEIN].some(b => f.part === b || f.part.endsWith(b) && g.LombLemmaDe.PARTICLES.has(f.part.slice(0, -b.length)));
          return HAVE.has(w) ? hit('would have done', end, f.part, { unreal }) : sein ? hit('would have done', end, f.part, { unreal }) : null;
        }
        if (f.inf || open || !(await alone())) return null;
        if (HAVE.has(w)) return other(x => /^(gern|gerne|lieber|liebsten)$/.test(x)) >= 0 ? { kind: 'would like', at: [at] } : { kind: 'would have', unreal, at: [at] };
        return { kind: 'would be', unreal, at: [at] };
      }
      return null;
    }

    async function spanish(word, line, at) {
      const tokens = [...line.matchAll(g.LombHeard.WORD_RE)], words = tokens.map(m => lc(m[0]));
      if (words[at] !== lc(word)) return null;
      const u = (await probe('es', words[at])).find(x => x[1] === 'verb' && x[5] === 'conditional');
      if (!u) return null;
      const joined = i => i + 1 < words.length && !/[.,;:!?…()"“”«»]/u.test(line.slice(tokens[i].index + tokens[i][0].length, tokens[i + 1].index));
      const rest = line.slice(tokens[at].index), mark = rest.search(/[.!?…]/), asks = mark >= 0 && rest[mark] === '?';
      const unreal = !asks && !words.slice(Math.max(0, at - 5), at).includes('que');                     // "Dijo que vendría" is no "not real"
      const next = joined(at) ? words[at + 1] : '', after = next ? await probe('es', next) : [];
      const inf = after.find(x => x[1] === 'verb' && x[0] === next && x[2] && /[aeií]r(se)?$/.test(next)), part = after.find(x => x[1] === 'verb' && x[5] === 'past participle');
      const base = u[4];
      if (base === 'haber') return part ? { kind: 'would have done', main: at + 1, base: part[4], unreal, at: [at, at + 1] } : !next || next === 'que' || after.some(x => x[1] === 'verb') && !after.some(x => x[1] === 'noun') ? null : { kind: 'there would be', unreal, at: [at] };
      if (base === 'poder' || base === 'deber') return inf ? { kind: base === 'poder' ? 'could' : 'should', main: at + 1, base: next, at: [at, at + 1] } : null;
      if (base === 'gustar' || base === 'querer') return base === 'querer' || /^(me|te|le|les|nos|os)$/.test(words[at - 1] || '') ? { kind: 'would like', at: [at] } : null;
      if (base === 'ser' || base === 'estar') return { kind: 'would be', unreal, at: [at] };
      if (base === 'tener') return next === 'que' ? null : { kind: 'would have', unreal, at: [at] };
      return { kind: 'would', main: at, base, unreal, at: [at] };
    }

    async function here(lang, word, line, at, continues, to, local) {
      if (!line || (lang !== 'de' && lang !== 'es') || lang === to) return null;
      const words = g.LombHeard.words(line).map(lc), w = lc(String(word));
      if (!Number.isInteger(at)) { at = words.indexOf(w); if (at < 0 || at !== words.lastIndexOf(w)) return null; }
      if (words[at] !== w) return null;
      if (lang === 'de' && ![NOW, PAST, WOULD, HAVE, BE, COULD].some(s => s.has(w)) && w !== 'worden' && w !== 'geworden' || lang === 'es' && !/r[ií]a(s|n|mos|is)?$/.test(w)) return null;
      const hit = await (lang === 'de' ? german(word, line, at, !!continues) : spanish(word, line, at));
      if (!hit) return null;
      let v = null;
      if (hit.base) {
        const verb = await verbIn(lang, words, line, hit, continues, to, local);
        if (!verb || !verb.v) return null;
        if (verb.use.pair) hit.at = hit.at.concat(verb.use.pair);
        v = verb.v;
      }
      const text = say(to, hit.kind, v, hit.be);
      return text ? { text, unreal: !!hit.unreal, pair: [...new Set(hit.at)].sort((a, b) => a - b) } : null;
    }
    // "gekocht" has an entry of its own in the dictionary (slang) that hides the verb: then the verb is looked up by its base word.
    async function ofBase(lang, word, base) {
      const r = await dict.lookup(lang, base, ''), u = r.found && r.uses.find(x => x.pos === 'verb' && (x.base || x.word) === base);
      return u ? Object.assign({}, u, { word, base }) : null;
    }
    // The meanings of a verb for the passive: first the one that takes an object ("die Heizung wird gewartet": to maintain, not to wait).
    // Never one with sich; and is the first sense of the dictionary without an object, the meaning that fits the first sense with one.
    function withObject(lang, use) {
      const list = use.list, base = lang + ' ' + (use.base || use.word);
      if (!list || list.length < 2 || STAYS.has(base)) return list;
      const labels = x => (/^\(([^()]*)\)/.exec(x) || [])[1] || '', self = x => /^\((sich|se)\)/.test(x), takes = x => /(^|[ ,])transitive/.test(labels(x));
      const plain = x => x.replace(/\([^)]*\)/g, ' ').toLowerCase().match(/[a-z]{3,}/g) || [];
      const senses = use.senses || [];
      let n = OBJECT[base] ? list.findIndex(x => plain(x).includes(OBJECT[base])) : -1;
      if (n < 0 && /intransitive|reflexive/.test(labels(senses[0] || '')) && !takes(senses[0]))
        for (const x of senses.filter(x => takes(x) && !/rare|obsolete|archaic|dated|reflexive|slang/.test(labels(x)))) {
          const words = new Set(plain(x).filter(w => !/^(the|for|with|something|someone|from|into)$/.test(w)));
          if ((n = list.findIndex(y => !self(y) && plain(y).some(w => words.has(w)))) >= 0) break;
        }
      if (n < 0) n = list.findIndex(x => !self(x));
      return n > 0 ? [list[n], ...list.filter((_, i) => i !== n)] : list;
    }
    // The verb at hit.main as the box shows it in this line, with sich and its particle, and v: one meaning of it in the user's language, or null.
    async function verbIn(lang, words, line, hit, continues, to, local) {
        let v = null;
        const r = await dict.lookup(lang, words[hit.main], line, false, 5, hit.main, !!continues), all = r.found ? r.uses.filter(u => u.pos === 'verb') : [];
        const use = all.find(u => u.pair) || all.find(u => (u.base || u.word) === hit.base) || await ofBase(lang, words[hit.main], hit.base);
        if (!use) return null;
        const passive = hit.kind === 'w' || hit.kind === 'b', listed = (await dict.withList(lang, [use]))[0];
        if (passive) use.list = listed.list = withObject(lang, listed);
        const first = s => String(s && s.list ? s.list[0] : s && s.gloss || s || '').replace(/\([^)]*\)/g, ' ').split(/[;,/]/)[0].replace(/\s+/g, ' ').trim();
        if (to === 'en') v = !use.pair && OWN[lang + ' ' + hit.base] || first(listed).replace(/^to /, '');
        else { const own = !use.pair && OWN_IN[to + ' ' + hit.base], m = own ? null : await local(use); v = own || m && first(m.short); }
        if (!v || !/^\p{Ll}[\p{L}' -]*$/u.test(v) || v.split(' ').length > 3 || /^(an?|the|of|be able)\b/.test(v) || /^(can|may|must|will|would|should|could)\b/.test(v)) v = null;
        return { use, v };
    }
    return { here, formsOf, verbIn, withObject, ofBase };
  }
  const NOT_WHAT = set('nächste nächsten letzte letzten erste ersten neu richtig genau natürlich sicher bestimmt wahrscheinlich möglich weiter einzeln extra leicht direkt schnell gerade täglich');
  g.LombHelpers = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
