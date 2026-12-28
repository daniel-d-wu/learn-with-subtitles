// Hunt and Chill, the hunters and their looks (extension/core/hunters.js, since v0.58.0): what is marked, two hunters that want the same
// look, and settings from before. Run: deno run --allow-read tools/test_hunters.js
await import('../extension/core/i18n.js'); await import('../extension/core/hunters.js');
const H = globalThis.LombHunters, I = globalThis.LombI18n;
let ok = 0, bad = 0;
const is = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('FAIL', what, '\n   got', JSON.stringify(got), '\nwanted', JSON.stringify(want)); } };
I.setLang('en');
const start = (hunts, looks, lang = 'de') => ({ hunts: { [lang]: hunts }, looks: { [lang]: looks || {} }, hunters: 2 });
// Several changes after each other: "gender" = its switch, "sep:color" = a circle.
const play = (s, lang, ...steps) => { let moved = []; for (const x of steps) { const r = x.includes(':') ? H.pick(s, lang, ...x.split(':')) : H.toggle(s, lang, x, !H.huntsOf(s, lang).includes(x)); s = Object.assign({}, s, r.patch); moved = r.moved; } return { on: H.huntsOf(s, lang), is: H.active(s, lang), say: H.movedText(moved), s }; };
const VERBS = { de: { sep: 'underline', refl: 'underline', prep: 'underline' }, es: { refl: 'underline', prep: 'underline' } };
const verbs = (lang, look) => Object.fromEntries(Object.keys(VERBS[lang]).map(k => [k, look]));

for (const lang of ['de', 'es']) {
  const none = start([], null, lang);
  is(lang + ': all off', H.active(none, lang), {});
  is(lang + ': Level alone', play(none, lang, 'word').is, { level: 'highlight' });
  is(lang + ': Verb alone', play(none, lang, 'verb').is, VERBS[lang]);
  is(lang + ': Noun alone', play(none, lang, 'gender').is, { gender: 'color' });
  is(lang + ': all together', play(none, lang, 'word', 'verb', 'gender', 'saved').is, { level: 'highlight', ...VERBS[lang], gender: 'color', saved: true });
  is(lang + ': nothing moved', play(none, lang, 'word', 'verb', 'gender', 'saved').say, '');
  // Every circle: picked it is on, picked again it is out.
  for (const c of H.CONCEPTS.filter(c => Object.hasOwn(c.levels, lang))) for (const look of c.looks) {
    const on = play(none, lang, c.id + ':' + look);
    is(`${lang}: ${c.id} in ${look} switches its hunter on`, [on.on, on.is[c.id]], [[c.hunter], look]);
    const again = play(on.s, lang, c.id + ':' + look), others = H.conceptsOf(c.hunter, lang).length > 1;
    is(`${lang}: ${c.id} in ${look} again`, [again.on, again.is[c.id]], [others ? [c.hunter] : [], undefined]);
  }
  // The last concept out: the hunter goes off and keeps that pick.
  const ids = Object.keys(VERBS[lang]), last = play(play(none, lang, 'verb').s, lang, ...ids.map(id => id + ':underline'));
  is(lang + ': the last one out switches the hunter off', last.on, []);
  is(lang + ': on again: its last pick', play(last.s, lang, 'verb').is, { [ids[ids.length - 1]]: 'underline' });
  const kept = play(none, lang, 'verb', 'refl:color', 'verb');
  is(lang + ': picks are kept while it is off', [kept.is, play(kept.s, lang, 'verb').is.refl], [{}, 'color']);

  // Two hunters never share a look.
  const colored = play(none, lang, 'verb', ...ids.map(id => id + ':color'));
  is(lang + ': verbs in color', colored.is, verbs(lang, 'color'));
  const noun = play(colored.s, lang, 'gender');
  is(lang + ': Noun on: verbs move', [noun.is, noun.say], [{ ...VERBS[lang], gender: 'color' }, 'Verb Hunter moved to Underline, so each look means one thing.']);
  const off = play(none, lang, 'verb', 'gender', 'level:underline');
  is(lang + ': Level takes underline, color is taken: Verb goes off', [off.on, off.is, off.say], [['word', 'gender'], { level: 'underline', gender: 'color' }, 'Verb Hunter is off now, so each look means one thing.']);
  const free = play(none, lang, 'verb', 'level:underline');
  is(lang + ': Level takes underline, color is free', [free.is, free.say], [{ level: 'underline', ...verbs(lang, 'color') }, 'Verb Hunter moved to Color, so each look means one thing.']);
  const back = play(none, lang, 'level:underline', 'verb');
  is(lang + ': Verb on: Level goes back to its usual look', back.is, { level: 'highlight', ...VERBS[lang] });
  const taken = play(none, lang, 'gender', 'refl:color');
  is(lang + ': color has no other place for nouns: Noun goes off', [taken.on, taken.say], [['verb'], 'Noun Hunter is off now, so each look means one thing.']);
  const mixed = play(none, lang, 'verb', 'refl:color', 'level:color');
  is(lang + ': only the concepts in that look move', mixed.is, { level: 'color', ...VERBS[lang] });
  // Whatever is clicked: never one look for two hunters.
  const clicks = [...H.HUNTERS, ...H.CONCEPTS.filter(c => Object.hasOwn(c.levels, lang)).flatMap(c => c.looks.map(l => c.id + ':' + l))];
  let s = none, shared = 0, seed = 7;
  for (let n = 0; n < 3000; n++) {
    seed = seed * 48271 % 2147483647; s = play(s, lang, clicks[seed % clicks.length]).s;
    const used = H.huntsOf(s, lang).flatMap(h => H.looksOf(s, lang, h));
    if (new Set(used).size !== used.length || H.huntsOf(s, lang).some(h => h !== 'saved' && !H.looksOf(s, lang, h).length)) shared++;
  }
  is(lang + ': 3000 clicks: no look twice, no hunter on without a look', shared, 0);
}
is('each language has its own', play(start(['word']), 'es', 'verb').s.hunts.de, ['word']);
is('Spanish has no separable verbs', [H.conceptsOf('verb', 'es').map(c => c.id), H.pick(start([], null, 'es'), 'es', 'sep', 'color').patch.hunts.es], [['refl', 'prep'], []]);
is('nonsense is ignored', H.active({ hunts: { de: ['x', 'verb'] }, looks: { de: { sep: 'blink', refl: null } } }, 'de'), { sep: 'underline', prep: 'underline' });

