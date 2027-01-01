// deno run --allow-read tools/test_verb_cases.js
// Which tense box a sentence fills (dashboard/forms_bar.js, verb_forms.js): sentences of our own, whole and split over two captions. A wrong box is worse
// than an empty one. CLEAR says its form, OPEN can be read in two ways: no box. FRESH was written after the rules, and only counted.
for (const p of ['extension/core/heard', 'extension/core/sentences', 'dashboard/lines', 'dashboard/family', 'dashboard/noun_case', 'dashboard/verb_forms', 'dashboard/verb_person', 'dashboard/forms_bar']) await import('../' + p + '.js');
const load = l => { const d = JSON.parse(Deno.readTextFileSync(`dashboard/data/bar_${l}.json`)); return { ...d, same: new Set(d.same), none: new Set((d.none || '').split(' ')), other: new Set(d.other) }; };
const data = { de: load('de'), es: load('es') }, genders = Object.fromEntries(['de', 'es'].map(l => [l, JSON.parse(Deno.readTextFileSync(`dashboard/data/genders_${l}.json`)).words]));
// verb | sentence | the words of the verb | box
const CLEAR = `
machen|Mach die Tür zu!|Mach|command
machen|Mach das nicht.|Mach|command
machen|Mach mal langsam.|Mach|command
nehmen|Nimm den Koffer.|Nimm|command
nehmen|Nimm doch noch ein Stück Kuchen.|Nimm|command
nehmen|Und dann nimm die Treppe.|nimm|command
nehmen|Nehmt eure Jacken mit.|Nehmt|command
nehmen|Nehmen Sie bitte Platz.|Nehmen|command
nehmen|Er nimmt den Bus.|nimmt|present
nehmen|Ich nähme lieber Tee.|nähme|would
nehmen|Ich würde lieber Tee nehmen.|nehmen|would
nehmen|Sie hatte den falschen Bus genommen.|genommen|pluperfect
nehmen|Sie hat den falschen Bus genommen.|genommen|perfect
nehmen|Sie nahm den falschen Bus.|nahm|past
nehmen|Wir müssen den Bus nehmen.|nehmen|base
nehmen|Morgen werde ich den Bus nehmen.|nehmen|base
geben|Gib mir den Schlüssel.|Gib|command
geben|Gebt mir fünf Minuten.|Gebt|command
geben|Es gibt Suppe.|gibt|present
geben|Es gäbe noch Suppe.|gäbe|would
lesen|Lies den Brief vor.|Lies|command
sehen|Sieh mal, ein Papagei!|Sieh|command
sehen|Seht mal, ein Papagei!|Seht|command
helfen|Hilf mir bitte.|Hilf|command
essen|Iss deine Suppe.|Iss|command
sprechen|Sprich bitte lauter.|Sprich|command
sprechen|Sprechen Sie bitte lauter.|Sprechen|command
vergessen|Vergiss den Schlüssel nicht.|Vergiss|command
vergessen|Ich habe den Schlüssel vergessen.|vergessen|perfect
vergessen|Ich hatte den Schlüssel vergessen.|vergessen|pluperfect
vergessen|Ich darf den Schlüssel nicht vergessen.|vergessen|base
kommen|Komm schnell!|Komm|command
kommen|Komm bitte nach Hause.|Komm|command
kommen|Kommen Sie herein.|Kommen|command
kommen|Kommen Sie aus Köln?|Kommen|present
kommen|Kommst du morgen?|Kommst|present
kommen|Ich käme gern.|käme|would
kommen|Er war zu spät gekommen.|gekommen|pluperfect
kommen|Er ist zu spät gekommen.|gekommen|perfect
kommen|Er kam zu spät.|kam|past
gehen|Geh nach Hause!|Geh|command
gehen|Geh bitte ans Telefon.|Geh|command
gehen|Nachdem er gegangen war, weinte sie.|gegangen|pluperfect
gehen|Das ginge auch.|ginge|would
gehen|Das würde auch gehen.|gehen|would
warten|Warte mal!|Warte|command
warten|Warte auf mich.|Warte|command
warten|Ich warte auf dich.|warte|present
warten|Warten Sie bitte hier.|Warten|command
öffnen|Öffne bitte das Fenster.|Öffne|command
öffnen|Öffne das Fenster.|Öffne|command
öffnen|Jemand hatte das Fenster geöffnet.|geöffnet|pluperfect
öffnen|Das Fenster war geöffnet worden.|geöffnet|pluperfect
lassen|Lass mich in Ruhe.|Lass|command
lassen|Lasst uns gehen.|Lasst|command
lassen|Er ließ die Tasche fallen.|ließ|past
lassen|Ich ließe das lieber.|ließe|would
fahren|Fahrt langsam!|Fahrt|command
fahren|Fahr langsam!|Fahr|command
fahren|Wir waren nach Köln gefahren.|gefahren|pluperfect
fahren|Wir sind nach Köln gefahren.|gefahren|perfect
sein|Sei bitte leise.|Sei|command
sein|Seid bitte leise.|Seid|command
sein|Seien Sie vorsichtig.|Seien|command
sein|Seid ihr müde?|Seid|present
sein|Ich war müde.|war|past
sein|Ich wäre gern dort.|wäre|would
sein|Ich war noch nie dort gewesen.|gewesen|pluperfect
sein|Ich bin dort gewesen.|gewesen|perfect
haben|Hab keine Angst.|Hab|command
haben|Habt bitte Geduld.|Habt|command
haben|Ich hab keine Zeit.|hab|present
haben|Ich hätte gern einen Tee.|hätte|would
haben|Ich hatte keine Zeit.|hatte|past
haben|Ich hatte keine Zeit gehabt.|gehabt|pluperfect
zeigen|Zeig mir dein Bild.|Zeig|command
zeigen|Zeigt mir bitte eure Bilder.|Zeigt|command
sagen|Sag mir die Wahrheit.|Sag|command
fragen|Frag deine Mutter.|Frag|command
hören|Hör mir zu.|Hör|command
machen|Macht euch keine Sorgen.|Macht|command
machen|Macht bitte das Licht aus.|Macht|command
machen|Das macht nichts.|macht|present
machen|Was würdest du machen?|machen|would
machen|Er würde das nie machen.|machen|would
machen|Er würde das gern machen können.|machen|base
machen|Wer hatte das gemacht?|gemacht|pluperfect
wissen|Wenn ich das wüsste!|wüsste|would
finden|Ich fände das schön.|fände|would
schreiben|Schreib mir bald.|Schreib|command
schreiben|Er hatte mir schon geschrieben.|geschrieben|pluperfect
sammeln|Sammle die Karten ein.|Sammle|command
entschuldigen|Entschuldigen Sie bitte.|Entschuldigen|command
aufstehen|Steh auf!|Steh auf|command
aufstehen|Steh endlich auf!|Steh auf|command
aufstehen|Er war früh aufgestanden.|aufgestanden|pluperfect
aufstehen|Ich würde gern später aufstehen.|aufstehen|would
anrufen|Ruf mich bitte an.|Ruf an|command
anrufen|Rufen Sie mich bitte an.|Rufen an|command
anrufen|Er ruft mich an.|ruft an|present
mitnehmen|Nimm den Schirm mit.|Nimm mit|command
mitnehmen|Nehmt den Schirm mit.|Nehmt mit|command
mitnehmen|Er nähme den Schirm mit.|nähme mit|would
sich beeilen|Beeil dich!|Beeil dich|command
sich setzen|Setz dich bitte.|Setz dich|command
sich setzen|Setzt euch!|Setzt euch|command
sich setzen|Setzen Sie sich bitte.|Setzen sich|command
können|Ich könnte dir helfen.|könnte|would
können|Ich konnte dir nicht helfen.|konnte|past
werden|Werde bloß nicht krank.|Werde|command
herausstechen|Der Turm raussticht.|raussticht|present
`;
const OPEN = `
machen|Mache gerade Kaffee.|Mache|
machen|Mache das später.|Mache|
machen|Macht Spaß.|Macht|present
machen|Macht nichts.|Macht|present
machen|Mach ich.|Mach|present
machen|Mach ich morgen.|Mach|present
machen|und mach das Licht aus|mach|
machen|Ich gehe rein und mach das Licht an.|mach|
glauben|Glaub schon.|Glaub|
glauben|Glaub ich nicht.|Glaub|present
finden|Find gut.|Find|
haben|Hab keine Zeit.|Hab|
haben|Hab gestern gekocht.|Hab|
kommen|Komm gleich wieder.|Komm|command
kommen|Kommt drauf an.|Kommt|present
kommen|Kommt bald der Bus?|Kommt|present
gehen|Geht klar.|Geht|present
gehen|Geht es dir gut?|Geht|present
halten|Halt so ein Gefühl.|Halt|
öffnen|Das Fenster war geöffnet.|geöffnet|
schließen|Die Küche war schon geschlossen.|geschlossen|
machen|Das würde gemacht.|gemacht|
nehmen|Nehmen Sie Zucker?|Nehmen|present
nehmen|Nehmen Sie Zucker|Nehmen|
warten|Warte schon eine Stunde.|Warte|
warten|Warten.|Warten|
kochen|Ich würde gern bleiben und kochen.|kochen|
sein|Sei es drum.|Sei|
sein|Es sei denn, es regnet.|sei|
arbeiten|Arbeite gerade zu Hause.|Arbeite|
suchen|Suche Wohnung in Köln.|Suche|
sich freuen|Freu mich auf morgen.|Freu mich|
hören|Hört sich gut an.|Hört|present
kaufen|Kauft Peter das Auto|Kauft|present
spielen|Spielt den ganzen Tag.|Spielt|
passen|Passt euch das?|Passt|present
arbeiten|Wir arbeiteten lange.|arbeiteten|past
klappern|Ich klapperte mit den Tassen.|klapperte|past
wissen|Weiß nicht.|Weiß|present
denken|Denk mir nichts dabei.|Denk|
treten|Tritt er zurück?|Tritt|
`;
const FRESH = `
danken|Danke dir!|Danke|
schicken|Schicke dir gleich den Link.|Schicke|
schicken|Schick dir gleich den Link.|Schick|
sagen|Sage dir Bescheid.|Sage|
sagen|Sag dir morgen Bescheid.|Sag|
anrufen|Rufe dich später an.|Rufe an|
anrufen|Ruf dich später an.|Ruf an|
schreiben|Schreibe dir morgen.|Schreibe|
glauben|Glaube dir kein Wort.|Glaube|
zeigen|Zeige dir jetzt die Küche.|Zeige|
bringen|Bringe dir einen Tee mit.|Bringe|
helfen|Helfe dir gern.|Helfe|present
geben|Gebe dir morgen Bescheid.|Gebe|present
kochen|Koche dir eine Suppe.|Koche|
kochen|Koch mir bitte eine Suppe.|Koch|command
lieben|Liebe dich!|Liebe|
treffen|Treffe dich um drei.|Treffe|present
fragen|Frag deine Mutter.|Frag|command
fragen|Frage dich später noch mal.|Frage|
sich beruhigen|Beruhige dich!|Beruhige dich|command
sich anschauen|Schau dir das an.|Schau dir an|command
anschauen|Schau dir das an.|Schau an|command
mitbringen|Bring dir was Schönes mit.|Bring mit|
sich überlegen|Überleg dir was.|Überleg dir|command
abholen|Hole dich um acht ab.|Hole ab|
holen|Hole dir gleich einen Stuhl.|Hole|
holen|Hol dir einen Stuhl.|Hol|command
vermissen|Vermisse dich so sehr.|Vermisse|
besuchen|Besuche dich im Sommer.|Besuche|
wünschen|Wünsche dir viel Glück.|Wünsche|
hören|Höre dich kaum.|Höre|
verstehen|Verstehe dich gut.|Verstehe|
leihen|Leihe dir mein Rad.|Leihe|
reparieren|Repariere dein Rad morgen.|Repariere|
machen|Mach deine Aufgaben.|Mach|command
merken|Merk dir die Nummer.|Merk|command
sich merken|Merk dir die Nummer.|Merk dir|command
sich melden|Melde dich bald.|Melde dich|command
melden|Melde dich bald.|Melde|command
sich konzentrieren|Konzentriere dich!|Konzentriere dich|command
geben|Gib dir Mühe.|Gib|command
nehmen|Nimm dir Zeit.|Nimm|command
sich vorstellen|Stell dir das mal vor.|Stell dir vor|command
antworten|Antworte mir bitte.|Antworte|command
antworten|Antworte dir morgen.|Antworte|
aufmachen|Macht mal die Tür auf.|Macht auf|
aufmachen|Macht bitte die Tür auf.|Macht auf|command
haben|Haben Sie bitte Geduld.|Haben|command
haben|Haben Sie bitte einen Stift?|Haben|present
wissen|Wissen Sie das?|Wissen|present
bleiben|Bleib hier.|Bleib|command
bleiben|Bleibt alle hier!|Bleibt|command
bleiben|Bleibt alles beim Alten.|Bleibt|present
bleiben|Er blieb zu Hause.|blieb|past
bleiben|Er war zu Hause geblieben.|geblieben|pluperfect
bleiben|Ich bliebe gern.|bliebe|would
trinken|Trink nicht so viel.|Trink|command
trinken|Trinkt ihr Tee?|Trinkt|present
trinken|Trinken Sie mehr Wasser!|Trinken|command
trinken|Wir hatten zu viel getrunken.|getrunken|pluperfect
trinken|Ich tränke jetzt gern einen Tee.|tränke|would
laufen|Lauf!|Lauf|command
laufen|Lauft nicht so schnell.|Lauft|command
laufen|Läuft gut.|Läuft|present
laufen|Sie waren um den See gelaufen.|gelaufen|pluperfect
tragen|Trag mal den Koffer.|Trag|command
tragen|Trage heute Blau.|Trage|
tragen|Den Koffer trage ich.|trage|present
bringen|Bring das Glas in die Küche.|Bring|command
bringen|Bringt das was?|Bringt|present
bringen|Bringt bitte Kuchen mit.|Bringt|command
bringen|Das brächte uns nicht weiter.|brächte|would
denken|Denk bitte an den Schlüssel.|Denk|command
denken|Denk an den Schlüssel.|Denk|command
denken|Ich dachte an dich.|dachte|past
denken|Wer hätte das gedacht?|gedacht|would
machen|Ich hätte das anders gemacht.|gemacht|would
gehen|Ich wäre gern gegangen.|gegangen|would
warten|Hätten wir gewartet, wäre alles gut.|gewartet|would
ankommen|Der Zug wäre pünktlich angekommen.|angekommen|would
bauen|Das wäre nie gebaut worden.|gebaut|would
schließen|Der Laden wäre jetzt geschlossen.|geschlossen|
warten|Ich hätte warten müssen.|warten|base
warten|Er hatte gewartet.|gewartet|pluperfect
schlafen|Schlaf gut.|Schlaf|command
schlafen|Schlaft gut.|Schlaft|command
schlafen|Schläft er schon?|Schläft|present
schlafen|Er hatte schlecht geschlafen.|geschlafen|pluperfect
schlafen|Ich würde am liebsten schlafen.|schlafen|would
werfen|Wirf den Ball!|Wirf|command
treffen|Triff mich am Bahnhof.|Triff|command
treffen|Wir treffen uns am Bahnhof.|treffen|present
treffen|Wir hatten uns am Bahnhof getroffen.|getroffen|pluperfect
putzen|Putz dir die Zähne.|Putz|command
putzen|Putzt euch die Zähne.|Putzt|command
putzen|Er putzt die Küche.|putzt|present
putzen|Die Küche war frisch geputzt.|geputzt|
putzen|Die Küche wurde geputzt.|geputzt|perfect
antworten|Antworte mir.|Antworte|command
antworten|Antworten Sie mir.|Antworten|command
antworten|Ich antworte dir morgen.|antworte|present
erzählen|Erzähl mal!|Erzähl|command
erzählen|Erzähle später mehr.|Erzähle|
erzählen|Er hatte nichts erzählt.|erzählt|pluperfect
reden|Rede nicht so laut.|Rede|command
reden|Rede mit ihr!|Rede|command
atmen|Atme tief ein.|Atme|command
atmen|Atmen Sie tief ein.|Atmen|command
ändern|Ändere nichts.|Ändere|command
ändern|Das ändert nichts.|ändert|present
klingeln|Klingle bei mir.|Klingle|command
klingeln|Es klingelt.|klingelt|present
fliegen|Der Vogel war weggeflogen.|geflogen|
fliegen|Der Vogel war über den See geflogen.|geflogen|pluperfect
fliegen|Flieg vorsichtig.|Flieg|command
passieren|Was war passiert?|passiert|pluperfect
passieren|Was ist passiert?|passiert|perfect
passieren|Was passiert hier?|passiert|present
verlieren|Ich hatte den Ring verloren.|verloren|pluperfect
verlieren|Alles war verloren.|verloren|
verlieren|Verlier nicht den Mut.|Verlier|command
bekommen|Ich würde das nie bekommen.|bekommen|would
bekommen|Ich hatte nichts bekommen.|bekommen|pluperfect
bekommen|Wir bekommen Besuch.|bekommen|present
einkaufen|Kauf bitte Milch ein.|Kauf ein|command
einkaufen|Wir hatten schon eingekauft.|eingekauft|pluperfect
einkaufen|Ich kaufe morgen ein.|kaufe ein|present
zumachen|Mach das Fenster zu.|Mach zu|command
zumachen|Macht das Fenster bitte zu.|Macht zu|command
zumachen|Machen Sie bitte das Fenster zu.|Machen zu|command
zumachen|Würdest du das Fenster zumachen?|zumachen|would
ausmachen|Das macht mir nichts aus.|macht aus|present
aufhören|Hör auf!|Hör auf|command
aufhören|Hört auf damit!|Hört auf|
aufhören|Hört das nie auf?|Hört auf|present
aufpassen|Pass auf!|Pass auf|command
aufpassen|Passt bitte auf.|Passt auf|command
aufpassen|Ich pass auf.|pass auf|present
umziehen|Wir waren nach Köln umgezogen.|umgezogen|pluperfect
einschlafen|Das Kind war eingeschlafen.|eingeschlafen|pluperfect
einschlafen|Schlaf bloß nicht ein.|Schlaf ein|command
ankommen|Der Zug war pünktlich angekommen.|angekommen|pluperfect
ankommen|Komm gut an.|Komm an|command
sich ausruhen|Ruh dich aus.|Ruh dich aus|command
sich ausruhen|Ruht euch aus.|Ruht euch aus|command
sich ausruhen|Ich ruhe mich aus.|ruhe mich aus|present
sich erinnern|Erinnerst du dich?|Erinnerst dich|present
sich erinnern|Ich erinnere mich.|erinnere mich|present
müssen|Ich müsste lernen.|müsste|would
müssen|Ich musste lernen.|musste|past
wollen|Ich wollte lernen.|wollte|past
sollen|Du solltest lernen.|solltest|past
mögen|Ich möchte lernen.|möchte|would
dürfen|Wir durften bleiben.|durften|past
werden|Es wurde dunkel.|wurde|past
werden|Es war dunkel geworden.|geworden|pluperfect
werden|Es würde dunkel werden.|werden|would
singen|Sing ein Lied.|Sing|command
singen|Singt jemand mit?|Singt|present
singen|Er sänge lieber.|sänge|would
singen|Oma hatte immer gern gesungen.|gesungen|pluperfect
kochen|Koch heute etwas Warmes.|Koch|
kochen|Kocht Opa heute?|Kocht|present
kochen|Kocht die Nudeln acht Minuten.|Kocht|
kochen|Kochen Sie die Nudeln acht Minuten.|Kochen|command
kochen|Wer würde denn sonst kochen?|kochen|would
kochen|Die Suppe hatte zu lange gekocht.|gekocht|pluperfect
steigen|Steig auf den Turm.|Steig|command
steigen|Die Preise waren gestiegen.|gestiegen|pluperfect
steigen|Die Preise sind gestiegen.|gestiegen|perfect
legen|Leg den Stift weg.|Leg|command
legen|Legt den Stift auf den Tisch!|Legt|command
legen|Legt sie den Stift weg?|Legt|present
spielen|Spiel leiser!|Spiel|command
spielen|Spielt leiser!|Spielt|
spielen|Spielen Sie Klavier?|Spielen|present
spielen|Die Kinder würden gern spielen.|spielen|would
spielen|Wir hatten den ganzen Tag gespielt.|gespielt|pluperfect
lernen|Lern die Wörter!|Lern|command
lernen|Wenn du mehr lernen würdest!|lernen|would
lernen|Ich hatte nie richtig gelernt.|gelernt|pluperfect
rufen|Ruf die Polizei!|Ruf|command
rufen|Ruft die Polizei!|Ruft|
rufen|Mama ruft.|ruft|present
bauen|Baut euch ein Haus.|Baut|command
bauen|Das Haus war gut gebaut.|gebaut|
bauen|Das Haus war vor Jahren gebaut worden.|gebaut|pluperfect
waschen|Wasch dir die Hände.|Wasch|command
waschen|Wascht euch die Hände.|Wascht|command
waschen|Wäscht du heute?|Wäscht|present
waschen|Ich hatte die Jacke schon gewaschen.|gewaschen|pluperfect
schneiden|Schneide das Brot.|Schneide|command
schneiden|Ich schneide das Brot.|schneide|present
schneiden|Schneiden Sie die Zwiebel klein.|Schneiden|command
rechnen|Rechne noch mal nach.|Rechne nach|command
rechnen|Rechnen Sie mit Regen.|Rechnen|command
feiern|Feiert schön!|Feiert|
feiern|Wir hatten lange gefeiert.|gefeiert|pluperfect
feiern|Wir würden gern feiern.|feiern|would
wachsen|Der Baum war schnell gewachsen.|gewachsen|pluperfect
sterben|Mein Opa war früh gestorben.|gestorben|pluperfect
sterben|Er stürbe lieber.|stürbe|would
beginnen|Der Film hatte schon begonnen.|begonnen|pluperfect
beginnen|Der Film hat schon begonnen.|begonnen|perfect
beginnen|Beginnt der Film bald?|Beginnt|present
verstehen|Ich hatte das falsch verstanden.|verstanden|pluperfect
verstehen|Versteh mich nicht falsch.|Versteh|command
verstehen|Verstehen Sie mich?|Verstehen|present
besuchen|Besucht uns bald wieder!|Besucht|
besuchen|Besuch deine Oma.|Besuch|command
besuchen|Ich hatte Oma besucht.|besucht|pluperfect
besuchen|Ich habe Oma besucht.|besucht|perfect
verkaufen|Das Auto war schon verkauft.|verkauft|
verkaufen|Das Auto ist verkauft worden.|verkauft|perfect
losfahren|Fahr endlich los!|Fahr los|command
losfahren|Der Bus war schon losgefahren.|losgefahren|pluperfect
losfahren|Der Bus führe erst später los.|führe los|would
anfangen|Fang bitte an.|Fang an|command
anfangen|Fangt schon mal an.|Fangt an|command
anfangen|Fangen Sie an!|Fangen an|command
anfangen|Der Regen hatte angefangen.|angefangen|pluperfect
abholen|Hol mich bitte ab.|Hol ab|command
abholen|Holt mich jemand ab?|Holt ab|present
abholen|Ich würde dich abholen.|abholen|would
zuhören|Hör gut zu.|Hör zu|command
zuhören|Hört bitte zu.|Hört zu|command
sich anziehen|Zieh dich warm an.|Zieh dich an|command
sich anziehen|Zieht euch warm an.|Zieht euch an|command
sich anziehen|Sie hatte sich warm angezogen.|sich angezogen|pluperfect
lösen|Das ist klug gelöst.|gelöst|
lösen|Das Rätsel ist gelöst.|gelöst|
lösen|Das Rätsel ist gelöst worden.|gelöst|perfect
lösen|Er hat das Rätsel gelöst.|gelöst|perfect
schließen|Der Laden ist geschlossen.|geschlossen|
schließen|Der Laden muss geschlossen sein.|geschlossen|
schließen|Der Laden hat geschlossen.|geschlossen|perfect
öffnen|Die Fenster sind geöffnet.|geöffnet|
interessieren|Wir sind sehr interessiert.|interessiert|
kochen|Die Eier sind gekocht.|gekocht|
entstehen|Hier ist ein Park entstanden.|entstanden|perfect
wachsen|Der Baum ist schnell gewachsen.|gewachsen|perfect
ankommen|Der Zug ist angekommen.|angekommen|perfect
zurückkehren|Sie sind gestern zurückgekehrt.|zurückgekehrt|perfect
auftreten|Die Band ist hier aufgetreten.|aufgetreten|perfect
auswandern|Seine Tante ist ausgewandert.|ausgewandert|perfect
aufrollen|Der Teppich ist aufgerollt.|aufgerollt|
einweichen|Die Bohnen sind eingeweicht.|eingeweicht|
erhalten|Wir lassen den Zaun offen und erhalten damit die Ruhe.|erhalten|
erhalten|Wir lassen den Zaun offen und erhalten die Ruhe.|erhalten|
erhalten|Der alte Turm bleibt erhalten.|erhalten|
erhalten|Der alte Turm soll erhalten bleiben.|erhalten|
erhalten|Wir wollen den Turm erhalten.|erhalten|base
erhalten|Sie hat einen Brief erhalten.|erhalten|perfect
gehen|Wir lassen alles liegen und gehen.|gehen|
putzen|Ich muss einkaufen und putzen.|putzen|base
bebauen|Die mit Hütten bebaute Insel ist klein.|bebaute|
bebauen|Die bebaute Insel ist klein.|bebaute|
bebauen|Auf der dicht bebauten Insel ist es laut.|bebauten|
renovieren|Renovierte Häuser sind teuer.|Renovierte|
renovieren|Wir wohnen in einem frisch renovierten Haus.|renovierten|
renovieren|Das renovierte alte Haus ist schön.|renovierte|
renovieren|Der Nachbar renovierte Häuser.|renovierte|past
besuchen|Anna besuchte Freunde.|besuchte|past
besuchen|Sie besuchte Freunde in Köln.|besuchte|past
besuchen|Die viel besuchte Stadt ist laut.|besuchte|
besuchen|Ich besuchte Freunde.|besuchte|past
verkaufen|Viele verkaufte Karten waren falsch.|verkaufte|
erzählen|Ich mag gut erzählte Geschichten.|erzählte|
erzählen|Die von Opa erzählte Geschichte war lang.|erzählte|
erzählen|In der Küche erzählte Opa Geschichten.|erzählte|past
erzählen|Der Freund meiner Oma erzählte Witze.|erzählte|past
verkaufen|Gestern verkaufte Anna Blumen.|verkaufte|past
verkaufen|Die Firma verkaufte Autos.|verkaufte|past
verkaufen|Die Kinder verkauften Blumen.|verkauften|past
verkaufen|Wegen der verkauften Karten gab es Streit.|verkauften|
warten|Warten Sie hier.|Warten|command
warten|Sonst warten Sie lange.|warten|
putzen|Er lässt uns kochen und putzen.|putzen|
putzen|Lass uns kochen und putzen.|putzen|base
bezahlen|Der Mann bezahlte das Bier.|bezahlte|past
bezahlen|Das von Anna bezahlte Bier schmeckt.|bezahlte|
kriegen|Jetzt kriegen Sie den Schlüssel.|kriegen|
kriegen|Dann kriegen Sie den Schlüssel.|kriegen|
kriegen|Wenn Sie klingeln, kriegen Sie den Schlüssel.|kriegen|
nehmen|Jetzt nehmen Sie den Bus.|nehmen|
nehmen|Nehmen Sie den Bus.|Nehmen|command
öffnen|Öffnen Sie die Tür!|Öffnen|command
`;
const ES = `
hablar|Hablad más despacio.|Hablad|command
hablar|No hables tan rápido.|hables|command
hablar|No hablen tan rápido.|hablen|command
hablar|Quiero que hables con él.|hables|subjunctive
hablar|No quiero que hables.|hables|subjunctive
hablar|Habla muy bien.|Habla|present
hablar|Hemos hablado mucho.|hablado|perfect
hacer|Haz la cama.|Haz|command
hacer|¿Qué haces?|haces|present
venir|Ven a casa.|Ven|command
venir|Viene a casa.|Viene|present
poner|Pon la mesa.|Pon|command
salir|Sal de aquí.|Sal|command
tener|Ten cuidado.|Ten|command
tener|Tiene cuidado.|Tiene|present
mirar|Mira, un loro.|Mira|command
mirar|Mira la tele.|Mira|present
comer|No comas eso.|comas|command
comer|Cuando comas, avisa.|comas|subjunctive
decir|Di la verdad.|Di|
comer|Comed despacio.|Comed|command
comer|Comía despacio.|Comía|imperfect
`;
let left = 0, n = 0, split = 0;
const wrong = [], parse = t => t.trim().split('\n').map(l => l.split('|'));
function box(lang, [base, line, word], k) {
  const words = line.split(' '), cues = (k ? [words.slice(0, k), words.slice(k)] : [words]).map((w, i) => [i * 2, i * 2 + 1.9, w.join(' ')]), track = { lang, cues }, seen = { content_id: 'v', ext_ver: '0.92.0' };
  const whole = LombLines.join(cues.map((c, i) => ({ text: c[2], s: c[0], i, at: '', x: seen, track })), lang).map(x => x.text), bar = LombBar.create(lang, base, '', [], data[lang], '', genders[lang]);
  const parts = word.toLowerCase().split(' '), out = [];
  for (const text of whole) { const all = LombHeard.words(text).map(w => w.toLowerCase()), at = []; let from = 0; for (const p of parts) { const i = all.indexOf(p, from); if (i < 0) break; at.push(i); from = i + 1; } if (at.length === parts.length) out.push(bar.hit(word.toLowerCase(), all, at, true, '', text)?.box || ''); }
  return out.filter(Boolean).join();
}
for (const [name, lang, text] of [['clear', 'de', CLEAR], ['open', 'de', OPEN], ['fresh', 'de', FRESH], ['es', 'es', ES]]) for (const x of parse(text)) {
  const want = x[3], got = box(lang, x, 0); n++;
  if (got !== want) { if (!got) { left++; if (name !== 'fresh') wrong.push(`${x[1]} (${x[2]}): empty, not ${want}`); else if (Deno.args[0]) console.log('empty', x[1], want); } else wrong.push(`${name}: ${x[1]} (${x[2]}): ${got}, not ${want || 'open'}`); }
  // Cut in two captions: the same, or less where a caption ends.
  for (let k = 1; k < x[1].split(' ').length; k++) { split++; const g2 = box(lang, x, k); if (g2 !== got) wrong.push(`${x[1]} (${x[2]}), cut after ${k}: ${g2}, whole: ${got}`); }
}
console.log(`${n} sentences, ${split} times cut in two: ${wrong.length} wrong, ${left} empty that could be filled`);
if (wrong.length) { console.log(wrong.join('\n')); Deno.exit(1); }
