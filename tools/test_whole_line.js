// deno run --allow-read tools/test_whole_line.js
// A word saved from a piece of a long sentence keeps the whole one (since v0.95.0): which sentence a line on screen belongs to (core/sentences.js),
// what is stored and looked up (core/saved.js), and what My Words shows without the captions (dashboard/lines.js).
for (const p of ['extension/core/i18n', 'extension/core/heard', 'extension/core/sentences', 'extension/core/lemma_es', 'extension/core/saved', 'dashboard/lines']) await import('../' + p + '.js');
const { toSentences, around } = globalThis.LombSentences, S = globalThis.LombSaved, W = globalThis.LombHeard.words;
let n = 0;
const check = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw Error(what + ': ' + JSON.stringify(got) + ' expected ' + JSON.stringify(want)); n++; };
const cues = (lang, ...lines) => toSentences(lines.map((t, i) => ({ s: i * 3, e: i * 3 + 2.9, t })), lang);

const LONG = 'Meine Tante ruft ihre alte Freundin, die seit Jahren am Meer wohnt und dort arbeitet, heute nach dem Essen noch an.';
for (const [lang, text] of [['de', LONG], ['es', 'Mi vecina, que vive en la casa azul de la esquina, compra pan, fruta y queso en la tienda de la plaza cada mañana.']]) {
  const c = cues(lang, text, 'Ya. ');
  check(lang + ': the line is shown in pieces', c.length > 2, true);
  for (let i = 0; i < c.length - 1; i++) {
    const a = around(c, i);
    check(`${lang}: piece ${i}: its sentence`, a.text, text);
    check(`${lang}: piece ${i}: its words at their place`, W(a.text).slice(a.from, a.from + W(c[i].t).length), W(c[i].t));
    check(`${lang}: piece ${i}: the last line`, a.last, c.length - 2);
  }
  check(lang + ': a short line is a sentence of its own', around(c, c.length - 1), null);
}
const twice = cues('de', LONG, LONG), half = twice.length / 2;
check('the same sentence twice in a row', [around(twice, half).from, around(twice, half).last], [0, twice.length - 1]);
check('no such line', [around([], 0), around(twice, -1), around(twice, 99)], [null, null, null]);

// What is stored.
const occ = (more = {}) => ({ t: '2026-12-01T10:00:00.000Z', vid: 'v1', content_id: 'youtube:v1', title: 'T', exp_id: 'e1', vt: 1, cue_idx: 0, cue_text: 'Meine Tante ruft ihre alte Freundin,', source: 'overlay', ...more });
const item = { text: 'ruft an', words: ['ruft', 'an'], lang: 'de', verb: 'anrufen', base: 'anrufen', short_gloss: 'call' }, sentence = { text: LONG, from: 0, at: [2, 20] };
const row = S.upsertSaved(null, item, occ({ at: [2], sentence }));
check('the line stays as it was on screen', row.cue_text, 'Meine Tante ruft ihre alte Freundin,');
check('the sentence is kept with its sighting', [row.occurrences[0].sentence, row.occurrences[0].at, 'sentence' in row, 'at' in row], [sentence, [2], false, false]);
check('the same line again: one sighting', S.upsertSaved(row, item, occ({ at: [2], sentence, t: '2026-12-01T10:05:00.000Z' })).save_count, 1);
const old = S.upsertSaved(null, { text: 'Koffer', words: ['Koffer'], lang: 'de' }, occ({ cue_text: 'Der Koffer ist schwer.' }));
check('nothing new without one', 'sentence' in old.occurrences[0], false);
const both = S.upsertSaved(old, { text: 'Koffer', words: ['Koffer'], lang: 'de' }, occ({ exp_id: 'e2', t: '2026-12-02T10:00:00.000Z', sentence: { text: 'Lang.', from: 0 } }));
check('an old sighting next to a new one', both.occurrences.map(o => !!o.sentence), [false, true]);
check('taken apart and put together for the sync', S.rowOf(S.infoOf(both), both.occurrences), both);

const file = JSON.parse(JSON.stringify(both)), merged = [...S.mergeSaved([file]).values()][0];
check('out to the export file and back', merged.occurrences.map(o => o.sentence || null), [null, { text: 'Lang.', from: 0 }]);

// What is looked up and shown.
check('the whole sentence', S.wholeOf(row.occurrences[0]), { text: LONG, at: [2, 20] });
check('places counted from the line', S.wholeOf(occ({ at: [0, 1], sentence: { text: 'Heute ruft er an.', from: 1 } })).at, [1, 2]);
check('a sure sentence picks the meaning', S.lookupOf(row.occurrences[0]).text, LONG);
check('a guessed one does not', S.lookupOf(occ({ sentence: { text: 'ohne punkt und komma und so weiter', from: 0 } })).text, 'Meine Tante ruft ihre alte Freundin,');
check('an old sighting: its line', S.wholeOf(occ()), { text: 'Meine Tante ruft ihre alte Freundin,', at: null });
const shown = globalThis.LombLines.find([], { text: row.cue_text, hits: [2], sentence: { text: 'Ähm, meine Tante ruft [Musik] sie an.', from: 0, at: [3, 6] } }, 'de');
check('My Words leaves "ähm" and "[Musik]" out, the verb stays marked', [shown.text, shown.hits.map(i => W(shown.text)[i])], ['meine Tante ruft sie an.', ['ruft', 'an']]);

// The same word twice in a sentence: the one that was clicked.
const before = globalThis.LombLemmaEs.wordBefore;
check('the word before it', [before('Yo acuerdo y me acuerdo', 'acuerdo', 1), before('Yo acuerdo y me acuerdo', 'acuerdo', 4), before('Yo acuerdo y me acuerdo', 'acuerdo'), before('Acuerdo', 'acuerdo', 0)], ['yo', 'me', 'yo', '']);
console.log(`${n} ok, 0 failed`);
