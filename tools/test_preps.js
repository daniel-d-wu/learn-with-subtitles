// Verbs with their preposition (core/preps.js, extension/dict/preps_*.json, since v0.50.0), with the real dictionary. Made-up sentences.
// deno run --allow-read tools/test_preps.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'preps', 'dict', 'levels', 'gloss', 'saved', 'reading', 'marks']) await import(`../extension/core/${f}.js`);
const files = {}, lists = {}, load = p => files[p] ??= Deno.readTextFile('extension/dict/' + p).then(JSON.parse), levels = async l => lists[l] ??= LombLevels.create(await load(`levels_${l}.json`), l);
const dict = LombDict.create(load, levels), marks = LombMarks.create(dict, levels);
let ok = 0, bad = 0;
const check = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('FAIL', name, '\n  got   ', got, '\n  wanted', want); } };
const see = async (lang, line, continues = false) => {
  const w = LombHeard.words(line);
  return (await marks.preps(lang, line, continues)).map(p => `${p.base} ${p.prep}${p.kase ? '+' + p.kase : ''} [${p.at.map(i => w[i]).join(' ')}]`).join('; ');
};
for (const [line, want, continues] of [
  ['Ich warte auf den Bus.', 'warten auf+a [warte auf]'],
  ['Ich warte auf dem Bahnhof.', ''],                                        // where, not what for
  ['Er wartet auf den Straßen.', ''],
  ['Ich habe lange auf dich gewartet.', 'warten auf+a [auf gewartet]'],
  ['Ich weiß, dass du auf mich wartest.', 'warten auf+a [auf wartest]'],
  ['Er wartet auf Hilfe.', 'warten auf+a [wartet auf]'],
  ['Worauf wartest du?', 'warten auf+a [Worauf wartest]'],
  ['Ich warte darauf, dass er kommt.', 'warten auf+a [warte darauf]'],
  ['Ich freue mich auf den Sommer.', 'sich freuen auf+a [freue mich auf]'],
  ['Sie freut sich über das Geschenk.', 'sich freuen über+a [freut sich über]'],
  ['Du kannst dich auf mich verlassen.', 'sich verlassen auf+a [dich auf verlassen]'],
  ['Ich denke an sie.', 'denken an+a [denke an]'],
  ['Er spricht mit ihr über das Buch.', 'sprechen mit+d [spricht mit]; sprechen über+a [spricht über]'],
  ['Wir nehmen am Kurs teil.', 'teilnehmen an+d [nehmen am teil]'],
  ['Wir nehmen am Montag teil.', ''],                                        // when
  ['Das hängt vom Wetter ab.', 'abhängen von+d [hängt vom ab]'],
  ['Er hört mit dem Rauchen auf.', 'aufhören mit+d [hört mit auf]'],
  ['Es geht um die Zukunft.', 'gehen um+a [geht um]'],
  ['Er geht um die Ecke.', ''],
  ['Er besteht auf seinem Recht.', 'bestehen auf+d [besteht auf]'],
  ['Ich danke dir für die Hilfe.', 'danken für+a [danke für]'],
  ['Ich halte ihn für klug.', 'halten für+a [halte für]'],
  ['Er arbeitet an einem Buch.', 'arbeiten an+d [arbeitet an]'],
  ['Er arbeitet an der Uni.', ''],
  ['Nachts arbeitet sie am schnellsten.', ''],
  ['Er antwortet auf Deutsch.', ''],
  ['Ich fahre mit dem Bus.', ''],
  ['Sie kocht in der Küche.', ''],
  ['Ich ziehe mich in der Küche um.', ''],
  ['Dafür stehen hier große Kisten.', ''],
  ['Und du kommst aus', 'kommen aus+d [kommst aus]', true],
  ['Ich warte auf', '', true],                                               // two cases: not clear yet
  // The subtitle breaks off after the preposition: clear with the verb's own pronoun (since v0.52.2)
  ['Morgens freue ich mich auf', 'sich freuen auf+a [freue mich auf]'],
  ['Und ich freue mich schon sehr auf', 'sich freuen auf+a [freue mich auf]'],
  ['Dann freue ich mich auf', 'sich freuen auf+a [freue mich auf]'],
  ['Abends freuen wir uns auf', 'sich freuen auf+a [freuen uns auf]'],
  ['Ich konzentriere mich auf', 'sich konzentrieren auf+a [konzentriere mich auf]'],
  ['Er kümmert sich um', 'sich kümmern um+a [kümmert sich um]'],
  ['Morgens freue ich mich auf.', ''],
  ['Ich rege mich auf', ''],
  ['Ich halte mich an', ''],
  ['Ich setze mich auf', ''],
  ['Ich verlasse dich auf', ''],
  ['Ich erinnere mich an den Tag im', 'sich erinnern an+a [erinnere mich an]', true],
  ['ICH WARTE AUF DEN BUS', ''],
]) check('de: ' + line, await see('de', line, continues), want);
for (const [line, want, continues] of [
  ['Me acuerdo de ti.', 'acordarse de [Me acuerdo de]'],
  ['Quiero acordarme de todo.', 'acordarse de [acordarme de]'],
  ['Soñé contigo.', 'soñar con [Soñé contigo]'],
  ['He soñado con el mar.', 'soñar con [soñado con]'],
  ['Depende de ti.', 'depender de [Depende de]'],
  ['Ella depende mucho de su madre.', 'depender de [depende de]'],
  ['Estoy pensando en ti.', 'pensar en [pensando en]'],
  ['Se enamoró de ella.', 'enamorarse de [Se enamoró de]'],
  ['No confío en él.', 'confiar en [confío en]'],
  ['Me gusta jugar al fútbol.', 'jugar a [jugar al]'],
  ['La película trata de un robo.', 'tratar de [trata de]'],
  ['Te voy a ayudar a', 'ayudar a [ayudar a]', true],
  ['Hablamos de noche.', ''],
  ['Voy a casa.', ''],
  ['La casa de Juan.', ''],
  ['El sueño de Juan.', ''],
  ['El trabajo en casa.', ''],
  ['Trabajo por la mañana.', ''],
]) check('es: ' + line, await see('es', line, continues), want);

