// Checks the note under a word that is not in its base form ("past of gehen") and the clean meaning next to it.
//   deno run --allow-read tools/test_forms.js
import '../extension/core/i18n.js';
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
const { formNote, formName, savedMeaning, nounHtml, nounFields, partFields, partsLine, partsFull, meaningHtml, isLiteral, upsertSaved, needsParts, fillParts } = globalThis.LombSaved;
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
  ['reinfahren', 'go at speed; go', 'rein + fahren', 'form'],
  ['Kaffeemaschine', 'coffeemaker', '', ''],
]) {
  const u = await first(w), r = Object.assign({ text: w, base: u.base || null, short_gloss: u.gloss }, nounFields(u), partFields(u));
  check(`${w}: meaning, parts, CSV form`, [meaningHtml(r), partsLine(r), formName(r)], [html, line, csv]);
}
check('hover text of a compound', partsFull([{ word: 'Krämer', gloss: 'shopkeeper', full: 'shopkeeper, small trader' }, { word: 'Social', gloss: '' }, { word: 'Brücke', gloss: 'bridge' }]), 'Krämer: shopkeeper, small trader · Brücke: bridge');
const long = await first('Erste-Hilfe-Missgeburt');       // its short line in the dictionary is cut with "…"
check('a long part meaning is whole', [long.gloss.includes('…'), long.parts[2].gloss], [false, 'a creature born with severe birth defects / deformities']);

// Saved before the parts were stored: filled in from the dictionary; real meanings are kept.
const occ = { t: '2026-12-01T10:00:00Z', vid: 'v', cue_text: '' }, store = {}, save = (text, more) => { store[text] = upsertSaved(null, { text, words: [text], lang: 'de', ...more }, occ); };
save('Krämerbrücke', { gender: 'f', short_gloss: 'Krämer (shopkeeper) + Brücke (bridge)' });
save('Stadtführung', { short_gloss: 'guided tour', gloss: 'guided tour of a city' });
save('reinfahren', { base: 'rein + fahren', short_gloss: 'go at speed; go', gloss: 'to go at speed' });
save('Hotelfrühstück', { short_gloss: '' });
save('Tisch', { short_gloss: 'table' });
for (const k of Object.keys(store)) { store['s:de:' + k.toLowerCase()] = store[k]; delete store[k]; }
const fake = { get: async k => k == null ? { ...store } : { [k]: store[k] }, set: async o => { Object.assign(store, o); } };
const run = await fillParts(fake, D.lookup), again = await fillParts(fake, D.lookup), at = k => store['s:de:' + k];
check('refill: what was filled', [run.filled, again.filled], [3, 0]);
check('refill: compound', [at('krämerbrücke').parts, at('krämerbrücke').short_gloss, at('krämerbrücke').gloss.startsWith('Krämer: shopkeeper')], [[{ word: 'Krämer', gloss: 'shopkeeper' }, { word: 'Brücke', gloss: 'bridge' }], 'shopkeeper + bridge', true]);
check('refill: a compound saved without a meaning', at('hotelfrühstück').short_gloss, 'hotel + breakfast');
check('refill: a real meaning stays', [at('stadtführung').parts, at('stadtführung').short_gloss], [undefined, 'guided tour']);
check('refill: separable verb keeps its meaning', [partsLine(at('reinfahren')), isLiteral(at('reinfahren')), at('reinfahren').short_gloss], ['rein + fahren', false, 'go at speed; go']);
check('refill: nothing left to ask for', Object.values(store).some(needsParts), false);
// Saving a word again keeps its parts; a first save stores them.
const k = await first('Krämerbrücke'), saved = upsertSaved(null, { text: k.word, words: [k.word], lang: 'de', base: null, ...nounFields(k), short_gloss: k.gloss, ...partFields(k) }, occ);
check('save: parts are stored, without the fuller text', [saved.parts, saved.short_gloss], [at('krämerbrücke').parts, 'shopkeeper + bridge']);

// A word the dictionary does not have: marked, and unmarked once it has a meaning.
const miss = upsertSaved(null, { text: 'Gabungen', words: ['Gabungen'], lang: 'de', short_gloss: '', not_found: true, suggestion: 'Begabungen' }, occ);
check('save: not in the dictionary', [miss.not_found, miss.suggestion], [true, 'Begabungen']);
const found = upsertSaved(miss, { text: 'Gabungen', words: ['Gabungen'], lang: 'de', short_gloss: 'talent', gloss: 'talent' }, occ);
check('save: found later', ['not_found' in found, 'suggestion' in found], [false, false]);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
