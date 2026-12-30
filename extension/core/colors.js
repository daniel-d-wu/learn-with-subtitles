// The colors of the marks, and which one the user picked for what (ops/pm/specs/simple-extension.md part 3, since v0.74.0).
// On My Words, on YouTube and in the popup.
//
// settings.colors { hl: "green", m: "purple" }: by name, one set for all languages, only what differs from Lomb's own colors (USUAL).
// paint() puts the shades on <html> as CSS variables. Nothing picked: no variables, and the CSS uses the colors written in it.
//
// The page's <html> also gets data-lomb-colors="gender" | "none": colors for nouns or not. On My Words the button "der die das" decides,
// in the extension Noun Hunter since v0.65.0 (sites/youtube/youtube.js colorNouns); an old settings.colorTheme is not read there any more.
(function (g) {
  'use strict';
  const themeOf = settings => settings && settings.colorTheme === 'none' ? 'none' : 'gender';
  const apply = (settings, doc = document) => { doc.documentElement.dataset.lombColors = themeOf(settings); };

  // hl: the highlight · word, verb: Level Hunter and Verb Hunter as a color · m, f, n: der, die, das
  const USUAL = { hl: 'yellow', word: 'orange', verb: 'purple', m: 'blue', f: 'red', n: 'green' }, TINTS = ['word', 'verb', 'm', 'f', 'n'];
  // As "red, green, blue": the CSS adds how strong it is.
  const HIGHLIGHTS = { yellow: '255, 204, 0', green: '74, 200, 104', blue: '74, 158, 255', pink: '255, 105, 170', orange: '255, 140, 50', purple: '165, 120, 255' };
  // Four shades each: on a light page, there on a highlighted word, on a dark page and the video, there on a highlighted word.
  // Each is easy to read there (4.5:1), tools/test_colors.js counts it.
  const COLORS = {
    blue: ['#2563eb', '#1d4ed8', '#7ab0ff', '#94c0ff'], red: ['#dc2626', '#b01818', '#ff8a80', '#ffa8a0'], green: ['#15803d', '#166534', '#5fd38a', '#5fd38a'],
    orange: ['#a34700', '#8a3b00', '#ffb74d', '#ffb74d'], purple: ['#7c3aed', '#6d28d9', '#c9adff', '#cfb6ff'], pink: ['#be185d', '#9d174d', '#ff9ecb', '#ffa6cf'],
    turquoise: ['#0f766e', '#115e59', '#5ed3d0', '#5ed3d0'], gray: ['#6b7280', '#4b5563', '#b0b5bd', '#d1d5db'] };
  // Gray (as die Leute) is for a gender the user doesn't need to see. So more than one can be gray, and it takes part in no swap.
  const GENDERS = ['m', 'f', 'n'];
  const choices = part => part === 'hl' ? Object.keys(HIGHLIGHTS) : Object.keys(COLORS).filter(x => x !== 'gray' || GENDERS.includes(part));
  // Every part with its color. Two parts with the same one can't come from here: then Lomb's own.
  function of(settings) {
    const own = settings && settings.colors || {}, all = Object.assign({}, USUAL);
    for (const part of Object.keys(USUAL)) if (Object.hasOwn(own, part) && choices(part).includes(own[part])) all[part] = own[part];
    const seen = TINTS.map(x => all[x]).filter(x => x !== 'gray');
    return new Set(seen).size === seen.length ? all : Object.assign({}, USUAL, { hl: all.hl });
  }
  const changed = settings => { const all = of(settings); return Object.keys(USUAL).some(x => all[x] !== USUAL[x]); };
  // Each color means one thing: who has the picked one already gets the other's; was that gray, the other's usual one or the first free one. -> { colors: what to store, swapped: a part or null }
  function pick(settings, part, color) {
    const all = of(settings);
    if (!Object.hasOwn(USUAL, part) || !choices(part).includes(color) || all[part] === color) return { colors: stored(all), swapped: null };
    const swapped = part === 'hl' || color === 'gray' ? null : TINTS.find(x => all[x] === color) || null, before = all[part];
    all[part] = color;
    if (swapped) all[swapped] = before !== 'gray' ? before : [USUAL[part], ...choices('word')].find(c => !TINTS.some(x => all[x] === c));
    return { colors: stored(all), swapped };
  }
  const stored = all => Object.fromEntries(Object.entries(all).filter(([part, color]) => color !== USUAL[part]));
  const NAMES = ['--lomb-hl', ...TINTS.flatMap(x => ['', '-on', '-d', '-d-on'].map(end => `--lomb-${x}${end}`))];
  function vars(settings) {
    if (!changed(settings)) return {};
    const all = of(settings);
    return Object.fromEntries([['--lomb-hl', HIGHLIGHTS[all.hl]], ...TINTS.flatMap(x => ['', '-on', '-d', '-d-on'].map((end, i) => [`--lomb-${x}${end}`, COLORS[all[x]][i]]))]);
  }
  function paint(settings, doc = document) {
    const now = vars(settings), style = doc.documentElement.style;
    for (const name of NAMES) if (style.getPropertyValue(name) !== (now[name] || '')) { if (now[name]) style.setProperty(name, now[name]); else style.removeProperty(name); }
  }
  g.LombColors = { themeOf, apply, USUAL, TINTS, GENDERS, HIGHLIGHTS, COLORS, choices, of, changed, pick, vars, paint };
})(typeof globalThis !== 'undefined' ? globalThis : self);
