// Reflexive verbs: which words light up together, what the box says, and what is saved (core/reflexive.js, dict.js, saved.js).
// deno run --allow-read tools/test_reflexive.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'dict', 'levels', 'gloss', 'saved', 'reading', 'meanings', 'suggest']) await import(`../extension/core/${f}.js`);
const load = async p => JSON.parse(await Deno.readTextFile('extension/dict/' + p)), lists = {};
const dict = LombDict.create(load, async l => lists[l] ??= LombLevels.create(await load(`levels_${l}.json`), l));
let ok = 0, bad = 0;
const check = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('FAIL', name, '\n  got   ', JSON.stringify(got), '\n  wanted', JSON.stringify(want)); } };
const box = async (lang, line, i) => {
  const words = LombHeard.words(line), r = await dict.lookup(lang, words[i], line, false, 5, i);
  if (!r.found) return { words };
  return { words, res: LombSaved.fromOffline(Object.assign({}, r, { uses: LombReading.choose(r.uses, { lang, line, word: words[i], at: i, keep: 3 }).uses })) };
};
const noteOf = f => LombSaved.formNote(f);

// The line, the pieces (from each of them the same answer), the verb in the box, the second line of the saved row, a word of the meaning.
const TABLE = [
  ['de', 'Ich ziehe mich schnell um.', 'ziehe mich um', 'sich umziehen', 'form of sich umziehen', 'change clothes'],
  ['de', 'Ich ziehe nächste Woche um.', 'ziehe um', 'umziehen', 'form of umziehen', 'move'],
  ['de', 'Ich ziehe dich um.', 'ziehe um', 'umziehen', 'form of umziehen', ''],
  ['de', 'Ich ziehe die Jacke an.', 'ziehe an', 'anziehen', 'form of anziehen', ''],
  ['de', 'Er hat sich umgezogen.', 'sich umgezogen', 'sich umziehen', 'past participle of sich umziehen', 'change clothes'],
  ['de', 'Beeil dich!', 'Beeil dich', 'sich beeilen', 'form of sich beeilen', 'hurry'],
  ['de', 'Setzen Sie sich!', 'Setzen sich', 'sich setzen', 'form of sich setzen', 'sit down'],
  ['de', 'Ich weiß nicht, ob er sich daran erinnert.', 'sich erinnert', 'sich erinnern', 'form of sich erinnern', 'remember'],
  ['de', 'Ich stelle mir das vor.', 'stelle mir vor', 'sich vorstellen', 'form of sich vorstellen', 'imagine'],
  ['de', 'Ich stelle mich vor.', 'stelle mich vor', 'sich vorstellen', 'form of sich vorstellen', 'introduce'],
  ['de', 'Ich will mich wehren.', 'mich wehren', 'sich wehren', 'sich wehren', 'defend'],
  ['de', 'Wir wehren uns.', 'wehren uns', 'sich wehren', 'form of sich wehren', 'defend'],
  ['de', 'Er hat sich gewehrt.', 'sich gewehrt', 'sich wehren', 'past participle of sich wehren', 'defend'],
  ['es', 'Me acuerdo de ti.', 'Me acuerdo', 'acordarse', 'present of acordarse', 'remember'],
  ['es', 'Me quiero duchar.', 'Me duchar', 'ducharse', 'ducharse', 'shower'],
  ['es', 'Se va a enfadar.', 'Se enfadar', 'enfadarse', 'enfadarse', 'angry'],
  ['es', 'Se lo comió.', 'Se comió', 'comerse', 'preterite of comerse', 'eat'],
];
LombI18n.setLang('en');
for (const [lang, line, pieces, verb, note, meaning] of TABLE) {
  const words = LombHeard.words(line), at = pieces.split(' ').reduce((l, w) => [...l, words.indexOf(w, l.length ? l[l.length - 1] + 1 : 0)], []);
  for (const i of at) {
    const { res } = await box(lang, line, i), u = res && res.uses[0], got = LombSaved.piecesOf(res, words);
    check(`${line} (${words[i]}): pieces`, [got && got.text, got && got.at], [pieces, at]);
    if (!got) continue;
    check(`${line} (${words[i]}): verb`, LombSaved.pairName(u), verb);
    const f = LombSaved.fieldsOf(res, 'en');
    check(`${line} (${words[i]}): saved`, [f.base, noteOf(Object.assign({ text: got.text, lang }, f)), f.short_gloss.includes(meaning)], [verb, note, true]);
  }
}
// The other meanings stay below: umziehen = move, and the pronoun's own.
for (const [i, want] of [[1, 'move'], [2, 'me']]) {
  const { res } = await box('de', 'Ich ziehe mich schnell um.', i);
  check('other meanings below: ' + want, res.uses.slice(1).some(u => u.gloss.includes(want)), true);
}
{ const { res } = await box('de', 'Ich will mich wehren.', 3); check('the same meaning is not said twice', res.uses.filter(u => u.gloss === res.uses[0].gloss).length, 1); }
// Nothing new lights up, whatever word is pointed at (split verbs: only their two halves).
for (const [lang, line, may = ''] of [['de', 'Er ruft mich an.', 'ruft an'], ['de', 'Man darf sich nicht erwischen lassen.'], ['de', 'Der Kuchen ist für mich.'], ['de', 'Ich sehe dich.'],
  ['de', 'Ich ziehe dich um.', 'ziehe um'], ['es', 'Se lo dije ayer.'], ['es', 'Aquí se habla español.'], ['es', 'Te quiero mucho.'], ['es', 'Me gusta el pan.'], ['es', 'Se puede ver el mar.']]) {
  const words = LombHeard.words(line);
  for (let i = 0; i < words.length; i++) {
    const { res } = await box(lang, line, i), got = res && LombSaved.piecesOf(res, words);
    check(`${line} (${words[i]}): nothing new`, got && got.text !== may ? got.text : null, null);
  }
}

