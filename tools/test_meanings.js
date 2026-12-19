// Checks the meanings in the user's language (extension/core/meanings.js) with the real dictionaries and a stand-in translator.
//   deno run --allow-read tools/test_meanings.js
for (const f of ['i18n', 'lemma_de', 'lemma_es', 'saved', 'dict', 'levels', 'meanings']) await import(`../extension/core/${f}.js`);
const { LombDict, LombLevels, LombMeanings, LombSaved: S, LombI18n: I } = globalThis;
const read = p => JSON.parse(Deno.readTextFileSync(new URL('../extension/dict/' + p, import.meta.url)));
const lists = { de: LombLevels.create(read('levels_de.json'), 'de'), es: LombLevels.create(read('levels_es.json'), 'es') };
const dict = LombDict.create(async p => read(p), async l => lists[l] || null);
let on = true;
const asked = [];
const M = LombMeanings.create({ dict, translate: async (text, to) => { asked.push(text); return on ? `[${to}] ${text}.` : null; } });
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };
const firstOf = async (lang, to, word, line = '') => { const r = await M.addTo(await dict.lookup(lang, word, line), lang, to); return r.uses[0].local || null; };
const srcOf = async (...a) => { const l = await firstOf(...a); return l && l.src; };

// Spanish speaker, German words.
const haus = await firstOf('de', 'es', 'Haus');
check('Haus: from the Spanish dictionary', [haus.src, /casa/.test(haus.short)], ['dict', true]);
check('Häuser: the base word is looked up', (await firstOf('de', 'es', 'Häuser')).short, haus.short);
const both = async (lang, to, word) => (await M.addTo(await dict.lookup(lang, word, ''), lang, to)).uses.filter(u => u.gender).map(u => u.gender + ' ' + first(u.local.short)).sort();
const first = s => s.split(';')[0];
check('der See and die See', await both('de', 'es', 'See'), ['f mar', 'm lago']);
check('el capital and la capital', await both('es', 'de', 'capital'), ['f Hauptstadt', 'm Kapital']);
check('ging: looked up as gehen', await srcOf('de', 'es', 'ging'), 'dict');
check('machen: not in the dictionary, so translated, as a verb', await firstOf('de', 'es', 'machen').then(l => [l.src, /^\[es\] to \w+/.test(l.short), l.short.endsWith('.')]), ['mt', true, false]);
check('Krämerbrücke: both parts, marked when one is translated', await firstOf('de', 'es', 'Krämerbrücke').then(l => [l.short.split(' + ').length, l.src]), [2, 'mt']);
// The tutor: German, Spanish words.
const casa = await firstOf('es', 'de', 'casa');
check('casa: from the German dictionary', [casa.src, /Haus/.test(casa.short)], ['dict', true]);
check('comiendo: looked up as comer', (await firstOf('es', 'de', 'comiendo')).short, (await firstOf('es', 'de', 'comer')).short);
check('el cafecito is not simply "Kaffee"', (await firstOf('es', 'de', 'cafecito')).src, 'mt');
// Nothing to do.
check('English: no meaning added, no translation asked', [await firstOf('de', 'en', 'Haus'), asked.length > 0], [null, true]);
check('video in the user\'s own language', await firstOf('de', 'de', 'Haus'), null);
on = false;
check('no translator: English stays', await firstOf('de', 'es', 'machen'), null);
on = true;
// A slow translator does not hold up the box.
const slow = LombMeanings.create({ dict, translate: () => new Promise(() => {}) });
const late = await slow.addTo(await dict.lookup('de', 'machen', ''), 'de', 'es', 30);
check('slow translator: the answer comes without it', [late.late, late.uses[0].local], [true, undefined]);

// Saved words.
const rec = (text, more) => S.upsertSaved(null, Object.assign({ text, words: [text], lang: 'de' }, more), { t: '2026-12-01T10:00:00Z', vid: 'v', cue_text: '' });
const mem = { 's:de:haus': rec('Haus', { short_gloss: 'house; home', gender: 'n' }), 's:de:machen': rec('machen', { short_gloss: (await dict.lookup('de', 'machen', '')).uses[0].gloss }), 's:de:xx': rec('xx', { short_gloss: '', not_found: true }) };
const store = { get: async k => k == null ? { ...mem } : { [k]: mem[k] }, set: async o => { Object.assign(mem, o); } };
check('refill of saved words', await M.fillSaved(store, 'es'), { checked: 2, filled: 2 });
check('second run: nothing to do', await M.fillSaved(store, 'es'), { checked: 0, filled: 0 });
const saved = mem['s:de:haus'], mt = mem['s:de:machen'];
const show = (lang, r) => { I.setLang(lang); return S.savedMeaning(r); };
check('Spanish, then English again: nothing is lost', [show('es', saved), show('en', saved), show('de', saved)], [haus.short, 'house; home', 'house; home']);
I.setLang('es');
check('machine translations are marked', [/traducción automática/.test(S.meaningHtml(mt)), /traducción automática/.test(S.meaningHtml(saved))], [true, false]);
check('the English meaning is in the hover text', S.hoverText(saved).split('\n').pop(), 'Inglés: house; home');
check('form note in Spanish', S.formNote({ text: 'ging', base: 'gehen', form_tag: 'past' }), 'pasado de gehen');
check('a dictionary meaning replaces a translation', S.upsertSaved(mt, { text: 'machen', meanings: { es: { short: 'hacer', src: 'dict' } } }, { t: '2026-12-02T10:00:00Z', vid: 'w' }).meanings.es, { short: 'hacer', src: 'dict' });
check('a translation does not replace a dictionary meaning', S.upsertSaved(saved, { text: 'Haus', meanings: { es: { short: 'x', src: 'mt' } } }, { t: '2026-12-02T10:00:00Z', vid: 'w' }).meanings.es.src, 'dict');
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
