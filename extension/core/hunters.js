// Hunt mode and Chill mode, and the hunters of Hunt mode (ops/pm/specs/three-looks.md, since v0.58.0): what each one marks, in which look,
// and what happens when two want the same look. Shared by the YouTube script, the popup, the background worker and My Words.
//
// settings.mode   'hunt' | 'chill', one for all languages. Until v0.58.0 there was 'standard' too: now it is Hunt with everything off.
// settings.hunts  { de: ["word", "verb", "saved"] }: the hunters switched on, per learning language.
// settings.looks  { de: { sep: "color", refl: null } }: the look picked for a concept, null = not marked, missing = its usual look.
// settings.huntLevels { de: ["3.1", "5.1"] }: the levels picked for Vocabulary Hunter (since v0.63.0), missing = the user's own and the next one.
// settings.colors { "m": "purple", "hl:3.2": "blue" }: the colors picked, for all languages (core/colors.js, since v0.74.0).
// settings.hunters 3: these settings know the hunters (upgrade() below has run).
(function (g) {
  'use strict';
  const MODES = ['hunt', 'chill'], LANGS = ['de', 'es'], LOOKS = ['highlight', 'color', 'underline'];
  // The levels to pick from, as in core/my_level.js. "1" is step 1.2: the 300 most common words are never marked.
  const LEVELS = ['1', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '5.1', '5.2', '5.3'];
  // One row per concept. A new one needs a line here, its texts in core/i18n.js and its words in core/marks.js; the page Modes follows by itself.
  // about: its lines in "What the marks mean" (Settings on My Words, since v0.60.0), per language: what, one sentence, an example, and what
  // the example is like. In the examples [ ] wears the look of the concept, {m: } the color of a gender (x: only a plural, no color since v0.74.0). Never leave it out:
  // tools/test_hunters.js wants a line for every concept and language, tools/test_marks.js wants Lomb to mark the examples just so.
  // levels: at which level learners meet it, 1 to 5, for each language that has it; null = the user's own level. It only informs.
  // hard: an easy verb and a hard one, shown on the page Modes.
  // later: added when people had made their choices already. Until they choose it, it is marked only up to their own level (none chosen: 2),
  // and it looks like the hunter's other concepts, so that no two hunters share a look because of an update.
  const CONCEPTS = [
    { id: 'level', hunter: 'word', looks: ['highlight', 'color', 'underline'], usual: 'highlight', levels: { de: null, es: null },
      about: { de: [['concept.level', 'about.level', 'Hab ein bisschen [Geduld].']], es: [['concept.level', 'about.level', 'Este [ejercicio] es fácil.']] } },
    { id: 'sep', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', levels: { de: 1 }, hard: { de: ['anfangen', 'einschüchtern'] },
      about: { de: [['concept.sep', 'about.sep', 'Sie [ruft] ihn [an].']] } },
    { id: 'refl', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', levels: { de: 2, es: 2 }, hard: { de: ['sich freuen', 'sich sehnen'], es: ['levantarse', 'arrepentirse'] },
      about: { de: [['concept.refl', 'about.reflDe', 'Ich [freue mich].']], es: [['concept.refl', 'about.reflEs', '[Me levanto].']] } },
    { id: 'prep', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', levels: { de: 2, es: 2 }, hard: { de: ['warten auf', 'tendieren zu'], es: ['pensar en', 'prescindir de'] },
      about: { de: [['concept.prep', 'about.prep', 'Wir [warten auf] sie.']], es: [['concept.prep', 'about.prep', '[Sueño con] un viaje.']] } },
    { id: 'would', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', later: true, levels: { de: 3, es: 3 }, hard: { de: ['hätte', 'hätte … angerufen'], es: ['sería', 'habría llamado'] },
      about: { de: [['concept.wouldDe', 'about.wouldDe', 'Ich [hätte] gern mehr Zeit.']], es: [['concept.wouldEs', 'about.wouldEs', '¡[Sería] genial!']] } },
    { id: 'passive', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', later: true, levels: { de: 4, es: 4 }, hard: { de: ['wird gemacht', 'hätte gemacht werden sollen'], es: ['fue construido', 'debería haber sido revisado'] },
      about: { de: [['concept.passive', 'about.passive', 'Das [muss] heute [gemacht werden].']], es: [['concept.passive', 'about.passive', 'El barco [fue construido] aquí.']] } },
    { id: 'gender', hunter: 'gender', looks: ['color'], usual: 'color', levels: { de: 1, es: 1 },
      about: {
        de: [['', 'about.gender', '{m:der Kurs} · {f:die Küche} · {n:das Haus}'], ['about.pluralName', 'about.plural', '{n:die Kinder}', '{n:das Kind}'],
          ['about.caseName', 'about.case', 'in {f:der Küche}', '{f:die Küche}']],
        es: [['', 'about.gender', '{m:el viaje} · {f:la noticia}'], ['about.pluralName', 'about.plural', '{m:los viajes}', '{m:el viaje}'],
          ['about.elName', 'about.el', '{f:el agua}', '{f:las aguas}']] } },
  ];
  // What the page Modes shows for the levels picked: five words each, the same for everyone. Each is at its level by its own rank;
  // tools/test_hunters.js looks every one of them up, so that a new word list can't make them wrong.
  const WORDS = {
    de: { '1': 'Abend · bezahlen · manchmal · Zeitung · Schuld', '2.1': 'Termin · freundlich · verbringen · Garten · Krankheit', '2.2': 'Stimmung · hungrig · reparieren · Küste · Haushalt',
      '3.1': 'Mühe · stehlen · lächerlich · Umfrage · verändern', '3.2': 'einverstanden · aushalten · Brunnen · beeindruckend · beantragen', '4.1': 'schleppen · Bemerkung · flüssig · entkommen · Pfad', '4.2': 'schimpfen · versehentlich · Vorort · Leichtigkeit · vielversprechend',
      '5.1': 'überwältigend · Täuschung · skurril · Zuflucht · banal', '5.2': 'sonderbar · tadellos · Fürsorge · straff · erbitten', '5.3': 'atemlos · trügerisch · Ansporn · anheizen · unantastbar' },
    es: { '1': 'puerta · comprar · respuesta · compañero · interesante', '2.1': 'aprovechar · herramienta · confianza · peligroso · montaña', '2.2': 'vergüenza · avisar · ventaja · quemar · guapo',
      '3.1': 'lágrima · brillante · incendio · reemplazar · ciego', '3.2': 'corregir · atento · saludable · lentamente · enfrentamiento', '4.1': 'rastrear · cortesía · hervir · desacuerdo · convicción', '4.2': 'dulzura · desmentir · implacable · arraigado · complicidad',
      '5.1': 'anticuado · reprochar · prudencia · contratiempo · fluidez', '5.2': 'desalentar · piadoso · rebasar · genialidad · contraproducente', '5.3': 'derrochar · augurio · roncar · premonición · irritable' } };
  // Article Hunter there: each article, below it other forms in the same color, and one thing to know. tools/test_marks.js: Lomb marks them just so.
  const NOUNS = {
    de: { boxes: [['{m:der Kurs}', '{m:den Kurs} · {m:die Kurse}'], ['{f:die Küche}', '{f:der Küche} · {f:die Küchen}'], ['{n:das Haus}', '{n:dem Haus} · {n:die Häuser}']], note: ['choose.pluralOnly', '{x:die Leute}'] },
    es: { boxes: [['{m:el viaje}', '{m:los viajes}'], ['{f:la noticia}', '{f:las noticias}']], note: ['choose.el', '{f:el agua}'] } };
  const SAVED = { de: [['hunt.saved', 'about.saved', '★Geduld']], es: [['hunt.saved', 'about.saved', '★ejercicio']] };
  // word: Vocabulary Hunter · verb: Verb Hunter · gender: Article Hunter · saved: ★, without concepts and without a look of its own to choose.
  const HUNTERS = ['word', 'verb', 'gender', 'saved'], NEW = ['word', 'verb', 'saved'];
  const NAMES = { word: 'hunt.word', verb: 'hunt.verb', gender: 'hunt.gender', saved: 'hunt.saved' };

  const modeOf = s => s && s.mode === 'chill' ? 'chill' : 'hunt';
  // The settings a mode sets when it is chosen. Hunt is about seeing words, so it brings the subtitles and the sidebar back when
  // they were off (Dan, since v0.31.0); both can be switched off again after that.
  const modeSettings = m => Object.assign({ mode: m }, m === 'hunt' ? { overlay: true, sidebar: true } : {});
  const stored = (s, lang) => { const l = s && s.hunts && Object.hasOwn(s.hunts, lang) ? s.hunts[lang] : null; return Array.isArray(l) ? HUNTERS.filter(x => l.includes(x)) : null; };
  const huntsOf = (s, lang) => stored(s, lang) || NEW;
  const fits = (c, lang) => Object.hasOwn(c.levels, lang);
  const conceptsOf = (hunter, lang) => CONCEPTS.filter(c => c.hunter === hunter && fits(c, lang));
  function lookOf(s, lang, c) {
    const of = s && s.looks && Object.hasOwn(s.looks, lang) && s.looks[lang] || {}, x = Object.hasOwn(of, c.id) ? of[c.id] : undefined;
    if (x === null || c.looks.includes(x)) return x;
    if (!c.later) return c.usual;
    if (c.levels[lang] > ownStep(s, lang)) return null;
    return conceptsOf(c.hunter, lang).filter(o => !o.later).map(o => lookOf(s, lang, o)).find(Boolean) || c.usual;
  }
  // The user's level, 1 to 5: from these settings, or estimated (core/my_level.js). None: 2.
  function ownStep(s, lang) {
    const own = s && s.myLevel && Object.hasOwn(s.myLevel, lang) ? s.myLevel[lang] : null;
    return parseInt(own, 10) || parseInt(g.LombMyLevel && g.LombMyLevel.myLevelFor(lang), 10) || 2;
  }
  const looksOf = (s, lang, hunter) => { const l = conceptsOf(hunter, lang).map(c => lookOf(s, lang, c)); return LOOKS.filter(x => l.includes(x)); };
  // ---------- the levels of Vocabulary Hunter (since v0.63.0) ----------
  // level: the user's own in this language, or null. Before the user picks: their own and the next one, as for Suggested words.
  const usualLevels = level => { const at = LEVELS.indexOf(String(level)); return at < 0 ? [] : LEVELS.slice(at, at + 2); };
  function pickedLevels(s, lang) {
    const l = s && s.huntLevels && Object.hasOwn(s.huntLevels, lang) ? s.huntLevels[lang] : null, ok = Array.isArray(l) ? LEVELS.filter(x => l.includes(x)) : [];
    return ok.length ? ok : null;
  }
  const levelsOf = (s, lang, level) => pickedLevels(s, lang) || usualLevels(level);
  // As the groups of the word list ("1.2", "3.1"), what is marked while Vocabulary Hunter is on.
  const stepOf = level => level === '1' ? '1.2' : level;
  const levelOfStep = step => step === '1.2' ? '1' : step;
  const stepsOf = (s, lang, level) => huntsOf(s, lang).includes('word') && lookOf(s, lang, CONCEPTS[0]) ? levelsOf(s, lang, level).map(stepOf) : [];
  const huntsOwn = (s, lang, level) => !!level && stepsOf(s, lang, level).includes(stepOf(level));
  // What is marked now: { level: "highlight", sep: "underline", saved: true }.
  function active(s, lang) {
    const on = huntsOf(s, lang), out = {};
    for (const c of CONCEPTS) if (on.includes(c.hunter) && fits(c, lang)) { const l = lookOf(s, lang, c); if (l) out[c.id] = l; }
    if (on.includes('saved')) out.saved = true;
    return out;
  }

  // ---------- changes: each gives { patch: what to store, moved: [{ hunter, look }] }; look null = it had to go off ----------
  // Two hunters never share a look, except that verbs and nouns can both wear a color: theirs are different ones (since v0.86.0). So each look means one thing: the one just chosen keeps it, the other moves to a free look that
  // fits all it had in the old one (its usual look first). Is there none, it goes off and keeps its picks.
  function settle(s, lang, hunter) {
    const next = { hunts: s.hunts, looks: s.looks }, moved = [], taken = looksOf(next, lang, hunter), apart = (a, b) => [a, b].sort().join() === 'gender,verb';
    for (const other of HUNTERS) {
      if (other === hunter || apart(other, hunter) || !huntsOf(next, lang).includes(other)) continue;
      for (const look of looksOf(next, lang, other).filter(l => taken.includes(l))) {
        const mine = conceptsOf(other, lang).filter(c => lookOf(next, lang, c) === look);
        const used = huntsOf(next, lang).filter(h => h !== other && !apart(h, other)).flatMap(h => looksOf(next, lang, h));
        const to = [mine[0].usual, ...LOOKS].find(l => !used.includes(l) && mine.every(c => c.looks.includes(l))) || null;
        if (to) next.looks = withLooks(next, lang, Object.fromEntries(mine.map(c => [c.id, to])));
        else next.hunts = withHunts(next, lang, huntsOf(next, lang).filter(h => h !== other));
        moved.push({ hunter: other, look: to });
        if (!to) break;
      }
    }
    return { patch: next, moved };
  }
  const withHunts = (s, lang, list) => Object.assign({}, s.hunts, { [lang]: HUNTERS.filter(h => list.includes(h)) });
  const withLooks = (s, lang, looks) => Object.assign({}, s.looks, { [lang]: Object.assign({}, s.looks && s.looks[lang], looks) });
  const both = s => ({ hunts: s && s.hunts || {}, looks: s && s.looks || {} });
  function toggle(settings, lang, hunter, on) {
    const s = both(settings), list = huntsOf(s, lang).filter(h => h !== hunter);
    s.hunts = withHunts(s, lang, on ? [...list, hunter] : list);
    return on ? settle(s, lang, hunter) : { patch: s, moved: [] };
  }
  // A look is picked. In a hunter that is off it switches the hunter on. The chosen one again takes the concept out; the last one
  // of a hunter switches the hunter off, and stays its pick for the next time.
  function pick(settings, lang, id, look) {
    const s = both(settings), c = CONCEPTS.find(x => x.id === id);
    if (!c || !fits(c, lang) || !c.looks.includes(look)) return { patch: s, moved: [] };
    const on = huntsOf(s, lang).includes(c.hunter);
    if (on && lookOf(s, lang, c) === look) {
      if (conceptsOf(c.hunter, lang).every(x => x === c || !lookOf(s, lang, x))) return toggle(settings, lang, c.hunter, false);
      s.looks = withLooks(s, lang, { [id]: null });
      return { patch: s, moved: [] };
    }
    s.looks = withLooks(s, lang, { [id]: look });
    return toggle(Object.assign({}, settings, s), lang, c.hunter, true);
  }

  // The page Modes on My Words (since v0.64.0) has a button "Off" instead of a second click: look null = not marked.
  function set(settings, lang, id, look, own) {
    const s = both(settings), c = CONCEPTS.find(x => x.id === id);
    if (!c || !fits(c, lang)) return { patch: s, moved: [] };
    const now = huntsOf(s, lang).includes(c.hunter) ? lookOf(s, lang, c) : null;
    if ((look || null) === now) return { patch: s, moved: [] };
    const r = pick(settings, lang, id, look || now), part = PART_OF[look];
    // Each level had its own color as a highlight: as a color of the letters too.
    if (id === 'level' && part && now && PART_OF[now] && !oneColor(settings, lang, own, PART_OF[now]) && oneColor(settings, lang, own, part)) r.patch = Object.assign({}, r.patch, { colors: eachItsOwn(settings, lang, own, part) });
    return r;
  }
  // ---------- a color for each level (since v0.86.0) ----------
  const PART_OF = { highlight: 'hl', color: 'word' };
  const levelColors = (s, lang, own, part) => levelsOf(s, lang, own).map(x => g.LombColors.colorOf(s, part + ':' + x));
  const oneColor = (s, lang, own, part) => new Set(levelColors(s, lang, own, part)).size < 2;
  const eachItsOwn = (s, lang, own, part) => { const all = g.LombColors.choices(part); return g.LombColors.put(s, Object.fromEntries(levelsOf(s, lang, own).map((x, i) => [part + ':' + x, all[i % all.length]]))); };
  // "Use one color for all levels", the first one's, or back to one for each.
  function sameColor(settings, lang, own) {
    const part = PART_OF[lookOf(settings, lang, CONCEPTS[0])];
    if (!part) return { patch: {}, moved: [] };
    return { patch: { colors: oneColor(settings, lang, own, part) ? eachItsOwn(settings, lang, own, part) : g.LombColors.put(settings, { [part]: levelColors(settings, lang, own, part)[0] }) }, moved: [] };
  }
  // The levels with a color of their own, also ones not picked now. None: one color for all, until somebody gives them different ones.
  const ownLevels = (s, part) => Object.keys(s.colors || {}).filter(k => k.startsWith(part + ':'));
  // A level is picked: where all have one color it takes that, else the color it had before, or the first free one.
  function colorNew(settings, lang, own, x) {
    const C = g.LombColors, picks = {};
    for (const part of ['hl', 'word']) {
      const at = part + ':' + x;
      if (!ownLevels(settings, part).length || Object.hasOwn(settings.colors, at)) continue;
      const had = levelColors(settings, lang, own, part);
      picks[at] = C.choices(part).find(c => !had.includes(c)) || C.choices(part)[0];
    }
    return C.put(settings, picks);
  }
  // The same color for every level picked, one after the other, or for the only one: that is one color for all again.
  function gather(settings, lang, own, part) {
    const all = levelColors(settings, lang, own, part), same = all.length && ownLevels(settings, part).every(k => g.LombColors.colorOf(settings, k) === all[0]) && oneColor(settings, lang, own, part);
    return same ? g.LombColors.put(settings, { [part]: all[0] }) : settings.colors;
  }
  // A color is picked (since v0.74.0). moved: the gender that had it.
  function pickColor(settings, lang, part, color, own) {
    const { colors, swapped } = g.LombColors.pick(settings, part, color), next = Object.assign({}, settings, { colors }), [kind, level] = part.split(':');
    if (level && (kind === 'hl' || kind === 'word')) return { patch: { colors: gather(next, lang, own, kind) }, moved: [] };
    const article = ARTICLES[lang].find(a => a[1] === swapped);
    return { patch: { colors }, moved: article ? [{ hunter: 'gender', name: article[0], color: g.LombColors.colorOf(next, swapped) }] : [] };
  }
  // What a click on that page asks for: { mine } · { level } · { id, look } · { tint: "m" or "hl:3.2", color } · { same } · { usual }. own: the user's level in this language, or null.
  const choose = (settings, lang, x, own) => !LANGS.includes(lang) ? { patch: {}, moved: [] } : x.usual ? { patch: { colors: {} }, moved: [] } : x.tint ? pickColor(settings, lang, String(x.tint), x.color, own) : x.same ? sameColor(settings, lang, own) : x.mine ? backToMine(settings, lang) : x.level ? pickLevel(settings, lang, x.level, own) : set(settings, lang, x.id, x.look, own);

  // A button with a level: in or out. In a hunter that is off nothing looks picked, so the click picks just this one and switches it on.
  // The last one out switches the hunter off, and the next time it starts again with the user's own level.
  function pickLevel(settings, lang, x, level) {
    if (!LEVELS.includes(x)) return { patch: {}, moved: [] };
    const on = huntsOf(settings, lang).includes('word'), now = on ? levelsOf(settings, lang, level) : [];
    const next = now.includes(x) ? now.filter(y => y !== x) : LEVELS.filter(y => y === x || now.includes(y));
    if (!next.length) return backToMine(settings, lang, toggle(settings, lang, 'word', false));
    const r = on ? { patch: {}, moved: [] } : toggle(settings, lang, 'word', true);
    return { patch: Object.assign({}, r.patch, on && !now.includes(x) ? { colors: colorNew(settings, lang, level, x) } : {}, { huntLevels: Object.assign({}, settings.huntLevels, { [lang]: next }) }), moved: r.moved };
  }
  // "Back to my level": the picks of this language are gone.
  function backToMine(settings, lang, r = { patch: {}, moved: [] }) {
    const { [lang]: gone, ...rest } = settings.huntLevels || {};
    return { patch: Object.assign({}, r.patch, { huntLevels: rest }), moved: r.moved };
  }

  // ---------- settings from before v0.58.0 ----------
  // Nobody sees marks they didn't choose: Standard (or no mode chosen) = Hunt with everything off; Hunt keeps its hunters, which look
  // as before; Chill stays, with the hunters chosen for Hunt earlier, if any. A new install starts with fresh().
  function upgrade(settings) {
    const s = settings || {};
    if (s.hunters === 3) return s;
    if (s.hunters === 2) return perPattern(s);
    const was = ['hunt', 'standard', 'chill'].includes(s.mode) ? s.mode : s.hunt === true ? 'hunt' : 'standard';
    const before = lang => was === 'standard' ? [] : stored(s, lang) || (was === 'hunt' ? ['word'] : []);
    const next = Object.assign({}, s, { mode: was === 'chill' ? 'chill' : 'hunt', hunts: Object.fromEntries(LANGS.map(l => [l, before(l)])), hunters: 2 });
    delete next.hunt; delete next.askHunt;
    return perPattern(next);
  }
  // Until v0.86.0 all verbs had one color, purple or the picked one. Who saw it keeps it for every pattern; for the others each has its own.
  function perPattern(s) {
    const { verb, ...colors } = s.colors || {}, inColor = hunter => LANGS.some(l => conceptsOf(hunter, l).some(c => lookOf(s, l, c) === 'color')), saw = inColor('verb');
    // Blue, red or green that nobody saw on a verb or a word of a level: only left there by a swap with der, die, das.
    const swap = ['blue', 'red', 'green'], left = !saw && swap.includes(verb) || !inColor('word') && swap.includes(colors.word);
    if (!inColor('word') && swap.includes(colors.word)) delete colors.word;
    const next = Object.assign({}, s, { hunters: 3 });
    if (left) next.colors = colors;
    if (saw || verb && !swap.includes(verb)) next.colors = g.LombColors.put({ colors }, Object.fromEntries(Object.keys(g.LombColors.VERBS).map(id => ['verb:' + id, verb || 'purple'])));
    return next;
  }
  const fresh = () => ({ mode: 'hunt', hunts: Object.fromEntries(LANGS.map(l => [l, [...NEW]])), hunters: 3 });

  // ---------- texts, and the switches in the Lomb icon's popup (since v0.65.0; before that a menu in the sidebar) ----------
  const t = (key, vars) => g.LombI18n.t(key, vars), esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nameOf = hunter => t(NAMES[hunter]), lookName = look => t('look.' + look);
  const movedText = moved => moved.map(m => m.color ? t('color.moved', { what: m.name || nameOf(m.hunter), color: t('color.' + m.color) }) : t(m.look ? 'hunt.moved' : 'hunt.movedOff', { hunter: nameOf(m.hunter), look: m.look && lookName(m.look) })).join(' ');
  const ARTICLES = { de: [['der', 'm'], ['die', 'f'], ['das', 'n']], es: [['el', 'm'], ['la', 'f']] };
  const wear = (look, hunter) => look === 'color' ? hunter === 'gender' ? 'lomb-hn-m' : 'lomb-hc-' + hunter : look ? 'lomb-hl-' + look : '';
  // The ten levels, the user's own with a ring, and the way back after the first pick.
  function levelsHtml(s, lang, level, is, dots) {
    const now = is ? levelsOf(s, lang, level) : [], part = dots && PART_OF[lookOf(s, lang, CONCEPTS[0])];
    return `<div class="lomb-hlevels" role="group" aria-label="${esc(t('hunt.levels'))}">` + LEVELS.map(x => { const own = x === String(level), says = esc(t(own ? 'hunt.own' : 'hunt.level', { n: x }));
      return `<button data-pick="${x}" aria-pressed="${now.includes(x)}"${own || part && now.includes(x) ? ` class="${own ? 'own' : ''}${part && now.includes(x) ? ' tone-' + part : ''}"` : ''}${own ? ` title="${says}"` : ''}${part && now.includes(x) ? ` style="${dotVars(part, g.LombColors.colorOf(s, part + ':' + x))}"` : ''} aria-label="${says}">${x}</button>`; }).join('') +
      '</div>' + (is && level && pickedLevels(s, lang) ? `<p class="lomb-hmany"> <button data-mine="1">${esc(t('hunt.mine'))}</button></p>` : '');
  }
  // The popup's four switches, each with a small sample in its own look, gray while it is off. Verb Hunter shows the first of its concepts that is marked.
  const SAMPLES = { de: { sep: 'rufe … an', refl: 'freue mich', prep: 'warte auf', would: 'hätte', passive: 'wird gemacht' }, es: { refl: 'me acuerdo', prep: 'sueño con', would: 'sería', passive: 'fue construido' } };
  function sayLevels(list) {
    const some = list.length > 3 ? list.slice(0, 2) : list;
    return list.length > 3 ? `${some.join(', ')} +${list.length - 2}` : new Intl.ListFormat(g.LombI18n.lang, { type: 'conjunction' }).format(some);
  }
  // A mark in its look and color. key: the level or the pattern.
  const mark = (s, text, look, hunter, key) => { const part = hunter === 'verb' ? look === 'color' && 'verb' : PART_OF[look]; return `<i class="${wear(look, hunter)}"${part ? ` style="${g.LombColors.style(s, part + ':' + key)}"` : ''}>${esc(text)}</i>`; };
  function sampleHtml(s, lang, h, level) {
    const is = huntsOf(s, lang).includes(h), one = (text, look, key) => is && look ? mark(s, text, look, h, key) : esc(text);
    if (h === 'word') {
      const levels = levelsOf(s, lang, level), look = lookOf(s, lang, CONCEPTS[0]), part = PART_OF[look];
      if (levels.length && is && part && !oneColor(s, lang, level, part)) {                       // each level in its own color
        const some = levels.length > 3 ? levels.slice(0, 2) : levels, more = levels.length - some.length;
        return some.map(x => one(x, look, x)).join(' ') + (more ? ` +${more}` : '');
      }
      return levels.length ? one(sayLevels(levels), look, levels[0]) : `<a href="${SETTINGS}:${lang}" target="_blank" rel="noopener">${esc(t('hunt.noLevel'))}</a>`;
    }
    if (h === 'verb') { const all = conceptsOf('verb', lang), c = all.find(c => lookOf(s, lang, c)) || all[0]; return one(SAMPLES[lang][c.id], lookOf(s, lang, c), c.id); }
    return h === 'gender' ? ARTICLES[lang].map(([w, x]) => is ? `<i class="lomb-hn-${x}">${w}</i>` : w).join(' ') : is ? '<i class="lomb-hstar">★</i>' : '★';
  }
  function switchesHtml(s, lang, level) {
    if (!LANGS.includes(lang)) return '';
    return HUNTERS.map(h => { const name = esc(nameOf(h).replace('★ ', ''));
      return `<label class="sw"><span>${name}</span><span class="sample" lang="${lang}">${sampleHtml(s, lang, h, level)}</span><input type="checkbox" class="toggle" role="switch" data-hunt="${h}" aria-label="${name}"${huntsOf(s, lang).includes(h) ? ' checked' : ''}></label>`; }).join('');
  }

  // ---------- "What the marks mean", on My Words ----------
  // The popup opens it with the language of the video: #marks:es. #settings:es is where the level is chosen.
  const PAGE = 'https://daniel-d-wu.github.io/learn-with-subtitles/#marks', SETTINGS = 'https://daniel-d-wu.github.io/learn-with-subtitles/#settings';
  const aboutOf = lang => [...CONCEPTS.filter(c => fits(c, lang)).map(c => ({ c, hunter: c.hunter, lines: c.about[lang] })), { c: null, hunter: 'saved', lines: SAVED[lang] }];
  // An example as HTML: in the look the user chose, a concept that is not marked in its usual one. colors false: no colors for the genders.
  const example = (text, look, hunter, colors, s, key) => text.split(/(\[.+?\])/).map(x => x[0] === '[' ? key ? mark(s, x.slice(1, -1), look, hunter, key) : `<i class="${wear(look, hunter)}">${esc(x.slice(1, -1))}</i>` : esc(x)).join('')
    .replace(/\{([mfnx]):(.+?)\}/g, (_, g, x) => colors ? `<i class="lomb-hn-${g}">${x}</i>` : x).replace('★', '<i class="lomb-hstar">★</i>');
  function aboutHtml(s, lang, { colors = true } = {}) {
    if (!LANGS.includes(lang)) return '';
    const all = aboutOf(lang);
    return HUNTERS.map(h => {
      const lines = all.filter(x => x.hunter === h).flatMap(({ c, lines }) => lines.map(([name, says, one, like]) => {
        const look = c && (lookOf(s, lang, c) || c.usual), show = x => `<span lang="${lang}">${example(x, look, h, colors, s, c && (h === 'word' ? levelsOf(s, lang, null)[0] || '1' : h === 'verb' ? c.id : null))}</span>`;
        return `<li><div><b>${name ? esc(t(name)) : ARTICLES[lang].map(a => a[0]).join(', ')}</b><p>${esc(t(says))}</p></div>` +
          `<p class="about-ex">${like ? t('about.like', { a: show(one), b: show(like) }) : show(one)}</p></li>`;
      }));
      return (h === 'saved' ? '' : `<h3>${esc(nameOf(h))}</h3>`) + `<ul>${lines.join('')}</ul>`;
    }).join('');
  }

  // ---------- the page Modes on My Words (since v0.64.0): the same explanations, and here the levels and looks are chosen ----------
  // ---------- the page Modes (since v0.87.0: two big cards, a card for each hunter) ----------
  // The sample subtitle on the card of Hunt mode, in the looks of today: { level } = the first words of the levels picked, { key, text } = a verb pattern or a gender.
  const LINES = {
    de: ['Ich ', { refl: 'freue mich' }, ' ', { prep: 'auf' }, ' ', { m: 'den Kurs' }, '.\n', 'Er ', { sep: 'fängt' }, ' mit ', { level: [['„', '“'], ' und '] }, ' ', { sep: 'an' }, '.'],
    es: [{ refl: 'Me alegro' }, ' de ver ', { f: 'la casa' }, '.\n', 'Hoy aprendemos ', { level: [['«', '»'], ' y '] }, '.'] };
  const firstWords = (lang, x, n) => WORDS[lang][x].split(' · ').slice(0, n);
  function lineHtml(s, lang, level) {
    const on = huntsOf(s, lang), look = on.includes('word') ? lookOf(s, lang, CONCEPTS[0]) : null, levels = levelsOf(s, lang, level);
    return LINES[lang].map(x => {
      if (typeof x === 'string') return esc(x).replace('\n', '<br>');
      const [key, text] = Object.entries(x)[0];
      if (key === 'level') return (levels.length ? levels : ['1']).slice(0, 2).map(l => firstWords(lang, l, 1)[0]).map((w, i) => text[0][0] + (look && levels.length ? mark(s, w, look, 'word', levels[i]) : esc(w)) + text[0][1]).join(text[1]);
      if (key.length === 1) return on.includes('gender') ? `<i class="lomb-hn-${key}">${esc(text)}</i>` : esc(text);
      const wears = on.includes('verb') && lookOf(s, lang, CONCEPTS.find(c => c.id === key));
      return wears ? mark(s, text, wears, 'verb', key) : esc(text);
    }).join('');
  }
  const SCENE = '<i class="sun"></i><i class="hill"></i><i class="hill b"></i>';
  const cardsHtml = (s, lang, level, shows) => {
    const card = (id, name, says, picture) => `<button type="button" class="mode-card" data-shows="${id}" aria-pressed="${shows === id}">${picture}<span class="mode-name">${esc(t(name))}</span><span class="mode-says">${esc(t(says))}</span></button>`;
    const words = firstWords(lang, levelsOf(s, lang, level)[0] || '1', 3).map(w => `<span lang="${lang}">${esc(w)}</span>`).join('');
    return '<div class="mode-two">' + card('hunt', 'd.modeHunt', 'd.modeHuntLine', `<span class="tv" aria-hidden="true">${SCENE}<span class="sub" lang="${lang}">${lineHtml(s, lang, level)}</span></span>`) +
      card('chill', 'd.modeChill', 'd.modeChillLine', `<span class="flow" aria-hidden="true"><span class="tv">${SCENE}</span><svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h17M13 2l6 6-6 6"/></svg><span class="list"><b>${esc(t('d.tabSuggested'))}</b>${words}</span></span>`) + '</div>';
  };
  const chillHtml = () => `<section class="panel chill-part"><h2>${esc(t('d.modeChill'))}</h2><p>${esc(t('choose.chill'))}</p><ol>${[['chill.watch', 'chill.watchIs'], ['chill.listen', 'chill.listenIs'], ['chill.later', 'chill.laterIs']].map(([a, b]) => `<li><b>${esc(t(a))}</b>${esc(t(b))}</li>`).join('')}</ol></section>`;

  // A card for each hunter: what it is on the left, its settings on the right. shows: the mode whose part is open, data-shows="chill". The buttons: data-pick, data-mine, data-look="sep:color", data-look="sep:" = off. Nothing
  // looks chosen in a hunter that is off, and a choice switches it on; its part says so.
  // dots (since v0.74.0): colors can be picked, data-dot="m:red", since v0.86.0 "hl:3.2:blue" and data-same, and data-usual; data-tint="f": which article the dots of Article Hunter are for (tint).
  const dotVars = (part, c) => { const C = g.LombColors, solid = a => `rgb(${C.HIGHLIGHTS[c].split(', ').map(v => Math.round(v * a + 255 * (1 - a))).join(', ')})`;
    return part.startsWith('hl') ? `--dot:${solid(.55)};--dot-d:${solid(.75)}` : `--dot:${C.COLORS[c][0]};--dot-d:${C.COLORS[c][2]}`; };
  function dotsHtml(s, part, name) {
    const now = g.LombColors.colorOf(s, part), all = g.LombColors.choices(part);
    return `<div class="dots" role="group" aria-label="${esc(name)}">${part.includes(':') ? '' : `<span aria-hidden="true">${esc(t('look.color'))}</span>`}` + (all.includes(now) ? all : [now, ...all]).map(c => {
      const says = t('color.' + c), title = esc(says[0].toUpperCase() + says.slice(1));
      return `<button type="button" data-dot="${part}:${c}" aria-pressed="${c === now}" title="${title}" aria-label="${title}" style="${dotVars(part, c)}"></button>`; }).join('') + '</div>';
  }
  // The words of the levels picked, one level all five, more of them three each, and the level's color with them.
  function wordsHtml(s, lang, level, dots) {
    const levels = levelsOf(s, lang, level), look = huntsOf(s, lang).includes('word') ? lookOf(s, lang, CONCEPTS[0]) : null;
    if (!levels.length) return `<div class="hunt-words"><p>${esc(t('choose.noWords'))}</p></div>`;
    const part = dots && PART_OF[look];
    return levels.map(x => `<div class="hunt-row hunt-words"><p><b>${x}</b> <span lang="${lang}">${WORDS[lang][x].split(' · ').slice(0, levels.length > 1 ? 3 : 5).map(w => look ? mark(s, w, look, 'word', x) : `<i>${esc(w)}</i>`).join(' ')}</span></p>` +
      (part ? dotsHtml(s, part + ':' + x, t('hunt.level', { n: x })) : '') + '</div>').join('') +
      (part && levels.length > 1 ? `<p class="own-colors"><button type="button" data-same="1">${esc(t(oneColor(s, lang, level, part) ? 'choose.each' : 'choose.same'))}</button></p>` : '');
  }
  function chooseHtml(s, lang, { level, colors = true, dots = false, tint = 'm', shows = 'hunt' } = {}) {
    if (!LANGS.includes(lang)) return '';
    const on = huntsOf(s, lang);
    const show = (x, look, h, key) => `<span lang="${lang}">${example(x, look, h, colors, s, key)}</span>`;
    // Left: a sample in the look of today, as on the video.
    const first = levelsOf(s, lang, level)[0], levelLook = on.includes('word') && first ? lookOf(s, lang, CONCEPTS[0]) : null;
    const sample = { word: levelLook ? mark(s, 'Aa', levelLook, 'word', first) : 'Aa', verb: `<span lang="${lang}">${sampleHtml(s, lang, 'verb', level)}</span>`,
      gender: ARTICLES[lang].map(a => `<i class="dot${on.includes('gender') ? ' lomb-hn-' + a[1] : ''}"></i>`).join(''), saved: '<i class="lomb-hstar">★</i>' };
    const part = (h, says, body) => `<section class="panel hunt-part" data-hunter="${h}"><header><span class="hunt-sample" aria-hidden="true">${sample[h]}</span><h3>${esc(nameOf(h).replace('★ ', ''))}</h3>${says.map(x => `<p>${esc(t(x))}</p>`).join('')}</header><div class="hunt-body">${body}</div></section>`;
    const row = (c, name, body, more = '') => {
      const is = on.includes(c.hunter), now = is ? lookOf(s, lang, c) : null;
      const button = (look, text) => `<button type="button" data-look="${c.id}:${look || ''}" aria-pressed="${now === look && (is || c.hunter === 'verb')}">${esc(text)}</button>`;
      return `<div class="hunt-row"><div>${body}</div><div class="hunt-look"><div class="seg" role="group" aria-label="${esc(name)}">${c.looks.map(l => button(l, lookName(l))).join('')}${c.hunter === 'verb' ? button(null, t('hunt.off')) : ''}</div>${more}</div></div>`;
    };
    const nameIn = c => t(c.about[lang][0][0]);                                  // per language: "hätte, wäre, könnte", "sería, podría"
    const verb = c => row(c, nameIn(c), `<b>${esc(nameIn(c))}</b> <small>· ${esc(t('hunt.level', { n: c.levels[lang] }))}</small><p class="about-ex">${show(c.about[lang][0][2], on.includes('verb') ? lookOf(s, lang, c) : lookOf(s, lang, c) || c.usual, 'verb', c.id)}</p>` +
      `<p class="hunt-hard">${t('choose.hard', { a: `<span lang="${lang}">${esc(c.hard[lang][0])}</span>`, b: `<span lang="${lang}">${esc(c.hard[lang][1])}</span>` })}</p>`, dots && on.includes('verb') && lookOf(s, lang, c) === 'color' ? dotsHtml(s, 'verb:' + c.id, nameIn(c)) : '');
    const off = h => on.includes(h) ? '' : `<p class="hunt-off">${esc(t('choose.off'))}</p>`;
    const at = ARTICLES[lang].some(a => a[1] === tint) ? tint : 'm';
    const verbs = conceptsOf('verb', lang).map((c, i) => [c, i]).sort((a, b) => a[0].levels[lang] - b[0].levels[lang] || a[1] - b[1]).map(x => x[0]);      // the easier ones first
    const { boxes, note } = NOUNS[lang];
    const nouns = boxes.map(([one, more], i) => { const x = ARTICLES[lang][i][1], text = `<b>${example(one, 'color', 'gender', colors)}</b><small>${example(more, 'color', 'gender', colors)}</small>`;
      return dots ? `<button type="button" lang="${lang}" data-tint="${x}" aria-pressed="${x === at}">${text}</button>` : `<div lang="${lang}">${text}</div>`; }).join('');
    return cardsHtml(s, lang, level, shows) + (shows === 'chill' ? chillHtml() : `<div class="hunt-mode"><h2>${esc(t('choose.hunters'))}</h2><p>${esc(t('choose.hunt'))}</p>` +
      part('word', ['choose.level'], (level ? '' : `<p class="hunt-need"><a href="#settings:${lang}">${esc(t('hunt.noLevel'))}</a></p>`) + off('word') + levelsHtml(s, lang, level, on.includes('word'), dots) +
        row(CONCEPTS[0], t('choose.look'), esc(t('choose.look'))) + wordsHtml(s, lang, level, dots)) +
      part('verb', ['choose.verb', 'choose.verbMore'], off('verb') + verbs.map(verb).join('')) +
      part('gender', ['choose.gender', 'choose.genderMore'], `<div class="tints" role="group" aria-label="${esc(t('hunt.gender'))}">${nouns}</div>` + (dots ? dotsHtml(s, at, ARTICLES[lang].find(a => a[1] === at)[0]) + `<p>${esc(t('choose.grayToo'))}</p>` : '') + `<p class="hunt-note">${t(note[0], { w: `<b lang="${lang}">${example(note[1], 'color', 'gender', colors)}</b>` })}</p>`) +
      part('saved', ['choose.saved'], `<p class="about-ex">${show(SAVED[lang][0][2])}</p>`) +
      (dots && g.LombColors.changed(s) ? `<p class="own-colors"><button type="button" data-usual="1">${esc(t('choose.usual'))}</button></p>` : '') + '</div>');
  }

  g.LombHunters = { MODES, LOOKS, CONCEPTS, WORDS, NOUNS, HUNTERS, modeOf, modeSettings, huntsOf, conceptsOf, lookOf, looksOf, active, toggle, pick, LEVELS, usualLevels, levelsOf, stepsOf, levelOfStep, huntsOwn, pickLevel, backToMine, upgrade, fresh, movedText, switchesHtml, PAGE, aboutOf, aboutHtml, choose, chooseHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