// ---------- settings from before ----------
const up = s => { const n = H.upgrade(s); return [n.mode, H.huntsOf(n, 'de'), H.huntsOf(n, 'es')]; };
is('never chosen', up({ nativeLang: 'en' }), ['hunt', [], []]);
is('no settings at all', up(undefined), ['hunt', [], []]);
is('Standard', up({ mode: 'standard', hunts: { de: ['word', 'gender'] } }), ['hunt', [], []]);
is('Hunt, switches never touched', up({ mode: 'hunt' }), ['hunt', ['word'], ['word']]);
is('the Hunt switch from before v0.28', up({ hunt: true }), ['hunt', ['word'], ['word']]);
for (let n = 0; n < 16; n++) { const mix = H.HUNTERS.filter((_, i) => n >> i & 1); is('Hunt with ' + mix, up({ mode: 'hunt', hunts: { de: mix } }), ['hunt', mix, ['word']]); }
is('Hunt looks as before', H.active(H.upgrade({ mode: 'hunt', hunts: { de: ['word', 'gender', 'verb', 'saved'] } }), 'de'), { level: 'highlight', ...VERBS.de, gender: 'color', saved: true });
is('Chill', up({ mode: 'chill' }), ['chill', [], []]);
is('Chill, Hunt used earlier', up({ mode: 'chill', hunts: { es: ['verb'] } }), ['chill', [], ['verb']]);
const once = H.upgrade({ mode: 'standard', hunt: false, askHunt: true, overlay: false });
is('the rest stays, the old keys go', [once.overlay, 'hunt' in once, 'askHunt' in once], [false, false, false]);
is('only once', H.upgrade(once), once);
is('a new install', up(H.fresh()), ['hunt', ['word', 'verb', 'saved'], ['word', 'verb', 'saved']]);

