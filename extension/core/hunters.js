// Hunt mode and Chill mode, and the hunters of Hunt mode (ops/pm/specs/three-looks.md, since v0.58.0): what each one marks, in which look,
// and what happens when two want the same look. Shared by the YouTube script, the popup, the background worker and My Words.
//
// settings.mode   'hunt' | 'chill', one for all languages. Until v0.58.0 there was 'standard' too: now it is Hunt with everything off.
// settings.hunts  { de: ["word", "verb", "saved"] }: the hunters switched on, per learning language.
// settings.looks  { de: { sep: "color", refl: null } }: the look picked for a concept, null = not marked, missing = its usual look.
// settings.huntLevels { de: ["3.1", "5.1"] }: the levels picked for Vocabulary Hunter (since v0.63.0), missing = the user's own and the next one.
// settings.colors { hl: "green", m: "purple" }: the colors picked, for all languages (core/colors.js, since v0.74.0).
// settings.hunters 2: these settings know the hunters (upgrade() below has run).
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
  // Two hunters never share a look, so each look means one thing: the one just chosen keeps it, the other moves to a free look that
  // fits all it had in the old one (its usual look first). Is there none, it goes off and keeps its picks.
  function settle(s, lang, hunter) {
    const next = { hunts: s.hunts, looks: s.looks }, moved = [], taken = looksOf(next, lang, hunter);
    for (const other of HUNTERS) {
      if (other === hunter || !huntsOf(next, lang).includes(other)) continue;
      for (const look of looksOf(next, lang, other).filter(l => taken.includes(l))) {
        const mine = conceptsOf(other, lang).filter(c => lookOf(next, lang, c) === look);
        const used = huntsOf(next, lang).filter(h => h !== other).flatMap(h => looksOf(next, lang, h));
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
  function set(settings, lang, id, look) {
    const s = both(settings), c = CONCEPTS.find(x => x.id === id);
    if (!c || !fits(c, lang)) return { patch: s, moved: [] };
    const now = huntsOf(s, lang).includes(c.hunter) ? lookOf(s, lang, c) : null;
    return (look || null) === now ? { patch: s, moved: [] } : pick(settings, lang, id, look || now);
  }
  // A color is picked (since v0.74.0). moved: the one that had it, when it can be seen: a gender, or a hunter that wears a color now.
  function pickColor(settings, lang, part, color) {
    const { colors, swapped } = g.LombColors.pick(settings, part, color), next = Object.assign({}, settings, { colors });
    const article = ARTICLES[lang].find(a => a[1] === swapped), worn = ['word', 'verb'].includes(swapped) && huntsOf(settings, lang).includes(swapped) && looksOf(settings, lang, swapped).includes('color');
    return { patch: { colors }, moved: article || worn ? [{ hunter: swapped, name: article && article[0], color: g.LombColors.of(next)[swapped] }] : [] };
  }
  // What a click on that page asks for: { mine } · { level } · { id, look } · { tint, color } · { usual }. own: the user's level in this language, or null.
  const choose = (settings, lang, x, own) => !LANGS.includes(lang) ? { patch: {}, moved: [] } : x.usual ? { patch: { colors: {} }, moved: [] } : x.tint ? pickColor(settings, lang, x.tint, x.color) : x.mine ? backToMine(settings, lang) : x.level ? pickLevel(settings, lang, x.level, own) : set(settings, lang, x.id, x.look);

  // A button with a level: in or out. In a hunter that is off nothing looks picked, so the click picks just this one and switches it on.
  // The last one out switches the hunter off, and the next time it starts again with the user's own level.
  function pickLevel(settings, lang, x, level) {
    if (!LEVELS.includes(x)) return { patch: {}, moved: [] };
    const on = huntsOf(settings, lang).includes('word'), now = on ? levelsOf(settings, lang, level) : [];
    const next = now.includes(x) ? now.filter(y => y !== x) : LEVELS.filter(y => y === x || now.includes(y));
    if (!next.length) return backToMine(settings, lang, toggle(settings, lang, 'word', false));
    const r = on ? { patch: {}, moved: [] } : toggle(settings, lang, 'word', true);
    return { patch: Object.assign({}, r.patch, { huntLevels: Object.assign({}, settings.huntLevels, { [lang]: next }) }), moved: r.moved };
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
    if (s.hunters === 2) return s;
    const was = ['hunt', 'standard', 'chill'].includes(s.mode) ? s.mode : s.hunt === true ? 'hunt' : 'standard';
    const before = lang => was === 'standard' ? [] : stored(s, lang) || (was === 'hunt' ? ['word'] : []);
    const next = Object.assign({}, s, { mode: was === 'chill' ? 'chill' : 'hunt', hunts: Object.fromEntries(LANGS.map(l => [l, before(l)])), hunters: 2 });
    delete next.hunt; delete next.askHunt;
    return next;
  }
  const fresh = () => ({ mode: 'hunt', hunts: Object.fromEntries(LANGS.map(l => [l, [...NEW]])), hunters: 2 });

  // ---------- texts, and the switches in the Lomb icon's popup (since v0.65.0; before that a menu in the sidebar) ----------
  const t = (key, vars) => g.LombI18n.t(key, vars), esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nameOf = hunter => t(NAMES[hunter]), lookName = look => t('look.' + look);
  const movedText = moved => moved.map(m => m.color ? t('color.moved', { what: m.name || nameOf(m.hunter), color: t('color.' + m.color) }) : t(m.look ? 'hunt.moved' : 'hunt.movedOff', { hunter: nameOf(m.hunter), look: m.look && lookName(m.look) })).join(' ');
  const ARTICLES = { de: [['der', 'm'], ['die', 'f'], ['das', 'n']], es: [['el', 'm'], ['la', 'f']] };
  const wear = (look, hunter) => look === 'color' ? hunter === 'gender' ? 'lomb-hn-m' : 'lomb-hc-' + hunter : look ? 'lomb-hl-' + look : '';
  // The ten levels, the user's own with a ring, and the way back after the first pick.
  function levelsHtml(s, lang, level, is) {
    const now = is ? levelsOf(s, lang, level) : [];
    return `<div class="lomb-hlevels" role="group" aria-label="${esc(t('hunt.levels'))}">` + LEVELS.map(x => { const own = x === String(level), says = esc(t(own ? 'hunt.own' : 'hunt.level', { n: x }));
      return `<button data-pick="${x}" aria-pressed="${now.includes(x)}"${own ? ` class="own" title="${says}"` : ''} aria-label="${says}">${x}</button>`; }).join('') +
      '</div>' + (is && level && pickedLevels(s, lang) ? `<p class="lomb-hmany"> <button data-mine="1">${esc(t('hunt.mine'))}</button></p>` : '');
  }
  // The popup's four switches, each with a small sample in its own look, gray while it is off. Verb Hunter shows the first of its concepts that is marked.
  const SAMPLES = { de: { sep: 'rufe … an', refl: 'freue mich', prep: 'warte auf', would: 'hätte', passive: 'wird gemacht' }, es: { refl: 'me acuerdo', prep: 'sueño con', would: 'sería', passive: 'fue construido' } };
  function sayLevels(list) {
    const some = list.length > 3 ? list.slice(0, 2) : list;
    return list.length > 3 ? `${some.join(', ')} +${list.length - 2}` : new Intl.ListFormat(g.LombI18n.lang, { type: 'conjunction' }).format(some);
  }
  function sampleHtml(s, lang, h, level) {
    const is = huntsOf(s, lang).includes(h), one = (text, look) => is && look ? `<i class="${wear(look, h)}">${esc(text)}</i>` : esc(text);
    if (h === 'word') {
      const levels = levelsOf(s, lang, level);
      return levels.length ? one(sayLevels(levels), lookOf(s, lang, CONCEPTS[0])) : `<a href="${SETTINGS}:${lang}" target="_blank" rel="noopener">${esc(t('hunt.noLevel'))}</a>`;
    }
    if (h === 'verb') { const all = conceptsOf('verb', lang), c = all.find(c => lookOf(s, lang, c)) || all[0]; return one(SAMPLES[lang][c.id], lookOf(s, lang, c)); }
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
  const example = (text, look, hunter, colors) => esc(text).replace(/\[(.+?)\]/g, (_, x) => `<i class="${wear(look, hunter)}">${x}</i>`)
    .replace(/\{([mfnx]):(.+?)\}/g, (_, g, x) => colors ? `<i class="lomb-hn-${g}">${x}</i>` : x).replace('★', '<i class="lomb-hstar">★</i>');
  function aboutHtml(s, lang, { colors = true } = {}) {
    if (!LANGS.includes(lang)) return '';
    const all = aboutOf(lang);
    return HUNTERS.map(h => {
      const lines = all.filter(x => x.hunter === h).flatMap(({ c, lines }) => lines.map(([name, says, one, like]) => {
        const look = c && (lookOf(s, lang, c) || c.usual), show = x => `<span lang="${lang}">${example(x, look, h, colors)}</span>`;
        return `<li><div><b>${name ? esc(t(name)) : ARTICLES[lang].map(a => a[0]).join(', ')}</b><p>${esc(t(says))}</p></div>` +
          `<p class="about-ex">${like ? t('about.like', { a: show(one), b: show(like) }) : show(one)}</p></li>`;
      }));
      return (h === 'saved' ? '' : `<h3>${esc(nameOf(h))}</h3>`) + `<ul>${lines.join('')}</ul>`;
    }).join('');
  }

  // ---------- the page Modes on My Words (since v0.64.0): the same explanations, and here the levels and looks are chosen ----------
  // One card for Hunt mode, in it a part per hunter (since v0.74.0, ops/pm/specs/modes-page.md). Its buttons: data-pick, data-mine, data-look="sep:color", data-look="sep:" = off. Nothing
  // looks chosen in a hunter that is off, and a choice switches it on; its part says so.
  // dots (since v0.74.0): colors can be picked, data-dot="m:red" and data-usual; data-tint="f": which article the dots of Article Hunter are for (tint).
  function dotsHtml(s, part, name) {
    const now = g.LombColors.of(s)[part], { HIGHLIGHTS, COLORS } = g.LombColors;
    return `<div class="dots" role="group" aria-label="${esc(name)}"><span aria-hidden="true">${esc(t(part === 'hl' ? 'look.highlight' : 'look.color'))}</span>` + g.LombColors.choices(part).map(c => {
      const says = t('color.' + c), title = esc(says[0].toUpperCase() + says.slice(1)), [light, , dark] = part === 'hl' ? [`rgba(${HIGHLIGHTS[c]}, .55)`, '', `rgba(${HIGHLIGHTS[c]}, .75)`] : COLORS[c];
      return `<button type="button" data-dot="${part}:${c}" aria-pressed="${c === now}" title="${title}" aria-label="${title}" style="--dot:${light};--dot-d:${dark}"></button>`; }).join('') + '</div>';
  }
  // The words of the levels picked: one level all five, more of them three each. From four levels on over the whole width.
  function wordsHtml(s, lang, level) {
    const levels = levelsOf(s, lang, level), look = huntsOf(s, lang).includes('word') ? lookOf(s, lang, CONCEPTS[0]) : null;
    if (!levels.length) return `<p>${esc(t('choose.noWords'))}</p>`;
    return levels.map(x => `<p><b>${x}</b> <span lang="${lang}">${WORDS[lang][x].split(' · ').slice(0, levels.length > 1 ? 3 : 5).map(w => `<i class="${wear(look, 'word')}">${esc(w)}</i>`).join(' ')}</span></p>`).join('');
  }
  function chooseHtml(s, lang, { level, colors = true, dots = false, tint = 'm' } = {}) {
    if (!LANGS.includes(lang)) return '';
    const on = huntsOf(s, lang);
    const show = (x, look, h) => `<span lang="${lang}">${example(x, look, h, colors)}</span>`;
    const part = (h, says, body) => `<div class="hunt-part" data-hunter="${h}"><h3>${esc(nameOf(h)).replace('★', '<i class="lomb-hstar" aria-hidden="true">★</i>')}</h3><p>${esc(t(says))}</p>${body}</div>`;
    const row = (c, name, body, wide) => {
      const is = on.includes(c.hunter), now = is ? lookOf(s, lang, c) : null;
      const button = (look, text) => `<button type="button" data-look="${c.id}:${look || ''}" aria-pressed="${now === look && (is || c.hunter === 'verb')}">${esc(text)}</button>`;
      return `<div class="hunt-row${wide ? ' wide' : ''}"><div>${body}</div><div class="seg" role="group" aria-label="${esc(name)}">${c.looks.map(l => button(l, lookName(l))).join('')}${c.hunter === 'verb' ? button(null, t('hunt.off')) : ''}</div></div>`;
    };
    const nameIn = c => t(c.about[lang][0][0]);                                  // per language: "hätte, wäre, könnte", "sería, podría"
    const verb = c => row(c, nameIn(c), `<b>${esc(nameIn(c))}</b><p class="about-ex">${show(c.about[lang][0][2], on.includes('verb') ? lookOf(s, lang, c) : lookOf(s, lang, c) || c.usual, 'verb')}</p>` +
      `<p class="hunt-hard">${t('choose.hard', { a: `<span lang="${lang}">${esc(c.hard[lang][0])}</span>`, b: `<span lang="${lang}">${esc(c.hard[lang][1])}</span>` })}</p>`);
    const off = h => on.includes(h) ? '' : `<p class="hunt-off">${esc(t('choose.off'))}</p>`;
    const worn = h => dots && on.includes(h) ? looksOf(s, lang, h) : [], levelLook = worn('word')[0];
    const byLevel = {}, at = ARTICLES[lang].some(a => a[1] === tint) ? tint : 'm';
    for (const c of conceptsOf('verb', lang)) (byLevel[c.levels[lang]] = byLevel[c.levels[lang]] || []).push(c);
    const { boxes, note } = NOUNS[lang];
    const nouns = boxes.map(([one, more], i) => { const x = ARTICLES[lang][i][1], text = `<b>${example(one, 'color', 'gender', colors)}</b><small>${example(more, 'color', 'gender', colors)}</small>`;
      return dots ? `<button type="button" lang="${lang}" data-tint="${x}" aria-pressed="${x === at}">${text}</button>` : `<div lang="${lang}">${text}</div>`; }).join('');
    return `<section class="panel hunt-mode"><h2>${esc(t('d.modeHunt'))}</h2><p>${esc(t('d.modeHuntLine') + ' ' + t('choose.hunt'))}</p>` +
      part('word', 'choose.level', (level ? '' : `<p class="hunt-need"><a href="#settings:${lang}">${esc(t('hunt.noLevel'))}</a></p>`) + off('word') + levelsHtml(s, lang, level, on.includes('word')) +
        row(CONCEPTS[0], t('hunt.these'), `<div class="hunt-words">${wordsHtml(s, lang, level)}</div>`, levelsOf(s, lang, level).length > 3) + (levelLook === 'highlight' || levelLook === 'color' ? dotsHtml(s, levelLook === 'color' ? 'word' : 'hl', t('hunt.word')) : '')) +
      part('verb', 'choose.verb', off('verb') + Object.keys(byLevel).sort().map(n => `<h4>${esc(t('hunt.level', { n }))}</h4>` + byLevel[n].map(verb).join('')).join('') + (worn('verb').includes('color') ? dotsHtml(s, 'verb', t('hunt.verb')) : '')) +
      part('gender', 'choose.gender', `<div class="tints" role="group" aria-label="${esc(t('hunt.gender'))}">${nouns}</div>` + (dots ? dotsHtml(s, at, ARTICLES[lang].find(a => a[1] === at)[0]) + `<p>${esc(t('choose.grayToo'))}</p>` : '') + `<p class="hunt-note">${t(note[0], { w: `<b lang="${lang}">${example(note[1], 'color', 'gender', colors)}</b>` })}</p>`) +
      part('saved', SAVED[lang][0][1], `<p class="about-ex">${show(SAVED[lang][0][2])}</p>`) +
      (dots && g.LombColors.changed(s) ? `<p class="own-colors"><button type="button" data-usual="1">${esc(t('choose.usual'))}</button></p>` : '') + '</section>';
  }

  g.LombHunters = { MODES, LOOKS, CONCEPTS, WORDS, NOUNS, HUNTERS, modeOf, modeSettings, huntsOf, conceptsOf, lookOf, looksOf, active, toggle, pick, LEVELS, usualLevels, levelsOf, stepsOf, huntsOwn, pickLevel, backToMine, upgrade, fresh, movedText, switchesHtml, PAGE, aboutOf, aboutHtml, choose, chooseHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