// Hunt mode's underline: a list inside a longer one goes, "in der Küche" stays plain. The filter Pattern: the verb and its preposition.
const pieces = async line => { const w = LombHeard.words(line); return (await marks.line('de', line, false)).v.map(at => at.map(i => w[i]).join(' ')); };
check('one underline for sich freuen auf', await pieces('Ich freue mich auf den Sommer.'), ['freue mich auf']);
check('the kitchen stays plain', await pieces('Ich ziehe mich in der Küche um.'), ['ziehe mich um']);
check('the filter', (await marks.patterns('de', 'Ich warte auf den Bus.', false)).map(x => x[0] + ' ' + x[1]), ['p warten auf', 'a bus']);

// "Needs: …" in three languages; only what a verb always needs; a correction by hand wins.
const needs = async (lang, verb) => { const l = LombPreps.needs(await dict.prepsOf(lang, verb)); return l.length ? LombPreps.text(l) : ''; };
LombI18n.setLang?.('en');
check('warten', await needs('de', 'warten'), 'Needs: auf + accusative');
check('sich freuen: both', await needs('de', 'sich freuen'), 'Needs: auf + accusative · über + accusative');
check('kommen needs none', await needs('de', 'kommen'), '');
check('no verb', await needs('de', 'constructor'), '');
check('soñar', await needs('es', 'soñar'), 'Needs: con');
check('no other languages', await dict.prepsOf('en', 'wait'), []);

// The files: every preposition and case is a real one, and My Words has the same as the extension.
for (const lang of ['de', 'es']) {
  const all = (await load(`preps_${lang}.json`)).verbs, mine = (await load(`fixes_${lang}.json`)).preps, page = JSON.parse(await Deno.readTextFile(`dashboard/data/preps_${lang}.json`)).words;
  const good = lang === 'de' ? /^((für|durch|gegen|ohne|um) a|(aus|bei|mit|nach|von|zu) d|(an|auf|hinter|in|neben|über|unter|vor|zwischen) [ad])$/ : /^(a|con|contra|de|en|por|sobre) 0$/;
  check(lang + ': real prepositions', [all, mine].flatMap(x => Object.values(x).flat()).filter(x => !good.test(x[0] + ' ' + x[1])), []);
  const wrong = [];
  for (const v of new Set([...Object.keys(all), ...Object.keys(mine)])) if (JSON.stringify(LombPreps.needs(await dict.prepsOf(lang, v))) !== JSON.stringify(page[v] || [])) wrong.push(v);
  check(lang + ': My Words has the same', wrong, []);
}
console.log(ok + ' ok, ' + bad + ' failed');
if (bad) Deno.exit(1);
