// What werden, würde, hätte, wäre, könnte and haría do in a line: the first line of the hover box (core/helpers.js, since v0.49.0).
// deno run --allow-read tools/test_helpers.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'dict', 'levels', 'gloss', 'saved', 'reading', 'meanings', 'helpers']) await import(`../extension/core/${f}.js`);
const files = {}, lists = {}, load = p => files[p] ??= Deno.readTextFile('extension/dict/' + p).then(JSON.parse);
const dict = LombDict.create(load, async l => lists[l] ??= LombLevels.create(await load(`levels_${l}.json`), l));
const helpers = LombHelpers.create(dict), meanings = LombMeanings.create({ dict, translate: async () => null });
let ok = 0, bad = 0;
const check = (name, got, want) => { if (got === want) ok++; else { bad++; console.log('FAIL', name, '\n  got   ', got, '\n  wanted', want); } };
// "will do [wird machen]"; "*": (not real); "" = nothing, the box stays as it was.
async function see(lang, line, word, to = 'en', continues = false) {
  const words = LombHeard.words(line), at = words.findIndex(w => w.toLowerCase() === word);
  if (at < 0) throw new Error(word + ' is not in ' + line);
  const r = await helpers.here(lang, words[at], line, at, continues, to, u => meanings.ofUse(lang, to, u));
  return r ? r.text + (r.unreal ? '*' : '') + ' [' + r.pair.map(i => words[i]).join(' ') + ']' : '';
}
for (const [line, word, want] of [
  // The spec's table.
  ['Er wird müde.', 'wird', 'becomes [wird]'], ['Das wird gerade gemacht.', 'wird', 'is being done [wird gemacht]'], ['Sie wird es machen.', 'wird', 'will do [wird machen]'],
  ['Ich würde es kaufen.', 'würde', 'would buy* [würde kaufen]'], ['Er hätte Zeit.', 'hätte', 'would have* [hätte]'],
  // Passive: now, before, with a second helper.
  ['Die Häuser werden gebaut.', 'werden', 'are being built [werden gebaut]'], ['Das Haus wurde 1990 verkauft.', 'wurde', 'was sold [wurde verkauft]'], ['Es ist gemacht worden.', 'worden', 'was done [gemacht worden]'],
  ['Das muss gemacht werden.', 'werden', 'be done [muss gemacht werden]'], ['Das wird morgen gemacht werden.', 'wird', 'will be done [wird gemacht werden]'], ['Er weiß, dass es gemacht wird.', 'wird', 'is being done [gemacht wird]'],
  ['Die Lampen, die produziert wurden.', 'wurden', 'were produced [produziert wurden]'], ['Heute wird entschieden.', 'wird', 'is being decided [wird entschieden]'], ['Die Kerze wird angezündet.', 'wird', 'is being lit [wird angezündet]'],
  // Will, with sich and a verb in two pieces.
  ['Er wird sich umziehen.', 'wird', 'will change clothes [wird sich umziehen]'], ['Ich werde dich anrufen.', 'werde', 'will call [werde anrufen]'], ['Wird er kommen?', 'wird', 'will come [Wird kommen]'],
  // Becomes, became.
  ['Wenn er müde wird, geht er.', 'wird', 'becomes [wird]'], ['Er wird Lehrer.', 'wird', 'becomes [wird]'], ['Es wird kälter.', 'wird', 'becomes [wird]'], ['Er ist krank geworden.', 'geworden', 'became [geworden]'], ['Um Arzt zu werden, lernt er.', 'werden', 'to become [werden]'],
  // Would, could.
  ['Ich hätte es gekauft.', 'hätte', 'would have bought* [hätte gekauft]'], ['Ich wäre gekommen.', 'wäre', 'would have come* [wäre gekommen]'], ['Das wäre schön.', 'wäre', 'would be* [wäre]'], ['Das könnte stimmen.', 'könnte', 'could be right [könnte stimmen]'],
  // A wish, a polite question and what somebody said are not "not real".
  ['Ich hätte gern einen Kaffee.', 'hätte', 'would like [hätte]'], ['Ich würde gerne kommen.', 'würde', 'would like to come [würde kommen]'], ['Würdest du mir helfen?', 'würdest', 'would help [Würdest helfen]'], ['Er sagte, er würde kommen.', 'würde', 'would come [würde kommen]'],
  // Not clear: nothing.
  ['Er wird es vergessen.', 'wird', ''], ['Das wird super.', 'wird', ''], ['Die Würde des Menschen', 'würde', ''], ['Das hätte ich machen können.', 'hätte', ''], ['Er wird in Berlin', 'wird', ''], ['Wir würden den jungen', 'würden', ''], ['Dann wird unsere Stadt, den', 'wird', '']]) check(line, await see('de', line, word), want);
check('the verb may come in the next line', await see('de', 'Er wird heute müde', 'wird', 'en', true), '');
for (const [line, word, en, de] of [
  ['Yo lo haría.', 'haría', 'would do* [haría]', 'würde machen* [haría]'], ['Sería mejor.', 'sería', 'would be* [Sería]', 'wäre* [Sería]'], ['Tendría más tiempo.', 'tendría', 'would have* [Tendría]', 'hätte* [Tendría]'],
  ['Me gustaría ir.', 'gustaría', 'would like [gustaría]', 'würde gern [gustaría]'], ['Podría llover.', 'podría', 'could rain [Podría llover]', 'könnte regnen [Podría llover]'], ['Lo habría hecho.', 'habría', 'would have done* [habría hecho]', ''],
  ['Dijo que vendría.', 'vendría', 'would come [vendría]', 'würde kommen [vendría]'], ['¿Me ayudarías?', 'ayudarías', 'would help [ayudarías]', 'würde helfen [ayudarías]'], ['Tenía una compañía.', 'tenía', '', '']]) {
  check(line, await see('es', line, word), en);
  check(line + ' (de)', await see('es', line, word, 'de'), de);
}
for (const [line, word, want] of [['Sie wird es machen.', 'wird', 'va a hacer [wird machen]'], ['Ich würde es kaufen.', 'würde', 'compraría* [würde kaufen]'], ['Das wird gerade gemacht.', 'wird', 'es hecho [wird gemacht]'], ['Er hätte Zeit.', 'hätte', 'tendría* [hätte]']]) check(line + ' (es)', await see('de', line, word, 'es'), want);
check('German videos with meanings in German: as before', await see('de', 'Sie wird es machen.', 'wird', 'de'), '');
check('other words: nothing', await see('de', 'Sie wird es machen.', 'machen'), '');
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
