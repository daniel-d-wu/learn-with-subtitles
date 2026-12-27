// Nouns that share their spelling with another word (die Tat / er tat), and short forms (km, Lkw): the base word and its rank.
//   deno run --allow-read tools/test_nouns.js
import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/levels.js';
import '../extension/core/suggest.js';
const L = globalThis.LombLevels.create(JSON.parse(Deno.readTextFileSync(new URL('../extension/dict/levels_de.json', import.meta.url))), 'de');
let ok = 0, bad = 0;
const check = (name, pass, got) => { pass ? ok++ : bad++; if (!pass) console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); };
// the base word of each word of a line, as Hunt and Suggested words find it
const bases = line => Object.fromEntries(globalThis.LombHeard.tokens(line).map(({ word, noun }) => [word, (L.find(word, { noun }) || {}).base]));
for (const [line, word, base] of [
  ['Er muss dem Auto Vorfahrt gewähren.', 'Vorfahrt', 'Vorfahrt'], ['Vorfahrt gewähren', 'Vorfahrt', 'Vorfahrt'], ['Ein Pullover aus Wolle', 'Wolle', 'Wolle'], ['Er sagt, er wolle gehen.', 'wolle', 'wollen'],
  ['Es sind zehn Grad.', 'Grad', 'Grad'], ['Ich bin grad da.', 'grad', 'gerade'], ['Er hat die Tat begangen.', 'Tat', 'Tat'], ['Es tat weh.', 'tat', 'tun'], ['Tat das weh?', 'Tat', 'tun'],
  ['Er kämpft gegen die Sucht.', 'Sucht', 'Sucht'], ['Er sucht den Hund.', 'sucht', 'suchen'], ['Wir kaufen die Zutaten.', 'Zutaten', 'Zutat'], ['Zutaten: Mehl', 'Zutaten', 'Zutat'], ['Hier sind die Unterlagen.', 'Unterlagen', 'Unterlage'],
  ['Die Macht der Liebe', 'Macht', 'Macht'], ['Das macht nichts.', 'macht', 'machen'], ['Macht nichts.', 'Macht', 'machen'], ['Er ging seine Wege.', 'Wege', 'Weg'], ['Das neue Leben', 'Leben', 'Leben'], ['Wir leben hier.', 'leben', 'leben'],
  ['Das ist für die Kleinen.', 'Kleinen', 'klein'], ['Er fährt nach Haus.', 'Haus', 'Haus'], ['Ich habe Hunger', 'habe', 'haben'], ['WAS MACHT ER?', 'MACHT', 'machen'],
  ['Der LKW steht hier.', 'LKW', 'Lkw'], ['Zwei Lkws stehen hier.', 'Lkws', 'Lkw'], ['Es sind fünf km.', 'km', 'Kilometer'], ['Es wiegt fünf kg.', 'kg', 'Kilogramm'],
]) check(`${word} in "${line}" -> ${base}`, bases(line)[word] === base, bases(line)[word]);
const rank = (w, noun) => (L.find(w, { noun }) || {}).rank;
check('the noun has a rank of its own', rank('Sucht', true) > 5 * rank('sucht', false) && rank('Wolle', true) > 50 * rank('wolle', false), [rank('Sucht', true), rank('sucht', false)]);
check('short forms that mean something else in subtitles have no level', ['DT', 'mg', 'el', 'SS'].every(w => !L.find(w)), ['DT', 'mg', 'el', 'SS'].map(w => L.find(w)));
const t = line => globalThis.LombHeard.tokens(line).map(x => x.noun);
check('tokens: a sentence start says nothing', JSON.stringify(t('Grad war es kalt. Grad jetzt, Grad.')) === JSON.stringify([null, false, false, false, null, false, true]), t('Grad war es kalt. Grad jetzt, Grad.'));
check('tokens: after opening quotes inside a sentence', t('Er sagt „Tat“ laut')[2] === true, t('Er sagt „Tat“ laut'));
check('tokens: a line in capitals says nothing', t('ER HAT DIE TAT').every(x => x === null), t('ER HAT DIE TAT'));
// Suggested words: the noun and the verb are two words
const line = 'Er hat die Sucht und sucht Hilfe', sug = level => globalThis.LombSuggest.forVideos({ exps: [{ rec: 'exposure', exp_id: 'x', content_id: 'youtube:v', vid: 'v', lang: 'de', audio_lang: 'de', t_start: '2026-12-22T10:00:00Z', t_end: '2026-12-22T10:01:00Z', track_kind: 'asr', heard_rule: 2, plays: [[0, 9, 1]], ranges: [[0, 9]], mode: 'chill' }],
  tracks: { 'youtube:v': [{ rec: 'track', content_id: 'youtube:v', lang: 'de', kind: 'asr', cues: [[1, 5, line]] }] }, listFor: () => L, levelFor: () => level, saved: [], known: {}, later: {}, now: Date.parse('2026-12-22T12:00:00Z') });
const words = sug('5.1').flatMap(v => v.words.map(w => w.word));
check('Suggested words: die Sucht, not suchen', words.includes('Sucht') && !words.includes('suchen'), words);
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
