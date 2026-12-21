// Checks the reading chooser (extension/core/reading.js) on lines, as the extension runs it (background.js answer()):
// the dictionary gives up to 5 readings, the chooser puts them in order for the line and keeps 3.
//   deno run --allow-read tools/test_reading.js [dict dir, default extension/dict]
// How well it does on thousands of sentences: tools/eval_readings.js.
import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/lemma_de.js';
import '../extension/core/lemma_es.js';
import '../extension/core/levels.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
import '../extension/core/reading.js';

const dir = Deno.args[0] || 'extension/dict';
const file = async p => JSON.parse(await Deno.readTextFile(`${dir}/${p}`));
const lv = { de: globalThis.LombLevels.create(await file('levels_de.json')), es: globalThis.LombLevels.create(await file('levels_es.json')) };
const D = globalThis.LombDict.create(file, async lang => lv[lang]);
const R = globalThis.LombReading, S = globalThis.LombSaved;

async function first(lang, word, line, ctx = {}) {
  const r = await D.lookup(lang, word, line, false, 5);
  if (!r.found) return null;
  const c = R.choose(r.uses, Object.assign({ lang, word, line, keep: globalThis.LombDict.MAX_USES }, ctx));
  return { use: c.uses[0], all: c.uses, why: c.why[0] };
}
// spellOut: the translator's copy of a line ([lang, line, expected]).
const SPELL = [
  ['de', 'Wiedersehen.', 'Auf Wiedersehen.'],
  ['de', 'Wiedersehen. Wiedersehen.', 'Auf Wiedersehen. Auf Wiedersehen.'],
  ['de', 'Vielen Dank. Wiedersehen.', 'Vielen Dank. Auf Wiedersehen.'],
  ['de', 'Na dann, Wiedersehen!', 'Na dann, auf Wiedersehen!'],
  ['de', 'Wir freuen uns auf das Wiedersehen.', 'Wir freuen uns auf das Wiedersehen.'],
  ['de', 'Ein schönes Wiedersehen nach so langer Zeit.', 'Ein schönes Wiedersehen nach so langer Zeit.'],
  ['de', 'Ich gehe nach Hause.', 'Ich gehe nach Hause.'],
  ['de', 'Aso! Also doch was anderes.', 'Ach so! Also doch was anderes.'],
  // Names and acronyms stay: translators know them, and a written-out name can be wrong ("Porta" in a cheer).
  ['de', 'Die EU hat Sanktionen verhängt.', 'Die EU hat Sanktionen verhängt.'],
];
const show = u => u ? `${u.pos}${u.gender ? ' ' + u.gender : ''} ${u.base ? u.base + (u.tag ? ' (' + u.tag + ')' : '') + ': ' : ''}${u.gloss}` : '(not found)';

