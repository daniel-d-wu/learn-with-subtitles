// Checks the note under a word that is not in its base form ("past of gehen") and the clean meaning next to it.
//   deno run --allow-read tools/test_forms.js
import '../extension/core/i18n.js';
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
const { formNoteBold, formNote, formName, savedMeaning, nounHtml, nounFields, partFields, partsLine, partsFull, meaningHtml, isLiteral, upsertSaved, needsParts, fillParts, recheckCompounds } = globalThis.LombSaved;
const D = globalThis.LombDict.create(async p => JSON.parse(await Deno.readTextFile(new URL('../extension/dict/' + p, import.meta.url))));
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };

// Saved records: [record, note, CSV form, meaning]
const haus = { gender: 'n', noun_base: 'Haus', base: 'Haus', short_gloss: 'house; home' };
for (const [r, note, form, meaning] of [
  [{ text: 'verpackt', base: 'verpacken', form_tag: 'past participle', short_gloss: 'pack; wrap' }, 'past participle of verpacken', 'past participle', 'pack; wrap'],
  [{ text: 'ging', base: 'gehen', form_tag: 'past', short_gloss: 'go; leave' }, 'past of gehen', 'past', 'go; leave'],
  [{ text: 'enger', base: 'eng', form_tag: 'comparative', short_gloss: 'narrow' }, 'comparative of eng', 'comparative', 'narrow'],
  [{ text: 'gehst', base: 'gehen', form_tag: null, short_gloss: 'go' }, 'form of gehen', 'form', 'go'],
  [{ text: 'Häuser', noun_form: 'plural', form_tag: 'plural', ...haus }, 'pl. of das Haus', 'plural', 'house; home'],
  [{ text: 'Häusern', noun_form: 'case', form_tag: 'plural', ...haus }, 'form of das Haus', 'plural', 'house; home'],
  [{ text: 'Hauses', noun_form: 'case', form_tag: null, ...haus }, 'form of das Haus', 'case form', 'house; home'],
  [{ text: 'fange', base: 'anfangen', form_tag: 'with “an”', short_gloss: 'begin' }, 'form of anfangen (with “an”)', 'with “an”', 'begin'],
  [{ text: 'reinfahren', base: 'rein + fahren', form_tag: null, short_gloss: 'drive' }, 'rein + fahren', 'form', 'drive'],
  [{ text: 'Tisch', gender: 'm', base: null, short_gloss: 'table' }, '', '', 'table'],
  [{ text: 'gehen', base: null, short_gloss: 'go; leave' }, '', '', 'go; leave'],
  [{ text: 'Gehen', base: 'gehen', short_gloss: 'go' }, '', '', 'go'],                // only the capital differs
  [{ text: 'Leute', gender: 'pl', short_gloss: 'people' }, '', '', 'people'],          // plural-only: its own base form
  [{ text: 'alt', gloss: 'old; former' }, '', '', 'old; former'],                      // no short meaning yet: the full one
]) check(r.text, [formNote(r), formName(r), savedMeaning(r)], [note, form, meaning]);
check('Häuser: no note next to the word', nounHtml('Häuser', { gender: 'n', noun_form: 'plural', noun_base: 'Haus' }, true), '<span class="lomb-g lomb-g-n">die Häuser</span>');

// The same from the offline dictionary, as the word box shows it (first reading).
for (const [w, line, note] of [
  ['verpackt', '', 'form of verpacken'],          // also "er verpackt": the dictionary does not say which form
  ['ging', '', 'past of gehen'], ['enger', '', 'form of eng'], ['Häuser', '', 'pl. of das Haus'],
  ['Häusern', 'in den Häusern', 'form of das Haus'], ['ranzuhalten', '', 'form of ranhalten'],
  ['reinfahren', '', 'rein + fahren'], ['Tisch', '', ''], ['gehen', '', ''],
  ['Krämerbrücke', '', 'Krämer + Brücke'], ['Krämerbrücken', '', 'pl. of die Krämerbrücke · Krämer + Brücke'],
  ['Erste-Hilfe-Kurs', '', 'erste + Hilfe + Kurs'], ['Kaffeemaschine', '', ''],      // Kaffeemaschine has its own entry
]) {
  const u = (await D.lookup('de', w, line)).uses[0];
  check(`${w} (dictionary)`, formNote(Object.assign({ text: u.word, base: u.base, form_tag: u.tag, parts: u.parts }, nounFields(u))), note);
}

