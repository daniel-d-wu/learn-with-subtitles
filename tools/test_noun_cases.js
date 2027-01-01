// deno run --allow-read tools/test_noun_cases.js
// Which box of a noun's two bars a sentence fills (dashboard/noun_case.js). A wrong box is worse than an empty one: 200 sentences of our own, whole and
// split over two captions, and 143 more. The first half says its case, the second half doesn't (or only in a way we don't read): there no box may be filled.
for (const p of ['extension/core/heard', 'extension/core/sentences', 'dashboard/lines', 'dashboard/family', 'dashboard/noun_case', 'dashboard/verb_forms', 'dashboard/verb_person', 'dashboard/forms_bar']) await import('../' + p + '.js');
const d = JSON.parse(Deno.readTextFileSync('dashboard/data/bar_de.json')), set = x => new Set((x || '').split(' ')), genders = JSON.parse(Deno.readTextFileSync('dashboard/data/genders_de.json')).words;
const data = { ...d, same: new Set(d.same), none: set(d.none), other: new Set(d.other) }, list = {};
for (const [k, v] of Object.entries(genders)) { const m = v.match(/\+([^?]+)/); if (m) (list[m[1].toLowerCase()] ??= []).push(k); }
// sentence | word, or word=base | box: s.nom … p.gen
const CLEAR = `
Ich habe den Schlüssel gefunden.|Schlüssel|s.acc
Der Schlüssel liegt auf dem Tisch.|Schlüssel|s.nom
Der Schlüssel liegt auf dem Tisch.|Tisch|s.dat
Mit dem Schlüssel geht es nicht.|Schlüssel|s.dat
Sie sucht einen neuen Schlüssel.|Schlüssel|s.acc
Ein Schlüssel fehlt noch.|Schlüssel|s.nom
Die Farbe des Autos ist schön.|Autos=Auto|s.gen
Wir fahren mit dem Auto.|Auto|s.dat
Wir kaufen ein Auto.|Auto|s.acc
Ich wasche das Auto.|Auto|s.acc
Das ist mein Auto.|Auto|s.nom
Ohne das Auto geht es nicht.|Auto|s.acc
Die Autos sind laut.|Autos=Auto|p.nom
Ich mag die Autos hier.|Autos=Auto|p.acc
Zwischen den Autos steht ein Kind.|Autos=Auto|p.dat
In der Küche riecht es gut.|Küche|s.dat
Er geht in die Küche.|Küche|s.acc
Ich putze heute die Küche.|Küche|s.acc
Wir haben eine kleine Küche.|Küche|s.acc
Das Fenster der Küche ist offen.|Küche|s.gen
Aus der Küche kommt Rauch.|Küche|s.dat
Wenn die Küche sauber ist, gehen wir.|Küche|s.nom
Seit der Reise ist er müde.|Reise|s.dat
Für die Reise brauche ich Geld.|Reise|s.acc
Ich plane eine lange Reise.|Reise|s.acc
Nach der Reise schlafen wir.|Reise|s.dat
Die Kinder spielen im Garten.|Kinder=Kind|p.nom
Die Kinder spielen im Garten.|Garten|s.dat
Ich hole die Kinder ab.|Kinder=Kind|p.acc
Er spielt mit den Kindern.|Kindern=Kind|p.dat
Weil die Kinder schlafen, flüstern wir.|Kinder=Kind|p.nom
Die Namen der Kinder kenne ich nicht.|Kinder=Kind|p.gen
Dann kommen die Kinder nach Hause.|Kinder=Kind|p.nom
Das Kind weint.|Kind|s.nom
Mit einem Kind ist das schwer.|Kind|s.dat
Der Hund bellt die ganze Nacht.|Hund|s.nom
Wir haben einen Hund.|Hund|s.acc
Ich gehe mit dem Hund raus.|Hund|s.dat
Die Hunde bellen laut.|Hunde=Hund|p.nom
Ich füttere die Hunde.|Hunde=Hund|p.acc
Von den Hunden habe ich Angst.|Hunden=Hund|p.dat
Der Besitzer des Hundes kommt gleich.|Hundes=Hund|s.gen
Durch den Wald führt ein Weg.|Wald|s.acc
Im Wald ist es still.|Wald|s.dat
Wir laufen durch die Wälder.|Wälder=Wald|p.acc
In den Wäldern leben Füchse.|Wäldern=Wald|p.dat
Am Bahnhof wartet niemand.|Bahnhof|s.dat
Ich suche den Bahnhof.|Bahnhof|s.acc
Zum Bahnhof sind es zehn Minuten.|Bahnhof|s.dat
Wegen des Regens bleiben wir hier.|Regens=Regen|s.gen
Ich nehme die Jacke mit.|Jacke|s.acc
Hast du die Jacke gesehen?|Jacke|s.acc
Hast du meine Jacken gesehen?|Jacken=Jacke|p.acc
Man sieht die Jacke kaum.|Jacke|s.acc
In der Jacke steckt ein Zettel.|Jacke|s.dat
Meine Schwester ist krank, weil die Schule kalt ist.|Schule|s.nom
Wir gehen in die Schule.|Schule|s.acc
Nach der Schule essen wir.|Schule|s.dat
Die Lehrerin der Schule ist nett.|Schule|s.gen
Es gibt hier keine Schule.|Schule|s.acc
Es gibt zwei Schulen im Ort.|Schulen=Schule|p.acc
Ich kenne den Studenten.|Studenten=Student|s.acc
Mit dem Studenten habe ich geredet.|Studenten=Student|s.dat
Der Student lernt viel.|Student|s.nom
Mit den Studenten reden wir morgen.|Studenten=Student|p.dat
Die Studenten lernen in der Bibliothek.|Studenten=Student|p.nom
Wir besuchen die Studenten.|Studenten=Student|p.acc
Das Zimmer ist hell.|Zimmer|s.nom
Ich räume das Zimmer auf.|Zimmer|s.acc
In meinem Zimmer ist Platz.|Zimmer|s.dat
Die Zimmer sind klein.|Zimmer|p.nom
In den Zimmern ist es warm.|Zimmern=Zimmer|p.dat
Ich öffne die Fenster.|Fenster|p.acc
Er steht am Fenster.|Fenster|s.dat
Aus dem Fenster sieht man den See.|Fenster|s.dat
Du bist die Chefin.|Chefin|s.nom
Ich frage die Chefin.|Chefin|s.acc
Ich rede mit der Chefin.|Chefin|s.dat
Er hilft der Chefin.|Chefin|s.dat
Das Büro der Chefin ist oben.|Chefin|s.gen
Gegen die Erkältung hilft Tee.|Erkältung|s.acc
Er hat eine Erkältung.|Erkältung|s.acc
Bei einer Erkältung bleibe ich im Bett.|Erkältung|s.dat
Um den Tisch stehen sechs Stühle.|Tisch|s.acc
Wir brauchen mehr Stühle.|Stühle=Stuhl|p.acc
Auf den Stühlen liegen Kissen.|Stühlen=Stuhl|p.dat
Ich stelle die Stühle raus.|Stühle=Stuhl|p.acc
Die Stühle sind aus Holz.|Stühle=Stuhl|p.nom
Kannst du die Lampe ausmachen?|Lampe|s.acc
Ich möchte die Lampe kaufen.|Lampe|s.acc
Unter der Lampe sitzt die Katze.|Lampe|s.dat
Weil die Lampe kaputt ist, ist es dunkel.|Lampe|s.nom
Ich habe keine Geschwister, aber viele Freunde.|Geschwister|p.acc
Das gehört der Katze und der Lehrerin.|Katze|s.dat
Sie wohnt bei ihren Freunden.|Freunden=Freund|p.dat
Ich treffe meine Freunde am Abend.|Freunde=Freund|p.acc
Meine Freunde kommen heute Abend.|Freunde=Freund|p.nom
Er ruft seinen Freund an.|Freund|s.acc
Das Haus meines Freundes ist groß.|Freundes=Freund|s.gen
Die Häuser sind alt.|Häuser=Haus|p.nom
Er baut Häuser.|Häuser=Haus|p.acc
`;
const OPEN = `
Die Katze sieht die Maus.|Katze
Die Katze sieht die Maus.|Maus
Mach bitte die Tür zu!|Tür
Macht die Tür zu!|Tür
Und dann die Kinder abholen.|Kinder=Kind
ich glaube die Kinder schlafen schon|Kinder=Kind
ich hoffe die Lampe geht wieder|Lampe
Die Leute, die Hunde haben, sind nett.|Hunde=Hund
Das Kind, dem Wasser fehlt, weint.|Wasser
Der Mann, der Kinder hat, ist müde.|Kinder=Kind
Die Frau, die Katzen mag, lacht.|Katzen=Katze
Ich arbeite jede Woche.|Woche
Er schläft das ganze Jahr.|Jahr
Ich warte eine Stunde.|Stunde
Du bleibst die Nacht hier.|Nacht
Die Küche, bitte.|Küche
Die Kinder, ach.|Kinder=Kind
Jetzt die Fenster öffnen.|Fenster
Die Betten machen.|Betten=Bett
Die Zwiebeln schneiden.|Zwiebeln=Zwiebel
Ich als Lehrerin sehe das anders.|Lehrerin
Er ist größer als die Lehrerin.|Lehrerin
Was macht die Katze?|Katze
Was frisst die Katze?|Katze
Das macht die Lehrerin.|Lehrerin
Das Kind mag die Lehrerin.|Lehrerin
Das Kind mag die Lehrerin.|Kind
Die Lehrerin mag das Kind.|Kind
Welche Lampe?|Lampe
Die Hunde jagen die Katzen.|Hunde=Hund
Die Hunde jagen die Katzen.|Katzen=Katze
Sie mag die Jacke.|Jacke
Sie mögen die Jacken.|Jacken=Jacke
Sie sucht die Schule.|Schule
Es freut die Lehrerin.|Lehrerin
Ich bin die Treppe runter.|Treppe
Ich bin die Erkältung los.|Erkältung
Ich bin die Schmerzen leid.|Schmerzen=Schmerz
Nimm die Jacke mit.|Jacke
Zieh die Jacke an, es ist kalt.|Jacke
und macht die Küche sauber|Küche
Sie kommt rein und macht die Lampe an.|Lampe
Ich kaufe Brot und die Kinder.|Kinder=Kind
Die Kinder und die Hunde, alle da.|Hunde=Hund
Mach das Licht an die Kinder wollen lesen|Kinder=Kind
Ich mache das Fenster auf die Luft ist gut|Luft
Dem Mann die Tür aufzuhalten ist nett.|Tür
mit dem Hund und die Katze|Katze
Die Jacke und den Mantel.|Jacke
Die Schule meiner Kinder, die Lehrerin.|Lehrerin
Ach, die Reise!|Reise
Eine Reise nach Rom.|Reise
Das Auto.|Auto
Das Auto überholt das Fahrrad.|Auto
Das Auto überholt das Fahrrad.|Fahrrad
Das Fahrrad schiebt das Kind.|Kind
Keine Küche, kein Bad.|Küche
Keine Kinder mehr.|Kinder=Kind
Wir fahren in den Wagen und|Wagen
Den Studenten helfe ich gern.|Studenten=Student
Ich gebe den Studenten Geld.|Studenten=Student
Zwei Lampen, drei Stühle.|Lampen=Lampe
Viele Häuser und wenig Platz.|Häuser=Haus
Die Lehrerin fragt die Chefin.|Lehrerin
Die Lehrerin fragt die Chefin.|Chefin
Meine Schwester ruft meine Mutter an.|Mutter
Meine Schwester ruft meine Mutter an.|Schwester
Ruft die Lehrerin an!|Lehrerin
Fragt die Kinder!|Kinder=Kind
Dann macht die Fenster auf!|Fenster
Die Stühle stellen.|Stühle=Stuhl
Die Stühle bitte.|Stühle=Stuhl
Morgen die Küche putzen.|Küche
Erst die Schule, dann der Spaß.|Schule
Peter mag die Lehrerin.|Lehrerin
Die Lehrerin mag Peter.|Lehrerin
Anna sucht die Katze.|Katze
Die Katze sucht Anna.|Katze
Das Zimmer putzt Anna.|Zimmer
Alle mögen die Kinder.|Kinder=Kind
Die mögen die Kinder.|Kinder=Kind
Viele kennen die Häuser.|Häuser=Haus
Jemand ruft die Chefin.|Chefin
Niemand sieht die Katze.|Katze
Jeder kennt die Schule.|Schule
Meiner Schwester, der Lehrerin.|Lehrerin
Heute der Chefin.|Chefin
Die Katze und der Lehrerin.|Lehrerin
Die Farbe, der Küche.|Küche
Statt die Küche zu putzen|Küche
Ob die Kinder die Hunde mögen?|Kinder=Kind
Ob die Kinder die Hunde mögen?|Hunde=Hund
Wenn die Katze die Maus fängt, ist Ruhe.|Katze
Wenn die Katze die Maus fängt, ist Ruhe.|Maus
Dass das Kind das Auto sieht, ist gut.|Kind
Dass das Kind das Auto sieht, ist gut.|Auto
Während die Kinder die Bilder malen, koche ich.|Bilder=Bild
Was die Lehrerin die Kinder fragt|Kinder=Kind
`;
// Not used while the rules were written: no box may be wrong, and how many stay empty is only counted.
const FRESH = `
Gestern hat die Nachbarin geklingelt.|Nachbarin|s.nom
Gestern hat Lena die Nachbarin getroffen.|Nachbarin|s.acc
Oma hat die Suppe gekocht.|Suppe|s.acc
Papa repariert die Waschmaschine.|Waschmaschine|s.acc
Dort steht die Waschmaschine.|Waschmaschine|s.nom
Mama holt das Paket ab.|Paket|s.acc
Das Paket holt Mama ab.|Paket|s.acc
Die Brille habe ich verloren.|Brille|s.acc
Die Brille hat mein Bruder verloren.|Brille|s.acc
Die Brille gehört meinem Bruder.|Brille|s.nom
Die Brille steht dir gut.|Brille|s.nom
Mir fehlt die Zeit.|Zeit|s.nom
Mir tut die Schulter weh.|Schulter|s.nom
Mich nervt die Werbung.|Werbung|s.nom
Mich stört das Geräusch.|Geräusch|s.nom
Ihn hat die Polizei erwischt.|Polizei|s.nom
Die Polizei hat ihn erwischt.|Polizei|s.nom
Die Polizei sucht Zeugen.|Zeugen=Zeuge|p.acc
Die Polizei sucht Zeugen.|Polizei|s.nom
Zeugen sucht die Polizei.|Zeugen=Zeuge|p.acc
Diese Schuhe drücken.|Schuhe=Schuh|p.nom
Diese Schuhe ziehe ich nicht an.|Schuhe=Schuh|p.acc
Die Schuhe zieht er nie aus.|Schuhe=Schuh|p.acc
Die Schuhe ziehen Kinder gern aus.|Schuhe=Schuh|p.acc
Die Blumen gießt meine Tante.|Blumen=Blume|p.acc
Die Blumen gießt du bitte.|Blumen=Blume|p.acc
Meine Tante gießt die Blumen.|Blumen=Blume|p.acc
Meine Tante gießt die Blumen.|Tante|s.nom
Die Blumen duften.|Blumen=Blume|p.nom
Hier wachsen Blumen.|Blumen=Blume|p.nom
Hier verkaufen sie Blumen.|Blumen=Blume|p.acc
Im Laden verkaufen Leute Blumen.|Blumen=Blume|p.acc
Im Sommer blühen die Blumen.|Blumen=Blume|p.nom
Im Sommer pflanzen wir Blumen.|Blumen=Blume|p.acc
Die Rechnung wurde bezahlt.|Rechnung|s.nom
Die Rechnung wird er bezahlen.|Rechnung|s.acc
Die Rechnung muss bezahlt werden.|Rechnung|s.nom
Die Rechnung muss ich noch bezahlen.|Rechnung|s.acc
Die Rechnung muss Papa bezahlen.|Rechnung|s.acc
Hat die Kellnerin die Rechnung gebracht?|Rechnung|s.acc
Bring mir die Rechnung.|Rechnung|s.acc
Bringt ihr die Rechnung?|Rechnung|s.acc
Ihr bringt die Rechnung.|Rechnung|s.acc
Er bringt der Frau die Rechnung.|Rechnung|s.acc
Er bringt der Frau die Rechnung.|Frau|s.dat
Ich erkläre den Kindern die Aufgabe.|Kindern=Kind|p.dat
Ich erkläre den Kindern die Aufgabe.|Aufgabe|s.acc
Die Aufgabe war mir zu schwer.|Aufgabe|s.nom
Die Aufgabe fanden alle schwer.|Aufgabe|s.acc
Die Aufgabe machen wir morgen.|Aufgabe|s.acc
Die Aufgaben machen Spaß.|Aufgaben=Aufgabe|p.nom
Die Aufgaben machen wir morgen.|Aufgaben=Aufgabe|p.acc
Aufgaben gibt es genug.|Aufgaben=Aufgabe|p.acc
Weil Tim die Aufgabe vergessen hat.|Aufgabe|s.acc
Weil die Aufgabe schwer war.|Aufgabe|s.nom
Weil mich die Aufgabe langweilt.|Aufgabe|s.nom
Weil sie die Aufgabe langweilt.|Aufgabe|s.nom
Wenn man die Kartoffeln kocht, werden sie weich.|Kartoffeln=Kartoffel|p.acc
Wenn die Kartoffeln kochen, mach den Herd aus.|Kartoffeln=Kartoffel|p.nom
Wenn die Kartoffeln kochen, mach den Herd aus.|Herd|s.acc
Die Kartoffeln kochen lassen.|Kartoffeln=Kartoffel|p.acc
Kartoffeln schälen und schneiden.|Kartoffeln=Kartoffel|p.acc
Jetzt kommen die Kartoffeln rein.|Kartoffeln=Kartoffel|p.nom
Jetzt schälen wir die Kartoffeln.|Kartoffeln=Kartoffel|p.acc
Mit Kartoffeln schmeckt das besser.|Kartoffeln=Kartoffel|p.dat
Ohne Kartoffeln schmeckt das nicht.|Kartoffeln=Kartoffel|p.acc
Drei Kartoffeln reichen.|Kartoffeln=Kartoffel|p.nom
Drei Kartoffeln brauchst du.|Kartoffeln=Kartoffel|p.acc
Der Arzt untersucht das Mädchen.|Mädchen|s.acc
Das Mädchen untersucht der Arzt.|Mädchen|s.acc
Die Mädchen singen.|Mädchen|p.nom
Das Mädchen singt ein Lied.|Lied|s.acc
Das Mädchen singt ein Lied.|Mädchen|s.nom
Ein Lied singt das Mädchen.|Lied|s.acc
Dem Mädchen gefällt das Lied.|Lied|s.nom
Das Lied kennt jeder.|Lied|s.acc
Das Lied kennen viele.|Lied|s.acc
Das Lied kennt man doch.|Lied|s.acc
Das Lied wurde berühmt.|Lied|s.nom
Das Lied macht mich traurig.|Lied|s.nom
Das Lied hat Max geschrieben.|Lied|s.acc
Hat Max das Lied geschrieben?|Lied|s.acc
Wer hat das Lied geschrieben?|Lied|s.acc
Wie heißt das Lied?|Lied|s.nom
Wie findest du das Lied?|Lied|s.acc
Wo ist die Fernbedienung?|Fernbedienung|s.nom
Wo hast du die Fernbedienung?|Fernbedienung|s.acc
Wo hat Jonas die Fernbedienung?|Fernbedienung|s.acc
Den Nachbarn grüße ich immer.|Nachbarn=Nachbar|s.acc
Die Nachbarn grüßen nie.|Nachbarn=Nachbar|p.nom
Den Nachbarn gehört der Zaun.|Nachbarn=Nachbar|
Den Nachbarn gehört der Zaun.|Zaun|s.nom
Der Zaun der Nachbarn ist kaputt.|Nachbarn=Nachbar|p.gen
Der Nachbar der Lehrerin singt.|Lehrerin|s.gen
Der Nachbar hilft der Lehrerin.|Lehrerin|s.dat
Die Tür öffnet sich.|Tür|s.nom
Die Tür öffnet Paul.|Tür|s.acc
Paul öffnet die Tür.|Tür|s.acc
Langsam öffnet sich die Tür.|Tür|s.nom
Langsam öffnet Paul die Tür.|Tür|s.acc
Langsam öffnet er die Tür.|Tür|s.acc
Plötzlich ging die Tür auf.|Tür|s.nom
Plötzlich machte jemand die Tür auf.|Tür|s.acc
Plötzlich hat die Tür geknallt.|Tür|s.nom
Die Tür war zu, das Fenster auch.|Tür|s.nom
Die Tür lassen wir offen.|Tür|s.acc
Lass die Tür offen.|Tür|s.acc
Die Stadt baut eine Brücke.|Brücke|s.acc
Die Stadt baut eine Brücke.|Stadt|s.nom
Eine Brücke verbindet die Inseln.|Brücke|s.nom
Eine Brücke verbindet die Inseln.|Inseln=Insel|p.acc
Die Inseln verbindet eine Brücke.|Inseln=Insel|p.acc
Auf der Brücke stehen Touristen.|Touristen=Tourist|p.nom
Auf der Brücke trafen Touristen Musiker.|Touristen=Tourist|
Über die Brücke fahren Züge.|Züge=Zug|p.nom
Über die Brücke fährt ein Zug.|Zug|s.nom
Ich bin die Strecke gelaufen.|Strecke|s.acc
Er ist die Strecke gelaufen.|Strecke|s.acc
Leute, die Tiere quälen, mag ich nicht.|Tiere=Tier|p.acc
Tiere, die Fleisch fressen, jagen.|Fleisch|s.acc
Sie nennen die Insel Paradies.|Insel|s.acc
Die Insel nennen sie Paradies.|Insel|s.acc
Die Insel gilt als sicher.|Insel|s.nom
Das kostet die Firma viel.|Firma|s.acc
Die Firma kostet das viel.|Firma|s.acc
Die Firma hat viele Mitarbeiter.|Mitarbeiter|p.acc
Die Firma hat viele Mitarbeiter.|Firma|s.nom
Viele Mitarbeiter hat die Firma nicht.|Mitarbeiter|p.acc
Viele Mitarbeiter haben gekündigt.|Mitarbeiter|p.nom
Alle Mitarbeiter kennen die Regeln.|Regeln=Regel|p.acc
Alle Mitarbeiter kennen die Regeln.|Mitarbeiter|p.nom
Die Regeln kennen alle Mitarbeiter.|Regeln=Regel|p.acc
Die Regeln gelten für alle.|Regeln=Regel|p.nom
Die Regeln hat niemand verstanden.|Regeln=Regel|p.acc
Regeln sind Regeln.|Regeln=Regel|p.nom
Maria und Jonas haben die Regeln erfunden.|Regeln=Regel|p.acc
Dann haben die Regeln keinen Sinn.|Regeln=Regel|p.nom
Dann haben Maria und Jonas die Regeln erfunden.|Regeln=Regel|p.acc
Heute kocht die Oma.|Oma|s.nom
Heute kocht die Suppe über.|Suppe|s.nom
Heute kocht Opa die Suppe.|Suppe|s.acc
Nur die Suppe schmeckt.|Suppe|s.nom
Nur die Suppe esse ich.|Suppe|s.acc
Der Laden ist klein und hat eine große Auswahl.|Auswahl|
Der Laden ist klein, hat eine große Auswahl.|Auswahl|
Der Laden ist klein, aber hat eine große Auswahl.|Auswahl|
Der Laden, der klein ist, hat eine große Auswahl.|Auswahl|
Hat eine große Auswahl.|Auswahl|
Will die Suppe nicht.|Suppe|
Sie kommen und wollen die Katze sehen.|Katze|
Sie kommen und wollen die Katzen sehen.|Katzen=Katze|
Wir sind müde und haben Hunde.|Hunde=Hund|
Er kommt oder hat das Auto vergessen.|Auto|
Wenn man nur Wärme und Sonne will, ist das gut.|Sonne|
Wenn man Wärme und Sonne will ist das gut|Sonne|
Wenn er Wärme oder Sonne hat, ist er froh.|Sonne|
Wer Katzen und Hunde hat, hat viel Arbeit.|Hunde=Hund|
Leute, die Katzen und Hunde haben, sind nett.|Hunde=Hund|
Hat die Firma angerufen?|Firma|s.nom
Haben die Kinder gegessen?|Kinder=Kind|p.nom
Wenn es regnet, hat die Oma keine Lust.|Oma|s.nom
Ich gehe nicht, sondern ich stelle meine Stühle raus.|Stühle=Stuhl|p.acc
Ich koche nicht, sondern ich wasche die Teller ab.|Teller|p.acc
Nicht ich, sondern die Kinder haben gekocht.|Kinder=Kind|p.nom
Er schläft nicht, sondern er sucht die Katze.|Katze|s.acc
`;
const parse = t => t.trim().split('\n').map(l => { const [line, w, box = ''] = l.split('|'), [word, base = word] = w.split('='); return { line, word, base: base.toLowerCase(), box }; }).filter(x => LombHeard.words(x.line).includes(x.word));
const bars = (base, n) => LombBar.create('de', base, genders[base].replace('?', ''), (all => all.length ? all : Object.hasOwn(d.made, base) ? [d.made[base]] : [])(LombFamily.plurals(base, list[base] || [])), data, '', genders);
// The line as it comes from the page: as one caption, or cut in two at place k and put together again.
function box({ line, word, base }, k) {
  const words = line.split(' '), cues = (k ? [words.slice(0, k), words.slice(k)] : [words]).map((w, i) => [i * 2, i * 2 + 1.9, w.join(' ')]), track = { lang: 'de', cues }, x = { content_id: 'v', ext_ver: '0.91.0' };
  const refs = LombLines.join(cues.map((c, i) => ({ text: c[2], s: c[0], i, at: '', x, track })).filter(r => LombHeard.words(r.text).includes(word)), 'de'), bar = bars(base);
  const got = LombFamily.collect({ lang: 'de', base, noun: true, refs, bar, baseOf: w => w === word.toLowerCase() ? base : w, marksOf: () => [] }).forms;
  return got.map(f => f.box).filter(b => !b.endsWith('?')).join();
}
const clear = parse(CLEAR), open = parse(OPEN), fresh = parse(FRESH);
let wrong = [], empty = [], split = 0, n = 0, left = 0;
for (const x of [...clear, ...open, ...fresh]) {
  const size = x.line.split(' ').length, got = box(x, 0);
  n++;
  if (got && got !== x.box) wrong.push(`${x.line} | ${x.word}: ${got}, not ${x.box || 'certain'}`); else if (!got && x.box && fresh.includes(x)) left++; else if (!got && x.box) empty.push(`${x.line} | ${x.word} (${x.box})`);
  for (let k = 1; k < size; k++) { split++; const g2 = box(x, k); if (g2 && g2 !== x.box) wrong.push(`${x.line} | ${x.word}, cut after ${k}: ${g2}`); else if (g2 !== got) empty.push(`${x.line} | ${x.word}, cut after ${k}`); }
}
console.log(`${n} sentences (${clear.length} say their case, ${open.length} don't, ${fresh.length} fresh ones, ${left} of them left empty), ${split} times cut in two: ${wrong.length} wrong, ${empty.length} empty that could be filled`);
if (Deno.args[0] === 'all') console.log(empty.join('\n'));
if (wrong.length) { console.log(wrong.join('\n')); Deno.exit(1); }
if (empty.length > clear.length * .12) { console.log(empty.join('\n')); throw Error('too many empty boxes'); }
