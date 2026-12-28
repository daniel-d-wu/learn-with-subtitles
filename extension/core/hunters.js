// Hunt mode and Chill mode, and the hunters of Hunt mode (ops/pm/specs/three-looks.md, since v0.58.0): what each one marks, in which look,
// and what happens when two want the same look. Shared by the YouTube script, the popup and the background worker.
//
// settings.mode   'hunt' | 'chill', one for all languages. Until v0.58.0 there was 'standard' too: now it is Hunt with everything off.
// settings.hunts  { de: ["word", "verb", "saved"] }: the hunters switched on, per learning language.
// settings.looks  { de: { sep: "color", refl: null } }: the look picked for a concept, null = not marked, missing = its usual look.
// settings.hunters 2: these settings know the hunters (upgrade() below has run).
(function (g) {
  'use strict';
  const MODES = ['hunt', 'chill'], LANGS = ['de', 'es'], LOOKS = ['highlight', 'color', 'underline'];
  // One row per concept. A new one needs a line here, its texts in core/i18n.js and its words in core/marks.js; the menu follows by itself.
  // about: its lines in "What the marks mean" (Settings on My Words, since v0.60.0), per language: what, one sentence, an example, and what
  // the example is like. In the examples [ ] wears the look of the concept, {m: } the color of a gender (x: gray). Never leave it out:
  // tools/test_hunters.js wants a line for every concept and language, tools/test_marks.js wants Lomb to mark the examples just so.
  // levels: at which level learners meet it, 1 to 5, for each language that has it; null = the user's own level. It only informs.
  const CONCEPTS = [
    { id: 'level', hunter: 'word', looks: ['highlight', 'color', 'underline'], usual: 'highlight', levels: { de: null, es: null },
      about: { de: [['concept.level', 'about.level', '[Geduld]']], es: [['concept.level', 'about.level', '[ejercicio]']] } },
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
  const LINES = { word: 'hunt.wordLine', verb: 'hunt.verbLine', gender: 'hunt.genderLine', saved: 'hunt.savedLine' };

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
  // The switches of the popup. level: the user has one for this language (Level Hunter needs it).
  const rows = (s, lang, level) => HUNTERS.map(id => ({ id, on: huntsOf(s, lang).includes(id), name: nameOf(id), line: t(id === 'word' && !level ? 'pop.huntNoLevel' : LINES[id]) }));
  const movedText = moved => moved.map(m => t(m.look ? 'hunt.moved' : 'hunt.movedOff', { hunter: nameOf(m.hunter), look: m.look && lookName(m.look) })).join(' ');
  const ARTICLES = { de: [['der', 'm'], ['die', 'f'], ['das', 'n']], es: [['el', 'm'], ['la', 'f']] };
  const wear = (look, hunter) => look === 'color' ? hunter === 'gender' ? 'lomb-hn-m' : 'lomb-hc-' + hunter : look ? 'lomb-hl-' + look : '';
  function conceptName(c, lang, look) {
    if (c.id === 'gender') return ARTICLES[lang].map(([w, x]) => look ? `<i class="lomb-hn-${x}">${w}</i>` : w).join(', ');
    return `<i class="${wear(look, c.hunter)}">${esc(t('concept.' + c.id))}</i>`;
  }
  // The small gray numbers: the level of a concept, or of all concepts of a folded hunter, each once.
  const numbers = (concepts, lang, level) => [...new Set(concepts.map(c => c.levels[lang] || Math.floor(+level) || 0))].filter(Boolean).sort()
    .map(n => { const says = esc(t('hunt.level', { n, name: t('freq.' + n) })); return ` <b class="lomb-hlv" role="img" title="${says}" aria-label="${says}">${n}</b>`; }).join('');
  // open: the hunters whose concepts are shown (a Set) · note: movedText of the last change.
  function menuHtml(s, lang, { level, open, note }) {
    const on = huntsOf(s, lang);
    const row = h => {
      const is = on.includes(h), concepts = conceptsOf(h, lang), wide = concepts.length && open.has(h), name = esc(nameOf(h));
      const looks = looksOf(s, lang, h).map(l => `<i class="${wear(l, h)}">${esc(lookName(l))}</i>`).join(' ');
      const columns = LOOKS.filter(l => concepts.some(c => c.looks.includes(l)));
      const dot = (c, l) => c.looks.includes(l) ? `<button class="lomb-hdot" data-look="${c.id}:${l}" aria-pressed="${lookOf(s, lang, c) === l}" aria-label="${esc(`${c.id === 'gender' ? ARTICLES[lang].map(a => a[0]).join(', ') : t('concept.' + c.id)}: ${lookName(l)}`)}"></button>` : '<span></span>';
      return `<div class="lomb-hrow"><button class="lomb-hsw" role="switch" aria-checked="${is}" data-hunt="${h}" aria-label="${name}"></button>` +
        (concepts.length ? `<button class="lomb-hname" data-open="${h}" aria-expanded="${!!wide}">${name}${wide ? '' : numbers(concepts, lang, level)} <span aria-hidden="true">${wide ? '▴' : '▾'}</span></button>` : `<span class="lomb-hname">${name.replace('★', '<i class="lomb-hstar">★</i>')}</span>`) +
        (concepts.length && !wide ? `<span class="lomb-hlook">${is ? looks : esc(t('hunt.off'))}</span>` : '') + `</div>` +
        (h === 'word' && !level ? `<small class="lomb-hneed">${esc(t('pop.huntNoLevel'))}</small>` : '') +
        (wide ? `<div class="lomb-hbox${is ? '' : ' off'}" style="grid-template-columns:1fr${' auto'.repeat(columns.length)}"><span></span>${columns.map(l => `<i class="lomb-hcol ${wear(l, h)}">${esc(lookName(l))}</i>`).join('')}` +
          concepts.map(c => `<span class="lomb-hcon">${conceptName(c, lang, lookOf(s, lang, c))}${numbers([c], lang, level)}</span>${columns.map(l => dot(c, l)).join('')}`).join('') + `</div>` : '');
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
        return `<li><div><b>${name ? esc(t(name)) : ARTICLES[lang].map(a => a[0]).join(', ')}</b>${c && !i ? numbers([c], lang, level) : ''}<p>${esc(t(says))}</p></div>` +
          `<p class="about-ex">${like ? t('about.like', { a: show(one), b: show(like) }) : show(one)}</p></li>`;
      }));
      return (h === 'saved' ? '' : `<h3>${esc(nameOf(h))}</h3>`) + `<ul>${lines.join('')}</ul>`;
    }).join('');
  }

  g.LombHunters = { MODES, LOOKS, CONCEPTS, HUNTERS, modeOf, modeSettings, huntsOf, conceptsOf, lookOf, looksOf, active, toggle, pick, upgrade, fresh, rows, movedText, menuHtml, aboutOf, aboutHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