// Split words: meaning, "literal" tag, hover text, CSV fields.
const first = async w => (await D.lookup('de', w, '')).uses[0];
const LITERAL = ' <small class="lomb-g-note lomb-literal">literal</small>';
for (const [w, html, line, csv] of [
  ['Krämerbrücke', 'shopkeeper + bridge' + LITERAL, 'Krämer + Brücke', 'compound'],
  ['Krämerbrücken', 'shopkeeper + bridge' + LITERAL, 'Krämer + Brücke', 'compound'],
  ['Social-Media-Plattform', '<i>Social</i> + media + platform' + LITERAL, 'Social + Media + Plattform', 'compound'],   // no meaning: the part itself
  ['reinfahren', 'drive; go', 'rein + fahren', 'form'],
  ['Kaffeemaschine', 'coffeemaker', '', ''],
]) {
  const u = await first(w), r = Object.assign({ text: w, base: u.base || null, short_gloss: u.gloss }, nounFields(u), partFields(u));
  check(`${w}: meaning, parts, CSV form`, [meaningHtml(r), partsLine(r), formName(r)], [html, line, csv]);
}
check('hover text of a compound', partsFull([{ word: 'Krämer', gloss: 'shopkeeper', full: 'shopkeeper, small trader' }, { word: 'Social', gloss: '' }, { word: 'Brücke', gloss: 'bridge' }]), 'Krämer: shopkeeper, small trader · Brücke: bridge');
const long = await first('Erste-Hilfe-Missgeburt');       // its short line in the dictionary is cut with "…"
check('a part meaning of more than three words is left out (since v0.84.0)', [long.gloss.includes('…'), long.parts[2].gloss], [false, '']);