// [lang, word, line, ctx, the first reading shown must contain this]
const CASES = [
  // Dan, 2026-12-21: "buchen" in "keinen Flug buchen" is the verb (book), not the adjective (beech).
  ['de', 'buchen', 'keinen Flug buchen, keinen Hotel buchen', {}, 'book'],
  ['de', 'buchen', 'Wir mussten keinen Flug buchen und kein Hotel buchen.', {}, 'book'],
  ['de', 'buchen', 'Ich will ein Zimmer buchen.', {}, 'book'],
  // Dan's case: "Wiedersehen" alone is goodbye, not a reunion.
  ['de', 'Wiedersehen', 'Wiedersehen!', {}, 'goodbye'],
  ['de', 'Wiedersehen', 'Tschüss, Wiedersehen.', {}, 'goodbye'],
  // Easy German, "Behind the Scenes of the German Consulate General" (sair-IRuuFA, 10:46): the line Lomb builds from the auto-captions.
  ['de', 'Wiedersehen', 'Wiedersehen. Wiedersehen.', {}, 'goodbye'],
  // …with YouTube's machine translation under it, which says "Reunion.": no evidence for a word on its own.
  ['de', 'Wiedersehen', 'Wiedersehen. Wiedersehen.', { second: 'Reunion. Reunion.', secondMT: true }, 'goodbye'],
  ['de', 'Wiedersehen', 'Wiedersehen.', { second: 'Reunion.', secondMT: true }, 'goodbye'],
  // A human translation still counts (a title: "Wiedersehen." = the reunion).
  ['de', 'Wiedersehen', 'Wiedersehen.', { second: 'The Reunion.' }, 'reunion'],
  // A machine translation of a whole sentence still counts.
  ['de', 'See', 'Wir fahren an die See.', { second: 'We are going to the sea.', secondMT: true }, 'sea'],
  // Not standing alone: only the translated line can tell (without it, the dictionary's order: reunion).
  ['de', 'Wiedersehen', 'Na dann, Wiedersehen und gute Fahrt', { second: 'Well then, goodbye and have a good trip' }, 'goodbye'],
  ['de', 'Wiedersehen', 'Auf Wiedersehen!', { expr: 'auf Wiedersehen' }, 'goodbye'],
  ['de', 'Wiedersehen', 'Ein schönes Wiedersehen nach so langer Zeit.', {}, 'reunion'],
  ['de', 'Wiedersehen', 'Wir freuen uns auf das Wiedersehen.', {}, 'reunion'],
  ['de', 'Wiedersehen', 'Wiedersehen macht Freude', { second: 'Goodbye makes you happy' }, 'goodbye'],
  ['de', 'Wiedersehen', 'Wiedersehen macht Freude', { second: 'Reunions bring joy' }, 'reunion'],
  ['de', 'Wiederhören', 'Danke für Ihren Anruf, Wiederhören!', {}, 'goodbye'],
  ['de', 'Tach', 'Tach!', {}, 'hello'],
  // Two nouns: only the translated line tells them apart.
  ['de', 'See', 'Wir fahren an die See.', { second: 'We are going to the sea.' }, 'sea'],
  ['de', 'See', 'Wir schwimmen im See.', { second: 'We swim in the lake.' }, 'lake'],
  // Grammar
  ['de', 'mal', 'Haben Sie mal Feuer?', {}, 'adverb'],
  ['de', 'weiß', 'Ich weiß nicht.', {}, 'wissen'],
  ['de', 'Essen', 'Das Essen ist fertig.', {}, 'noun'],
  ['de', 'Gut', 'Gut, dann fangen wir an.', {}, 'interjection'],
  ['de', 'gegeben', 'Meine Frau hat mir eine neue Uhr gegeben.', {}, 'verb'],
  ['es', 'vino', 'El vino está en la mesa.', {}, 'noun'],
  ['es', 'vino', 'Él vino ayer.', {}, 'verb'],          // after a noun ("Mi hermano vino") no rule tells yet: wine comes first
  ['es', 'como', 'Yo como pan.', {}, 'verb'],
  ['es', 'capital', 'La capital de Francia es París.', {}, 'noun f'],
  ['es', 'capital', 'Necesitamos más capital para la empresa.', {}, 'capital'],
];

let ok = 0, bad = 0;
for (const [lang, word, line, ctx, want] of CASES) {
  const r = await first(lang, word, line, ctx);
  const got = r ? show(r.use) : '(not found)';
  const pass = got.includes(want);
  if (pass) ok++; else bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${word} | ${line}${ctx.second ? ' | ' + ctx.second : ''} -> ${got}${r ? '  [' + r.why.join(', ') + ']' : ''}`);
}

// The note under such a word: "short for auf Wiedersehen" (and "also written zu Hause").
const notes = [
  [{ text: 'Wiedersehen', base: 'auf Wiedersehen', form_tag: 'short form' }, 'short for auf Wiedersehen'],
  [{ text: 'zuhause', base: 'zu Hause', form_tag: 'one word' }, 'also written zu Hause'],
];
for (const [lang, line, want] of SPELL) {
  const got = await R.spellOut(lang, line, w => D.lookup(lang, w, line, false, 5)), pass = got === want;
  if (pass) ok++; else bad++;
  console.log(`${pass ? "ok  " : "FAIL"} spell out ${JSON.stringify(line)} -> ${JSON.stringify(got)}`);
}
for (const [r, want] of notes) {
  const got = S.formNote(r), pass = got === want;
  if (pass) ok++; else bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} note ${r.text} -> ${got}`);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
