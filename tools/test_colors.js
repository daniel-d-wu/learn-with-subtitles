// The colors to pick (extension/core/colors.js): readable everywhere, each one means one thing, and nothing changes without a pick.
// Run: deno run --allow-read tools/test_colors.js
for (const f of ['i18n', 'colors', 'hunters']) await import(`../extension/core/${f}.js`);
const read = p => Deno.readTextFileSync(new URL('../' + p, import.meta.url)), C = LombColors, H = LombHunters;
let ok = 0, bad = 0;
const check = (what, x) => { if (x) ok++; else { bad++; console.log('FAIL', what); } };
const is = (what, got, want) => check(`${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want));

// ---------- easy to read: 4.5:1 ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const light = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const over = (c, a, base) => c.map((v, i) => v * a + base[i] * (1 - a));
const LIGHT = { white: rgb('#ffffff'), page: rgb('#f7f7f5') }, DARK = { card: rgb('#1f1f1d'), page: rgb('#161615'), YouTube: rgb('#0f0f0f'), subtitle: rgb('#080808') };
for (const [name, [day, dayOn, night, nightOn]] of Object.entries(C.COLORS)) {
  for (const [where, base] of Object.entries(LIGHT)) check(`${name} on ${where}`, contrast(rgb(day), base) >= 4.5);
  for (const [where, base] of Object.entries(DARK)) check(`${name} on dark ${where}`, contrast(rgb(night), base) >= 4.5);
  for (const [hl, triple] of Object.entries(C.HIGHLIGHTS)) {                        // words on a highlight are only on YouTube: its sidebar and the video
    const c = triple.split(',').map(Number);
    check(`${name} on ${hl}, sidebar`, contrast(rgb(dayOn), over(c, .32, LIGHT.white)) >= 4.5);
    for (const w of ['YouTube', 'subtitle']) check(`${name} on ${hl}, dark ${w}: ${contrast(rgb(nightOn), over(c, .32, DARK[w])).toFixed(2)}`, contrast(rgb(nightOn), over(c, .32, DARK[w])) >= 4.5);
  }
}
for (const [hl, triple] of Object.entries(C.HIGHLIGHTS)) for (const [where, ink, base, a] of [['My Words', '#1d1d1b', LIGHT.white, .38], ['My Words, dark', '#ecece8', DARK.card, .38], ['the popup', '#1d1d1b', LIGHT.white, .45], ['the video', '#ffffff', DARK.subtitle, .32]])
  check(`letters on ${hl}, ${where}`, contrast(rgb(ink), over(triple.split(',').map(Number), a, base)) >= 4.5);

// ---------- nothing picked: exactly the colors in the CSS, and those are Lomb's own ----------
is('no variables', [C.vars({}), C.vars({ colors: {} }), C.vars(undefined)], [{}, {}, {}]);
const css = { youtube: read('extension/sites/youtube/youtube.css'), page: read('dashboard/styles.css'), popup: read('extension/popup/popup.html') };
for (const [x, usual] of [...C.GENDERS.map(x => [x, C.USUAL[x]]), ['word', C.USUAL.word], ['verb', C.VERBS.refl]]) {
  const [day, dayOn, night, nightOn] = C.COLORS[usual];
  for (const [where, text] of Object.entries(css)) {
    const said = [...text.matchAll(new RegExp(`var\\(--lomb-${x}(-on|-d|-d-on)?, (#[0-9a-f]{6})\\)`, 'g'))];
    check(`${where} knows ${x}`, said.length > 0);
    for (const [all, end = '', color] of said) is(`${where}: ${all}`, color, { '': day, '-on': dayOn, '-d': night, '-d-on': nightOn }[end]);
  }
}
for (const [where, text] of Object.entries(css)) check(`${where}: the yellow`, text.includes(`rgba(var(--lomb-hl, ${C.HIGHLIGHTS.yellow}), `));

// ---------- der, die, das: each color means one thing ----------
let s = {};
const pick = (part, color) => { const r = C.pick(s, part, color); s = { colors: r.colors }; return r.swapped; };
const all = () => Object.fromEntries(C.GENDERS.map(x => [x, C.colorOf(s, x)])), USUAL = { m: 'blue', f: 'red', n: 'green' };
is('pink is free', pick('f', 'pink'), null);
is('only the change is stored', s.colors, { f: 'pink' });
is('red is free now', pick('m', 'red'), null);
is('blue is free too', pick('n', 'blue'), null);
is('taken: they swap', pick('m', 'pink'), 'f');
is('both have the other one', [all().m, all().f], ['pink', 'red']);
is('red is the usual one again, so it is not stored', s.colors, { m: 'pink', n: 'blue' });
is('the same again: nothing', pick('m', 'pink'), null);
is('a highlight is apart from that', pick('hl:3.2', 'pink'), null);
is('a verb may have the color of a gender', [pick('verb:sep', 'pink'), C.colorOf(s, 'verb:sep'), all().m], [null, 'pink', 'pink']);
is('unknown', [pick('m', 'gold'), pick('x', 'red'), pick('hl:9', 'blue'), pick('verb:nope', 'pink'), all().m], [null, null, null, null, 'pink']);
for (const part of C.GENDERS) for (const c of C.choices(part)) { pick(part, c); const seen = Object.values(all()).filter(x => x !== 'gray'); is(`${part} ${c}: all different`, new Set(seen).size, seen.length); is(`${part} is ${c}`, all()[part], c); }
// gray: for genders, as many as wanted
s = {};
is('eight for a gender, as before', C.choices('m'), ['blue', 'red', 'green', 'orange', 'purple', 'pink', 'turquoise', 'gray']);
is('two gray ones, nobody moves', [pick('m', 'gray'), pick('f', 'gray'), all()], [null, null, { ...USUAL, m: 'gray', f: 'gray' }]);
is('gray for a verb: nothing', [pick('verb:refl', 'gray'), C.colorOf(s, 'verb:refl')], [null, 'purple']);
is('out of gray, a taken color: the other gets a real one, not gray', [pick('m', 'green'), all()], ['n', { m: 'green', f: 'gray', n: 'blue' }]);
is('its usual one is taken too: the first free one', [pick('f', 'blue'), all()], ['n', { m: 'green', f: 'blue', n: 'red' }]);
s = { colors: { m: 'gray', f: 'blue' } };
is('the usual one was just picked: a free one', [pick('m', 'blue'), all()], ['f', { ...USUAL, m: 'blue', f: 'red' }]);
for (const [where, text] of Object.entries(css)) check(where + ': die Leute has no color', !/lomb-(g|hg|hn)-x[^{}*]*\{|--g-x/.test(text));
s = { colors: { m: 'gold', hl: 'red', f: 3, 'word:3.1': 'gray', 'verb:sep': 'yellow' } };
is('nonsense stored', [all(), C.colorOf(s, 'hl:3.1'), C.colorOf(s, 'word:3.1'), C.colorOf(s, 'verb:sep'), C.changed(s), C.vars(s)], [USUAL, 'yellow', 'orange', 'orange', false, {}]);
s = { colors: { m: 'red' } };
is('the same color twice stored: Lomb’s own', all(), USUAL);

// ---------- a color for each level and each verb pattern (since v0.86.0) ----------
const V = Object.keys(C.VERBS);
is('each pattern has a color of its own, none of der, die, das', [new Set(Object.values(C.VERBS)).size, Object.values(C.VERBS).some(x => ['blue', 'red', 'green'].includes(x))], [5, false]);
is('the same five to pick from, for levels too', [C.choices('verb:sep'), C.choices('word:3.1')], [C.LETTERS, C.LETTERS]);
is('every pattern of Verb Hunter', H.CONCEPTS.filter(c => c.hunter === 'verb').map(c => c.id), V);
is('one color for all levels stays one', H.LEVELS.map(x => C.colorOf({ colors: { hl: 'green' } }, 'hl:' + x)), Array(10).fill('green'));
is('one of them gets its own', ['3.1', '3.2'].map(x => C.colorOf({ colors: C.pick({ colors: { hl: 'green' } }, 'hl:3.2', 'blue').colors }, 'hl:' + x)), ['green', 'blue']);
is('the style of a mark', [C.style({}, 'hl:3.1'), C.style({ colors: { 'verb:sep': 'pink' } }, 'verb:sep')], ['--lomb-hl:255, 204, 0', '--lomb-verb:#be185d;--lomb-verb-on:#9d174d;--lomb-verb-d:#ff9ecb;--lomb-verb-d-on:#ffa6cf']);

// Settings from before: who saw a color keeps it.
const up = x => H.upgrade({ mode: 'hunt', hunters: 2, ...x }), verbsOf = x => V.map(id => C.colorOf(x, 'verb:' + id)).join();
is('verbs in Lomb’s purple stay purple', verbsOf(up({ looks: { es: { refl: 'color' } } })), Array(5).fill('purple').join());
is('verbs in a picked color keep it, also blue', verbsOf(up({ looks: { de: { sep: 'color' } }, colors: { verb: 'blue', m: 'pink' } })), Array(5).fill('blue').join());
is('the genders stay', C.colorOf(up({ colors: { verb: 'blue', m: 'pink' } }), 'm'), 'pink');
is('verbs were never in color: each pattern has its own', [verbsOf(up({})), up({}).colors], [Object.values(C.VERBS).join(), undefined]);
is('blue on the verbs that nobody saw was only a swap with der', [verbsOf(up({ colors: { verb: 'blue', m: 'purple' } })), C.colorOf(up({ colors: { verb: 'blue', m: 'purple' } }), 'm')], [Object.values(C.VERBS).join(), 'purple']);
is('once', up(up({ colors: { verb: 'pink' } })), up({ colors: { verb: 'pink' } }));
is('a level color from before, also red', [C.colorOf(up({ looks: { de: { level: 'color' } }, colors: { word: 'red' } }), 'word:3.1'), up({ looks: { de: { level: 'color' } }, colors: { word: 'red' } }).colors], ['red', { word: 'red' }]);
is('red that nobody saw on a level was only a swap', up({ colors: { word: 'red', verb: 'pink', f: 'orange' } }).colors, { f: 'orange', ...Object.fromEntries(V.filter(x => C.VERBS[x] !== 'pink').map(x => ['verb:' + x, 'pink'])) });
is('blue is still shown where somebody has it, and only there', ['blue', 'pink'].map(x => (H.chooseHtml({ hunts: { de: ['verb'] }, looks: { de: { sep: 'color' } }, colors: { 'verb:sep': x } }, 'de', { dots: true }).match(/data-dot="verb:sep:/g) || []).length), [6, 5]);

// ---------- a click on the page Modes ----------
const on = { hunts: { de: ['word', 'verb', 'gender'], es: ['gender'] }, looks: { de: { sep: 'color' } } };
const click = (settings, lang, x) => { const r = H.choose(settings, lang, x, '2.1'); return [r.patch.colors, H.movedText(r.moved)]; };
LombI18n.setLang('en');
is('die gets what der had', click(on, 'de', { tint: 'm', color: 'red' }), [{ m: 'red', f: 'blue' }, 'die is blue now, so each color means one thing.']);
is('a verb or a level has that color: nobody moves', [click(on, 'de', { tint: 'm', color: 'purple' }), click(on, 'de', { tint: 'm', color: 'orange' })], [[{ m: 'purple' }, ''], [{ m: 'orange' }, '']]);
is('Spanish has no das: nothing to say', click(on, 'es', { tint: 'm', color: 'green' })[1], '');
is('Spanish', click(on, 'es', { tint: 'f', color: 'blue' })[1], 'el is red now, so each color means one thing.');
is('back', H.choose({ ...on, colors: { m: 'pink' } }, 'de', { usual: true }).patch, { colors: {} });
is('an older page or settings', H.choose({}, 'de', { tint: 'q', color: 'red' }).patch, { colors: {} });
const html = (x, more) => H.chooseHtml({ ...on, ...x }, 'de', { level: '2.1', dots: true, ...more });
const parts = text => [...new Set([...text.matchAll(/data-dot="([^"]+):\w+"/g)].map(m => m[1]))].join();
is('dots for what can be seen', parts(html({})), 'hl:2.1,hl:2.2,verb:sep,m');
is('Vocabulary Hunter as a color, verbs underlined', parts(html({ looks: { de: { level: 'color', sep: 'underline' } } })), 'word:2.1,word:2.2,m');
is('underline has no color', parts(html({ looks: { de: { level: 'underline', sep: 'color', prep: 'color' } } })), 'verb:sep,verb:prep,m');
is('hunters off', parts(html({ hunts: { de: [] } })), 'm');
is('for die', parts(html({}, { tint: 'f' })), 'hl:2.1,hl:2.2,verb:sep,f');
is('an older extension: none', [parts(html({}, { dots: false })), html({}, { dots: false }).includes('data-same')], ['', false]);
for (const lang of ['de', 'es']) {
  const S = { hunts: { [lang]: ['word'] }, looks: {} }, go = (x, ...steps) => steps.reduce((a, y) => ({ ...a, ...H.choose(a, lang, y, '3.1').patch }), x), see = (x, part = 'hl') => H.levelsOf(x, lang, '3.1').map(l => l + ' ' + C.colorOf(x, part + ':' + l)).join();
  is(lang + ': one color until somebody wants more', see(S), '3.1 yellow,3.2 yellow');
  const each = go(S, { same: true });
  is(lang + ': each its own', see(each), '3.1 yellow,3.2 green');
  is(lang + ': a new level takes the first free color', see(go(each, { level: '5.1' })), '3.1 yellow,3.2 green,5.1 blue');
  is(lang + ': out and in again: the color it had', see(go(each, { level: '5.1' }, { tint: 'hl:5.1', color: 'purple' }, { level: '5.1' }, { level: '5.1' })), '3.1 yellow,3.2 green,5.1 purple');
  is(lang + ': all have one color: a new one takes it too', see(go(S, { tint: 'hl:3.1', color: 'pink' }, { tint: 'hl:3.2', color: 'pink' }, { level: '5.1' })), '3.1 pink,3.2 pink,5.1 pink');
  // One color stays common until somebody gives levels different ones, however many are picked.
  const one = (colors, ...steps) => see(go({ ...S, huntLevels: { [lang]: ['3.1'] }, colors }, ...steps));
  is(lang + ': one level in blue, another one: both blue', one({ hl: 'blue' }, { level: '3.2' }), '3.1 blue,3.2 blue');
  is(lang + ': one level, no color picked, another one: both yellow', one({}, { level: '3.2' }), '3.1 yellow,3.2 yellow');
  is(lang + ': one level, its color picked, another one: the same', one({}, { tint: 'hl:3.1', color: 'pink' }, { level: '3.2' }), '3.1 pink,3.2 pink');
  is(lang + ': two in blue, one out and in again', see(go({ ...S, colors: { hl: 'blue' } }, { level: '3.2' }, { level: '3.2' })), '3.1 blue,3.2 blue');
  is(lang + ': two given pink one by one, one out, another in', see(go(S, { tint: 'hl:3.1', color: 'pink' }, { tint: 'hl:3.2', color: 'pink' }, { level: '3.2' }, { level: '4.1' })), '3.1 pink,4.1 pink');
  is(lang + ': all out and in again', one({ hl: 'blue' }, { level: '3.1' }, { level: '5.1' }, { level: '5.2' }).split(',').every(x => x.endsWith('blue')), true);
  is(lang + ': nothing is stored that nobody asked for', go({ ...S, huntLevels: { [lang]: ['3.1'] }, colors: { hl: 'blue' } }, { level: '3.2' }).colors, { hl: 'blue' });
  is(lang + ': own highlights, the color of the letters stays common', go(each, { level: '5.1' }).colors['word:5.1'], undefined);
  is(lang + ': one for all again', [see(go(each, { tint: 'hl:3.1', color: 'blue' }, { same: true })), go(each, { tint: 'hl:3.1', color: 'blue' }, { same: true }).colors], ['3.1 blue,3.2 blue', { hl: 'blue' }]);
  is(lang + ': the same color twice is allowed', see(go(each, { level: '5.1' }, { tint: 'hl:5.1', color: 'green' })), '3.1 yellow,3.2 green,5.1 green');
  is(lang + ': as a color of the letters, each its own too', see(go(each, { id: 'level', look: 'color' }), 'word'), '3.1 orange,3.2 purple');
  is(lang + ': one color stays one there', see(go(S, { id: 'level', look: 'color' }), 'word'), '3.1 orange,3.2 orange');
  is(lang + ': ten levels at once', new Set(see(go({ ...S, huntLevels: { [lang]: H.LEVELS } }, { same: true })).split(',').map(x => x.split(' ')[1])).size, 6);
  is(lang + ': underlined: nothing to choose', H.choose({ ...S, looks: { [lang]: { level: 'underline' } } }, lang, { same: true }, '3.1').patch, {});
  const menu = x => H.switchesHtml(x, lang, '3.1').match(/<span class="sample".*?<\/span>/)[0];
  is(lang + ': the menu, one color and two', [menu(S), menu(each)].map(x => [(x.match(/<i /g) || []).length, x.replace(/<[^>]+>/g, '')]), [[1, '3.1 and 3.2'], [2, '3.1 3.2']]);
}
check('the way back only after a pick', !html({}).includes('data-usual') && html({ colors: { hl: 'blue' } }).includes('data-usual'));
is('the level of each pattern, easiest first', [...html({}).matchAll(/<small>· (.*?)<\/small>/g)].map(m => m[1]), ['Level 1', 'Level 2', 'Level 2', 'Level 3', 'Level 4']);
check('an easy and a hard verb', html({}).includes('einschüchtern') && (html({}).match(/hunt-hard/g) || []).length === 5);
check('no small numbers', !/lomb-hlv/.test(html({}) + H.aboutHtml(on, 'de')));
console.log(`${ok} ok, ${bad} bad`);
if (bad) Deno.exit(1);