// Saved before the parts were stored: filled in from the dictionary; real meanings are kept.
const occ = { t: '2026-12-01T10:00:00Z', vid: 'v', cue_text: '' }, store = {}, save = (text, more) => { store[text] = upsertSaved(null, { text, words: [text], lang: 'de', ...more }, occ); };
save('Krämerbrücke', { gender: 'f', short_gloss: 'Krämer (shopkeeper) + Brücke (bridge)' });
save('Stadtführung', { short_gloss: 'guided tour', gloss: 'guided tour of a city' });
save('reinfahren', { base: 'rein + fahren', short_gloss: 'drive; go', gloss: 'to go at speed' });
save('Hotelfrühstück', { short_gloss: '' });
save('Tisch', { short_gloss: 'table' });
for (const k of Object.keys(store)) { store['s:de:' + k.toLowerCase()] = store[k]; delete store[k]; }
const fake = { get: async k => k == null ? { ...store } : { [k]: store[k] }, set: async o => { Object.assign(store, o); } };
const run = await fillParts(fake, D.lookup), again = await fillParts(fake, D.lookup), at = k => store['s:de:' + k];
check('refill: what was filled', [run.filled, again.filled], [3, 0]);
check('refill: compound', [at('krämerbrücke').parts, at('krämerbrücke').short_gloss, at('krämerbrücke').gloss.startsWith('Krämer: shopkeeper')], [[{ word: 'Krämer', gloss: 'shopkeeper' }, { word: 'Brücke', gloss: 'bridge' }], 'shopkeeper + bridge', true]);
check('refill: a compound saved without a meaning', at('hotelfrühstück').short_gloss, 'hotel + breakfast');
check('refill: a real meaning stays', [at('stadtführung').parts, at('stadtführung').short_gloss], [undefined, 'guided tour']);
check('refill: separable verb keeps its meaning', [partsLine(at('reinfahren')), isLiteral(at('reinfahren')), at('reinfahren').short_gloss], ['rein + fahren', false, 'drive; go']);
check('refill: nothing left to ask for', Object.values(store).some(needsParts), false);
// Saved with a compound meaning that is not believed any more (before v0.20.1): the meaning goes, the word and its lines stay.
const split = (a, b) => ({ parts: [a, b].map(([word, gloss]) => ({ word, gloss })), short_gloss: a[1] + ' + ' + b[1], gloss: `${a[0]}: ${a[1]} · ${b[0]}: ${b[1]}` });
await import('../extension/core/levels.js');
const read = async p => JSON.parse(await Deno.readTextFile(new URL('../extension/dict/' + p, import.meta.url))), ranks = globalThis.LombLevels.create(await read('levels_de.json'), 'de');
const G = globalThis.LombDict.create(read, async () => ranks);                      // the guard needs the word frequencies
for (const k of Object.keys(store)) delete store[k];
save('Gabungen', { gender: 'n', noun_form: 'plural', noun_base: 'Gabungen', base: null, ...split(['Gabun', 'Gabon'], ['Gen', 'gene']), meanings: { es: { short: 'Gabón + gen', src: 'mt' } } });
save('vestehen', { base: null, ...split(['fest', 'firm'], ['Ehe', 'marriage']) });
save('Berlingen', { short_gloss: 'Berlin (city) + Gen (gene)' });
save('Krämerbrücke', { gender: 'f', ...split(['Krämer', 'shopkeeper'], ['Brücke', 'bridge']) });
save('reinfahren', { base: 'rein + fahren', short_gloss: 'drive; go' });
for (const k of Object.keys(store)) { store['s:de:' + k.toLowerCase()] = store[k]; delete store[k]; }
const before = JSON.stringify([at('krämerbrücke'), at('reinfahren')]), re = await recheckCompounds(fake, G.lookup, G.suggest), re2 = await recheckCompounds(fake, G.lookup, G.suggest);
check('recheck: corrected once', [re.changed, re2.changed, re.failed], [3, 0, 0]);
check('recheck: Gabungen', [at('gabungen').parts, at('gabungen').short_gloss, at('gabungen').gloss, at('gabungen').gender, at('gabungen').meanings, at('gabungen').not_found, at('gabungen').suggestion], [undefined, '', null, undefined, undefined, true, 'Begabungen']);
check('recheck: vestehen', [at('vestehen').short_gloss, at('vestehen').not_found, at('vestehen').suggestion], ['', true, 'verstehen']);
check('recheck: the lines it was saved from stay', [at('gabungen').occurrences.length, at('gabungen').save_count, at('gabungen').first_saved], [1, 1, occ.t]);
check('recheck: real compounds and verbs are untouched', JSON.stringify([at('krämerbrücke'), at('reinfahren')]) === before, true);
check('recheck: without a dictionary nothing is removed', await (async () => { store['s:de:x'] = { ...at('krämerbrücke'), text: 'Gabungen' }; const r = await recheckCompounds(fake, async () => ({ available: false }), G.suggest); delete store['s:de:x']; return [r.changed, r.failed > 0]; })(), [0, true]);
// Since v0.84.0 also when a part got a better meaning; an own meaning, the lines and the date stay, a town loses its parts.
for (const k of Object.keys(store)) delete store[k];
save('Gemüsegericht', { gender: 'n', ...split(['Gemüse', 'vegetables'], ['Gericht', 'court']) });
save('Nudelgericht', { gender: 'n', ...split(['Nudel', 'noodle'], ['Gericht', 'court']) });
save('Reisegericht', { gender: 'n', ...split(['Reise', 'trip'], ['Gericht', 'court']), gloss: 'my own words' });
save('Blumenberg', { gender: 'm', ...split(['Blume', 'flower'], ['Berg', 'mountain']) });
for (const k of Object.keys(store)) { store['s:de:' + k.toLowerCase()] = store[k]; delete store[k]; }
const dish = await recheckCompounds(fake, G.lookup, G.suggest), dish2 = await recheckCompounds(fake, G.lookup, G.suggest);
check('recheck: better parts once', [dish.changed, dish2.changed], [4, 0]);
check('recheck: a dish, no court', [at('gemüsegericht').short_gloss, at('gemüsegericht').parts[1].gloss, at('nudelgericht').short_gloss, at('nudelgericht').parts, at('nudelgericht').gender], ['vegetables + dish', 'dish', 'pasta dish', undefined, 'n']);
check('recheck: an own meaning stays', [at('reisegericht').gloss, at('reisegericht').occurrences.length, at('reisegericht').first_saved], ['my own words', 1, occ.t]);
check('recheck: a town is a name', [at('blumenberg').short_gloss, at('blumenberg').parts, at('blumenberg').gender], ['name', undefined, undefined]);
// A word that only our own lists refuse stays as it was saved; a translation is made again, or the old one stays; a name's goes.
for (const k of Object.keys(store)) delete store[k];
const es = short => ({ meanings: { es: { short, src: 'mt' }, fr: { short: 'vieux', src: 'dict' } } });
save('Lampenrap', { gender: 'm', ...split(['Lampe', 'lamp'], ['Rap', 'rap']), ...es('lámpara + rap') });
save('Fragesteller', { gender: 'm', ...split(['Frage', 'question'], ['Steller', 'actuator']), ...es('pregunta + actuador') });
save('Gemüsegericht', { gender: 'n', ...split(['Gemüse', 'vegetables'], ['Gericht', 'court']), ...es('verdura + tribunal') });
save('Blumenberg', { gender: 'm', ...split(['Blume', 'flower'], ['Berg', 'mountain']), ...es('flor + montaña') });
save('Holzbank', { gender: 'f', ...split(['Holz', 'wood'], ['Bank', 'bench']) });
for (const k of Object.keys(store)) { store['s:de:' + k.toLowerCase()] = store[k]; delete store[k]; }
const kept = JSON.stringify(at('lampenrap')), renew = async (to, use) => to === 'es' ? { lang: 'es', short: 'nuevo: ' + use.gloss, src: 'mt' } : null;
const third = await recheckCompounds(fake, G.lookup, G.suggest, renew), third2 = await recheckCompounds(fake, G.lookup, G.suggest, renew);
check('recheck: refused only by our lists, untouched', [(await G.lookup('de', 'Lampenrap', '')).found, JSON.stringify(at('lampenrap')) === kept], [false, true]);
check('recheck: a real word has its meaning', [at('fragesteller').not_found, at('fragesteller').short_gloss], [undefined, 'questioner, person asking']);
check('recheck: translations', [at('gemüsegericht').meanings, at('blumenberg').meanings], [{ es: { short: 'nuevo: vegetables + dish', src: 'mt' }, fr: { short: 'vieux', src: 'dict' } }, undefined]);
check('recheck: a bench stays a bench', at('holzbank').short_gloss, 'wood + bench');
check('recheck: nothing the second time', [third.changed, third2.changed], [3, 0]);
// Now one word with a meaning of its own, from our list (Nudelgericht) or straight from the dictionary (Krankenhaus), and no new translation to be had.
for (const k of Object.keys(store)) delete store[k];
for (const [w, a, b, gender] of [['Nudelgericht', ['Nudel', 'noodle'], ['Gericht', 'court'], 'n'], ['Krankenhaus', ['Kranke', 'sick female'], ['Haus', 'house'], 'n']])
  store['s:de:' + w.toLowerCase()] = { ...upsertSaved(upsertSaved(null, { text: w, words: [w], lang: 'de', gender, ...split(a, b), gloss: 'my own words' }, occ), { text: w, words: [w], lang: 'de' }, { ...occ, id: 'o2', t: '2026-12-05T10:00:00Z' }), ...es('viejo') };