// Saving: a word, not a phrase; its own row; the meaning with each line.
const at = '2026-01-02T10:00:00.000Z', occ = (line, more) => Object.assign({ t: at, vid: 'v1', cue_text: line, source: 'overlay' }, more);
const saved = async (lang, line, i) => {
  const { words, res } = await box(lang, line, i), p = LombSaved.piecesOf(res, words) || { text: words[i], words: [words[i]] };
  return LombSaved.upsertSaved(null, Object.assign({ text: p.text, words: p.words, lang, phrase: false }, LombSaved.fieldsOf(res, 'en')), occ(line, { at: p.at }));
};
const um = await saved('de', 'Ich ziehe mich schnell um.', 2);
check('the row', [um.text, um.key, um.phrase, um.base, um.verb, um.words], ['ziehe mich um', 'ziehe mich um', false, 'sich umziehen', 'umziehen', ['ziehe', 'mich', 'um']]);
check('its line', [um.occurrences[0].at, um.occurrences[0].meant.base, um.occurrences[0].meant.short_gloss, 'at' in um], [[1, 2, 4], 'sich umziehen', um.short_gloss, false]);
check('no gender or parts to look for', LombSaved.needsFill(um), false);
check('Spanish: the plain verb', (await saved('es', 'Me acuerdo de ti.', 0)).verb, 'acordar');
check('not mixed with an older "ziehe"', LombSaved.savedKey('de', 'ziehe') === LombSaved.savedKey('de', um.text), false);
check('level through the verb', lists.de.find(um.verb, { noun: false }).base, 'umziehen');
// One row, two meanings (die Bank).
const bank = g => ({ text: 'Bank', words: ['Bank'], lang: 'de', phrase: false, short_gloss: g, gloss: g, gender: 'f' });
const two = LombSaved.upsertSaved(LombSaved.upsertSaved(null, bank('bench'), occ('Wir sitzen auf der Bank.')), bank('bank'), occ('Das Geld ist auf der Bank.', { t: '2026-01-03T10:00:00.000Z' }));
check('Bank: one row, both meanings', [two.short_gloss, two.save_count, two.occurrences.map(o => o.meant.short_gloss)], ['bench', 2, ['bench', 'bank']]);
// An older split-verb row reads as before.
check('older row', noteOf({ text: 'ziehe', base: 'anziehen', form_tag: 'with “an”', lang: 'de' }), 'form of anziehen (with “an”)');
// The second line in German and Spanish.
for (const [l, want] of [['de', 'Form von sich umziehen'], ['es', 'forma de sich umziehen']]) { LombI18n.setLang(l); check('second line, ' + l, noteOf(um), want); }
LombI18n.setLang('en');
// The meaning in the user's language is the reflexive one: not mudarse.
const M = LombMeanings.create({ dict, translate: async () => null });
for (const [to, want] of [['es', 'cambiarse de ropa'], ['de', 'andere Kleidung anziehen']]) {
  const store = { all: { 's:de:ziehe mich um': structuredClone(um) }, async get(k) { return k == null ? this.all : { [k]: this.all[k] }; }, async set(x) { Object.assign(this.all, x); } };
  await M.fillSaved(store, to);
  check('meaning in ' + to, ((store.all['s:de:ziehe mich um'].meanings || {})[to] || {}).short, want);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
