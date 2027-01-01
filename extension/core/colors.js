// The colors of the marks, and which one the user picked for what (ops/pm/specs/simple-extension.md part 3, since v0.74.0).
// On My Words, on YouTube and in the popup.
//
// settings.colors { "m": "purple", "hl:3.2": "blue", "word:4.1": "pink", "verb:sep": "orange" }: by name, one set for all languages, only what
// differs from Lomb's own. m, f, n: der, die, das. Since v0.86.0 each level of Vocabulary Hunter has its color (hl: as a highlight, word: as the
// color of the letters) and each pattern of Verb Hunter. "hl" and "word" alone: one color for every level without its own (until v0.86.0 the only one).
// paint() puts the shades of the genders on <html> as CSS variables, style() those of one mark on the mark itself. Without them the CSS uses the colors written in it.
//
// The page's <html> also gets data-lomb-colors="gender" | "none": colors for nouns or not. On My Words the button "der die das" decides,
// in the extension Article Hunter since v0.65.0 (sites/youtube/youtube.js colorNouns); an old settings.colorTheme is not read there any more.
(function (g) {
  'use strict';
  const themeOf = settings => settings && settings.colorTheme === 'none' ? 'none' : 'gender';
  const apply = (settings, doc = document) => { doc.documentElement.dataset.lombColors = themeOf(settings); };

  // hl, word: every level of Vocabulary Hunter, as a highlight or a color · m, f, n: der, die, das
  const USUAL = { hl: 'yellow', word: 'orange', m: 'blue', f: 'red', n: 'green' }, GENDERS = ['m', 'f', 'n'];
  const VERBS = { sep: 'orange', refl: 'purple', prep: 'turquoise', would: 'pink', passive: 'brown' };
  // As "red, green, blue": the CSS adds how strong it is.
  const HIGHLIGHTS = { yellow: '255, 204, 0', green: '74, 200, 104', blue: '74, 158, 255', pink: '255, 105, 170', orange: '255, 140, 50', purple: '165, 120, 255' };
  // Four shades each: on a light page, there on a highlighted word, on a dark page and the video, there on a highlighted word.
  // Each is easy to read there (4.5:1), tools/test_colors.js counts it.
  const COLORS = {
    blue: ['#2563eb', '#1d4ed8', '#7ab0ff', '#94c0ff'], red: ['#dc2626', '#b01818', '#ff8a80', '#ffa8a0'], green: ['#15803d', '#166534', '#5fd38a', '#5fd38a'],
    orange: ['#c2410c', '#8a3b00', '#ffa06b', '#ffb38a'], purple: ['#7c3aed', '#6d28d9', '#c9adff', '#cfb6ff'], pink: ['#be185d', '#9d174d', '#ff9ecb', '#ffa6cf'],
    turquoise: ['#0f766e', '#115e59', '#5ed3d0', '#5ed3d0'], brown: ['#854d0e', '#713f0b', '#e0b06a', '#e6bd80'], gray: ['#6b7280', '#4b5563', '#b0b5bd', '#d1d5db'] };
  // Gray is for a gender the user doesn't need to see. So more than one can be gray, and it takes part in no swap.
  // For levels and verbs: not blue, red and green, which are der, die, das. Who had one of them before v0.86.0 keeps it.
  const LETTERS = ['orange', 'purple', 'turquoise', 'pink', 'brown'];
  const kindOf = part => String(part).split(':')[0];
  const choices = part => kindOf(part) === 'hl' ? Object.keys(HIGHLIGHTS) : GENDERS.includes(part) ? Object.keys(COLORS).filter(x => x !== 'brown') : LETTERS;
  const known = (part, color) => typeof color === 'string' && (kindOf(part) === 'hl' ? Object.hasOwn(HIGHLIGHTS, color) : GENDERS.includes(part) ? choices(part).includes(color) : Object.hasOwn(COLORS, color) && color !== 'gray');
  const PART = /^(hl|word)(:(1|[2-5]\.[1-3]))?$|^verb:(sep|refl|prep|would|passive)$|^[mfn]$/;
  const ownOf = settings => Object.fromEntries(Object.entries(settings && settings.colors || {}).filter(([part, color]) => PART.test(part) && known(part, color)));
  // What a part has without a pick of its own: a level the color for all levels, a pattern its usual one.
  const usualOf = (own, part) => part.startsWith('verb:') ? VERBS[part.slice(5)] : part.includes(':') ? own[kindOf(part)] || USUAL[kindOf(part)] : USUAL[part];
  // The color of a part. Two genders with the same one can't come from here: then Lomb's own.
  function colorOf(settings, part) {
    const own = ownOf(settings);
    if (!GENDERS.includes(part)) return own[part] || usualOf(own, part);
    const all = GENDERS.map(x => own[x] || USUAL[x]), seen = all.filter(x => x !== 'gray');
    return new Set(seen).size === seen.length ? all[GENDERS.indexOf(part)] : USUAL[part];
  }
  const tidy = own => Object.fromEntries(Object.entries(own).filter(([part, color]) => color !== usualOf(own, part)));
  const changed = settings => Object.keys(tidy(ownOf(settings))).length > 0;
  // picks { part: color } -> what to store. A pick for "hl" or "word" is for all levels: the ones of their own go.
  function put(settings, picks) {
    let own = ownOf(settings);
    for (const [part, color] of Object.entries(picks)) {
      if (!PART.test(part) || !known(part, color)) continue;
      if (part === 'hl' || part === 'word') own = Object.fromEntries(Object.entries(own).filter(([x]) => !x.startsWith(part + ':')));
      own[part] = color;
    }
    return tidy(own);
  }
  // A click on a color. Each color means one gender: who has the picked one already gets the other's; was that gray, the other's usual one or
  // the first free one. Levels and patterns may share a color. -> { colors: what to store, swapped: a gender or null }
  function pick(settings, part, color) {
    if (!PART.test(part) || !choices(part).includes(color)) return { colors: put(settings, {}), swapped: null };
    if (!GENDERS.includes(part)) return { colors: put(settings, { [part]: color }), swapped: null };
    const all = Object.fromEntries(GENDERS.map(x => [x, colorOf(settings, x)])), before = all[part];
    const swapped = color === 'gray' || before === color ? null : GENDERS.find(x => all[x] === color) || null;
    all[part] = color;
    if (swapped) all[swapped] = before !== 'gray' ? before : [USUAL[part], ...choices('m')].find(c => !GENDERS.some(x => all[x] === c));
    return { colors: put(settings, all), swapped };
  }
  const shades = (name, color) => ['', '-on', '-d', '-d-on'].map((end, i) => [`--lomb-${name}${end}`, COLORS[color][i]]);
  const NAMES = GENDERS.flatMap(x => shades(x, 'gray').map(y => y[0])), MARK = ['--lomb-hl', ...['word', 'verb'].flatMap(x => shades(x, 'gray').map(y => y[0]))];
  const vars = settings => GENDERS.some(x => colorOf(settings, x) !== USUAL[x]) ? Object.fromEntries(GENDERS.flatMap(x => shades(x, colorOf(settings, x)))) : {};
  const write = (style, names, now) => { for (const name of names) if (style.getPropertyValue(name) !== (now[name] || '')) { if (now[name]) style.setProperty(name, now[name]); else style.removeProperty(name); } };
  const paint = (settings, doc = document) => write(doc.documentElement.style, NAMES, vars(settings));
  // The variables of a mark with these parts: ["hl:3.2", "verb:sep"]. style: as an attribute's text · paintMark: on a word of the page.
  const markVars = (settings, parts) => Object.fromEntries(parts.flatMap(part => { const color = colorOf(settings, part), kind = kindOf(part); return kind === 'hl' ? [['--lomb-hl', HIGHLIGHTS[color]]] : shades(kind, color); }));
  const style = (settings, ...parts) => Object.entries(markVars(settings, parts)).map(([k, v]) => k + ':' + v).join(';');
  function paintMark(el, settings, parts) {
    const now = markVars(settings, parts), key = Object.values(now).join();
    if ((el.dataset.tone || '') === key) return;
    write(el.style, MARK, now);
    if (key) el.dataset.tone = key; else delete el.dataset.tone;
  }
  g.LombColors = { themeOf, apply, USUAL, VERBS, GENDERS, LETTERS, HIGHLIGHTS, COLORS, choices, colorOf, changed, put, pick, vars, paint, style, paintMark };
})(typeof globalThis !== 'undefined' ? globalThis : self);