const was = JSON.parse(JSON.stringify(store)), whole = await recheckCompounds(fake, G.lookup, G.suggest, async () => null), end = JSON.stringify(store), whole2 = await recheckCompounds(fake, G.lookup, G.suggest, async () => null);
check('recheck: one word now', [(await G.lookup('de', 'Krankenhaus', '')).via, at('krankenhaus').parts, at('krankenhaus').short_gloss, at('nudelgericht').parts, at('nudelgericht').short_gloss], ['word', undefined, 'hospital', undefined, 'pasta dish']);
for (const w of ['nudelgericht', 'krankenhaus']) {
  const keep = r => [r.meanings, r.gloss, r.occurrences, r.save_count, r.first_saved, r.last_saved], a = keep(at(w)), b = keep(was['s:de:' + w]);
  check('recheck: translation, own meaning, lines, counts and dates stay: ' + w, a, b);
}
check('recheck: and nothing the second time', [whole.changed, whole2.changed, JSON.stringify(store) === end], [2, 0, true]);

// Saving a word again keeps its parts; a first save stores them.
const k = await first('Krämerbrücke'), saved = upsertSaved(null, { text: k.word, words: [k.word], lang: 'de', base: null, ...nounFields(k), short_gloss: k.gloss, ...partFields(k) }, occ);
check('save: parts are stored, without the fuller text', [saved.parts, saved.short_gloss], [[{ word: 'Krämer', gloss: 'shopkeeper' }, { word: 'Brücke', gloss: 'bridge' }], 'shopkeeper + bridge']);

