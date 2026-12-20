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
const MISSING = 'umdisponieren';             // a verb in the big dictionary, not in German–Spanish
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
check('machen: in the dictionary since v0.22.0', await firstOf('de', 'es', 'machen').then(l => [l.src, first(l.short)]), ['dict', 'hacer']);
check('A rare word: not in the dictionary, so translated, as a verb', await firstOf('de', 'es', MISSING).then(l => [l.src, /^\[es\] to \w+/.test(l.short), l.short.endsWith('.')]), ['mt', true, false]);
check('Krämerbrücke: both parts', await firstOf('de', 'es', 'Krämerbrücke').then(l => l.short.split(' + ').length), 2);
// The tutor: German, Spanish words.
const casa = await firstOf('es', 'de', 'casa');
check('casa: from the German dictionary', [casa.src, /Haus/.test(casa.short)], ['dict', true]);
check('comiendo: looked up as comer', (await firstOf('es', 'de', 'comiendo')).short, (await firstOf('es', 'de', 'comer')).short);
check('el cafecito is not simply "Kaffee"', (await firstOf('es', 'de', 'cafecito')).src, 'mt');
// The first meaning of common words, as a person would give it (written by hand, not taken from the sources).
const COMMON = {
  de: { Wein: 'vino', gehen: 'ir|caminar', finden: 'encontrar', spielen: 'jugar', Zeit: 'tiempo', noch: 'aún|todavía', sehr: 'muy', Wasser: 'agua', schön: 'bello|bonito|hermoso', kaufen: 'comprar', Bühne: 'escenario|teatro', Eltern: 'padres',
    einmal: 'una vez', andere: 'otro', müssen: 'deber', Armut: 'pobreza', Fenster: 'ventana', langsam: 'lento', vergessen: 'olvidar', Krankheit: 'enfermedad', Hund: 'perro', kalt: 'frío', trinken: 'beber|tomar', Freundschaft: 'amistad', billig: 'barato',
    Wetter: 'tiempo', Frühstück: 'desayuno', gefährlich: 'peligroso', lachen: 'reír|reírse', Schlüssel: 'llave', Bahnhof: 'estación|estación de trenes|estación de tren', Himmel: 'cielo', müde: 'cansado', Arzt: 'médico|doctor', schwimmen: 'nadar' },
  es: { vino: 'Wein', ir: 'gehen', encontrar: 'finden', tiempo: 'Zeit', muy: 'sehr', agua: 'Wasser', comprar: 'kaufen', gimnasio: 'Turnhalle|Fitnessstudio|Gymnasium|Sporthalle', perro: 'Hund', frío: 'kalt', beber: 'trinken', amistad: 'Freundschaft', barato: 'billig|preiswert',
    caso: 'Fall', llegar: 'ankommen', paloma: 'Taube', ventana: 'Fenster', lento: 'langsam', olvidar: 'vergessen', enfermedad: 'Krankheit', desayuno: 'Frühstück', peligroso: 'gefährlich', llave: 'Schlüssel', cielo: 'Himmel', cansado: 'müde', médico: 'ärztlich|medizinisch|Arzt',
    nadar: 'schwimmen', valiente: 'tapfer|mutig', cuchara: 'Löffel', lluvia: 'Regen', zapato: 'Schuh', escribir: 'schreiben', feliz: 'glücklich', mesa: 'Tisch', honor: 'Ehre' },
};
for (const lang of ['de', 'es']) {
  const to = lang === 'de' ? 'es' : 'de', wrong = [];
  for (const [w, ok] of Object.entries(COMMON[lang])) { const l = await firstOf(lang, to, w), got = l && l.src === 'dict' ? first(l.short) : ''; if (!ok.split('|').includes(got)) wrong.push(`${w}: ${got || 'none'}`); }
  check(`${Object.keys(COMMON[lang]).length} common words, ${lang} to ${to}`, wrong, []);
}
check('no slurs at neutral words', JSON.stringify(await M.addTo(await dict.lookup('es', 'negro', ''), 'es', 'de')).includes('Neger'), false);
// Nothing to do.
check('English: no meaning added, no translation asked', [await firstOf('de', 'en', 'Haus'), asked.length > 0], [null, true]);
// A video in the user's own language: definitions in it, never a translation.
const before = asked.length;
const OWN = { de: { Haus: /Gebäude/, ging: /zu Fuß/, Wein: /Getränk/, finden: /entdecken/, Häuser: /Gebäude/, müde: /./, doch: /verneint|aber|trotzdem/, weil: /Grund/, erklärt: /erklären|deutlich|verständlich/, Frühstück: /Mahlzeit|Essen/, umdisponieren: /Planung/ },
  es: { casa: /vivir/, llegué: /lugar/, vino: /bebida/, cansado: /./, desayuno: /comida/, muy: /grado/, quiero: /deseo/ } };
