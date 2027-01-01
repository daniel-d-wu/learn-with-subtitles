// deno run --allow-read tools/test_verb_persons.js
// Who does it (dashboard/verb_person.js): sentences of our own, whole and split over two captions. A wrong box is worse than an empty one.
// CLEAR says who, OPEN doesn't, or can be read in two ways: no box. FRESH was written after the rules; what stays empty there is only counted.
for (const p of ['extension/core/heard', 'extension/core/sentences', 'dashboard/lines', 'dashboard/family', 'dashboard/noun_case', 'dashboard/verb_forms', 'dashboard/verb_person', 'dashboard/forms_bar']) await import('../' + p + '.js');
const load = l => { const d = JSON.parse(Deno.readTextFileSync(`dashboard/data/bar_${l}.json`)); return { ...d, same: new Set(d.same), none: new Set((d.none || '').split(' ')), other: new Set(d.other) }; };
const data = { de: load('de'), es: load('es') }, genders = Object.fromEntries(['de', 'es'].map(l => [l, JSON.parse(Deno.readTextFileSync(`dashboard/data/genders_${l}.json`)).words]));
// verb | sentence | the words of the verb | who
const CLEAR = `
machen|Ich mache das morgen.|mache|ich
machen|Das mache ich morgen.|mache|ich
machen|Was machst du da?|machst|du
machen|Du machst das gut.|machst|du
machen|Was machen Sie beruflich?|machen|Sie
machen|Wenn Sie das machen, wird es teuer.|machen|Sie
machen|Morgen machen sie einen Ausflug.|machen|sie
machen|Er macht das Licht aus.|macht|er
machen|Sie macht das Licht aus.|macht|er
machen|Es macht Spaß.|macht|er
machen|Das macht Spaß.|macht|er
machen|Man macht das so.|macht|er
machen|Wer macht das?|macht|er
machen|Der Regen macht mich müde.|macht|er
machen|Meine Schwester macht Musik.|macht|er
machen|Wir machen eine Pause.|machen|wir
machen|Was machen wir jetzt?|machen|wir
machen|Was macht ihr heute?|macht|ihr
machen|Ihr macht das toll.|macht|ihr
machen|Die Kinder machen Lärm.|machen|sie
machen|Alle machen mit.|machen|sie
machen|Ich habe das gemacht.|gemacht|ich
machen|Hast du das gemacht?|gemacht|du
machen|Was haben Sie gemacht?|gemacht|Sie
machen|Er hat das gemacht.|gemacht|er
machen|Wir haben das zusammen gemacht.|gemacht|wir
machen|Habt ihr das gemacht?|gemacht|ihr
machen|Die Kinder haben Lärm gemacht.|gemacht|sie
machen|Ich will das machen.|machen|ich
machen|Kannst du das machen?|machen|du
machen|Können Sie das machen?|machen|Sie
machen|Wir müssen das machen.|machen|wir
machen|Morgen werde ich das machen.|machen|ich
machen|Ich würde das machen.|machen|ich
machen|Mach das Licht an!|Mach|du
machen|Machen Sie bitte das Licht an.|Machen|Sie
nehmen|Nimm den Bus.|Nimm|du
nehmen|Nehmt den Bus.|Nehmt|ihr
nehmen|Nehmen Sie den Bus.|Nehmen|Sie
nehmen|Ihr nehmt den Bus.|nehmt|ihr
nehmen|Sie nimmt den Bus.|nimmt|er
nehmen|Ich nahm den Bus.|nahm|ich
nehmen|Er nahm den Bus.|nahm|er
nehmen|Wir nahmen den Bus.|nahmen|wir
nehmen|Die Leute nahmen den Bus.|nahmen|sie
nehmen|Du nahmst den Bus.|nahmst|du
nehmen|Ich nähme lieber Tee.|nähme|ich
kommen|Anna kommt später.|kommt|er
kommen|Wann kommt der Zug?|kommt|er
kommen|Weil der Zug nicht kommt, laufe ich.|kommt|er
kommen|Weil sie ohne Anna nicht kommen, essen wir allein.|kommen|sie
kommen|Ich weiß, dass du kommst.|kommst|du
kommen|Der Mann, der gerade kommt, ist mein Onkel.|kommt|er
kommen|Die Leute, die morgen kommen, sind nett.|kommen|sie
kommen|Wenn ihr kommt, kochen wir.|kommt|ihr
kommen|Kommt ihr morgen?|kommt|ihr
kommen|Kommt deine Oma?|kommt|er
kommen|Wir sind zu spät gekommen.|gekommen|wir
kommen|Ich glaube er kommt später|kommt|er
glauben|Ich glaube er kommt später|glaube|ich
sein|Ich bin müde.|bin|ich
sein|Du bist müde.|bist|du
sein|Die Suppe ist kalt.|ist|er
sein|Seid ihr müde?|Seid|ihr
sein|Wir waren müde.|waren|wir
sein|Gestern war es kalt.|war|er
sein|Die Nudeln sind kalt.|sind|sie
haben|Ich hatte Hunger.|hatte|ich
haben|Habt ihr Hunger?|Habt|ihr
haben|Mein Bruder hatte Hunger.|hatte|er
lesen|Was liest du?|liest|du
lesen|Sie liest gern.|liest|er
reisen|Du reist viel.|reist|du
reisen|Opa reist viel.|reist|er
aufstehen|Ich stehe um sechs auf.|stehe auf|ich
aufstehen|Meine Eltern stehen um sechs auf.|stehen auf|sie
aufstehen|Steh endlich auf!|Steh auf|du
sich freuen|Ich freue mich.|freue mich|ich
sich freuen|Freust du dich?|Freust dich|du
sich freuen|Wir freuen uns.|freuen uns|wir
bellen|Ihr Hund bellt.|bellt|er
warten|Ich hätte gewartet.|gewartet|ich
warten|Der Hund hatte gewartet.|gewartet|er
können|Ich kann das.|kann|ich
können|Anna kann das.|kann|er
können|Könnt ihr das?|Könnt|ihr
wollen|Die Katze will raus.|will|er
`;
const OPEN = `
kommen|Weil sie nicht kommen, essen wir allein.|kommen|
machen|Sie machen das gut.|machen|
machen|wann machen sie das|machen|
machen|Kann das morgen machen.|machen|
machen|Und konnte das nicht machen.|machen|
machen|Das muss gemacht werden.|gemacht|
machen|Ich werde das gemacht bekommen.|gemacht|
machen|Das Bett wird gemacht.|gemacht|
machen|Ich versuche, das zu machen.|machen|
machen|Er lässt mich das machen.|machen|
machen|Ich lasse ihn das machen.|machen|
machen|Das macht ihr Angst.|macht|
machen|Ich und meine Freunde machen Musik.|machen|wir
machen|Du und ich machen Musik.|machen|wir
machen|Anna und ich haben Musik gemacht.|gemacht|wir
machen|Die Kinder machen Sie müde.|machen|
machen|Und macht das Licht aus.|macht|
machen|Musik machen ist schön.|machen|
machen|Hat das gut gemacht.|gemacht|
machen|Hab das schon gemacht.|gemacht|
machen|Kannst das machen.|machen|
kommen|Sie kommen morgen.|kommen|
kommen|Kommen morgen wieder.|Kommen|
kommen|sie kommen morgen|kommen|
kommen|Ich glaube Anna kommt später|kommt|
kommen|Komme gleich.|Komme|
sein|Sie sind müde.|sind|
sein|Bin müde.|Bin|
sein|War müde.|War|
sein|Und war müde.|war|
gefallen|Das gefällt ihr.|gefällt|er
gefallen|Ihr gefällt das.|gefällt|er
geben|Gebt ihr den Schlüssel.|Gebt|
essen|Essen ist fertig.|Essen|
fragen|Ich werde gefragt.|gefragt|
fragen|Ich bin gefragt worden.|gefragt|
warten|Und warten auf den Bus.|warten|
warten|Warten auf den Bus.|Warten|
`;
const FRESH = `
abholen|Und sie holt euch um acht ab.|holt ab|er
besuchen|Aber sie besucht euch bestimmt bald.|besucht|er
merken|Und das merkt euch bitte gut!|merkt|
besuchen|Ich freue mich, wenn ihr kommt und sie besucht.|besucht|
mitkommen|Du und Anna kommt mit.|kommt mit|ihr
abholen|Und meine Mutter holt euch ab.|holt ab|er
abholen|Aber der Lehrer holt euch ab.|holt ab|er
kochen|Ich helfe ihr und Papa kocht.|kocht|er
machen|Er hilft ihr und der Hund macht Lärm.|macht|er
machen|Wenn ihr Musik hört und die Übung macht, lernt ihr viel.|macht|
machen|Ich weiß, was ihr lest und wann ihr die Übung macht.|macht|ihr
machen|Ich hoffe, dass ihr kommt und die Arbeit macht.|macht|
machen|ihr das lest und die Übung macht|macht|
merken|Ich will, dass ihr zuhört und euch die Regel merkt.|merkt|
machen|Was macht ihr heute Abend?|macht|ihr
machen|Was macht ihr Vater?|macht|
machen|Was macht ihr große Angst?|macht|er
machen|Dann machen sie die Aufgaben.|machen|sie
machen|Dann machen Sie die Aufgaben.|machen|
machen|dann machen sie die aufgaben|machen|
zumachen|Morgen machen sie den Laden zu.|machen zu|sie
machen|Mein Vater und ich machen Pizza.|machen|wir
machen|Ich und mein Vater machen Pizza.|machen|wir
machen|Mit meinem Vater kann ich Pizza machen.|machen|ich
machen|Der Vater kocht und ich mache Musik.|mache|ich
machen|Wir spielen und ich mache Musik.|mache|ich
kommen|Du und Anna kommt mit.|kommt|ihr
kommen|Anna und du kommt mit.|kommt|ihr
kommen|Er bleibt und du kommst mit.|kommst|du
kaufen|Wo hast du denn gestern den Kuchen gekauft?|gekauft|du
backen|Hat er denn einen Kuchen gebacken?|gebacken|er
machen|Was machst du denn da?|machst|du
machen|Was macht ihr denn heute?|macht|ihr
bleiben|Ich gehe, denn du bleibst.|bleibst|du
bleiben|Gehst du, denn er bleibt?|bleibt|er
kaufen|sie hat ein Fahrrad das haben wir gekauft|gekauft|
kaufen|er hat ein Auto die haben sie gekauft|gekauft|
merken|Wenn ihr gut zuhört und euch das merkt, hilft es.|merkt|
merken|Wenn ihr das hört und euch das merkt, ist es gut.|merkt|
einprägen|Wenn ihr das lest und euch das einprägt, ist es gut.|einprägt|
einprägen|Ich will, dass ihr euch das einprägt.|einprägt|ihr
einprägen|Ich will, dass er sich das einprägt.|einprägt|er
machen|Das macht euch Spaß.|macht|er
kaufen|Was kauft ihr den Kindern?|kauft|ihr
kochen|Kocht ihr heute Nudeln?|Kocht|ihr
sagen|Er sagte, er hätte das Buch gelesen und nichts gesagt.|gesagt|
kaufen|Heute kaufe ich Brot.|kaufe|ich
kaufen|Mein Vater kauft Brot.|kauft|er
kaufen|Kauft ihr Brot?|Kauft|ihr
kaufen|Warum kaufst du kein Brot?|kaufst|du
kaufen|Die Nachbarn kaufen Brot.|kaufen|sie
kaufen|Haben Sie das Brot gekauft?|gekauft|Sie
kaufen|Gestern haben meine Eltern Brot gekauft.|gekauft|sie
kaufen|Ob sie Brot gekauft haben, weiß ich nicht.|gekauft|sie
kaufen|Ob Sie Brot gekauft haben, weiß ich nicht.|gekauft|Sie
kaufen|Der Mann kaufte Brot.|kaufte|er
kaufen|Den Mantel kaufte meine Mutter.|kaufte|er
kaufen|Den Mantel kaufte ich.|kaufte|ich
kaufen|Den Mantel kauften wir.|kauften|wir
kaufen|Die Schuhe haben wir gekauft.|gekauft|wir
kaufen|Die Schuhe wurden gekauft.|gekauft|
kaufen|Die Schuhe hat Anna gekauft.|gekauft|er
kaufen|Die Schuhe hatte ich gekauft.|gekauft|ich
kaufen|Ich dachte, er hätte Brot gekauft.|gekauft|er
kaufen|Ihr habt Brot gekauft.|gekauft|ihr
kaufen|Sie haben Brot gekauft.|gekauft|
kaufen|Dann haben sie Brot gekauft.|gekauft|sie
kaufen|Ihre Kinder kaufen Brot.|kaufen|sie
kaufen|Ihr Mann kauft Brot.|kauft|er
kaufen|Ihr kauft Brot.|kauft|ihr
kaufen|Das kauft ihr nicht.|kauft|
kaufen|Ich kaufe und er kocht.|kaufe|ich
kochen|Ich kaufe und er kocht.|kocht|er
kochen|Ich kaufe ein und koche.|koche|
kochen|Wer kocht heute?|kocht|er
kochen|Heute kocht Papa.|kocht|er
kochen|Papa und Mama kochen.|kochen|
kochen|Mama will heute nicht kochen.|kochen|er
kochen|Ihr wollt kochen?|kochen|ihr
kochen|Kann Oma gut kochen?|kochen|er
kochen|Kochen Sie gern?|Kochen|Sie
kochen|Kochen Sie das Wasser.|Kochen|Sie
kochen|Gemeinsam kochen macht Spaß.|kochen|
kochen|Wir haben gekocht, sie haben gegessen.|gekocht|wir
essen|Wir haben gekocht, sie haben gegessen.|gegessen|sie
essen|Der Hund hat die Wurst gegessen.|gegessen|er
essen|Iss die Wurst!|Iss|du
essen|Die Wurst isst der Hund.|isst|er
essen|Was isst du?|isst|du
essen|Was isst er?|isst|er
essen|Möchten Sie etwas essen?|essen|Sie
essen|Möchte jemand etwas essen?|essen|er
essen|Viele Leute essen kein Fleisch.|essen|sie
essen|Viele essen kein Fleisch.|essen|sie
essen|Manche Leute aßen Fisch.|aßen|sie
essen|Man kann das essen.|essen|er
essen|Das kann man essen.|essen|er
essen|Das kann nicht jeder essen.|essen|er
schlafen|Das Baby schläft.|schläft|er
schlafen|Schläft das Baby?|Schläft|er
schlafen|Wenn das Baby schläft, lesen wir.|schläft|er
lesen|Wenn das Baby schläft, lesen wir.|lesen|wir
schlafen|Schlaf gut!|Schlaf|du
schlafen|Schlaft gut!|Schlaft|ihr
schlafen|Schlafen Sie gut!|Schlafen|Sie
schlafen|Ich konnte nicht schlafen.|schlafen|ich
schlafen|Konntest du schlafen?|schlafen|du
schlafen|Die Gäste konnten nicht schlafen.|schlafen|sie
schlafen|Habe schlecht geschlafen.|geschlafen|
schlafen|Hat jemand geschlafen?|geschlafen|er
schlafen|Die Katzen schliefen im Korb.|schliefen|sie
schlafen|Im Korb schliefen zwei Katzen.|schliefen|sie
schlafen|Die Katze, die im Korb schläft, heißt Mimi.|schläft|er
schlafen|Die Katzen, die im Korb schlafen, sind alt.|schlafen|sie
heißen|Wie heißt du?|heißt|du
heißen|Wie heißen Sie?|heißen|Sie
heißen|Wie heißt ihr Hund?|heißt|er
heißen|Wie heißt das?|heißt|er
heißen|Wie heißt ihr?|heißt|ihr
wissen|Weißt du das?|Weißt|du
wissen|Ich weiß das nicht.|weiß|ich
wissen|Keiner weiß das.|weiß|er
wissen|Wissen Sie das?|Wissen|Sie
wissen|Wusstet ihr das?|Wusstet|ihr
wissen|Die meisten wissen das.|wissen|
sein|Das sind meine Schuhe.|sind|sie
sein|Wo seid ihr?|seid|ihr
sein|Wo sind meine Schuhe?|sind|sie
sein|Wo sind Sie?|sind|Sie
sein|Wo sind sie denn?|sind|sie
sein|Das wäre schön.|wäre|er
sein|Wärst du so nett?|Wärst|du
sein|Alle sind da.|sind|sie
sein|Wir alle sind da.|sind|wir
sein|Ihr seid alle da.|seid|ihr
sein|Es sind noch Plätze frei.|sind|sie
haben|Die Firma hat Geld.|hat|er
haben|Hat die Firma Geld?|Hat|er
haben|Und hat Geld.|hat|
haben|Wenn die Firma Geld hat, baut sie.|hat|er
bauen|Wenn die Firma Geld hat, baut sie.|baut|er
haben|Was hast du da?|hast|du
haben|Hätten Sie kurz Zeit?|Hätten|Sie
haben|Hätte ich nur Zeit!|Hätte|ich
abholen|Ich hole die Kinder ab.|hole ab|ich
abholen|Holst du die Kinder ab?|Holst ab|du
abholen|Oma holt die Kinder ab.|holt ab|er
abholen|Die Kinder holt Oma ab.|holt ab|er
abholen|Wer holt die Kinder ab?|holt ab|er
abholen|Die Kinder werden abgeholt.|abgeholt|
abholen|Hol die Kinder ab!|Hol ab|du
abholen|Um die Kinder abzuholen, fahre ich los.|abzuholen|
abholen|Ich muss los, die Kinder abholen.|abholen|
sich setzen|Setzen Sie sich.|Setzen sich|Sie
sich setzen|Setzt euch!|Setzt euch|ihr
sich setzen|Der Mann setzt sich.|setzt sich|er
sich setzen|Die Männer setzen sich.|setzen sich|sie
sich setzen|Darf ich mich setzen?|mich setzen|ich
gehen|Gehen wir!|Gehen|wir
gehen|Wie geht es dir?|geht|er
gehen|Wie geht es Ihnen?|geht|er
gehen|Mir geht es gut.|geht|er
gehen|Jetzt gehen die Lichter aus.|gehen|sie
gehen|Ich bin dann gegangen.|gegangen|ich
gehen|Ihr seid zu früh gegangen.|gegangen|ihr
gehen|Der Chef ist schon gegangen.|gegangen|er
gehen|Ist der Chef schon gegangen?|gegangen|er
gehen|Sind die Gäste schon gegangen?|gegangen|sie
gehen|Sind schon gegangen.|gegangen|
gehen|Ich wäre gern gegangen.|gegangen|ich
gehen|Wir wären gern gegangen.|gegangen|wir
helfen|Ich helfe ihr.|helfe|ich
helfen|Wir helfen ihr.|helfen|wir
helfen|Er hilft ihnen.|hilft|er
helfen|Die Nachbarn helfen ihr.|helfen|sie
helfen|Kann ich Ihnen helfen?|helfen|ich
helfen|Können Sie mir helfen?|helfen|Sie
helfen|Könnt ihr mir helfen?|helfen|ihr
helfen|Könnte mir jemand helfen?|helfen|er
sehen|Ich sehe Sie.|sehe|ich
sehen|Ich sehe sie.|sehe|ich
sehen|Sehen Sie das?|Sehen|Sie
sehen|Da sehen Sie den Turm.|sehen|Sie
sehen|Da sehen sie den Turm.|sehen|sie
sehen|Die Kinder sehen den Turm.|sehen|sie
sehen|Den Turm sehen die Kinder nicht.|sehen|sie
sehen|Den Turm sieht das Kind nicht.|sieht|er
sehen|Uns sieht keiner.|sieht|er
sehen|Ihr seht müde aus.|seht|ihr
machen|und dann haben wir das so gemacht|gemacht|wir
machen|ich weiß nicht was sie da machen|machen|
machen|Ich weiß nicht, was Sie da machen.|machen|Sie
machen|Was die Leute da machen, weiß ich nicht.|machen|sie
machen|Das, was er macht, ist gut.|macht|er
machen|Mir macht das Angst.|macht|er
machen|Das haben die Eltern für Sie gemacht.|gemacht|sie
machen|Das hat sie für die Kinder gemacht.|gemacht|er
machen|Das haben Sie für die Kinder gemacht.|gemacht|Sie
machen|Leute, macht das nicht!|macht|
machen|Anna, machst du das?|machst|du
machen|Ihnen macht das nichts.|macht|er
machen|Deine Freunde und du macht das gut.|macht|ihr
machen|Ich will, dass ihr das macht.|macht|ihr
machen|Ich will, dass ihr Bruder das macht.|macht|er
machen|Wir wollen, dass die Kinder das machen.|machen|sie
machen|Das können die Kinder allein machen.|machen|sie
machen|Das können Sie allein machen.|machen|Sie
machen|Das können die Kinder Sie nicht machen lassen.|machen|
machen|Was soll ich machen?|machen|ich
machen|Was soll man machen?|machen|er
machen|Da kann man nichts machen.|machen|er
machen|Da kannst nichts machen.|machen|
machen|Hätte das anders gemacht.|gemacht|
machen|Nachdem er das gemacht hatte, ging er.|gemacht|er
gehen|Nachdem er das gemacht hatte, ging er.|ging|er
gehen|Dann ging die Tür auf.|ging|er
gehen|Und dann ging ich.|ging|ich
gehen|Er nahm den Hut und ging.|ging|
gehen|Ihr ging es schlecht.|ging|er
gehen|Ihnen ging es schlecht.|ging|er
gehen|Geht ihr schon?|Geht|ihr
gehen|Geht es ihr gut?|Geht|er
gehen|Wie geht's ihr?|geht|
gehen|Wo gehen die Kinder hin?|gehen|sie
gehen|Wo gehen Ihre Kinder zur Schule?|gehen|sie
gehen|Die Kinder gehen Ihnen auf die Nerven.|gehen|sie
gehen|Wollen wir gehen?|gehen|wir
gehen|Lass uns gehen.|gehen|
gehen|Er sagt, ich soll gehen.|gehen|ich
gehen|Ich sage, er soll gehen.|gehen|er
gehen|Ich denke du kannst gehen|gehen|du
finden|Ich finde das gut.|finde|ich
finden|Find ich gut.|Find|ich
finden|Wie finden Sie das?|finden|Sie
finden|Wie finden sie das?|finden|sie
finden|Das finden alle gut.|finden|sie
finden|Die findet das gut.|findet|er
finden|Den finde ich gut.|finde|ich
finden|Hast den Schlüssel gefunden?|gefunden|
finden|Die Polizei hat den Hund gefunden.|gefunden|er
finden|Den Hund hat die Polizei gefunden.|gefunden|er
finden|Der Hund wurde gefunden.|gefunden|
finden|Sein Bruder hat ihn gefunden.|gefunden|er
finden|Seine Brüder haben ihn gefunden.|gefunden|sie
finden|Die Brüder hat er gefunden.|gefunden|er
finden|Die Mädchen haben ihn gefunden.|gefunden|sie
finden|Das Mädchen hat ihn gefunden.|gefunden|er
finden|Eines der Kinder hat ihn gefunden.|gefunden|er
finden|Keines der Kinder will ihn finden.|finden|er
finden|Anna und Tom haben ihn gefunden.|gefunden|
finden|Ich und Tom haben ihn gefunden.|gefunden|wir
finden|Tom und die Kinder haben ihn gefunden.|gefunden|sie
finden|Ich bleibe hier und die Kinder gehen.|bleibe|
trinken|Trinkst du Kaffee oder trinken Sie Tee?|trinken|Sie
trinken|Trinken Sie Tee?|Trinken|Sie
trinken|Trinken sie Tee?|Trinken|sie
trinken|Der Kaffee, den ich trinke, ist kalt.|trinke|ich
trinken|Der Kaffee, den Sie trinken, ist kalt.|trinken|Sie
trinken|Der Kaffee, den wir trinken, ist kalt.|trinken|wir
trinken|Den Kaffee trinkt mein Opa schwarz.|trinkt|er
trinken|Trink deinen Kaffee!|Trink|du
trinken|Zum Trinken haben wir Saft.|Trinken|
trinken|Kaffee trinken die Leute gern.|trinken|sie
trinken|Wir gehen Kaffee trinken.|trinken|
trinken|Jeden Morgen trinke ich Kaffee.|trinke|ich
kochen|Sie kochen gern.|kochen|
kochen|Sie haben gekocht.|gekocht|
kochen|Sie wollen kochen.|kochen|
kochen|Sie würden gern kochen.|kochen|
kochen|Sie konnten nicht kochen.|kochen|
kochen|Und kochen gern.|kochen|
kochen|Und hat gekocht.|gekocht|
kochen|Und wollte kochen.|kochen|
kochen|Koche heute nicht.|Koche|
kochen|Kochst heute nicht.|Kochst|
kochen|Habe heute gekocht.|gekocht|
kochen|Hast gut gekocht.|gekocht|
kochen|Wollte heute kochen.|kochen|
kochen|Muss noch kochen.|kochen|
kochen|Gut gekocht.|gekocht|
kochen|Kochen macht Spaß.|Kochen|
kochen|Beim Kochen höre ich Musik.|Kochen|
kochen|Ich habe keine Lust zu kochen.|kochen|
kochen|Um zu kochen, braucht man Zeit.|kochen|
kochen|Ohne zu kochen geht es nicht.|kochen|
kochen|Ich höre ihn kochen.|kochen|
kochen|Ich sehe sie kochen.|kochen|
kochen|Wir lassen ihn kochen.|kochen|
kochen|Lass mich kochen.|kochen|
kochen|Das wird gekocht.|gekocht|
kochen|Das wurde lange gekocht.|gekocht|
kochen|Das kann gekocht werden.|gekocht|
kochen|Die Eier sind gekocht.|gekocht|
kochen|Anna und Tom kochen.|kochen|
kochen|Mein Bruder und ich kochen.|kochen|wir
kochen|Ich und er kochen.|kochen|wir
kochen|Er und ich haben gekocht.|gekocht|wir
kochen|Nicht kochen!|kochen|
kochen|Erst kochen, dann essen.|kochen|
kochen|Ob sie kochen?|kochen|
kochen|Wann kochen sie?|kochen|
kochen|wenn sie kochen|kochen|
kochen|weil sie gekocht haben|gekocht|
kochen|sie haben gekocht|gekocht|
bringen|Das bringt ihr Glück.|bringt|
bringen|Bringt ihr den Schlüssel.|Bringt|
bringen|Bringt das Buch zurück.|Bringt zurück|
bringen|Gleich bringen.|bringen|
bringen|Und brachte Blumen mit.|brachte mit|
bringen|Brachte Blumen mit.|Brachte mit|
bringen|Die Blumen werden gebracht.|gebracht|
bringen|Blumen gebracht und gegangen.|gebracht|
bringen|Sie bringen das morgen.|bringen|
bringen|Sie: Bringen das morgen.|Bringen|
fahren|Fahren morgen nach Bonn.|Fahren|
fahren|Fahre morgen nach Bonn.|Fahre|
fahren|Fuhr gestern nach Bonn.|Fuhr|
fahren|Sind gestern nach Bonn gefahren.|gefahren|
fahren|Und sind dann gefahren.|gefahren|
fahren|Sie sind gestern gefahren.|gefahren|
fahren|Sie fahren morgen.|fahren|
fahren|Mit dem Rad fahren ist gesund.|fahren|
fahren|Langsam fahren!|fahren|
fahren|Zu fahren wäre besser.|fahren|
fahren|Du und er fahren morgen.|fahren|
fahren|Meine Mutter und ich fuhren nach Bonn.|fuhren|wir
wollen|Sie wollen das nicht.|wollen|
wollen|Will das nicht.|Will|
wollen|Und wollte das nicht.|wollte|
wollen|Wollen das nicht.|Wollen|
haben|Sie haben Zeit.|haben|
haben|Habe keine Zeit.|Habe|
haben|Hatte keine Zeit.|Hatte|
haben|Und hatte keine Zeit.|hatte|
haben|Sie hatten keine Zeit.|hatten|
sein|Sie waren da.|waren|
sein|Sind gleich da.|Sind|
sein|Wäre schön.|Wäre|
sein|sie sind da|sind|
`;
const ES = `
hablar|Hablo con mi madre.|Hablo|yo
hablar|Hablamos mañana.|Hablamos|nosotros
hablar|Hablas muy rápido.|Hablas|tú
hablar|Vos hablás muy rápido.|hablás|tú
hablar|Habláis muy rápido.|Habláis|vosotros
hablar|Ella habla muy rápido.|habla|él
hablar|Usted habla muy rápido.|habla|usted
hablar|¿Habla usted español?|Habla|usted
hablar|Ustedes hablan muy rápido.|hablan|ustedes
hablar|Ellos hablan muy rápido.|hablan|ellos
hablar|Mi hermana habla muy rápido.|habla|él
hablar|Los niños hablan muy rápido.|hablan|ellos
hablar|Hablé con ella.|Hablé|yo
hablar|Hablaste con ella.|Hablaste|tú
hablar|Yo hablaba mucho.|hablaba|yo
hablar|He hablado con ella.|hablado|yo
hablar|¿Has hablado con ella?|hablado|tú
hablar|Hemos hablado mucho.|hablado|nosotros
hablar|Quiero hablar contigo.|hablar|yo
hablar|Voy a hablar contigo.|hablar|yo
hablar|Tenemos que hablar.|hablar|nosotros
hablar|¿Puedes hablar más alto?|hablar|tú
hablar|No hables tan alto.|hables|tú
hablar|No hablen tan alto.|hablen|ustedes
hablar|Hablad más alto.|Hablad|vosotros
hablar|Quiero que hables con él.|hables|tú
hablar|Nadie habla de eso.|habla|él
ser|Soy de aquí.|Soy|yo
ser|Eres de aquí.|Eres|tú
ser|Somos de aquí.|Somos|nosotros
tener|La casa tiene dos puertas.|tiene|él
tener|Tengo dos perros.|Tengo|yo
tener|Los perros tienen hambre.|tienen|ellos
hacer|Haz la cama.|Haz|tú
hacer|¿Qué haces?|haces|tú
hacer|Hice la cama.|Hice|yo
hacer|Hicimos la cama.|Hicimos|nosotros
venir|Ven a casa.|Ven|tú
hablar|Habla muy rápido.|Habla|
hablar|Hablan muy rápido.|Hablan|
hablar|Hablaba mucho.|Hablaba|
hablar|Ha hablado con ella.|hablado|
hablar|Habla con ella.|Habla|
hablar|Habla de usted.|Habla|
hablar|Quiero que hable con él.|hable|
hablar|Hablar es fácil.|Hablar|
hablar|Puede hablar más alto.|hablar|
tener|Tiene dos perros.|Tiene|
tener|La casa la tiene mi tío.|tiene|
tener|¿Cuántos años tiene?|tiene|
tener|Esta semana tiene tiempo.|tiene|
tener|Tienen hambre.|Tienen|
vivir|Vivís aquí.|Vivís|
comer|Mañana come con nosotros.|come|
trabajar|El trabajo es duro.|trabajo|
ser|Es de aquí.|Es|
ser|Era de aquí.|Era|
ser|Son de aquí.|Son|
`;
const ES_FRESH = `
comer|Como pan todos los días.|Como|yo
comer|Yo como pan.|como|yo
comer|Mi padre come pan.|come|él
comer|Mis padres comen pan.|comen|ellos
comer|¿Comes carne?|Comes|tú
comer|Coméis muy tarde.|Coméis|vosotros
comer|Comimos en casa.|Comimos|nosotros
comer|Comió en casa.|Comió|
comer|El niño comió en casa.|comió|él
comer|Los gatos no comen pan.|comen|ellos
comer|Ya he comido.|comido|yo
comer|¿Habéis comido?|comido|vosotros
comer|El perro ha comido.|comido|él
comer|Han comido.|comido|
comer|¿Quieres comer algo?|comer|tú
comer|Vamos a comer.|comer|nosotros
comer|Tengo que comer algo.|comer|yo
comer|¿Quiere usted comer algo?|comer|usted
comer|Me gusta comer.|comer|
comer|No comas tan rápido.|comas|tú
comer|El pan lo come mi padre.|come|
comer|El pan que come mi padre es bueno.|come|
comer|Comía mucho.|Comía|
comer|Yo comía mucho.|comía|yo
comer|Comías mucho.|Comías|tú
comer|Ella come y yo cocino.|come|él
cocinar|Ella come y yo cocino.|cocino|yo
cocinar|Con ella cocino mejor.|cocino|yo
cocinar|Para ella cocina mi padre.|cocina|
cocinar|Ustedes cocinan bien.|cocinan|ustedes
cocinar|Nosotros cocinamos bien.|cocinamos|nosotros
cocinar|Tú y yo cocinamos bien.|cocinamos|nosotros
cocinar|La cocina es grande.|cocina|
cocinar|¿Quién cocina hoy?|cocina|él
cocinar|Nadie cocina hoy.|cocina|él
cocinar|La gente cocina menos.|cocina|él
vivir|Vivo en Lima.|Vivo|yo
vivir|¿Dónde vives?|vives|tú
vivir|¿Dónde vive?|vive|
vivir|¿Dónde vive tu hermana?|vive|
vivir|Mis abuelos viven en Lima.|viven|ellos
vivir|Viví en Lima.|Viví|yo
estar|Estoy cansado.|Estoy|yo
estar|¿Cómo estás?|estás|tú
estar|¿Cómo está usted?|está|usted
estar|La sopa está fría.|está|él
estar|Estamos en casa.|Estamos|nosotros
ir|Voy al cine.|Voy|yo
ir|Vamos al cine.|Vamos|nosotros
ir|Fui al cine.|Fui|yo
ir|Los jueves van al cine.|van|
ir|El jueves va al cine.|va|
decir|Dime la verdad.|Dime|
decir|Digo la verdad.|Digo|yo
decir|Mi madre dice la verdad.|dice|él
decir|Mi madre me dice la verdad.|dice|él
decir|Se lo dije ayer.|dije|yo
hablar|La mujer de mi hermano habla mucho.|habla|él
hablar|Cuando hablo nadie escucha.|hablo|yo
escuchar|Cuando hablo nadie escucha.|escucha|él
hablar|Me habló de su hijo.|habló|
hablar|Mi amigo y yo hablamos.|hablamos|nosotros
hablar|Juan y María hablan.|hablan|
hablar|Las chicas que hablan son mis primas.|hablan|
hablar|De eso no hablo.|hablo|yo
hablar|¿Ustedes hablan español?|hablan|ustedes
hablar|A usted le hablan todos.|hablan|
hablar|A ella la hablan mucho.|hablan|
hablar|El chico con ella habla mucho.|habla|
hablar|Ojalá hable pronto.|hable|
hablar|Ojalá usted hable pronto.|hable|usted
hablar|Si yo hablaba, él callaba.|hablaba|yo
hablar|Él había hablado.|hablado|él
hablar|Yo había hablado.|hablado|yo
hablar|Había hablado.|hablado|
hablar|Podemos hablar luego.|hablar|nosotros
hablar|Te puedo hablar claro.|hablar|yo
hablar|No sabe hablar.|hablar|
hablar|Mi hijo no sabe hablar.|hablar|él
hablar|Van a hablar.|hablar|
hablar|Ellos van a hablar.|hablar|ellos
hablar|Tiene que hablar usted.|hablar|usted
llegar|El tren llega tarde.|llega|él
llegar|Los trenes llegan tarde.|llegan|ellos
llegar|Llega el tren.|Llega|
llegar|¿A qué hora llegas?|llegas|tú
llegar|Llegué tarde.|Llegué|yo
llegar|El lunes llegué tarde.|llegué|yo
llegar|Un día llega y se va.|llega|
llegar|Todos llegan tarde.|llegan|
querer|Te quiero.|quiero|yo
querer|¿Qué quiere usted?|quiere|usted
querer|¿Qué quiere ella?|quiere|él
querer|La niña quiere pan.|quiere|él
querer|La quiere mucho.|quiere|
querer|Las niñas la quieren mucho.|quieren|
cantar|Canta muy bien.|Canta|
cantar|Cantan muy bien.|Cantan|
cantar|Cantaba muy bien.|Cantaba|
cantar|Cantaban muy bien.|Cantaban|
cantar|Cantó muy bien.|Cantó|
cantar|Cantaron muy bien.|Cantaron|
cantar|Ha cantado muy bien.|cantado|
cantar|Han cantado muy bien.|cantado|
cantar|Había cantado mucho.|cantado|
cantar|Habían cantado mucho.|cantado|
cantar|Quiere cantar.|cantar|
cantar|Quieren cantar.|cantar|
cantar|Podía cantar.|cantar|
cantar|Va a cantar.|cantar|
cantar|Tiene que cantar.|cantar|
cantar|Cantar es bonito.|Cantar|
cantar|Sin cantar no es fiesta.|cantar|
cantar|Me gusta cantar.|cantar|
cantar|Para ella canta.|canta|
cantar|Con ellos cantan.|cantan|
cantar|Para usted canta.|canta|
cantar|Ana y él cantan.|cantan|
cantar|Ojalá cante hoy.|cante|
cantar|Ojalá canten hoy.|canten|
cantar|Cuando cante, lloraré.|cante|
cantar|Esta noche canta.|canta|
cantar|Todos los días canta.|canta|
cantar|Esa canción la canta.|canta|
cantar|Las canciones las cantan bien.|cantan|
cantar|¿Qué canta?|canta|
cantar|¿Qué cantan?|cantan|
cantar|¿Por qué cantaba?|cantaba|
ser|Es muy tarde.|Es|
ser|Son las ocho.|Son|
ser|Era muy tarde.|Era|
ser|Fue muy bonito.|Fue|
ser|Eran las ocho.|Eran|
tener|Tenía frío.|Tenía|
tener|Tuvo frío.|Tuvo|
tener|Tienen frío.|Tienen|
`;
let left = 0, n = 0, split = 0;
const wrong = [], parse = t => t.trim().split('\n').filter(Boolean).map(l => l.split('|'));
function box(lang, [base, line, word], k) {
  const words = line.split(' '), cues = (k ? [words.slice(0, k), words.slice(k)] : [words]).map((w, i) => [i * 2, i * 2 + 1.9, w.join(' ')]), track = { lang, cues }, seen = { content_id: 'v', ext_ver: '0.93.0' };
  const whole = LombLines.join(cues.map((c, i) => ({ text: c[2], s: c[0], i, at: '', x: seen, track })), lang).map(x => x.text), bar = LombBar.create(lang, base, '', [], data[lang], '', genders[lang]);
  const parts = word.toLowerCase().split(' '), out = [];
  for (const text of whole) { const all = LombHeard.words(text).map(w => w.toLowerCase()), at = []; let from = 0; for (const p of parts) { const i = all.indexOf(p, from); if (i < 0) break; at.push(i); from = i + 1; } if (at.length === parts.length) out.push(bar.hit(word.toLowerCase(), all, at, true, '', text)?.who || ''); }
  return out.filter(Boolean).join();
}
for (const [name, lang, text] of [['clear', 'de', CLEAR], ['open', 'de', OPEN], ['fresh', 'de', FRESH], ['es', 'es', ES], ['fresh es', 'es', ES_FRESH]]) for (const x of parse(text)) {
  const want = x[3], got = box(lang, x, 0), soft = name.startsWith('fresh'); n++;
  if (got !== want) { if (!got) { left++; if (!soft) wrong.push(`${x[1]} (${x[2]}): empty, not ${want}`); else if (Deno.args[0]) console.log('empty', x[1], want); } else wrong.push(`${name}: ${x[1]} (${x[2]}): ${got}, not ${want || 'open'}`); }
  // Cut in two captions: the same.
  for (let k = 1; k < x[1].split(' ').length; k++) { split++; const g2 = box(lang, x, k); if (g2 !== got) wrong.push(`${x[1]} (${x[2]}), cut after ${k}: ${g2}, whole: ${got}`); }
}
console.log(`${n} sentences, ${split} times cut in two: ${wrong.length} wrong, ${left} empty that could be filled`);
if (wrong.length) { console.log(wrong.join('\n')); Deno.exit(1); }
