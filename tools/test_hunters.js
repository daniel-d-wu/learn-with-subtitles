// Hunt and Chill, the hunters and their looks (extension/core/hunters.js, since v0.58.0): what is marked, two hunters that want the same
// look, and settings from before. Run: deno run --allow-read tools/test_hunters.js
await import('../extension/core/i18n.js'); await import('../extension/core/colors.js'); await import('../extension/core/hunters.js'); await import('../extension/core/heard.js'); await import('../extension/core/levels.js'); await import('../extension/core/my_level.js'); await import('../extension/core/suggest.js');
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
  is(lang + ': Noun on: verbs keep their colors, they are other ones (since v0.86.0)', [noun.is, noun.say], [{ ...verbs(lang, 'color'), gender: 'color' }, '']);
  const off = play(none, lang, 'verb', 'gender', 'level:underline');
  is(lang + ': Level takes underline, verbs wear colors next to the nouns', [off.on, off.is, off.say], [['word', 'verb', 'gender'], { level: 'underline', ...verbs(lang, 'color'), gender: 'color' }, 'Verb Hunter moved to Color, so each look means one thing.']);
  const free = play(none, lang, 'verb', 'level:underline');
  is(lang + ': Level takes underline, color is free', [free.is, free.say], [{ level: 'underline', ...verbs(lang, 'color') }, 'Verb Hunter moved to Color, so each look means one thing.']);
  const back = play(none, lang, 'level:underline', 'verb');
  is(lang + ': Verb on: Level goes back to its usual look', back.is, { level: 'highlight', ...VERBS[lang] });
  const taken = play(none, lang, 'gender', 'refl:color');
  is(lang + ': a verb in color next to the nouns', [taken.on, taken.say], [['verb', 'gender'], '']);
  const level = play(none, lang, 'gender', 'level:color');
  is(lang + ': levels in color: Noun has no other place and goes off', [level.on, level.say], [['word'], 'Article Hunter is off now, so each look means one thing.']);
  const mixed = play(none, lang, 'verb', 'refl:color', 'level:color');
  is(lang + ': only the concepts in that look move', mixed.is, { level: 'color', ...VERBS[lang] });
  // Whatever is clicked: never one look for two hunters.
  const clicks = [...H.HUNTERS, ...H.CONCEPTS.filter(c => Object.hasOwn(c.levels, lang)).flatMap(c => c.looks.map(l => c.id + ':' + l))];
  let s = none, shared = 0, seed = 7;
  for (let n = 0; n < 3000; n++) {
    seed = seed * 48271 % 2147483647; s = play(s, lang, clicks[seed % clicks.length]).s;
    const on = H.huntsOf(s, lang), used = on.flatMap(h => H.looksOf(s, lang, h).map(l => l === 'color' && h === 'gender' && !(on.includes('word') && H.looksOf(s, lang, 'word').includes('color')) ? 'nouns' : l));
    if (new Set(used).size !== used.length || H.huntsOf(s, lang).some(h => h !== 'saved' && !H.looksOf(s, lang, h).length)) shared++;
  }
  is(lang + ': 3000 clicks: no look twice (but color for verbs and nouns), no hunter on without a look', shared, 0);
}
is('each language has its own', play(start(['word']), 'es', 'verb').s.hunts.de, ['word']);
is('Spanish has no separable verbs', [H.conceptsOf('verb', 'es').map(c => c.id), H.pick(start([], null, 'es'), 'es', 'sep', 'color').patch.hunts.es], [['refl', 'prep', 'would', 'passive'], []]);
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