for (const [lang, list] of Object.entries(OWN)) {
  const wrong = [];
  for (const [w, want] of Object.entries(list)) { const l = await firstOf(lang, lang, w); if (!l || l.src !== 'dict' || !want.test(l.short)) wrong.push(`${w}: ${l && l.short}`); }
  check(`${Object.keys(list).length} common words explained in their own language: ${lang}`, wrong, []);
}
check('der See and die See are explained differently', new Set((await M.addTo(await dict.lookup('de', 'See', ''), 'de', 'de')).uses.filter(u => u.gender).map(u => u.local.short)).size, 2);
const gut = (await M.addTo(await dict.lookup('de', 'deutlich', ''), 'de', 'de')).uses.map(u => u.local && u.local.short);
check('the same definition is not shown twice', new Set(gut).size, gut.length);
check('Krämerbrücke: explained by its last part', /^Brücke: \p{L}/u.test((await firstOf('de', 'de', 'Krämerbrücke')).short), true);
check('a word without a definition is not sent to the translator', [await M.ofWord('de', 'de', 'Xyzzy', 'noun', 'thing'), asked.length], [null, before]);
check('no raw marks in the definitions', Object.entries({ de: 'de-de', es: 'es-es' }).flatMap(([, p]) => read(p + '/index.json').chunks.flatMap((_, i) => Object.entries(read(`${p}/${String(i).padStart(3, '0')}.json`)).filter(([, l]) => l.some(u => !u[2] || u[2].length > 170 || / \| |\^\(|\[\d|[₀-₎]/.test(u[2]))).map(([k]) => k))).slice(0, 10), []);
// Saved words get them too.
const own = { 's:de:ging': { schema: 4, rec: 'saved', text: 'ging', words: ['ging'], lang: 'de', phrase: false, base: 'gehen', form_tag: 'past', short_gloss: 'go; walk', meaning_lang: 'en', occurrences: [{ t: '2026-12-01T10:00:00Z', vid: 'v', cue_text: 'Er ging.' }], save_count: 1 } };
const ownStore = { get: async k => structuredClone(k === null ? own : { [k]: own[k] }), set: async o => void Object.assign(own, structuredClone(o)) };
await M.fillSaved(ownStore, "de");
check('saved words: the definition is added, English stays', [own['s:de:ging'].meanings.de.src, /zu Fuß/.test(own['s:de:ging'].meanings.de.short), own['s:de:ging'].short_gloss], ['dict', true, 'go; walk']);
on = false;
check('no translator: English stays', await firstOf('de', 'es', MISSING), null);
on = true;
// A slow translator does not hold up the box.
const slow = LombMeanings.create({ dict, translate: () => new Promise(() => {}) });
const late = await slow.addTo(await dict.lookup('de', MISSING, ''), 'de', 'es', 30);
check('slow translator: the answer comes without it', [late.late, late.uses[0].local], [true, undefined]);

// Saved words.
const rec = (text, more) => S.upsertSaved(null, Object.assign({ text, words: [text], lang: 'de' }, more), { t: '2026-12-01T10:00:00Z', vid: 'v', cue_text: '' });
const mem = { 's:de:haus': rec('Haus', { short_gloss: 'house; home', gender: 'n' }), 's:de:machen': rec(MISSING, { short_gloss: (await dict.lookup('de', MISSING, '')).uses[0].gloss }), 's:de:xx': rec('xx', { short_gloss: '', not_found: true }) };
const store = { get: async k => k == null ? { ...mem } : { [k]: mem[k] }, set: async o => { Object.assign(mem, o); } };
check('refill of saved words', await M.fillSaved(store, 'es'), { checked: 2, filled: 2 });
check('second run: nothing to do', await M.fillSaved(store, 'es'), { checked: 0, filled: 0 });
// After a dictionary update: old dictionary meanings and translations are replaced, once; the rest stays.
mem['s:de:haus2'] = Object.assign(rec('Wein', { short_gloss: 'wine', gender: 'm' }), { meanings: { es: { short: 'vid', src: 'dict' }, de: { short: 'x', src: 'mt' } } });
mem['s:de:gehen'] = Object.assign(rec('finden', { short_gloss: (await dict.lookup('de', 'finden', '')).uses[0].gloss }), { meanings: { es: { short: 'hallar', src: 'mt' } } });
mem.meaningsDict = { es: 1 };
check('dictionary update: two saved words change', (await M.fillSaved(store, 'es')).filled, 2);
check('  Wein: vino; other languages stay', [first(mem['s:de:haus2'].meanings.es.short), mem['s:de:haus2'].meanings.de.short], ['vino', 'x']);
check('  finden: no longer machine-translated', [first(mem['s:de:gehen'].meanings.es.short), mem['s:de:gehen'].meanings.es.src], ['encontrar', 'dict']);
check('  a word without a dictionary meaning keeps its translation', mem['s:de:machen'].meanings.es.src, 'mt');
check('  only once', await M.fillSaved(store, 'es'), { checked: 0, filled: 0 });
delete mem['s:de:haus2']; delete mem['s:de:gehen'];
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