// A word the dictionary does not have: marked, and unmarked once it has a meaning.
const miss = upsertSaved(null, { text: 'Gabungen', words: ['Gabungen'], lang: 'de', short_gloss: '', not_found: true, suggestion: 'Begabungen' }, occ);
check('save: not in the dictionary', [miss.not_found, miss.suggestion], [true, 'Begabungen']);
const found = upsertSaved(miss, { text: 'Gabungen', words: ['Gabungen'], lang: 'de', short_gloss: 'talent', gloss: 'talent' }, occ);
check('save: found later', ['not_found' in found, 'suggestion' in found], [false, false]);
// My Words: the base form in that line is bold, a noun's also in its gender's color; nothing else changes.
for (const [r, want] of [
  [{ text: 'nachgehakt', base: 'nachhaken', form_tag: 'past participle' }, 'past participle of <b>nachhaken</b>'],
  [{ text: 'Häuser', lang: 'de', gender: 'n', noun_form: 'plural', noun_base: 'Haus' }, 'pl. of das <b><span class="lomb-g-n">Haus</span></b>'],
  [{ text: 'fui', lang: 'es', base: 'ir', base_alt: 'ser', form_tag: 'preterite' }, 'preterite of <b>ir</b> · or <b>ser</b>'],
  [{ text: 'mich wehren', base: 'sich wehren', form_tag: 'infinitive' }, '<b>sich wehren</b>'],
  [{ text: 'reinfahren', base: 'rein + fahren' }, 'rein + fahren'],
  [{ text: 'x', base: '<i>&', form_tag: 'past' }, 'past of <b>&lt;i&gt;&amp;</b>'],
]) { const got = formNoteBold(r); check('bold: ' + r.text, got, `<div class="lomb-g-note lomb-form-note">${want}</div>`); check('same words: ' + r.text, got.replace(/<\/?(b|div|span)[^>]*>/g, ''), globalThis.LombSaved.formNoteHtml(formNote(r)).replace(/<\/?div[^>]*>/g, '')); }
check('bold: a base form has no line', formNoteBold({ text: 'gehen', base: 'gehen' }), '');
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
