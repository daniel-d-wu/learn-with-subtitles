// German separable verbs whose second piece is far from the first (core/lemma_de.js endsClause, goesWith; core/dict.js separated).
// Since v0.60.2: teil, statt, kennen, fest, unter … and "hängt vom Wetter ab". Run: deno run --allow-read tools/test_separable.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'dict', 'levels', 'reading', 'preps', 'marks']) await import(`../extension/core/${f}.js`);
const files = {}, load = path => files[path] = files[path] || Deno.readTextFile(new URL('../extension/dict/' + path, import.meta.url)).then(JSON.parse);
let list; const levels = lang => list = list || load(`levels_${lang}.json`).then(j => LombLevels.create(j, lang));
const dict = LombDict.create(load, levels), marks = LombMarks.create(dict, levels);
let ok = 0, bad = 0;
const is = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('FAIL', what, '\n  got   ', JSON.stringify(got), '\n  wanted', JSON.stringify(want)); } };

// [line, the pieces that Verb Hunter underlines, the verb]
const YES = [
  ['Das fällt mir schwer.', 'fällt schwer', 'schwerfallen'], ['Der Abschied fiel uns schwer.', 'fiel schwer', 'schwerfallen'], ['Es fällt ihm leicht.', 'fällt leicht', 'leichtfallen'], ['Rechnen fällt ihr leicht.', 'fällt leicht', 'leichtfallen'],
  ['Wir stellen die Getränke bereit.', 'stellen bereit', 'bereitstellen'], ['Sie gibt das Ergebnis bekannt.', 'gibt bekannt', 'bekanntgeben'], ['Es bleibt kaum Kuchen übrig.', 'bleibt übrig', 'übrigbleiben'], ['Gestern ging er früh heim.', 'ging heim', 'heimgehen'],
  ['er geht heute heim', 'geht heim', 'heimgehen'], ['er geht am ende heim', 'geht heim', 'heimgehen'], ['sie geht zum essen heim', 'geht heim', 'heimgehen'], ['er geht mit ihr heim', 'geht heim', 'heimgehen'], ['wann geht ihr heim', 'geht heim', 'heimgehen'], ['er geht mit den mädchen heim', 'geht heim', 'heimgehen'],
  ['er nimmt am kurs teil', 'nimmt teil', 'teilnehmen'], ['sie nehmen an den spielen teil', 'nehmen teil', 'teilnehmen'],
  ['Das Konzert findet morgen statt.', 'findet statt', 'stattfinden'], ['Das Fest findet statt und alle kommen.', 'findet statt', 'stattfinden'],
  ['Er nimmt am Kurs teil.', 'nimmt teil', 'teilnehmen'], ['Ich lerne ihn morgen kennen.', 'lerne kennen', 'kennenlernen'],
  ['Er stellt das fest.', 'stellt fest', 'feststellen'], ['Ich halte mich am Geländer fest.', 'halte fest', 'festhalten'],
  ['Der Mond geht unter.', 'geht unter', 'untergehen'], ['Die Sonne geht unter und es wird kalt.', 'geht unter', 'untergehen'],
  ['Man fügt Salz hinzu.', 'fügt hinzu', 'hinzufügen'], ['Er kommt mit wenig Geld zurecht.', 'kommt zurecht', 'zurechtkommen'],
  ['Das Bild stellt einen Wald dar.', 'stellt dar', 'darstellen'], ['Er stellt es klar und deutlich dar.', 'stellt dar', 'darstellen'],
  ['Das Handy ging gestern kaputt.', 'ging kaputt', 'kaputtgehen'], ['Mach das bitte fertig!', 'Mach fertig', 'fertigmachen'],
  ['Ich komme damit gut klar.', 'komme klar', 'klarkommen'], ['Er kommt klar und wir auch.', 'kommt klar', 'klarkommen'], ['Wir sehen abends fern.', 'sehen fern', 'fernsehen'],
  ['Das geht bestimmt schief.', 'geht schief', 'schiefgehen'], ['Haltet bitte still!', 'Haltet still', 'stillhalten'],
  ['Er setzt das eine mit dem anderen gleich.', 'setzt gleich', 'gleichsetzen'], ['Ich habe morgen frei.', 'habe frei', 'freihaben'], ['Er hat zwei Tage frei.', 'hat frei', 'freihaben'],  ['Er hat heute Überstunden frei.', 'hat frei', 'freihaben'], ['Am Montag haben wir alle frei.', 'haben frei', 'freihaben'],
  ['Wir fangen von vorne an.', 'fangen an', 'anfangen'], ['Sie ruft von unterwegs an.', 'ruft an', 'anrufen'], ['Er nimmt die Hälfte frei.', 'nimmt frei', 'freinehmen'],
  // von and vom before the last noun
  // around a relative clause (since v0.95.0)
  ['Wir holen die Kinder, die noch im Garten spielen, gleich ab.', 'holen ab', 'abholen'], ['Er macht das Fenster, an dem der Hund sitzt, wieder zu.', 'macht zu', 'zumachen'],
  ['Meine Tante ruft ihre alte Freundin, die seit Jahren am Meer wohnt und dort arbeitet, heute nach dem Essen noch an.', 'ruft an', 'anrufen'],
  ['Ich kenne den Mann, der dort steht, und rufe ihn an.', 'rufe an', 'anrufen'],
  ['Das hängt vom Wetter ab.', 'hängt ab', 'abhängen'], ['Es hängt von dir ab.', 'hängt ab', 'abhängen'], ['Er holt mich vom Bahnhof ab.', 'holt ab', 'abholen'],
  ['Er kommt vom Arzt zurück.', 'kommt zurück', 'zurückkommen'], ['Sie steht vom Stuhl auf.', 'steht auf', 'aufstehen'], ['Ich gehe vom Gegenteil aus.', 'gehe aus', 'ausgehen'],
  ['Ich habe eine Jacke an.', 'habe an', 'anhaben'], ['Was hast du heute an?', 'hast an', 'anhaben'],
  // laut is hardly ever a form of lauten
  ['Wir sprechen das laut aus.', 'sprechen aus', 'aussprechen'],
  // Two clauses in one line without a comma, a verb in each (since v0.65.1): the last piece belongs to the last one.
  ['passt es dir oder wann fängst du damit an', 'fängst an', 'anfangen'], ['wir wollen erst essen und dann fährt der bus endlich ab', 'fährt ab', 'abfahren'], ['er lacht und sie ruft ihn an', 'ruft an', 'anrufen'],
  ['ich rufe mama und hole dich ab', 'hole ab', 'abholen'], ['ich sehe das und denke nach', 'denke nach', 'nachdenken'], ['kommt ihr oder ruft ihr uns an', 'ruft an', 'anrufen'], ['es nervt mich aber ich gebe nicht auf', 'gebe auf', 'aufgeben'],
  ['ich weiß nicht wie das geht und fange von vorne an', 'fange an', 'anfangen'], ['es geht um alles und dann geht es weiter', 'geht weiter', 'weitergehen', 6], ['Ich komme und bringe Kuchen mit.', 'bringe mit', 'mitbringen'],
  // One clause with the same small words
  ['Ich rufe dich und deine liebe Mutter an.', 'rufe an', 'anrufen'], ['Ich bringe dich und deinen Bruder mit.', 'bringe mit', 'mitbringen'], ['Er macht das wie immer mit.', 'macht mit', 'mitmachen'], ['Ich bringe was zu essen mit.', 'bringe mit', 'mitbringen'],
  // geht's = geht es
  ["Dann geht's bald weiter.", "geht's weiter", 'weitergehen'], ["Jetzt geht's los!", "geht's los", 'losgehen'], ['Morgen geht’s wieder zurück.', 'geht’s zurück', 'zurückgehen'], ['jetzt gehts los', 'gehts los', 'losgehen'],
  // sie as the object: something else is the subject.
  ['Das Gericht spricht sie frei.', 'spricht frei', 'freisprechen'], ['das gericht spricht sie frei', 'spricht frei', 'freisprechen'], ['Die Richterin spricht sie frei.', 'spricht frei', 'freisprechen'], ['Das Gericht spricht Sie frei.', 'spricht frei', 'freisprechen'], ['Er spricht sie frei.', 'spricht frei', 'freisprechen'], ['Sie spricht sie frei.', 'spricht frei', 'freisprechen'], ['Heute spricht das Gericht sie frei.', 'spricht frei', 'freisprechen'], ['heute spricht der richter sie frei', 'spricht frei', 'freisprechen'], ['Heute spricht sie der Richter frei.', 'spricht frei', 'freisprechen'], ['Morgen spricht er sie frei.', 'spricht frei', 'freisprechen'], ['Das hohe Gericht spricht sie heute frei.', 'spricht frei', 'freisprechen'], ['Wer spricht sie frei?', 'spricht frei', 'freisprechen'], ['ich glaube das gericht spricht sie frei', 'spricht frei', 'freisprechen'],
  ['Das Gericht sprach sie frei.', 'sprach frei', 'freisprechen'], ['Die Richter sprechen sie frei.', 'sprechen frei', 'freisprechen'], ['Wir sprechen sie frei.', 'sprechen frei', 'freisprechen'], ['Ich spreche sie frei.', 'spreche frei', 'freisprechen'], ['Sprichst du sie frei?', 'Sprichst frei', 'freisprechen'], ['Heute spreche ich sie frei.', 'spreche frei', 'freisprechen'],
  ['Das Urteil spricht sie frei.', 'spricht frei', 'freisprechen'], ['Der Sprecher spricht sie frei.', 'spricht frei', 'freisprechen'],  ['Das Gericht spricht ihn frei.', 'spricht frei', 'freisprechen'], ['Die Richterin spricht den Angeklagten frei.', 'spricht frei', 'freisprechen'], ['Die Firma stellt ihn frei.', 'stellt frei', 'freistellen'],
  ['Er stellt den Hund mit der Katze gleich.', 'stellt gleich', 'gleichstellen'], ['Das Gesetz schreibt dieses Recht fest.', 'schreibt fest', 'festschreiben'],
  ['Wie stehe ich denn jetzt da?', 'stehe da', 'dastehen'], ['Er stand plötzlich allein da.', 'stand da', 'dastehen'], ['Er stand allein da und wir auch.', 'stand da', 'dastehen'],
];
for (const [line, pieces, base, after = 0] of YES) {      // after: a word is there twice, the pieces come from here on
  const w = LombHeard.words(line), m = await marks.line('de', line, false);
  is(line, m.k.s.map(i => w[i]).join(' '), pieces);
  // Hovering either piece names the whole verb.
  const at = pieces.split(' ').map(x => w.indexOf(x, after));
  for (const i of at) { const r = await dict.lookup('de', w[i], line, false, 3, i); is(line + ' (' + w[i] + ')', (r.uses || []).some(u => u.base === base && u.pair && u.pair.includes(i)), true); }
  is(line + ' pattern', (await marks.patterns('de', line, false)).some(p => p[0].includes('s')), true);
}

