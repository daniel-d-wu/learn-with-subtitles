// Checks "New in Lomb" (extension/core/news.js): which note an update brings, and when it is gone.
//   deno run --allow-read tools/test_news.js
import '../extension/core/news.js';
const N = globalThis.LombNews;
let ok = 0, bad = 0;
const check = (name, got, want = true) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };
const version = JSON.parse(Deno.readTextFileSync(new URL('../extension/manifest.json', import.meta.url))).version;

check('ids are used once', new Set(N.ENTRIES.map(e => e.id)).size, N.ENTRIES.length);
for (const e of N.ENTRIES) check(`${e.id}: three short texts, a known version`, ['en', 'de', 'es'].every(l => e.text[l] && e.text[l].length <= 115 && !/[<>]/.test(e.text[l])) && !N.newer(e.since, version) && e.langs.every(l => ['de', 'es'].includes(l)));
check('newest first', N.ENTRIES.every((e, i, a) => !i || !N.newer(e.since, a[i - 1].since)));
check('versions are compared as numbers', [N.newer('0.10.0', '0.9.1'), N.newer('0.9.1', '0.10.0'), N.newer('1.0', '1.0.0'), N.newer('1.0.1', '1.0')], [true, false, false, true]);

const T = { en: 'x', de: 'x', es: 'x' }, E = ['e5', 'd4', 'c3', 'b2', 'a1'].map((id, i) => ({ id, since: `0.${5 - i}.0`, langs: id === 'd4' ? ['de'] : ['de', 'es'], text: T }));
const de = { lang: 'de', native: 'en' }, es = { lang: 'es', native: 'en' };
let s = N.updated(undefined, '0.1.0', '0.4.0', E);
check('update over several versions', s.queue, ['d4', 'c3', 'b2']);
check('only the newest three', N.updated(undefined, '0.0.1', '0.5.0', E).queue, ['e5', 'd4', 'c3']);
check('the same version again: nothing', N.updated(undefined, '0.5.0', '0.5.0', E).queue, []);
check('an older version: nothing', N.updated(undefined, '0.5.0', '0.4.0', E).queue, []);
const show = (vid, who = de) => { const r = N.pick(s, vid, who, E); s = r.state; return r.id; };
check('one per video, in turn', [show('v1'), show('v2'), show('v3')], ['d4', 'c3', 'b2']);
check('the same video keeps its note', [show('v2'), show('v1')], ['c3', 'd4']);
check('a Spanish video: only what fits', show('v4', es), 'c3');
s = N.close(s, 'c3');
check('closed: gone, also on the video that had it', [show('v2'), show('v5'), show('v6')], [null, 'd4', 'b2']);
check('each is gone after three videos', [show('v7'), show('v8'), show('v9'), show('v10')], ['d4', 'b2', null, null]);
s = N.updated(s, '0.4.0', '0.5.0', E);
check('the next update: the new one first, closed ones stay away', [show('v11'), show('v12'), show('v13'), show('v14')], ['e5', 'e5', 'e5', null]);
let t = N.updated(undefined, '0.1.0', '0.3.0', E); t = N.updated(t, '0.3.0', '0.4.0', E);
check('two updates before the next video: nothing is lost', t.queue, ['d4', 'c3', 'b2']);
check('nothing without an update (new install)', N.pick(undefined, 'v1', de, E).id, null);
// The line about the icon behind the puzzle piece (since v0.65.0): not from an update, only while the icon is hidden.
const shown = (st, vid, hidden) => N.pick(N.pin(st, hidden), vid, de);
let pin = shown(undefined, 'v1', true);
check('hidden icon: the line, also after a new install', [pin.id, pin.state.queue], ['pin-icon', ['pin-icon']]);
check('pinned: nothing, and nothing is stored', [N.pin(undefined, false) === undefined, shown(undefined, 'v1', false).id], [true, null]);
check('pinned meanwhile: gone, also on the same video', shown(pin.state, 'v1', false).id, null);
check('closed: never again', shown(N.close(pin.state, 'pin-icon'), 'v2', true).id, null);
for (const v of ['v2', 'v3']) pin = shown(pin.state, v, true);
check('gone after three videos', shown(pin.state, 'v4', true).id, null);
check('an update does not bring it back', shown(N.updated(pin.state, '0.64.0', '0.64.1'), 'v5', true).id, null);
const upd = shown(N.updated(undefined, '0.64.0', '0.65.0'), 'v1', true);
check('after the update: how to pin first, then where Hunt and Chill are', [upd.id, shown(upd.state, 'v2', true).id], ['pin-icon', 'icon-menu']);
check('its texts are short', ['en', 'de', 'es'].map(l => N.textOf('pin-icon', l)).every(x => x && x.length <= 115), true);
const real = N.updated(undefined, '0.39.0', '0.43.0');
check('0.39 to 0.43', real.queue, ['translate-sentence', 'split-verbs', 'longer-lines']);
// The language is changed while a note is remembered for the video.
let w = N.pick(real, 'v1', es).state;
const own = N.pick(w, 'v1', { lang: 'es', native: 'es' });
check('same video, now in the user\'s own language: no note about a missing button, nothing used up', [own.id, own.state.seen], [null, { 'translate-sentence': ['v1'] }]);
check('changed back: the same note again, still counted once', [N.pick(own.state, 'v1', es).id, N.pick(own.state, 'v1', es).state.seen], ['translate-sentence', { 'translate-sentence': ['v1'] }]);
check('no translate note where there is no button', N.pick(real, 'v', { lang: 'de', native: 'de' }).id, 'split-verbs');
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