// ---------- the menu ----------
for (const native of ['en', 'de', 'es']) for (const lang of ['de', 'es']) {
  I.setLang(native);
  const s = Object.assign(H.fresh(), { looks: {} }), html = H.menuHtml(s, lang, { level: '3', open: new Set(H.HUNTERS), note: '' });
  is(`${native}/${lang}: every text is there`, /hunt\.|look\.|concept\.|pop\./.test(html), false);
  is(`${native}/${lang}: one circle for each look that fits`, html.match(/data-look="[^"]*"/g).length, lang === 'de' ? 10 : 8);
  is(`${native}/${lang}: four switches`, html.match(/role="switch"/g).length, 4);
}
I.setLang('en');
// The small level numbers: which, where, and what they say.
const nums = (lang, level, open) => [...H.menuHtml(start(['word', 'verb', 'saved'], null, lang), lang, { level, open: new Set(open), note: '' }).matchAll(/data-(hunt|look)="([a-z]+)|title="([^"]+)" aria-label="\3">(\d)</g)].reduce((o, m) => { if (m[1] === 'hunt') o.now = o.all[m[2]] = []; else if (m[4]) o.now.push(m[4] + (m[3].startsWith('Level ' + m[4] + ' ') ? '' : ' wrong')); return o; }, { all: {}, now: null }).all;
is('numbers, folded', nums('de', '3', []), { word: ['3'], verb: ['1', '2'], gender: ['1'], saved: [] });
is('numbers, open', nums('de', '3', H.HUNTERS), { word: ['3'], verb: ['1', '2', '2'], gender: ['1'], saved: [] });
is('numbers, Spanish', [nums('es', '4', []), nums('es', '4', ['verb']).verb], [{ word: ['4'], verb: ['2'], gender: ['1'], saved: [] }, ['2', '2']]);
is('numbers, no level chosen', [nums('de', null, []).word, nums('es', null, ['word']).word], [[], []]);
is('what a number says', /title="Level 2 Everyday"/.test(H.menuHtml(H.fresh(), 'es', { level: '3', open: new Set(), note: '' })), true);
is('no level yet', H.menuHtml(H.fresh(), 'de', { level: null, open: new Set(), note: '' }).includes('Pick your level'), true);
is('everything off', H.menuHtml(start([]), 'de', { level: '3', open: new Set(), note: '' }).includes('Everything is off: plain subtitles.'), true);
is('the popup: four rows', H.rows(H.fresh(), 'de', '3').map(r => [r.name, r.on]), [['Level Hunter', true], ['Verb Hunter', true], ['Noun Hunter', false], ['★ Saved words', true]]);
// "What the marks mean": a line for every concept, language learned and language of the interface.
for (const lang of ['de', 'es']) {
  for (const c of H.CONCEPTS) is(`${lang}: ${c.id} is explained`, !!(c.about[lang] || []).length, Object.hasOwn(c.levels, lang));
  const all = H.aboutOf(lang).flatMap(x => x.lines);
  is(lang + ': ★ is explained', all.some(l => l[1] === 'about.saved'), true);
  for (const [name, says, one, like] of all) {
    const texts = [name, says].filter(Boolean).map(k => ['en', 'de', 'es'].map(l => { I.setLang(l); return I.t(k); }));
    is(`${lang}: ${says} in three languages`, texts.every(x => x.every(y => y && !/^(about|concept|hunt)\./.test(y))) && new Set(texts.at(-1)).size, 3);
    is(`${lang}: ${says} has an example`, [one, like].filter(Boolean).every(x => /\[.+\]|\{[mfnx]:.+\}|★/.test(x)), true);
  }
  I.setLang('en');
  const html = (s, more) => H.aboutHtml(s, lang, { level: '3', ...more });
  is(lang + ': separable and gray only in German', [/Separable verbs/, /Gray/, /Feminine with el/].map(x => x.test(html({}))), [lang === 'de', lang === 'de', lang === 'es']);
  is(lang + ': the usual looks', ['lomb-hl-highlight', 'lomb-hl-underline', 'lomb-hn-f', 'lomb-hc-verb'].map(x => html({}).includes(x)), [true, true, true, false]);
  is(lang + ': the looks the user chose', ['lomb-hc-word', 'lomb-hc-verb', 'lomb-hl-underline'].map(x => html({ looks: { [lang]: { level: 'color', sep: 'color', refl: 'color', prep: null } } }).includes(x)), [true, true, true]);
  is(lang + ': No colors', /lomb-hn-/.test(html({}, { colors: false })), false);
  is(lang + ': the menu links to it', H.menuHtml({}, lang, { open: new Set() }).includes(`#marks:${lang}"`), true);
}
is('no word levels, no list', H.aboutHtml({}, 'fr'), '');
console.log(ok + ' passed, ' + bad + ' failed');
if (bad) Deno.exit(1);