// The same words where they are no piece of a verb. "+": the line goes on in the next one.
const NO = ['Sie sieht den Zug, der aus Wien kommt, schon.', 'Er ruft, das ist klar, morgen an.', 'Wir sehen das Haus, das alt ist, und warten schon.', 'Am Anfang der Sitzung spricht sie frei.', 'Eine Stunde lang spricht sie frei.', 'Der Reihe nach spricht sie frei.', 'Ein bisschen spricht sie frei.', 'Das hier spricht sie frei.', 'Das ganze Jahr spricht sie frei.', 'Vor ihr spricht sie frei.', 'Für sie spricht sie frei.', 'Mit der Zeit spricht sie frei.', 'Das erste Mal spricht sie frei.', 'Seit der Schule spricht sie frei.', 'Während der Vorlesung spricht sie frei.', 'Der Lehrer sagt, heute spricht sie frei.', 'der lehrer sagt heute spricht sie frei', 'Zu Beginn eines Vortrags spricht sie frei.',
  'Sie spricht frei.', 'Sie spricht sehr frei.', 'Heute spricht sie frei.', 'heute spricht sie frei', 'Spricht sie frei?', 'Sprechen Sie frei!', 'Bitte sprechen Sie frei.', 'Auf der Bühne spricht sie frei.', 'In der Rede spricht sie frei.', 'Vor Gericht spricht sie frei.', 'Die ganze Zeit spricht sie frei.', 'Jeden Abend spricht sie frei.', 'Das Gedicht spricht sie frei.', 'Die Rede spricht sie frei.', 'Heute spricht sie das Gedicht frei.', 'Das spricht sie frei.', 'Diese Woche spricht sie frei.', 'Das nächste Mal spricht sie frei.', 'ich glaube in der schule spricht sie frei', 'Wie spricht sie frei?',
  'Er spricht heute sehr frei.', 'Heute spricht er frei.', 'Er schreibt sehr fest.', 'Er steht da.', 'Das Auto steht noch da.', 'Er steht da und wartet.', 'Das hier und das da.', 'Wir setzen uns gleich.', 'Wir setzen uns alle gleich.', 'Ich stelle das gleich.',
  "Wie geht's dir?", "Worum geht's?", "Das gibt's wieder.", "Da gibt's noch was ab.", 'ich bringe trinken und essen mit',
  'Der Schnee fällt leicht.', 'Das Blatt fällt leicht.', 'Er fällt schwer zu Boden.', 'Wir sind alle bereit.', 'Er bleibt bekannt.', 'Sie hält das Essen übrig.', 'Er geht in ein Heim.', 'er geht ins heim', 'er geht in ein heim', 'sie geht ins neue heim', 'er geht in ein schönes neues heim', 'er geht zum heim', 'sie geht in ihr heim', 'er nimmt den teil', 'er nimmt einen teil', 'er nimmt den größten teil', 'Das ist klar.', 'Er sitzt unter dem Baum.', 'Ich komme gleich.', 'Ich mache das gleich.', 'Ich setze mich mit dir gleich.', 'Ich habe an dich gedacht.', '+Ich habe an',
  'Er ist seit gestern fertig.', 'Der Platz ist noch frei.', 'Er hat ein Zimmer frei.', 'Er hat zwei Zimmer frei.', 'Wir haben viele Plätze frei.', 'Sie hat den Kopf frei.', 'Sie läuft von heute an.', 'Er spricht sehr frei.', 'Es macht das Leben frei und schön.', 'Er schläft tief und fest.',
  'Ich glaube fest daran.', 'Er steht fest auf dem Boden.', 'Wir bleiben still.', 'Er sagt das ganz klar.', 'Er geht statt mir.', 'Ich finde das gut, statt nur zu reden.',
  'Wir kennen sie.', 'Ich möchte ihn kennen.', 'Er macht immer einen Teil.', 'Er legt sich unter das Auto.', '+Das Messer liegt unter', '+Er stellt das Glas unter',
  'Von mir aus.', 'Ich mag das von Anfang an.', 'Er sieht von oben aus.', 'Er macht das von klein auf.', 'Er kommt vom Geschmack her.', 'Ich gehe von hier aus.', 'Das hängt von heute ab.',
  '+was ich gesagt habe an', 'Sie gibt den Ball quer durch.', '+Dann stelle ich mir den Mann, denke ich, vor', 'Das Licht war gestern noch an.'];
for (const line of NO) {
  const open = line[0] === '+', t = line.replace(/^\+/, ''), w = LombHeard.words(t);
  is('nothing: ' + line, (await marks.line('de', t, open)).k.s.map(i => w[i]).join(' '), '');
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
