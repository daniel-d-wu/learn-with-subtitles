// Checks the note under a word that is not in its base form ("past of gehen") and the clean meaning next to it.
//   deno run --allow-read tools/test_forms.js
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
const { formNote, formName, savedMeaning, nounHtml, nounFields } = globalThis.LombSaved;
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
  [{ text: 'reinfahren', base: 'rein + fahren', form_tag: null, short_gloss: 'drive' }, 'from rein + fahren', 'form', 'drive'],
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
  ['reinfahren', '', 'from rein + fahren'], ['Tisch', '', ''], ['gehen', '', ''], ['Krämerbrücke', '', ''],
]) {
  const u = (await D.lookup('de', w, line)).uses[0];
  check(`${w} (dictionary)`, formNote(Object.assign({ text: u.word, base: u.base, form_tag: u.tag }, nounFields(u))), note);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
