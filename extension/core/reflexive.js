// Reflexive verbs: which verb does a pronoun belong to? "Ich ziehe mich schnell um." -> ziehe + mich + um = sich umziehen.
// Rules about the line only; core/dict.js brings the dictionary and builds the reading. Nothing is guessed: if the pronoun does not
// match the subject, or two verbs could own it, the answer is null and everything stays as it was.
//
// German: de(line, word, at, continues, D) -> Promise of { base, pronoun, kind, pair } or null
//   D = { verbs(word, the word before, the word after) -> [{ base, form, adj }] (adj: mostly an adjective, "interessiert"), reflexive(base) -> [accusative, dative] | null, exists(base) -> is it a verb? }
//       form = "finite" | "participle" | "infinitive" | "zu" (umzuziehen)
//   kind = "a" (mich, dich) | "d" (mir, dir) | "" (sich, uns, euch: either); pair = the places of all pieces in the line, in order
// Spanish: "me acuerdo" -> acordarse; see es() below.
(function (g) {
  'use strict';
  const set = s => new Set(s.split(' '));

  // ---------- German ----------
  const SUBJECT = { __proto__: null, mich: 'ich', mir: 'ich', dich: 'du', dir: 'du', uns: 'wir', euch: 'ihr' };       // sich fits every other subject
  const KIND = { __proto__: null, mich: 'a', dich: 'a', mir: 'd', dir: 'd' };
  const NOMINATIVE = set('ich du er wir ihr man wer');                                             // sie, es and das can be objects too
  // Forms of haben, sein, werden and the modals: the pronoun belongs to the main verb ("Ich muss mich beeilen").
  const HELPERS = set('habe hab hast hat haben habt hatte hattest hatten hattet hätte hättest hätten hättet gehabt bin bist ist sind seid war warst waren wart ' +
    'wäre wärst wären wärt sei seien gewesen werde wirst wird werden werdet wurde wurdest wurden wurdet würde würdest würden würdet worden geworden ' +
    'kann kannst können könnt konnte konntest konnten konntet könnte könntest könnten könntet muss musst müssen müsst musste musstest mussten mussten müsste müsstest müssten ' +
    'soll sollst sollen sollt sollte solltest sollten solltet will willst wollen wollt wollte wolltest wollten wolltet darf darfst dürfen dürft durfte durftest durften ' +
    'dürfte dürftest dürften mag magst mögen mögt mochte mochtest mochten möchte möchtest möchten möchtet');
  const PERFECT = set('habe hab hast hat haben habt hatte hattest hatten hattet hätte hättest hätten hättet bin bist ist sind seid war warst waren wart wäre wärst wären werde wirst wird werden werdet wurde wurdest wurden würde');
  // Words that start a new clause. Automatic captions have few commas.
  // "Ich habe damit nicht gerechnet": with it. "…, damit er kommt": so that, a new clause; then its subject comes next.
  const SO_THAT = /^(ich|du|er|sie|es|wir|ihr|man|das|der|die|ein|eine|alle|alles|jeder|jede|jemand|niemand|keiner|nichts|sich|dies(e|er|es)|(mein|dein|sein|unser|euer|kein|ihr)e?|eure)$/;
  const OPENS = set('und oder sondern weil dass ob wenn obwohl bevor nachdem während sodass falls sobald solange indem');
  // aber and denn can also stand in the middle ("Was würdest du dir denn wünschen?"): only before a subject or an article.
  const STARTS = set('ich du er sie es wir ihr man das der die ein eine');
  // Words that look like a verb form but hardly ever are one.
  const NO_VERB = set('ich du er sie es wir ihr man mich dich sich uns euch mir dir ihm ihn ihnen der die das den dem des ein eine einen einem einer eines ' +
    'mein meine meinen meinem meiner dein deine deinen sein seine seinen seinem seiner ihre ihren ihrem ihrer unsere unser eure ' +
    'nicht nichts auch noch nur schon sehr mal eben halt gern gerne lieber weiter weit genau gerade gleich heute morgen gestern immer wieder ' +
    'so wie als wo was wer wann warum in im an am auf aus bei beim mit nach von vom vor zu zum zur um über unter durch für gegen ohne bis seit ' +
    'da dann dort hier jetzt mehr viel viele alle alles beide andere anderen anders etwas bisschen ganz ganze ganzen erst eher einfach sicher ' +
    'gut besser schlecht wohl schön schnell richtig wirklich eigentlich natürlich also ja nein doch bitte danke rein reine raus weg los');
  // The dictionary's reflexive meaning would mostly be wrong: fixed phrases ("sich Sorgen machen", "sich Zeit nehmen"), and "Ich versuche
  // mich …", where another verb owns the pronoun.
  const LIGHT = set('machen geben nehmen lassen tun haben sein werden bringen kommen gehen stehen versuchen arbeiten lieben');
  // The other half of a verb may only come in the next line: "stellt sich im Kurs …" (… vor).
  const LATER = 'ein an auf aus ab vor um zu zusammen zurück hin durch'.split(' ');

  // Subtitles often leave the subject on the line before: "… und freue mich auf den Kaffee". Without it only these count, by hand: with
  // others the same words can be an order about someone else ("Erinnere mich an Onkel Theo", "Melde mich krank", "Verlasse mich nicht", "Entschuldige mich").
  const CLEAR = set('freuen beeilen erkälten kümmern bedanken befinden bewerben entscheiden konzentrieren schämen verlieben verspäten weigern ' +
    'wundern sehnen auskennen ausruhen bemühen benehmen beschweren erholen interessieren irren trauen ' +
    'wehren fühlen vorstellen merken vornehmen');
  // The form says who it is: freue = ich, freust = du, and freuen = wir when the line starts with it ("und freuen uns").
  function clearWithout(c, p, hit) {
    const { words, first, last } = c, want = SUBJECT[words[p]], v = words[hit.f.i];
    if (!want || !/^(finite|infinitive)$/.test(hit.form) || !CLEAR.has(hit.base) || hit.base === 'trauen' && KIND[words[p]] === 'd') return false;     // "Traue mir!"
    if (hit.base === 'vorstellen' && (words[p] === 'mich' || last !== p + 1)) return false;     // only "stelle mir vor, …", not "Stelle mir den Kollegen vor!"
    for (let i = first; i <= last; i++) if (NOMINATIVE.has(words[i])) return false;
    const base = hit.f.verbs[0].base, stem = base.replace(/e?n$/, '');
    if (want === 'ich') return v === stem + 'e' || /[^e]e[rl]n$/.test(base) && v === base.replace(/e([rl])n$/, '$1') + 'e';
    if (want === 'du') return (v === stem + 'st' || v === stem + 'est') && !/[sßzx]$/.test(stem);
    return want === 'wir' && v === base && hit.f.i === p - 1 && !first && (!hit.f.i || hit.f.i === 1 && OPENS.has(words[0]));
  }

  // The words of the line, and the clause around one of them.
  function clauseOf(line, at) {
    const tokens = [...line.matchAll(g.LombHeard?.WORD_RE || /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)], words = tokens.map(m => m[0].toLowerCase());
    const particles = g.LombLemmaDe.PARTICLES;
    const cut = i => {                       // between word i and the next
      const a = tokens[i], b = tokens[i + 1];
      return /[.,;:!?…–—"„“”()]/u.test(line.slice(a.index + a[0].length, b.index)) || OPENS.has(words[i + 1]) || words[i + 1] === 'damit' && (SO_THAT.test(words[i + 2] || '') || /^\p{Lu}/u.test((tokens[i + 2] || [''])[0])) ||
        /^(aber|denn|also)$/.test(words[i + 1]) && STARTS.has(words[i + 2]) ||
        /^(als|wie)$/.test(words[i + 1]) && NOMINATIVE.has(words[i + 2]) || particles.has(words[i]) && i > 0 && NOMINATIVE.has(words[i + 1]);
    };
    let first = at, last = at;
    while (first > 0 && !cut(first - 1)) first--;
    while (last + 1 < words.length && !cut(last)) last++;
    return { tokens, words, first, last };
  }

  // Does the pronoun point back at the subject of its clause?
  function matches(c, p) {
    const { words, first, last } = c, pron = words[p], want = SUBJECT[pron];
    let subject = null;
    for (let i = p - 1; i >= first && !subject; i--) if (NOMINATIVE.has(words[i])) subject = words[i];
    for (let i = p + 1; i <= last && !subject; i++) if (NOMINATIVE.has(words[i])) subject = words[i];
    if (!want) return !/^(ich|du|wir)$/.test(subject || '');
    if (subject) return subject === want;
    // "… und ziehe mich um", "… und haben uns beeilt": the subject was said in the clause before.
    if ((want === 'ich' && /(e|bin)$/ || want === 'wir' && /(en|sind)$/ || /$^/).test(words[p - 1] || '') && p - 1 === first + 1 && OPENS.has(words[first])) {
      for (let i = first - 1; i >= 0; i--) if (NOMINATIVE.has(words[i])) return words[i] === want;
    }
    return false;
  }
  // "Beeil dich!", "Zieht euch um!": a command form, then the pronoun; no subject.
  function commands(c, p, base) {
    const { words, first, last } = c, pron = words[p], v = words[p - 1] || '';
    if (!/^(dich|dir|euch)$/.test(pron) || p === first) return false;
    for (let i = first; i <= last; i++) if (NOMINATIVE.has(words[i]) || /^(sie|es|das)$/.test(words[i]) && i === p + 1) return false;
    const stem = base.replace(/e?n$/, '');
    if (pron === 'euch') return v === stem + 't' || v === stem + 'et';
    return v === stem || v === stem + 'e' || !/(st|t|en)$/.test(v) && v.length >= 3;                 // nimm, sieh
  }

  // "sich wohl zu fühlen", "Ich fühle mich hier wohl": wohlfühlen, which subtitles often write apart. "wohl" is no particle like "an": it
  // mostly means probably ("Er fühlt sich wohl schlecht"). So it counts only right before fühlen, or after "fühle mich" at the end of the
  // clause, before a word like hier or zuhause, or before a preposition when a word like sehr says that it means well ("wohl in Gefahr": probably). f: the index of fühlen, p: of the pronoun, helped: fühlen is an infinitive. -> the index of wohl, or -1
  const AFTER_WELL = set('zuhause hier da dort damit dabei darin wenn'), THEN_WELL = set('in im an am auf bei beim mit zu unter ohne wie als'), VERY = set('sehr so ganz richtig echt total besonders wirklich unglaublich nicht');
  function wellAt({ words, tokens, first, last }, p, f, helped, continues) {
    for (let i = Math.max(first, p + 1); i <= last; i++) {
      if (tokens[i][0] !== 'wohl') continue;
      if (f === i + 1 || f === i + 2 && words[i + 1] === 'zu') return i;
      if (helped || f > i) continue;
      // "… fühlt sich wohl" at the end of a line that goes on: "schlecht" may come next.
      if (i === last ? !(continues && last === words.length - 1 && i === Math.max(p, f) + 1) : AFTER_WELL.has(words[i + 1]) || THEN_WELL.has(words[i + 1]) && VERY.has(words[i - 1])) return i;
    }
    return -1;
  }

  async function de(line, word, at, continues, D) {
    const w = word.toLowerCase(), all = [...line.matchAll(g.LombHeard?.WORD_RE || /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)].map(m => m[0].toLowerCase());
    if (!Number.isInteger(at)) { at = all.indexOf(w); if (at !== all.lastIndexOf(w)) return null; }
    if (at < 0 || all[at] !== w) return null;
    const c = clauseOf(line, at), { tokens, words, first, last } = c;
    const pronouns = [];
    for (let i = first; i <= last; i++) if (words[i] === 'sich' || SUBJECT[words[i]] && !(words[i] === 'uns' && /^(für|mit|bei|von|zu)$/.test(words[i - 1]))) pronouns.push(i);
    const PREP = /^(für|mit|bei|von|zu|an|auf|über|um|vor|gegen|ohne|in|unter|nach|aus|hinter|neben|zwischen|durch)$/;
    const own = pronouns.filter(i => !(i > first && PREP.test(words[i - 1]) && !(words[i - 1] === 'um' && last > i)));   // "für sich", "mit mir"
    if (own.length !== 1) return null;
    const p = own[0];

    // The verbs of the clause.
    const found = [];
    let perfect = false;
    for (let i = first; i <= last; i++) {
      const x = words[i];
      if (HELPERS.has(x)) { if (PERFECT.has(x)) perfect = true; continue; }
      if (i === p || NO_VERB.has(x)) continue;
      if (/^\p{Lu}/u.test(tokens[i][0]) && i > first) continue;                                     // a noun
      // "verändert", "interessiert" are adjectives too: verbs only at the end of the clause ("…, was sich verändert hat"), right before
      // the pronoun ("Warum verändert sich …?") or first ("Rasiert er sich …"), or right before ich ("Dann rege ich mich auf").
      const verbs = (await D.verbs(tokens[i][0], words[i - 1], words[i + 1])).filter(v => !v.adj || i === last || HELPERS.has(words[i + 1]) || i === p - 1 || i === first && NOMINATIVE.has(words[i + 1]) || x.endsWith('e') && words[i + 1] === 'ich');
      if (verbs.length) found.push({ i, verbs, forms: new Set(verbs.map(v => v.form)) });
    }
    // A participle without haben, sein or werden describes something: "Ich fühle mich angegriffen".
    let owners = found.filter(f => perfect || [...f.forms].some(x => x !== 'participle'));
    if (!perfect && owners.length > 1) owners = owners.filter(f => !(f.i > p && f.verbs.every(v => v.adj)));   // "… fühle mich frustriert"
    const zu = f => f.forms.has('zu') || words[f.i - 1] === 'zu';
    if (!owners.length) return null;

    // Each verb with the particle at the end of the clause, and whether it can be reflexive.
    const L = g.LombLemmaDe, end = L.endsClause(words[last]) && last !== p && (tokens[last][0] === words[last] || line === line.toUpperCase()) ? words[last] : null, unsure = end && continues && last === words.length - 1;
    const read = async f => {
      for (const { base, form, tag } of f.verbs) {
        // "Meld dich bitte an im Büro": a particle before the end. One that is also a preposition ("stellt sich vor den Spiegel"): not clear.
        const fits = !!end && L.goesWith(end, base, words.slice(first, last));
        if (form === 'finite' && (!end || !fits && !L.PARTICLES.has(end))) for (let i = f.i + 1; i <= last; i++) if (g.LombLemmaDe.PARTICLES.has(words[i]) && await D.exists(words[i] + base)) return { f, stop: true };
        const split = fits && f.i < last && (form === 'finite' || form === 'infinitive') && await D.exists(end + base);
        if (split && unsure && D.unclear(end)) return { f, stop: true };
        const b = split ? end + base : base, r = LIGHT.has(b) ? null : await D.reflexive(b), k = KIND[words[p]] || '';
        if (r && form === 'finite' && !split && continues && last === words.length - 1 && !(base === 'fühlen' && wellAt(c, p, f.i, false, continues) >= 0)) {
          for (const x of LATER) if (await D.reflexive(x + base)) return { f, stop: true };
        }
        const ok = r && (k === 'a' ? r[0] : k === 'd' ? r[1] : r[0] || r[1]);
        if (ok || split) return { f, base: b, ok: !!ok, split, form, tag };
      }
      return { f, base: f.verbs[0].base, ok: false };
    };
    const reads = await Promise.all(owners.map(read));
    if (reads.some(r => r.stop)) return null;
    let hit = null;
    if (reads.length === 1) hit = reads[0];
    else if (reads.length === 2) {
      // "Er scheint sich zu ändern", "Er hat sich bemüht zu helfen": the zu-infinitive is a clause of its own.
      const [a, b] = reads;
      if (zu(b.f) && !zu(a.f)) hit = p < a.f.i || a.ok && !b.ok ? a : a.ok ? null : b;
    }
    if (!hit || !hit.ok) return null;
    if (!matches(c, p) && !(hit.f.i === p - 1 && commands(c, p, hit.f.verbs[0].base)) && !clearWithout(c, p, hit)) return null;
    // The name of the form. "Wir wehren uns" is no infinitive: that needs a helper ("will mich wehren") or zu.
    const helped = zu(hit.f) || words.slice(first, last + 1).some(x => HELPERS.has(x) || /^(lass|lasst|lässt|lassen|lasse|ließ|ließen)$/.test(x));
    const tag = hit.tag === 'infinitive' && (hit.split || !helped) ? null : hit.tag || null;
    const well = hit.base === 'fühlen' && KIND[words[p]] !== 'd' ? wellAt(c, p, hit.f.i, helped, continues) : -1;
    const pair = [hit.f.i, p, ...(hit.split ? [last] : []), ...(well < 0 ? [] : [well])].sort((x, y) => x - y);
    return pair.includes(at) ? { base: well < 0 ? hit.base : 'wohlfühlen', pronoun: words[p], kind: KIND[words[p]] || '', tag, pair } : null;
  }

  // ---------- Spanish ----------
  // es(line, word, at, D) -> Promise of { verb, tag, pair } or null. D = { verbs(word) -> [{ base, form, persons, tag, rank }], withSe(base) -> entry | null }
  const PERSON = { me: '1s', te: '2s', se: '3', nos: '1p', os: '2p' };
  const OBJECT = set('lo la los las');
  // The pronoun can stand before a helper: "me quiero duchar", "se va a enfadar", "nos estamos divirtiendo", "se ha ido".
  const BEFORE_INF = set('querer ir poder deber soler empezar comenzar acabar volver dejar tener necesitar');
  const LINK = set('a de que');
  // "se" also stands for people in general or for le ("Aquí se habla español", "Se lo dije"). So it only counts with verbs that are
  // nearly always meant with -se in the third person, and with an object ("se lo comió") only with these few.
  const SE = set('ir quedar llamar sentir acordar despertar levantar acostar dormir duchar bañar vestir sentar caer morir reír enamorar casar enfadar enojar ' +
    'preocupar olvidar equivocar poner convertir parecer mover acercar alejar quejar arrepentir atrever marchar mudar divertir aburrir cansar relajar ' +
    'concentrar dedicar esforzar fijar imaginar despedir reunir separar esconder callar calmar detener negar referir tratar encargar adaptar acostumbrar ' +
    'asustar alegrar emocionar emborrachar resfriar enfermar recuperar peinar afeitar maquillar portar comportar escapar apurar desmayar suicidar ' +
    'rendir asomar apoyar burlar aprovechar enterar encontrar volver perder romper quitar lavar mirar meter subir bajar');
  const SE_OBJECT = set('comer beber tomar creer pensar imaginar merecer perder gastar llevar tragar poner quitar saltar');
  const GENERAL = set('poder deber soler tener necesitar');                       // "se puede ver": people in general

  async function es(line, word, at, D) {
    const tokens = [...line.matchAll(g.LombHeard?.WORD_RE || /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)], words = tokens.map(m => m[0].toLowerCase()), w = word.toLowerCase();
    if (!Number.isInteger(at)) { at = words.indexOf(w); if (at !== words.lastIndexOf(w)) return null; }
    if (at < 0 || words[at] !== w) return null;
    const joined = i => i + 1 < words.length && !/[.,;:!?…–—"„“”()¡¿]/u.test(line.slice(tokens[i].index + tokens[i][0].length, tokens[i + 1].index));
    // The pronoun is the word itself or stands at most five words before it.
    for (let p = at; p >= Math.max(0, at - 5); p--) {
      if (p < at && !joined(p)) return null;
      if (!PERSON[words[p]]) continue;
      let i = p + 1, object = false;
      if (!joined(p)) return null;
      if (OBJECT.has(words[i])) { object = true; if (!joined(i)) return null; i++; }
      const finite = (await D.verbs(words[i])).filter(v => v.form === 'finite' && String(v.persons || '').includes(PERSON[words[p]]));
      if (!finite.length) return null;
      let own = finite, place = i;
      // "Me fui a buscar …" is irse itself; "me voy a duchar" and "me iba a duchar" are not.
      const helper = finite.find(v => !(v.base === 'ir' && v.tag === 'preterite') && (BEFORE_INF.has(v.base) || v.base === 'estar' || v.base === 'seguir' || v.base === 'haber'));
      if (helper && joined(i)) {
        const j = LINK.has(words[i + 1]) && BEFORE_INF.has(helper.base) && joined(i + 1) ? i + 2 : i + 1;
        const want = helper.base === 'haber' ? 'participle' : helper.base === 'estar' || helper.base === 'seguir' ? 'gerund' : 'infinitive';
        const next = (await D.verbs(words[j] || '')).filter(v => v.form === want);
        if (next.length) {
          if (words[p] === 'se' && GENERAL.has(helper.base)) return null;
          own = next; place = j;
        }
      }
      if (words[p] === 'se') own = own.filter(v => (object ? SE_OBJECT : SE).has(v.base));
      const hits = [];
      own = own.filter(v => !GENERAL.has(v.base) && !(v.base === 'ir' && /^ves?$/.test(words[place])));      // "te ves bien", "se te ve bien": verse
      for (const v of own) { const verb = await D.withSe(v.base); if (verb) hits.push({ v, verb }); }
      if (!hits.length) return null;
      const { v, verb } = hits.sort((a, b) => (a.v.base === 'ir' ? -1 : b.v.base === 'ir' ? 1 : (a.v.rank || 0) - (b.v.rank || 0)))[0];
      const pair = [p, place];
      return pair.includes(at) ? { verb, tag: v.tag || null, pair } : null;
    }
    return null;
  }

  g.LombReflexive = { de, es, clauseOf, NO_VERB };
})(typeof globalThis !== 'undefined' ? globalThis : self);
