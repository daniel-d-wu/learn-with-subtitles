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
for (const x of C.TINTS) {
  const [day, dayOn, night, nightOn] = C.COLORS[C.USUAL[x]];
  for (const [where, text] of Object.entries(css)) {
    const said = [...text.matchAll(new RegExp(`var\\(--lomb-${x}(-on|-d|-d-on)?, (#[0-9a-f]{6})\\)`, 'g'))];
    check(`${where} knows ${x}`, said.length > 0);
    for (const [all, end = '', color] of said) is(`${where}: ${all}`, color, { '': day, '-on': dayOn, '-d': night, '-d-on': nightOn }[end]);
  }
}
for (const [where, text] of Object.entries(css)) check(`${where}: the yellow`, text.includes(`rgba(var(--lomb-hl, ${C.HIGHLIGHTS.yellow}), `));

// ---------- each color means one thing ----------
let s = {};
const pick = (part, color) => { const r = C.pick(s, part, color); s = { colors: r.colors }; return r.swapped; };
is('pink is free', pick('f', 'pink'), null);
is('only the change is stored', s.colors, { f: 'pink' });
is('red is free now', pick('m', 'red'), null);
is('blue is free too', pick('n', 'blue'), null);
is('taken: they swap', pick('m', 'pink'), 'f');
is('both have the other one', [C.of(s).m, C.of(s).f], ['pink', 'red']);
is('red is the usual one again, so it is not stored', s.colors, { m: 'pink', n: 'blue' });
is('the same again: nothing', pick('m', 'pink'), null);
is('a highlight is apart from that', pick('hl', 'pink'), null);
is('unknown', [pick('m', 'gold'), pick('x', 'red'), C.of(s).m], [null, null, 'pink']);
for (const part of C.TINTS) for (const c of C.choices(part)) { pick(part, c); { const seen = C.TINTS.map(x => C.of(s)[x]).filter(x => x !== 'gray'); is(`${part} ${c}: all different`, new Set(seen).size, seen.length); } is(`${part} is ${c}`, C.of(s)[part], c); }
// ---------- gray: for genders, as many as wanted ----------
s = {};
is('gray is for genders only', C.TINTS.filter(x => C.choices(x).includes('gray')), ['m', 'f', 'n']);
is('not for a highlight', C.choices('hl').includes('gray'), false);
is('two gray ones, nobody moves', [pick('m', 'gray'), pick('f', 'gray'), C.of(s)], [null, null, { ...C.USUAL, m: 'gray', f: 'gray' }]);
is('gray for a verb: nothing', [pick('verb', 'gray'), C.of(s).verb], [null, 'purple']);
is('out of gray, a taken color: the other gets a real one, not gray', [pick('m', 'green'), C.of(s)], ['n', { ...C.USUAL, m: 'green', f: 'gray', n: 'blue' }]);
is('its usual one is taken too: the first free one', [pick('f', 'blue'), C.of(s)], ['n', { ...C.USUAL, m: 'green', f: 'blue', n: 'red' }]);
s = { colors: { m: 'gray', f: 'blue' } };
is('the usual one was just picked: a free one', [pick('m', 'blue'), C.of(s)], ['f', { ...C.USUAL, m: 'blue', f: 'red' }]);
is('gray stored for a word: Lomb’s own', C.of({ colors: { word: 'gray' } }).word, 'orange');
for (const [where, text] of [['youtube', css.youtube], ['page', css.page]]) check(where + ': die Leute has the same gray', [0, 2].every(i => text.includes(C.COLORS.gray[i])));
check('and a stronger one on a highlight', [1, 3].every(i => css.youtube.includes('.lomb-hunt).lomb-hg-x { color: ' + C.COLORS.gray[i])));
is('nonsense stored', C.of({ colors: { m: 'gold', hl: 'red', f: 3 } }), C.USUAL);
is('the same color twice stored: Lomb’s own', C.of({ colors: { m: 'red', hl: 'green' } }), { ...C.USUAL, hl: 'green' });

// ---------- a click on the page Modes ----------
const on = { hunts: { de: ['word', 'verb', 'gender'], es: ['gender'] }, looks: { de: { sep: 'color' } } };
const click = (settings, lang, x) => { const r = H.choose(settings, lang, x, '2.1'); return [r.patch.colors, H.movedText(r.moved)]; };
LombI18n.setLang('en');
is('die gets what der had', click(on, 'de', { tint: 'm', color: 'red' }), [{ m: 'red', f: 'blue' }, 'die is blue now, so each color means one thing.']);
is('Verb Hunter wears a color: it says so', click(on, 'de', { tint: 'm', color: 'purple' })[1], 'Verb Hunter is blue now, so each color means one thing.');
is('Level Hunter is highlighted: nothing to say', click(on, 'de', { tint: 'm', color: 'orange' }), [{ word: 'blue', m: 'orange' }, '']);
is('Spanish has no das: nothing to say', click(on, 'es', { tint: 'm', color: 'green' })[1], '');
is('Spanish', click(on, 'es', { tint: 'f', color: 'blue' })[1], 'el is red now, so each color means one thing.');
is('back', H.choose({ ...on, colors: { m: 'pink' } }, 'de', { usual: true }).patch, { colors: {} });
is('an older page or settings', H.choose({}, 'de', { tint: 'q', color: 'red' }).patch, { colors: {} });
const html = (x, more) => H.chooseHtml({ ...on, ...x }, 'de', { level: '2.1', dots: true, ...more });
const parts = text => [...new Set([...text.matchAll(/data-dot="(\w+):/g)].map(m => m[1]))].join();
is('dots for what can be seen', parts(html({})), 'hl,verb,m');
is('Level Hunter as a color, verbs underlined', parts(html({ looks: { de: { level: 'color', sep: 'underline' } } })), 'word,m');
is('underline has no color', parts(html({ looks: { de: { level: 'underline', sep: 'color' } } })), 'verb,m');
is('hunters off', parts(html({ hunts: { de: [] } })), 'm');
is('for die', parts(html({}, { tint: 'f' })), 'hl,verb,f');
is('an older extension: none', parts(html({}, { dots: false })), '');
check('the way back only after a pick', !html({}).includes('data-usual') && html({ colors: { hl: 'blue' } }).includes('data-usual'));
is('the levels as headings', [...html({}).matchAll(/<h4>(.*?)<\/h4>/g)].map(m => m[1]), ['Level 1', 'Level 2']);
check('an easy and a hard verb', html({}).includes('einschüchtern') && (html({}).match(/hunt-hard/g) || []).length === 3);
check('no small numbers', !/lomb-hlv/.test(html({}) + H.aboutHtml(on, 'de')));
console.log(`${ok} ok, ${bad} bad`);
if (bad) Deno.exit(1);