// ---------- the four switches in the popup ----------
const text = html => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const sample = (s, lang, h, level = '3.1') => H.switchesHtml(s, lang, level).split('<label').find(x => x.includes(`data-hunt="${h}"`)).match(/<span class="sample"[^>]*>(.*?)<\/span><input/)[1];
for (const native of ['en', 'de', 'es']) for (const lang of ['de', 'es']) {
  I.setLang(native);
  const html = H.switchesHtml(H.fresh(), lang, '3.1');
  is(`${native}/${lang}: every text is there`, /hunt\.|look\.|concept\.|pop\./.test(html), false);
  is(`${native}/${lang}: four switches, three on, each with a name`, [html.match(/role="switch"/g).length, html.match(/ checked>/g).length, html.match(/aria-label="[^"]+"/g).length], [4, 3, 4]);
}
for (const [native, want] of [['en', '3.1 and 3.2'], ['de', '3.1 und 3.2'], ['es', '3.1 y 3.2']]) { I.setLang(native); is('the usual levels in ' + native, text(sample(H.fresh(), 'de', 'word')), `|${want}|`); }
I.setLang('en');
is('a language without levels: no switches', H.switchesHtml(H.fresh(), 'fr', null), '');
for (const lang of ['de', 'es']) {
  const all = start(H.HUNTERS, null, lang), noneOn = start([], null, lang), verb = (looks, on = ['verb']) => sample(start(on, looks, lang), lang, 'verb');
  is(lang + ': samples in their looks', H.HUNTERS.map(h => [...sample(all, lang, h).matchAll(/class="(lomb-[\w-]+)/g)].map(m => m[1]).join()), ['lomb-hl-highlight', 'lomb-hl-underline', lang === 'de' ? 'lomb-hn-m,lomb-hn-f,lomb-hn-n' : 'lomb-hn-m,lomb-hn-f', 'lomb-hstar']);
  is(lang + ': off, no look', H.HUNTERS.some(h => /lomb-/.test(sample(noneOn, lang, h))), false);
  is(lang + ': the words', H.HUNTERS.map(h => text(sample(noneOn, lang, h))), ['3.1 and 3.2', lang === 'de' ? 'rufe … an' : 'me acuerdo', lang === 'de' ? 'der die das' : 'el la', '★']);
  is(lang + ': the verb shown is one that is marked', text(verb(lang === 'de' ? { sep: null, refl: null, prep: 'color' } : { refl: null, prep: 'color' })), lang === 'de' ? '|warte auf|' : '|sueño con|');
  is(lang + ': in its own look', /lomb-hc-verb/.test(verb({ sep: 'color', refl: 'color' })), true);
  is(lang + ': picked levels', [['5.1'], ['1', '2.1', '5.3'], H.LEVELS].map(l => text(sample({ ...all, huntLevels: { [lang]: l } }, lang, 'word'))), ['|5.1|', '|1, 2.1, and 5.3|', '|1, 2.1 +8|']);
  is(lang + ': no level: the way to it, also when it is off', [all, noneOn].map(s => sample(s, lang, 'word', null).includes(`#settings:${lang}" target="_blank"`)), [true, true]);
  is(lang + ': no level, but levels were picked', text(sample({ ...all, huntLevels: { [lang]: ['5.1'] } }, lang, 'word', null)), '|5.1|');

  // ---------- the levels of Vocabulary Hunter ----------
  const on = (huntLevels, more) => ({ ...start(['word'], null, lang), ...(huntLevels ? { huntLevels: { [lang]: huntLevels } } : {}), ...more });
  const steps = (s, level) => H.stepsOf(s, lang, level).join();
  const USUAL = { 1: '1.2,2.1', 2.1: '2.1,2.2', 2.2: '2.2,3.1', 3.1: '3.1,3.2', 3.2: '3.2,4.1', 4.1: '4.1,4.2', 4.2: '4.2,5.1', 5.1: '5.1,5.2', 5.2: '5.2,5.3', 5.3: '5.3' };
  for (const [level, want] of Object.entries(USUAL)) is(`${lang}: before a pick, at ${level}`, steps(on(), level), want);
  is(lang + ': the same two as Suggested words', H.LEVELS.map(l => steps(on(), l)), H.LEVELS.map(l => LombSuggest.groupsFor(l).join()));
  is(lang + ': the same levels as in Settings', H.LEVELS, LombMyLevel.STEPS);
  is(lang + ': no level, nothing marked', steps(on(), null), '');
  is(lang + ': hunter off, nothing marked', H.stepsOf({ ...on(['3.1']), hunts: { [lang]: [] } }, lang, '3.1'), []);
  for (const x of H.LEVELS) is(`${lang}: only ${x}`, steps(on([x]), '3.1'), x === '1' ? '1.2' : x);
  is(lang + ': nonsense stored', [steps(on(['9', 'x']), '3.1'), steps(on('3.1'), '4.1'), steps(on(['5.3', '1', 'x']), '3.1')], ['3.1,3.2', '4.1,4.2', '1.2,5.3']);
  const press = (s, level, ...xs) => { for (const x of xs) s = Object.assign({}, s, (x === 'back' ? H.backToMine(s, lang) : x === 'switch' ? H.toggle(s, lang, 'word', !H.huntsOf(s, lang).includes('word')) : H.pickLevel(s, lang, x, level)).patch); return s; };
  const more = press(on(), '3.1', '5.1');
  is(lang + ': one more', steps(more, '3.1'), '3.1,3.2,5.1');
  is(lang + ': a new level in Settings: before a pick it follows, after it stays', [steps(on(), '4.1'), steps(more, '4.1')], ['4.1,4.2', '3.1,3.2,5.1']);
  is(lang + ': back to my level', [steps(press(more, '3.1', 'back'), '3.1'), steps(press(more, '3.1', 'back'), '4.2')], ['3.1,3.2', '4.2,5.1']);
  const none = press(more, '3.1', '3.1', '3.2', '5.1');
  is(lang + ': the last one out: off', [H.huntsOf(none, lang), steps(none, '3.1')], [[], '']);
  is(lang + ': on again: my level and the next one', steps(press(none, '3.1', 'switch'), '3.1'), '3.1,3.2');
  is(lang + ': off and on keeps the picks', steps(press(more, '3.1', 'switch', 'switch'), '3.1'), '3.1,3.2,5.1');
  is(lang + ': a level in a hunter that is off: just this one, and on', steps(press(on(null, { hunts: { [lang]: [] } }), '3.1', '5.1'), '3.1'), '5.1');
  is(lang + ': no level chosen: the first pick', [steps(press(on(), null, '2.2'), null), steps(press(on(null, { hunts: { [lang]: [] } }), null, '2.2'), null)], ['2.2', '2.2']);
  is(lang + ': the other language stays', press({ ...more, huntLevels: { ...more.huntLevels, xx: ['1'] } }, '3.1', 'back').huntLevels, { xx: ['1'] });
  is(lang + ': when a video counts as hunt', [H.huntsOwn(on(), lang, '3.1'), H.huntsOwn(on(['5.1']), lang, '3.1'), H.huntsOwn(on(['3.1', '5.1']), lang, '3.1'), H.huntsOwn(on(['3.2']), lang, '3.1'), H.huntsOwn(on(['5.1']), lang, null), H.huntsOwn({ ...on(), hunts: { [lang]: [] } }, lang, '3.1'), H.huntsOwn(on(['1']), lang, '1')],
    [true, false, true, false, false, false, true]);
  const buttons = html => [...html.matchAll(/data-pick="([\d.]+)" aria-pressed="(\w+)"(?: class="(own)?[^"]*")?/g)].map(m => m[1] + (m[2] === 'true' ? '*' : '') + (m[3] ? '!' : '')).join(' ');
  is(lang + ': the ten buttons', buttons(H.chooseHtml(on(), lang, { level: '3.1' })), '1 2.1 2.2 3.1*! 3.2* 4.1 4.2 5.1 5.2 5.3');
  is(lang + ': the ten buttons, no level', buttons(H.chooseHtml(on(), lang, { level: null })), H.LEVELS.join(' '));
  is(lang + ': the ten buttons, off', buttons(H.chooseHtml({ ...more, hunts: { [lang]: [] } }, lang, { level: '3.1' })), '1 2.1 2.2 3.1! 3.2 4.1 4.2 5.1 5.2 5.3');
  is(lang + ': the way back shows after a pick', [on(), more].map(s => H.chooseHtml(s, lang, { level: '3.1' }).includes('Back to my level')), [false, true]);
}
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
  is(lang + ': separable only in German, el agua only in Spanish, no word about gray', [/Separable verbs/, /Feminine with el/, /Gray|Leute/].map(x => x.test(html({}))), [lang === 'de', lang === 'es', false]);
  is(lang + ': the usual looks', ['lomb-hl-highlight', 'lomb-hl-underline', 'lomb-hn-f', 'lomb-hc-verb'].map(x => html({}).includes(x)), [true, true, true, false]);
  is(lang + ': the looks the user chose', ['lomb-hc-word', 'lomb-hc-verb', 'lomb-hl-underline'].map(x => html({ looks: { [lang]: { level: 'color', sep: 'color', refl: 'color', prep: null } } }).includes(x)), [true, true, true]);
  is(lang + ': No colors', /lomb-hn-/.test(html({}, { colors: false })), false);
}
is('no word levels, no list', H.aboutHtml({}, 'fr'), '');
// The page Modes on My Words (since v0.64.0): "Off" is a button of its own, the rest are the rules of the menu.
for (const lang of ['de', 'es']) {
  const s = H.fresh(), go = (s, x, own = '3.1') => { const r = H.choose(s, lang, x, own); return { ...s, ...r.patch, moved: r.moved }; }, verbs = H.conceptsOf('verb', lang).map(c => c.id);
  is(lang + ': the chosen look again changes nothing', H.active(go(s, { id: 'refl', look: 'underline' }), lang), H.active(s, lang));
  let x = go(s, { id: 'refl', look: null });
  is(lang + ': Off', [H.active(x, lang).refl, H.active(go(x, { id: 'refl', look: null }), lang).refl, H.huntsOf(x, lang).includes('verb')], [undefined, undefined, true]);
  for (const id of verbs) x = go(x, { id, look: null });
  is(lang + ': the last one off switches the hunter off, and Off again leaves it off', [H.huntsOf(x, lang).includes('verb'), H.huntsOf(go(x, { id: 'prep', look: null }), lang).includes('verb')], [false, false]);
  is(lang + ': a choice switches it on', H.active(go(x, { id: 'refl', look: 'color' }), lang).refl, 'color');
  is(lang + ': the other hunter moves', go(s, { id: 'level', look: 'underline' }).moved, [{ hunter: 'verb', look: 'color' }]);
  is(lang + ': a level more, and back', [H.levelsOf(x = go(s, { level: '5.1' }), lang, '3.1'), H.levelsOf(go(x, { mine: true }), lang, '3.1')], [['3.1', '3.2', '5.1'], ['3.1', '3.2']]);
  is(lang + ': nonsense changes nothing', [{ id: 'nope', look: 'color' }, { level: '9' }, {}, { id: 'refl', look: 'blink' }].map(y => H.active(go(s, y), lang)), Array(4).fill(H.active(s, lang)));
  const html = (s, more) => H.chooseHtml(s, lang, { level: '3.1', ...more }), pressed = h => [...h.matchAll(/data-(?:look|pick)="([^"]*)" aria-pressed="true"/g)].map(m => m[1]);
  is(lang + ': what looks chosen', pressed(html(s)), ['3.1', '3.2', 'level:highlight', ...verbs.map(v => v + (/would|passive/.test(v) ? ':' : ':underline'))]);
  // Konjunktiv II (level 3) and the passive (level 4), since v0.76.0: off above the user's own level until they choose; no level: 2.
  const later = (myLevel, looks) => { const a = H.active({ ...s, myLevel: { [lang]: myLevel }, looks: { [lang]: looks || {} } }, lang); return [a.would || '', a.passive || ''].join(); };
  is(lang + ': the later patterns by level', [undefined, '1', '2.2', '3.1', '4.1', '5.3'].map(l => later(l)), [',', ',', ',', 'underline,', 'underline,underline', 'underline,underline']);
  is(lang + ': a choice stays, whatever the level', [later('1', { passive: 'color' }), later('5.1', { would: null })], [',color', ',underline']);
  is(lang + ': they look like the others', later('4.1', { sep: 'color', refl: 'color', prep: 'color' }), 'color,color');
  is(lang + ': chosen on Modes, and off again', [H.active(x = go(s, { id: 'passive', look: 'underline' }), lang).passive, H.active(go(x, { id: 'passive', look: null }), lang).passive], ['underline', undefined]);
  is(lang + ': in a hunter that is off, nothing', pressed(html({ ...s, hunts: { [lang]: [] } })), verbs.map(v => v + ':'));
  is(lang + ': without a level, the way to it', [html(s, { level: null }), html(s)].map(h => h.includes('href="#settings:' + lang + '"')), [true, false]);
}
// The words of each level there: five, by their own rank at this level today.
await import('../extension/core/levels.js');
for (const lang of ['de', 'es']) {
  const L = LombLevels.create(JSON.parse(Deno.readTextFileSync(new URL(`../dashboard/data/levels_${lang}.json`, import.meta.url))), lang);
  is(lang + ': words for every level', Object.keys(H.WORDS[lang]).sort(), H.LEVELS);
  const all = H.LEVELS.flatMap(x => H.WORDS[lang][x].split(' · ').map(w => [w, x]));
  is(lang + ': five each, none twice', [all.length, new Set(all.map(x => x[0])).size], [50, 50]);
  for (const [w, x] of all) { const r = L.find(w) || {}; is(`${lang}: ${w} is at ${x}`, [r.group, r.source, r.base], [x === '1' ? '1.2' : x, 'rank', w]); }
  const s = H.fresh(), rows = (levels, more, level = '3.1') => [...H.chooseHtml({ ...s, ...(levels ? { huntLevels: { [lang]: levels } } : {}), ...more }, lang, { level }).matchAll(/<p><b>([\d.]+)<\/b> <span[^>]*>(.*?)<\/span><\/p>/g)].map(m => [m[1], m[2].replace(/<[^>]+>/g, ''), (m[2].match(/lomb-[\w-]+/) || [''])[0]]);
  const first = (x, n) => H.WORDS[lang][x].split(' · ').slice(0, n).join(' ');
  is(lang + ': one level, five words', rows(['4.2']), [['4.2', first('4.2', 5), 'lomb-hl-highlight']]);
  is(lang + ': before a pick', rows(), [['3.1', first('3.1', 3), 'lomb-hl-highlight'], ['3.2', first('3.2', 3), 'lomb-hl-highlight']]);
  is(lang + ': all ten, easiest first', rows([...H.LEVELS].reverse()).map(r => r.slice(0, 2)), H.LEVELS.map(x => [x, first(x, 3)]));
  is(lang + ': in the look picked', rows(['1'], { looks: { [lang]: { level: 'color' } } })[0][2], 'lomb-hc-word');
  is(lang + ': the hunter is off: no look', rows(['1'], { hunts: { [lang]: [] } }), [['1', first('1', 5), '']]);
  is(lang + ': no level yet', [rows(null, {}, null).length, H.chooseHtml(s, lang, { level: null }).includes('Pick a level and you’ll see words')], [0, true]);
  is(lang + ': the headings in order', [...H.chooseHtml(s, lang, { level: '3.1' }).matchAll(/<h([2-4])>/g)].map(m => m[1]).join(''), '23333');
  // The sample subtitle on the card of Hunt mode: the looks of today, and always a word of a level picked.
  const sub = (more, level = '3.1') => H.chooseHtml({ ...s, ...more }, lang, { level, dots: true }).match(/<span class="sub"[^>]*>(.*?)<\/span><\/span>/)[1], marked = x => [...sub(x).matchAll(/<i class="([\w-]+)"[^>]*>(.*?)<\/i>/g)].map(m => m[1].slice(5) + ' ' + m[2]).join('|');
  for (const x of H.LEVELS) is(`${lang}: the sample has a word of level ${x}`, sub({ huntLevels: { [lang]: [x] } }).includes(`lomb-hl-highlight" style="--lomb-hl:255, 204, 0">${first(x, 1)}<`), true);
  is(lang + ': the sample in today’s looks', marked({ hunts: { [lang]: ['word', 'verb', 'gender'] }, looks: { [lang]: { refl: 'color' } } }), lang === 'de' ? 'hc-verb freue mich|hl-underline auf|hn-m den Kurs|hl-underline fängt|hl-highlight Mühe|hl-highlight einverstanden|hl-underline an' : 'hc-verb Me alegro|hn-f la casa|hl-highlight lágrima|hl-highlight corregir');
  is(lang + ': all hunters off: nothing in it', marked({ hunts: { [lang]: [] } }), '');
  is(lang + ': no level yet: a plain word', [/undefined/.test(sub({}, null)), /hl-highlight/.test(sub({}, null))], [false, false]);
  const chill = H.chooseHtml(s, lang, { level: '3.1', shows: 'chill' });
  is(lang + ': Chill: its three steps, no hunters', [(chill.match(/<li>/g) || []).length, chill.includes('hunt-part'), /data-shows="chill" aria-pressed="true"/.test(chill)], [3, false, true]);
}
is('no word levels, nothing to choose', [H.chooseHtml({}, 'fr'), H.choose(H.fresh(), 'fr', { level: '1' }, null).patch], ['', {}]);
console.log(ok + ' passed, ' + bad + ' failed');
if (bad) Deno.exit(1);
