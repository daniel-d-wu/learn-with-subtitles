// Hunt mode and Chill mode, and the hunters of Hunt mode (ops/pm/specs/three-looks.md, since v0.58.0): what each one marks, in which look,
// and what happens when two want the same look. Shared by the YouTube script, the popup, the background worker and My Words.
//
// settings.mode   'hunt' | 'chill', one for all languages. Until v0.58.0 there was 'standard' too: now it is Hunt with everything off.
// settings.hunts  { de: ["word", "verb", "saved"] }: the hunters switched on, per learning language.
// settings.looks  { de: { sep: "color", refl: null } }: the look picked for a concept, null = not marked, missing = its usual look.
// settings.huntLevels { de: ["3.1", "5.1"] }: the levels picked for Level Hunter (since v0.63.0), missing = the user's own and the next one.
// settings.hunters 2: these settings know the hunters (upgrade() below has run).
(function (g) {
  'use strict';
  const MODES = ['hunt', 'chill'], LANGS = ['de', 'es'], LOOKS = ['highlight', 'color', 'underline'];
  // The levels to pick from, as in core/my_level.js. "1" is step 1.2: the 300 most common words are never marked.
  const LEVELS = ['1', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '5.1', '5.2', '5.3'];
  // One row per concept. A new one needs a line here, its texts in core/i18n.js and its words in core/marks.js; the menu follows by itself.
  // about: its lines in "What the marks mean" (Settings on My Words, since v0.60.0), per language: what, one sentence, an example, and what
  // the example is like. In the examples [ ] wears the look of the concept, {m: } the color of a gender (x: gray). Never leave it out:
  // tools/test_hunters.js wants a line for every concept and language, tools/test_marks.js wants Lomb to mark the examples just so.
  // levels: at which level learners meet it, 1 to 5, for each language that has it; null = the user's own level. It only informs.
  const CONCEPTS = [
    { id: 'level', hunter: 'word', looks: ['highlight', 'color', 'underline'], usual: 'highlight', levels: { de: null, es: null },
      about: { de: [['concept.level', 'about.level', 'Hab ein bisschen [Geduld].']], es: [['concept.level', 'about.level', 'Este [ejercicio] es fácil.']] } },
    { id: 'sep', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', levels: { de: 1 },
      about: { de: [['concept.sep', 'about.sep', 'Sie [ruft] ihn [an].']] } },
    { id: 'refl', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', levels: { de: 2, es: 2 },
      about: { de: [['concept.refl', 'about.reflDe', 'Ich [freue mich].']], es: [['concept.refl', 'about.reflEs', '[Me levanto].']] } },
    { id: 'prep', hunter: 'verb', looks: ['color', 'underline'], usual: 'underline', levels: { de: 2, es: 2 },
      about: { de: [['concept.prep', 'about.prep', 'Wir [warten auf] sie.']], es: [['concept.prep', 'about.prep', '[Sueño con] un viaje.']] } },
    { id: 'gender', hunter: 'gender', looks: ['color'], usual: 'color', levels: { de: 1, es: 1 },
      about: {
        de: [['', 'about.gender', '{m:der Kurs} · {f:die Küche} · {n:das Haus}'], ['about.pluralName', 'about.plural', '{n:die Kinder}', '{n:das Kind}'],
          ['about.caseName', 'about.case', 'in {f:der Küche}', '{f:die Küche}'], ['about.grayName', 'about.gray', '{x:die Leute}']],
        es: [['', 'about.gender', '{m:el viaje} · {f:la noticia}'], ['about.pluralName', 'about.plural', '{m:los viajes}', '{m:el viaje}'],
          ['about.elName', 'about.el', '{f:el agua}', '{f:las aguas}']] } },
  ];
  const SAVED = { de: [['hunt.saved', 'about.saved', '★Geduld']], es: [['hunt.saved', 'about.saved', '★ejercicio']] };
  // word: Level Hunter · verb: Verb Hunter · gender: Noun Hunter · saved: ★, without concepts and without a look of its own to choose.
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
    return x === null || c.looks.includes(x) ? x : c.usual;
  }
  const looksOf = (s, lang, hunter) => { const l = conceptsOf(hunter, lang).map(c => lookOf(s, lang, c)); return LOOKS.filter(x => l.includes(x)); };
  // ---------- the levels of Level Hunter (since v0.63.0) ----------
  // level: the user's own in this language, or null. Before the user picks: their own and the next one, as for Suggested words.
  const usualLevels = level => { const at = LEVELS.indexOf(String(level)); return at < 0 ? [] : LEVELS.slice(at, at + 2); };
  function pickedLevels(s, lang) {
    const l = s && s.huntLevels && Object.hasOwn(s.huntLevels, lang) ? s.huntLevels[lang] : null, ok = Array.isArray(l) ? LEVELS.filter(x => l.includes(x)) : [];
    return ok.length ? ok : null;
  }
  const levelsOf = (s, lang, level) => pickedLevels(s, lang) || usualLevels(level);
  // As the groups of the word list ("1.2", "3.1"), what is marked while Level Hunter is on.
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
  // A circle of the menu. In a hunter that is off it switches the hunter on. The chosen one again takes the concept out; the last one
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
  // What a click on that page asks for: { mine } · { level } · { id, look }. own: the user's level in this language, or null.
  const choose = (settings, lang, x, own) => !LANGS.includes(lang) ? { patch: {}, moved: [] } : x.mine ? backToMine(settings, lang) : x.level ? pickLevel(settings, lang, x.level, own) : set(settings, lang, x.id, x.look);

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

  // ---------- texts and the menu in the sidebar ----------
  const t = (key, vars) => g.LombI18n.t(key, vars), esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nameOf = hunter => t(NAMES[hunter]), lookName = look => t('look.' + look);
  const movedText = moved => moved.map(m => t(m.look ? 'hunt.moved' : 'hunt.movedOff', { hunter: nameOf(m.hunter), look: m.look && lookName(m.look) })).join(' ');
  const ARTICLES = { de: [['der', 'm'], ['die', 'f'], ['das', 'n']], es: [['el', 'm'], ['la', 'f']] };
  const wear = (look, hunter) => look === 'color' ? hunter === 'gender' ? 'lomb-hn-m' : 'lomb-hc-' + hunter : look ? 'lomb-hl-' + look : '';
  const articles = (lang, on) => ARTICLES[lang].map(([w, x]) => on ? `<i class="lomb-hn-${x}">${w}</i>` : w).join(' ');
  // One concept and one look: just a switch, without a menu. With a second concept the menu comes back by itself.
  const onlySwitch = concepts => concepts.length === 1 && concepts[0].looks.length === 1;
  // The small gray number of a level, in "What the marks mean".
  const numbers = (c, lang, level) => {
    const n = c.levels[lang] || Math.floor(+level) || 0, says = n && esc(t('hunt.level', { n, name: t('freq.' + n) }));
    return n ? ` <b class="lomb-hlv" role="img" title="${says}" aria-label="${says}">${n}</b>` : '';
  };
  // The ten levels, the user's own with a ring, and the way back after the first pick.
  // many false: without the line that says how many (the page Modes has it above).
  function levelsHtml(s, lang, level, is, many = true) {
    const now = is ? levelsOf(s, lang, level) : [];
    return `<div class="lomb-hlevels" role="group" aria-label="${esc(t('hunt.levels'))}">` + LEVELS.map(x => { const own = x === String(level), says = own && esc(t('hunt.own', { n: x }));
      return `<button data-pick="${x}" aria-pressed="${now.includes(x)}"${own ? ` class="own" title="${says}" aria-label="${says}"` : ''}>${x}</button>`; }).join('') +
      (back => `</div>${many || back ? `<p class="lomb-hmany">${many ? esc(t('hunt.many')) : ''}${back}</p>` : ''}`)(is && level && pickedLevels(s, lang) ? ` <button data-mine="1">${esc(t('hunt.mine'))}</button>` : '');
  }
  // open: the hunters whose concepts are shown (a Set) · note: movedText of the last change.
  function menuHtml(s, lang, { level, open, note }) {
    const on = huntsOf(s, lang);
    const row = h => {
      const is = on.includes(h), concepts = conceptsOf(h, lang).sort((a, b) => a.levels[lang] - b.levels[lang]), flat = !concepts.length || onlySwitch(concepts), wide = !flat && open.has(h), name = esc(nameOf(h));
      const looks = looksOf(s, lang, h).map(l => `<i class="${wear(l, h)}">${esc(lookName(l))}</i>`).join(' ');
      const columns = LOOKS.filter(l => concepts.some(c => c.looks.includes(l))), look = c => is ? lookOf(s, lang, c) : null;
      const called = c => t(c.id === 'level' ? 'hunt.these' : 'concept.' + c.id);
      const dot = (c, l) => c.looks.includes(l) ? `<button class="lomb-hdot" data-look="${c.id}:${l}" aria-pressed="${look(c) === l}" aria-label="${esc(`${called(c)}: ${lookName(l)}`)}"></button>` : '<span></span>';
      // A header above the concepts of each level, lowest first. Level Hunter has none: its levels are the buttons.
      const header = (c, i) => c.levels[lang] && (!i || concepts[i - 1].levels[lang] !== c.levels[lang]) ? `<b class="lomb-hlevel">${esc(t('hunt.header', { n: c.levels[lang] }))}</b>` : '';
      return `<div class="lomb-hrow"><button class="lomb-hsw" role="switch" aria-checked="${is}" data-hunt="${h}" aria-label="${name}"></button>` +
        (flat ? `<span class="lomb-hname">${name.replace('★', '<i class="lomb-hstar">★</i>')}</span>${concepts.length ? `<span class="lomb-hlook">${articles(lang, is)}</span>` : ''}`
          : `<button class="lomb-hname" data-open="${h}" aria-expanded="${wide}">${name} <span aria-hidden="true">${wide ? '▴' : '▾'}</span></button>${wide ? '' : `<span class="lomb-hlook">${is ? looks : esc(t('hunt.off'))}</span>`}`) + `</div>` +
        (h === 'word' && !level ? `<small class="lomb-hneed">${esc(t('hunt.noLevel'))}</small>` : '') +
        (wide ? `<div class="lomb-hbox${is ? '' : ' off'}" style="grid-template-columns:minmax(0,1fr)${' auto'.repeat(columns.length)}">${h === 'word' ? levelsHtml(s, lang, level, is) : ''}<span></span>${columns.map(l => `<i class="lomb-hcol ${wear(l, h)}">${esc(lookName(l))}</i>`).join('')}` +
          concepts.map((c, i) => `${header(c, i)}<span class="lomb-hcon"><i class="${wear(look(c), h)}">${esc(called(c))}</i></span>${columns.map(l => dot(c, l)).join('')}`).join('') + `</div>` : '');
    };
    const say = [note, on.length ? '' : t('hunt.none')].filter(Boolean).join(' ');
    return `<div class="lomb-hunts" role="group" aria-label="${esc(t('hunt.which'))}"><p class="lomb-hq">${esc(t('hunt.which'))}</p>${HUNTERS.map(row).join('')}` +
      `<p class="lomb-hsay" role="status">${esc(say)}</p><p class="lomb-habout"><a href="${PAGE}:${lang}" target="_blank" rel="noopener">${esc(t('about.link'))}</a></p></div>`;
  }

  // ---------- "What the marks mean", for Settings on My Words ----------
  // A link opens it with the language of the video: #marks:es
  const PAGE = 'https://daniel-d-wu.github.io/learn-with-subtitles/#marks';
  const aboutOf = lang => [...CONCEPTS.filter(c => fits(c, lang)).map(c => ({ c, hunter: c.hunter, lines: c.about[lang] })), { c: null, hunter: 'saved', lines: SAVED[lang] }];
  // An example as HTML: in the look the user chose, a concept that is not marked in its usual one. colors false: no colors for the genders.
  const example = (text, look, hunter, colors) => esc(text).replace(/\[(.+?)\]/g, (_, x) => `<i class="${wear(look, hunter)}">${x}</i>`)
    .replace(/\{([mfnx]):(.+?)\}/g, (_, g, x) => colors ? `<i class="lomb-hn-${g}">${x}</i>` : x).replace('★', '<i class="lomb-hstar">★</i>');
  function aboutHtml(s, lang, { level, colors = true } = {}) {
    if (!LANGS.includes(lang)) return '';
    const all = aboutOf(lang);
    return HUNTERS.map(h => {
      const lines = all.filter(x => x.hunter === h).flatMap(({ c, lines }) => lines.map(([name, says, one, like], i) => {
        const look = c && (lookOf(s, lang, c) || c.usual), show = x => `<span lang="${lang}">${example(x, look, h, colors)}</span>`;
        return `<li><div><b>${name ? esc(t(name)) : ARTICLES[lang].map(a => a[0]).join(', ')}</b>${c && !i ? numbers(c, lang, level) : ''}<p>${esc(t(says))}</p></div>` +
          `<p class="about-ex">${like ? t('about.like', { a: show(one), b: show(like) }) : show(one)}</p></li>`;
      }));
      return (h === 'saved' ? '' : `<h3>${esc(nameOf(h))}</h3>`) + `<ul>${lines.join('')}</ul>`;
    }).join('');
  }

  // ---------- the page Modes on My Words (since v0.64.0): the same explanations, and here the levels and looks are chosen ----------
  // One card per hunter. Its buttons: data-pick, data-mine (as in the menu), data-look="sep:color", data-look="sep:" = off. As in the menu nothing
  // looks chosen in a hunter that is off, and a choice switches it on; the card says so.
  function chooseHtml(s, lang, { level, colors = true } = {}) {
    if (!LANGS.includes(lang)) return '';
    const on = huntsOf(s, lang), all = aboutOf(lang);
    const show = (x, look, h) => `<span lang="${lang}">${example(x, look, h, colors)}</span>`;
    const card = (h, says, body) => `<section class="panel hunt-card" data-hunter="${h}"><h2>${esc(nameOf(h)).replace('★', '<i class="lomb-hstar" aria-hidden="true">★</i>')}</h2><p>${esc(t(says))}</p>${body}</section>`;
    const row = (c, name) => {
      const is = on.includes(c.hunter), now = is ? lookOf(s, lang, c) : null, called = t(c.id === 'level' ? 'hunt.these' : 'concept.' + c.id);
      const button = (look, text) => `<button type="button" data-look="${c.id}:${look || ''}" aria-pressed="${now === look && (is || c.hunter === 'verb')}">${esc(text)}</button>`;
      return `<div class="hunt-row"><div>${name ? `<b>${esc(called)}</b>${numbers(c, lang, level)}` : ''}<p class="about-ex">${show(c.about[lang][0][2], is ? now : lookOf(s, lang, c) || c.usual, c.hunter)}</p></div>` +
        `<div class="seg" role="group" aria-label="${esc(called)}">${c.looks.map(l => button(l, lookName(l))).join('')}${c.hunter === 'verb' ? button(null, t('hunt.off')) : ''}</div></div>`;
    };
    const off = h => on.includes(h) ? '' : `<p class="hunt-off">${esc(t('choose.off'))}</p>`;
    const [gender, ...more] = all.find(x => x.hunter === 'gender').lines, saved = all.find(x => x.hunter === 'saved').lines[0];
    return card('word', 'choose.level', (level ? '' : `<p class="hunt-need"><a href="#settings:${lang}">${esc(t('hunt.noLevel'))}</a></p>`) + off('word') + levelsHtml(s, lang, level, on.includes('word'), false) + row(CONCEPTS[0])) +
      card('verb', 'choose.verb', off('verb') + conceptsOf('verb', lang).sort((a, b) => a.levels[lang] - b.levels[lang]).map(c => row(c, true)).join('')) +
      '<div class="hunt-two">' + card('gender', gender[1], `<p class="about-ex">${show(gender[2], 'color', 'gender')}</p><details><summary>${esc(t('choose.more'))}</summary>` +
        more.map(([name, says, one, like]) => `<div><b>${esc(t(name))}</b><p>${esc(t(says))}</p><p class="about-ex">${like ? t('about.like', { a: show(one, 'color', 'gender'), b: show(like, 'color', 'gender') }) : show(one, 'color', 'gender')}</p></div>`).join('') + '</details>') +
      card('saved', saved[1], `<p class="about-ex">${show(saved[2])}</p>`) + '</div>';
  }

  g.LombHunters = { MODES, LOOKS, CONCEPTS, HUNTERS, modeOf, modeSettings, huntsOf, conceptsOf, lookOf, looksOf, active, toggle, pick, LEVELS, usualLevels, levelsOf, stepsOf, huntsOwn, pickLevel, backToMine, upgrade, fresh, movedText, menuHtml, aboutOf, aboutHtml, choose, chooseHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
