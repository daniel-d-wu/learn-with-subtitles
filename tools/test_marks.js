// Hunt mode's marks (extension/core/marks.js) and its switches (core/suggest.js), with the real dictionary.
// Run: deno run --allow-read tools/test_marks.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'dict', 'levels', 'reading', 'marks', 'saved', 'helpers', 'chains', 'suggest']) await import(new URL(`../extension/core/${f}.js`, import.meta.url).href);
const load = async p => JSON.parse(await Deno.readTextFile(new URL('../extension/dict/' + p, import.meta.url)));
const lists = {}, levels = async l => lists[l] ??= LombLevels.create(await load(`levels_${l}.json`), l);
const marks = LombMarks.create(LombDict.create(load, levels), levels);
let ok = 0, bad = 0;
const is = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log(`WRONG ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); } };
const named = async (lang, line, continues = false) => {
  const m = await marks.line(lang, line, continues), w = [...line.matchAll(LombHeard.WORD_RE)].map(x => x[0]);
  return [m.g.slice().sort((a, b) => a[0] - b[0]).map(([i, x]) => w[i] + ':' + x).join(' '), m.v.map(v => v.map(i => w[i]).join(' ')).join(', ')];
};
// [language, line, genders, underlined verbs]
const LINES = [
  ['de', 'Ich ziehe mich in der Küche um.', 'der:f Küche:f', 'ziehe mich um'],
  ['de', 'Sie ruft ihre Mutter an.', 'Mutter:f', 'ruft an'],
  // A compound whose last word is two words (die Leiter, der Leiter; since v0.63.2): a clear article decides, else nothing.
  ['de', 'Ich sehe den Fachbereichsleiter.', 'den:m Fachbereichsleiter:m', ''], ['de', 'Ein Fachbereichsleiter kommt.', 'Ein:m Fachbereichsleiter:m', ''], ['de', 'Der Fachbereichsleiter kommt.', '', ''],
  ['de', 'Er steht auf der Klappleiter.', '', ''], ['de', 'Die Fachbereichsleiter kommen.', '', ''], ['de', 'Er isst einen Grießknödel.', 'einen:m Grießknödel:m', ''], ['de', 'Ich frage den Social-Media-Leiter.', 'den:m Social-Media-Leiter:m', ''],
  // "-steuer" is die in 95 % of the known compounds, so also without an article; "das" says it is the other word.
  ['de', 'Die Vergnügungssteuer steigt.', 'Die:f Vergnügungssteuer:f', ''], ['de', 'Das Schiffssteuer klemmt.', 'Das:n Schiffssteuer:n', ''],
  ['de', 'Ich beeile mich.', '', 'beeile mich'], ['de', 'Dann rege ich mich auf.', '', 'rege mich auf'],
  ['de', 'Du kannst dich auf mich verlassen.', '', 'dich verlassen'],
  ['de', 'Ich stelle mir das vor.', '', 'stelle mir vor'],
  // The noun Weg is no piece of a verb.
  ['de', 'Wir machen uns auf den Weg.', 'den:m Weg:m', ''], ['de', 'Er macht den Fleck weg.', 'den:m Fleck:m', 'macht weg'],
  // The subject is on the line before: the form says who it is. Not with an order about someone else, or when the subject is another.
  ['de', 'und wundere mich', '', 'wundere mich'], ['de', 'freue mich da sehr', '', 'freue mich'], ['de', 'freust dich schon', '', 'freust dich'], ['de', 'und freuen uns', '', 'freuen uns'],
  ['de', 'und stelle mir vor, wie es wird', '', 'stelle mir vor'], ['de', 'Verlasse mich nicht!', '', ''], ['de', 'Entschuldige mich!', '', ''], ['de', 'Stelle mich vor!', '', 'Stelle vor'],
  ['de', 'Bitte melde mich krank!', '', ''], ['de', 'Stelle mir den neuen Kollegen vor!', 'den:m Kollegen:m', 'Stelle vor'], ['de', 'Traue mir!', '', ''], ['de', 'Leiste mir Gesellschaft!', 'Gesellschaft:f', ''], ['de', 'Wünsche mir Glück!', 'Glück:n', ''],
  ['de', 'Der Kuchen freut mich.', 'Der:m Kuchen:m', ''], ['de', 'Er freue mich.', '', ''], ['de', 'ihre Briefe freuen uns sehr', 'Briefe:m', ''],
  // The verb means the same without its pronoun: only the split part.
  ['de', 'Ich wasche mich.', '', ''], ['de', 'Ich ziehe mir die Jacke an.', 'die:f Jacke:f', 'ziehe an'],
  // Helpers, chains, verbs in one piece, prepositions, places
  ['de', 'Ich habe das Auto gesehen.', 'das:n Auto:n', ''], ['de', 'Das muss repariert worden sein.', '', ''], ['de', 'Er hat angerufen.', '', ''],
  ['de', 'Ich fahre mit dem Bus.', 'dem:m Bus:m', ''], ['de', 'Das Meer sehe ich vom Balkon aus.', 'Das:n Meer:n Balkon:m', ''], ['de', 'Das geht hin und her.', '', ''], ['de', 'Ich will jetzt weg.', '', ''], ['de', 'Der Berg ist halt ziemlich hoch.', 'Der:m Berg:m', ''], ['de', 'Halt die Hand hoch.', 'die:f Hand:f', 'Halt hoch'], ['de', 'Es geht wohl um', '', ''],
  // "wieder" is again; adverbs in the clause are no second verb; the rest of a sentence from the line before
  ['de', 'Es gibt heute so ein Problem wieder.', 'ein:n Problem:n', ''], ['de', 'Morgen gibt es das wieder.', '', ''], ['de', 'Er gibt mir das Buch wieder.', 'das:n Buch:n', 'gibt wieder'],
  ['de', 'Ich gebe es wieder.', '', 'gebe wieder'], ['de', 'Er gibt es wieder.', '', 'gibt wieder'], ['de', 'Gibt sie es wieder?', '', 'Gibt wieder'], ['de', 'Der Rekorder gibt es wieder.', 'Der:m Rekorder:m', 'gibt wieder'], ['de', 'Die Software gibt das Video wieder.', 'Die:f Software:f das:n Video:n', 'gibt wieder'],
  ['de', 'Es gab sie wieder.', '', ''], ['de', 'Im Sommer gibt es sie wieder.', 'Sommer:m', ''], ['de', 'Die Schuhe gibt es wieder.', 'Die:m Schuhe:m', ''],
  ['de', 'Wir fangen jetzt gleich an und danach essen wir.', '', 'fangen an'], ['de', 'morgen gleich an und dann essen wir', '', ''], ['de', 'Probiert das neue Rezept mal aus.', 'das:n Rezept:n', 'Probiert aus'],
  ['de', 'Bitte aus?', '', ''], ['de', 'Suche aus?', '', ''], ['de', 'Wer sucht die Suche aus?', 'die:f Suche:f', 'sucht aus'], ['de', 'Pass auf!', '', 'Pass auf'], ['de', 'Ich reise morgen ab.', '', 'reise ab'],
  // Captions without capitals: "zwei unterschiede" is the noun, "das frage ich mich" the verb
  ['de', 'das sind drei unterschiede die sich gut zeigen', '', ''], ['de', 'das frage ich mich', '', 'frage mich'],
  // The common plural, not a rare word that looks the same: der Zweck, die Platte
  ['de', 'Das ist für private Zwecke.', 'Zwecke:m', ''], ['de', 'Die Platten sind schwer.', 'Die:f Platten:f', ''], ['de', 'Eine Zwecke fehlt.', 'Eine:f Zwecke:f', ''], ['de', 'An der einen Wand.', 'einen:f Wand:f', ''], ['de', 'Das Kegeln macht Spaß.', 'Das:n Kegeln:n Spaß:m', ''],
  // Genders: article and noun, not the adjective; plurals; the article decides; not sure: nothing
  ['de', 'Er kauft ein sehr kleines Haus.', 'ein:n Haus:n', ''], ['de', 'Die Leute mögen die Kinder.', 'Die:x Leute:x die:n Kinder:n', ''],
  ['de', 'Die Lehrer helfen den Schülern.', 'Die:m Lehrer:m den:m Schülern:m', ''], ['de', 'Die See ist rau.', 'Die:f See:f', ''], ['de', 'Der See ist kalt.', '', ''],
  ['de', 'Das ist ein Teil davon.', 'ein:m Teil:m', ''], ['de', 'Ich brauche das Teil.', 'das:n Teil:n', ''],
  ['de', 'Das Gute daran ist der Deutsche.', '', ''], ['de', 'Hier ist Frau Klein aus Berlin.', 'Frau:f', ''], ['de', 'Der Mann, der Kinder hat, lacht.', 'Der:m Mann:m Kinder:n', ''],
  ['de', 'Morgen essen wir.', '', ''], ['de', 'Ich esse gern Kuchen.', 'Kuchen:m', ''], ['de', 'DAS IST DAS HAUS', '', ''],
  ['es', 'Me acuerdo de ti.', '', 'Me acuerdo'], ['es', 'Se va a enojar con la gente.', 'la:f gente:f', 'Se enojar'], ['es', 'Me lavo las manos.', 'las:f manos:f', ''],
  ['es', 'Se lo dije ayer.', '', ''], ['es', 'Se te ve bien.', '', ''], ['es', 'Aquí se habla español.', '', ''],
  ['es', 'El agua está fría.', 'El:f agua:f', ''], ['es', 'El mejor amigo de la estudiante.', 'El:m amigo:m la:f estudiante:f', ''], ['es', 'El capital y la capital.', 'El:m capital:m la:f capital:f', ''],
  ['es', 'Los problemas son para ellos.', 'Los:m problemas:m', ''], ['es', 'La bebo.', '', ''],
];
for (const [lang, line, g, v] of LINES) is(`${lang}: ${line}`, await named(lang, line), [g, v]);
is('goes on in the next line: not sure', (await named('de', 'Er stellt sich im Kurs', true))[1], '');
const verbs = async (lang, line) => (await marks.line(lang, line, false)).p.map(p => p.base);
is('★: base of a reflexive verb', await verbs('de', 'Ich ziehe mich um.'), ['sich umziehen']);
is('★: also one that is not underlined', await verbs('de', 'Ich wasche mich.'), ['sich waschen']);
is('★: Spanish', await verbs('es', 'Me acuerdo de ti.'), ['acordarse']);
is('base words', await marks.bases('de', ['ging', 'häuser#n', 'haus#n']), { ging: 'gehen', 'häuser#n': 'haus' });
is('base words, Spanish', await marks.bases('es', ['tengo', 'casas']), { tengo: 'tener', casas: 'casa' });

// The filter Pattern on My Words (since v0.48.0): "a" accusative, "d" dative after a preposition, "s" split, "r" reflexive.
const patterns = async (lang, line) => { const w = LombHeard.words(line); return (await marks.patterns(lang, line, false)).map(([k, b, at]) => k + ' ' + b + ': ' + at.map(i => w[i]).join(' ')).join('; '); };
for (const [line, want] of [
  ['Er legt das Buch auf den Tisch.', 'a tisch: auf den Tisch'], ['Das Buch liegt auf dem Tisch.', 'd tisch: auf dem Tisch'],
  ['Wir gehen in den Garten.', 'a garten: in den Garten'], ['Wir wohnen in den Bergen.', 'd berg: in den Bergen'], ['Er sitzt in den neuen Autos.', 'd auto: in den Autos'],
  ['Sie fährt mit der kleinen Schwester.', 'd schwester: mit der Schwester'], ['Das ist für die Kinder.', 'a kind: für die Kinder'], ['Er wartet in einem Haus.', 'd haus: in einem Haus'],
  ['Er ist im Haus.', 'd haus: im Haus'], ['Wir gehen ins Kino.', 'a kino: ins Kino'], ['Ich komme mit Freunden.', 'd freund: mit Freunden'],
  ['Sie ruft in der Pause an.', 's anrufen: ruft an; d pause: in der Pause'], ['Er zieht sich schnell um.', 'rs sich umziehen: zieht sich um'], ['Sie hat sich umgezogen.', 'r sich umziehen: sich umgezogen'],
  // Not sure, or no preposition: nothing.
  ['Ich denke an den Studenten.', ''], ['Das Haus, in dem Kinder spielen.', ''], ['Er kommt, um den Koffer zu packen.', ''], ['Sie bleibt, um Freunde einzuladen.', ''],
  ['Was für ein Buch ist das?', ''], ['Was ist das für eine Frage?', ''], ['Er wartet, bis die Kinder schlafen.', ''], ['Er sieht aus wie Papier.', ''], ['Er hat den Wagen gesehen.', '']]) is('pattern: ' + line, await patterns('de', line), want);
is('pattern, Spanish', await patterns('es', 'Me acuerdo de ti.'), 'r acordarse: Me acuerdo');
// The same words by concept (core/hunters.js, since v0.58.0): s split, r reflexive, p with a preposition.
await import('../extension/core/preps.js');
const kinds = async (lang, line) => { const w = LombHeard.words(line), k = (await marks.line(lang, line, false)).k; return Object.keys(k).map(x => x + ':' + [...new Set(k[x])].sort((a, b) => a - b).map(i => w[i]).join(' ')).join(' | '); };
for (const [lang, line, want] of [
  ['de', 'Sie ruft ihre Mutter an.', 's:ruft an | r: | p:'], ['de', 'Er freut sich sehr.', 's: | r:freut sich | p:'],
  ['de', 'Ich ziehe mich in der Küche um.', 's:ziehe um | r:ziehe mich um | p:'], ['de', 'Wir warten auf den Bus.', 's: | r: | p:warten auf'],
  // One piece and its pronoun is not split (until v0.60.1 it counted as split: "Er will sich freuen").
  ['de', 'Er will sich freuen.', 's: | r:sich freuen | p:'], ['de', 'Ich muss mich beeilen.', 's: | r:mich beeilen | p:'], ['de', 'Es ist Zeit, sich umzuziehen.', 's: | r:sich umzuziehen | p:'],
  // wohlfühlen written apart, not "wohl" = probably
  ['de', 'Es ist schön, sich hier wohl zu fühlen.', 's:wohl fühlen | r:sich wohl fühlen | p:'], ['de', 'Ich fühle mich hier wohl.', 's:fühle wohl | r:fühle mich wohl | p:'],
  ['de', 'Hast du dich wohl gefühlt?', 's:wohl gefühlt | r:dich wohl gefühlt | p:'], ['de', 'Wir fühlen uns sehr wohl in Berlin.', 's:fühlen wohl | r:fühlen uns wohl | p:'],
  ['de', 'Er fühlt sich wohl in Gefahr.', 's: | r:fühlt sich | p:'], ['de', 'Sie fühlt sich wohl wie eine Fremde.', 's: | r:fühlt sich | p:'], ['de', 'Er fühlt sich wohl im Recht.', 's: | r:fühlt sich | p:'],
  ['de', 'Sie fühlt sich hier nicht wohl in ihrer Haut.', 's:fühlt wohl | r:fühlt sich wohl | p:'], ['de', 'Er fühlt sich wohl hier.', 's:fühlt wohl | r:fühlt sich wohl | p:'],
  ['de', 'Er fühlt sich wohl schlecht.', 's: | r:fühlt sich | p:'], ['de', 'Sie wird sich wohl schlecht fühlen.', 's: | r:sich fühlen | p:'], ['de', 'Er wird sich wohl freuen.', 's: | r:sich freuen | p:'], ['de', 'Das wird wohl stimmen.', 's: | r: | p:'],
  ['de', 'Ich freue mich auf den Sommer.', 's: | r:freue mich | p:freue mich auf'], ['de', 'Das Haus ist alt.', 's: | r: | p:'],
  ['es', 'Me acuerdo del agua.', 's: | r:Me acuerdo | p:Me acuerdo del'], ['es', 'Pienso en mi hermana.', 's: | r: | p:Pienso en'], ['es', 'La casa es vieja.', 's: | r: | p:'],
]) is(line, await kinds(lang, line), want);
// Nothing in a sound label is marked (since v0.60.3), and the words around it keep their numbers.
for (const [lang, line, want] of [['de', '[ruft laut an] Sie ruft ihre Mutter an.', [4, 7]], ['de', 'Sie ruft ihre Mutter [lacht laut] an.', [1, 6]], ['es', '[se acuerda] Me acuerdo del agua.', [2, 3]]]) {
  const m = await marks.line(lang, line, false), first = want[0];
  is('label: ' + line, [m.k[lang === 'de' ? 's' : 'r'], m.g.every(x => x[0] >= first), m.p.every(p => p.at[0] >= first), (await marks.patterns(lang, line, false)).every(x => x[2][0] >= first)], [want, true, true, true]);
}
// Konjunktiv II and the passive (since v0.76.0, core/chains.js; every form: tools/test_chains.js): c, w, or b for both at once, also behind a sound label.
for (const [lang, line, want] of [['de', '[klopft] Es muss heute repariert werden.', 's: | r: | p: | w:muss repariert werden'], ['de', 'Das könnte verkauft werden.', 's: | r: | p: | b:könnte verkauft werden'], ['de', 'Ich hätte dich angerufen.', 's: | r: | p: | c:hätte angerufen'],
  ['es', 'Tiene que ser reparado.', 's: | r: | p: | w:Tiene que ser reparado'], ['es', 'Podría ser vendido.', 's: | r: | p: | b:Podría ser vendido']]) is('chain: ' + line, await kinds(lang, line), want);
// A line that goes on in the next one, as in captions without punctuation: "schlecht" may follow after "fühlt sich wohl".
is('wohl at the end of an open line', [(await marks.line('de', 'ich fühle mich hier wohl', true)).v, (await marks.line('de', 'er fühlt sich wohl', true)).v], [[[1, 2, 4]], []]);
// The same for the filter Pattern on My Words.
for (const [line, want] of [['Er will sich freuen.', 'r'], ['Ich ziehe mich um.', 'rs'], ['Sie ruft ihre Mutter an.', 's'], ['Es ist schön, sich hier wohl zu fühlen.', 'rs']])
  is('pattern: ' + line, (await marks.patterns('de', line, false)).filter(x => /^[rs]+$/.test(x[0])).map(x => x[0]).join(), want);
// "What the marks mean" (core/hunters.js, about): Lomb marks every example just as the page shows it, and what it is like has the same color.
await import('../extension/core/hunters.js');
const onModes = lang => ({ c: { id: 'gender' }, lines: [...LombHunters.NOUNS[lang].boxes, [LombHunters.NOUNS[lang].note[1]]].map(x => ['', '', ...x]) });       // the nouns on the page Modes
for (const lang of ['de', 'es']) for (const { c, lines } of [...LombHunters.aboutOf(lang), onModes(lang)]) for (const [, , one, like] of lines) {
  if (!c || c.id === 'level') continue;
  for (const text of [one, like].filter(Boolean).flatMap(x => x.split(' · '))) {
    const line = text.replace(/\{\w:(.+?)\}/g, '$1').replace(/[[\]]/g, ''), m = await marks.line(lang, line, false), w = LombHeard.words(line);
    if (c.id === 'gender') {
      const [, g, words] = text.match(/\{(\w):(.+?)\}/);
      is('example ' + line, m.g.slice().sort((a, b) => a[0] - b[0]).map(([i, x]) => w[i] + ':' + x), words.split(' ').map(x => x + ':' + g));
    } else is('example ' + line, [...new Set(m.k[{ sep: 's', refl: 'r', prep: 'p', would: 'c', passive: 'w' }[c.id]])].sort((a, b) => a - b).map(i => w[i]), [...text.matchAll(/\[(.+?)\]/g)].flatMap(x => x[1].split(' ')));
  }
}
// For a word that opens on My Words (since v0.57.3): only the verbs in pieces, the same ones; and base words of many words the dictionary
// lacks (compounds, foreign words) without reading its files again and again.
for (const [lang, line] of [['de', 'Ich ziehe mich in der Küche um.'], ['de', 'Sie ruft ihre Mutter an.'], ['de', 'Das Haus ist alt.'], ['es', 'Me acuerdo del agua.'], ['es', 'La casa es vieja.']])
  is('only the verbs: ' + line, (await marks.line(lang, line, false, 'verbs')).p, (await marks.line(lang, line, false)).p);
{
  let files = 0;
  const load = async p => { files++; return JSON.parse(await Deno.readTextFile(new URL('../extension/dict/' + p, import.meta.url))); };
  let list; const levels = lang => list = list || load(`levels_${lang}.json`).then(j => LombLevels.create(j, lang)), M = LombMarks.create(LombDict.create(load, levels), levels);
  const heads = 'apfel berg dorf fenster garten hund insel kaffee lampen musik nacht papier regen sommer tee wald'.split(' '), tails = 'brücke dose ecke farbe gabel hütte jacke kiste leiter mappe'.split(' ');
  const made = heads.flatMap(h => tails.map(x => h + x)), got = await M.bases('de', [...made, 'apfelringing', 'brückenning', 'ging']);
  is('compounds have no base word, forms do', [got.ging, made.filter(w => got[w]).length < 20], ['gehen', true]);
  is('few files for ' + made.length + ' compounds: ' + files, files < 120, true);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
