// deno run --allow-read tools/test_bar.js
for (const path of ['extension/core/heard', 'dashboard/family', 'dashboard/noun_case', 'dashboard/verb_forms', 'dashboard/verb_person', 'dashboard/forms_bar']) await import('../' + path + '.js');
const data = {}, genders = {};
for (const l of ['de','es']) {
  const d = JSON.parse(Deno.readTextFileSync('dashboard/data/bar_' + l + '.json'));
  data[l] = { ...d, same: new Set(d.same), none: new Set((d.none || '').split(' ')), other: new Set(d.other) };
  genders[l] = JSON.parse(Deno.readTextFileSync('dashboard/data/genders_' + l + '.json')).words;
}
let n = 0;
const check = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(what + ': ' + JSON.stringify(actual) + ' expected ' + JSON.stringify(expected));
  n++;
};
const bar = (base, gender = '', plurals = [], l = 'de', split = '') => LombBar.create(l, base, gender, plurals, data[l], split, genders[l]);
function hear(b, line, word) {
  const words = LombHeard.words(line).map(w => w.toLowerCase());
  const at = word.toLowerCase().split(' ').map(w => words.indexOf(w));
  b.hit(word, words, at, true, line.slice(0, line.indexOf(word)), line);
  return b.pieces.filter(p => p.counts.size).map(p => p.key).join();
}
for (const [article, slot] of [['der','s.nom'],['ein','s.nom'],['den','s.acc'],['einen großen','s.acc'],["'nen",'s.acc'],['keinen sehr großen','s.acc'],['meinen','s.acc'],['im','s.dat'],['diesem','s.dat'],['nem','s.dat'],['die',''],['viele',''],['meine',''],['3',''],['','']]) {
  check(article, hear(bar('koffer','m'), article + ' Koffer', 'Koffer'), slot);
}
for (const [base, gender, word, want] of [['küche','f','zur','s.dat'],['küche','f','ne',''],['haus','n','ans','s.acc'],['haus','n','beim','s.dat'],['milch','f','ner','']]) {
  check(base + word, hear(bar(base, gender), word + ' ' + base, base), want);
}
check('dative plural', hear(bar('tisch','m',['tische']), 'den Tischen', 'Tischen'), 'p.dat');
for (const [base, word, line, slot] of [
  ['junge','Jungen','Mit dem Jungen reden.','s.dat'], ['name','Namen','Ich habe deinen Namen vergessen.','s.acc'],
  ['student','Studenten','Ich kenne den Studenten.','s.acc'], ['student','Studenten','Ich helfe den Studenten.',''], ['student','Studenten','Mit den Studenten','p.dat'],
  ['junge','Jungen','die Jungen',''], ['junge','Jungen','Jungen lesen',''],
  ['kunde','Kunden','zum Kunden','s.dat'], ['zimmer','Zimmern','In den Zimmern','p.dat']
]) check(line, hear(bar(base,base === 'zimmer' ? 'n' : 'm',[base === 'zimmer' ? 'zimmer' : word.toLowerCase()]),line,word),slot);
for (const [line, slot] of [
  ['Du musst sie fragen','base'], ['Da können wir heute noch fragen','base'],
  ['Würde ich sie jetzt fragen','would'], ['Wir wollen gehen, aber wir fragen','present'],
  ['Wir fragen morgen.','present'], ['Wir fragen','present'], ['Wir lassen sie lieber fragen','base']
]) check(line, hear(bar('fragen'), line, 'fragen'), slot);
check('Milk', bar('milch','f').pieces.length, 4);
check('plural only', bar('leute','p'), null);
check('adjective', bar('schön'), null);
check('Spanish adjective', bar('bonito','',[],'es'), null);
check('Spanish noun', hear(bar('mano','f',['manos'],'es'),'dos manos','manos'), 'plural');
check('German plural', hear(bar('küche','f',['küchen']),'Küchen','Küchen'), '');
for (const [v, line, word, expected] of [
  ['abonnieren','Sie abonniert das.','abonniert','present'], ['abonnieren','Sie hat das abonniert.','abonniert','perfect'],
  ['abonnieren','Schon abonniert?', 'abonniert',''], ['machen','Er machte es.','machte','past'],
  ['arbeiten','Ich arbeite.','arbeite','present'], ['arbeiten','Er arbeitete.','arbeitete','past'],
  ['sein','Ich wäre da.','wäre','would'], ['sein','Ich wär da.','wär','would'], ['sollen','Ich sollte.','sollte','past'],
  ['anziehen','Er zieht es an.','zieht an','present'], ['anziehen','Er zog es an.','zog an','past'],
  ['anziehen','Ich habe es angezogen.','angezogen','perfect'], ['sich anziehen','Sie zog sich an.','zog sich an','past'],
  ['gehen','Wir gingen.','gingen','past'], ['gehen','zu gehen','gehen','base']
]) check(line, hear(bar(v),line,word),expected);
check('split present with intervening word', hear(bar('umziehen', '', [], 'de', 'ziehen … um'), 'Wir ziehen morgen um.', 'ziehen um'), 'present');
check('past hint',bar('anziehen').pieces.find(p => p.key === 'past').example,'zog … an');
check('würde',bar('werden').pieces.find(p => p.key === 'would').example,'würde');
check('short form without a dictionary verb tag', LombFamily.sameKind('de', 'sein', true, 'wär', []), true);
check('short form outside the possessive', LombFamily.sameKind('de', 'sein', false, 'wär', []), false);
check('disputed mood', hear(bar('machen'), 'Er mache das.', 'mache'), '');
check('indicative', hear(bar('machen'), 'Ich mache das.', 'mache'), 'present');
check('wär under sein', LombFamily.rowBase('de',{text:'wär',base:'sein'},null,()=>null),'sein');
const es = bar('llevar','',[],'es');
check('empty', hear(es,'llevamos','llevamos'),'');
for (const w of ['llevar','llevo','llevó','llevaba','llevado','lleve']) hear(es,'que ' + w,w);
check('full',es.pieces.map(p=>p.counts.size),[1,1,1,1,1,1,0]);
check('Spanish examples',es.pieces.map(p=>p.example),['llevar','lleva','llevó','llevaba','llevado','lleve','lleva']);
check('reflexive',hear(bar('acordarse','',[],'es'),'me acuerdo','me acuerdo'),'present');
const b = bar('koffer','m');
const got = LombFamily.collect({lang:'de',base:'koffer',noun:true,bar:b,baseOf:w=>w,marksOf:()=>[],
  refs:['den Koffer','einen Koffer','den Koffer','mein Koffer'].map((text,i)=>({text,at:String(i)}))});
check('rows per article',got.forms.map(f=>[f.text,f.n]),[['den Koffer',3],['der Koffer',1]]);
check('counts include repeated lines',[...b.pieces[1].counts],[['den',2],['einen',1]]);
// Since v0.80.0: every verb with herunter-, heraus-, hinein- … splits at the long particle, and its forms fill the bar, also spoken with raus- and runter-.
{
  const LONG = 'heran heraus herein herauf herunter herüber herum herbei hervor hinaus hinein hinauf hinunter hinüber hinzu hinweg hindurch vorbei voraus voran vorüber vorweg vorher einher zuvor'.split(' ');
  const verbs = data.de.verbs, has = v => Object.hasOwn(verbs, v), empty = [];
  let seen = 0;
  for (const v in verbs) {
    const p = LONG.filter(x => v.startsWith(x) && has(v.slice(x.length))).sort((a, b) => b.length - a.length)[0];
    if (!p) continue;
    const root = v.slice(p.length);
    check('separable ' + v, LombFamily.separable(v, has), root + ' … ' + p);
    for (const [key, i] of [['present', 0], ['past', 1]]) {
      const form = (verbs[root][i] || '').split(' ')[0];
      if (!form || verbs[root].filter(x => (' ' + x + ' ').includes(' ' + form + ' ')).length > 1) continue;
      for (const said of /^her(an|aus|ein|auf|unter|über|um)$/.test(p) ? [p, p.slice(2)] : [p]) { seen++; if (hear(bar(v), 'weil er ' + said + form, said + form) !== key) empty.push(said + form); }
    }
  }
  // Left: old forms of verbs that are regular today (herumfrug, herausschrob).
  if (seen < 800 || empty.length > 25) throw Error('forms of split verbs that fill nothing: ' + empty.length + ' of ' + seen + ': ' + empty.slice(0, 10).join(', '));
  check('raussticht', hear(bar('herausstechen'), 'Der Turm raussticht', 'raussticht'), 'present');
  check('rausgegangen', hear(bar('herausgehen'), 'Sie ist rausgegangen', 'rausgegangen'), 'perfect');
  check('ranking is no heran-', LombFamily.full('ranking', 'laufen'), 'ranking');
}
// Since v0.80.0: the word table. Verbs with herunter-, heraus-, hinein- … split at the long particle.
{
  const LONG = 'heran heraus herein herauf herunter herüber herum herbei hervor hinaus hinein hinauf hinunter hinüber hinzu hinweg hindurch vorbei voraus voran vorüber vorweg vorher einher zuvor'.split(' ').sort((a, b) => b.length - a.length);
  const verbs = data.de.verbs, has = v => Object.hasOwn(verbs, v), off = [], bad = [];
  for (const v in verbs) { const p = LONG.find(x => v.startsWith(x) && has(v.slice(x.length))); if (p && LombFamily.separable(v, has) !== v.slice(p.length) + ' … ' + p) off.push(v); }
  check('split at the long particle', off, []);
  const wrong = /^(schrob|ries|frug|funden|gewachst|übergesetzt|übergelegt|wiedergeholt|untergeschrieben|rompido|pagan|empfehlt|beritten|gescheht)$/;
  for (const l of ['de', 'es']) for (const v in data[l].verbs) for (const x of data[l].verbs[v].map(group => group.split(' ')[0])) if (wrong.test(x)) bad.push(v + ': ' + x);      // the first of a group is the one shown
  check('forms nobody says', bad, []);
  for (const [v, i, want] of [['schreiben', 2, 'geschrieben'], ['übersetzen', 2, 'übersetzt'], ['wiederholen', 2, 'wiederholt'], ['öffnen', 0, 'öffnet'], ['herausgehen', 2, 'herausgegangen'], ['durchschneiden', 2, 'durchgeschnitten'], ['überkochen', 2, 'übergekocht'], ['unterkriegen', 2, 'untergekriegt'], ['designen', 0, 'designt']]) check('table: ' + v, data.de.verbs[v][i].split(' ')[0], want);
}
// All forms of a participle are recognized, in Spanish the ones for la, los and las too.
for (const [l, v, words] of [['es', 'abrir', 'abierto abierta abiertos abiertas'], ['es', 'hacer', 'hecho hecha hechos hechas'], ['es', 'cansar', 'cansado cansada cansados cansadas'], ['es', 'ver', 'visto vista vistos vistas'],
  ['de', 'unterkriegen', 'untergekriegt'], ['de', 'übersetzen', 'übersetzt übergesetzt'], ['de', 'durchschneiden', 'durchgeschnitten']]) {
  const has = data[l].verbs[v][l === 'es' ? 3 : 2].split(' ');
  check('participles of ' + v, words.split(' ').filter(w => !has.includes(w)), []);
}
check('verzeiht is present only', data.de.verbs.verzeihen[2].split(' ').includes('verzeiht'), false);
// Since v0.79.0: no verb of the dictionary whose vowel changes (empfehlen, empfiehlt) is missing that form in the table.
{
  const forms = {}, OLD = /(kommen|fragen|fassen|bellen|mahlen|unterhalten|empfahen)$|scheren$/;                    // kömmt, frägt, fässt: not said today
  for (const { name } of Deno.readDirSync('extension/dict/de')) if (/^\d+\.json$/.test(name))
    for (const [w, entries] of Object.entries(JSON.parse(Deno.readTextFileSync('extension/dict/de/' + name))))
      for (const x of entries) if (x[1] === 'verb' && x[4] && Object.hasOwn(data.de.verbs, x[4])) (forms[x[4]] ??= new Set()).add(w.toLowerCase());
  const missing = [];
  for (const v in forms) {
    const m = !OLD.test(v) && /^(.*?)(au|[eao])([^aeiouäöü]*)en$/.exec(v);
    if (!m) continue;
    for (const vowel of { e: ['i', 'ie'], a: ['ä'], au: ['äu'], o: ['ö'] }[m[2]]) {
      const stem = m[1] + vowel + m[3], w = stem + 't';
      if (forms[v].has(w) && (forms[v].has(stem + 'st') || /[sßz]$/.test(stem)) && !data.de.verbs[v].some(g => g.split(' ').includes(w))) missing.push(v + ': ' + w);
    }
  }
  check('verbs without their changed vowel', missing, []);
  for (const [v, line, word] of [['empfehlen', 'Sie empfiehlt den Kuchen', 'empfiehlt'], ['bewerben', 'Er bewirbt sich', 'bewirbt'], ['geschehen', 'Das geschieht oft', 'geschieht'], ['stechen', 'Die Biene sticht', 'sticht']]) check(word, hear(bar(v), line, word), 'present');
}
// Since v0.80.0: whole sentences. word | gender | sentence | piece ("-" = not sure, no piece) | form, if it isn't the word itself
const pluralKeys = (l, b) => Object.keys(genders[l]).filter(k => (/\+([^?]+)/.exec(genders[l][k]) || [])[1]?.toLowerCase() === b);
const real = (b, g, l = 'de') => bar(b, g, g ? LombFamily.plurals(b, pluralKeys(l, b)) : [], l);
for (const row of `bekommen||Ich habe es bekommen|perfect
verstehen||Ich habe das verstanden|perfect|verstanden
vergessen||Ich habe es vergessen|perfect
vergessen||Das darfst du nicht vergessen|base
vergessen||Das wurde vergessen|perfect
verlassen||Er hat das Haus verlassen|perfect
erhalten||Wir erhalten morgen Post|present
bekommen||Du musst das bekommen haben|perfect
entstehen||Hier ist ein See entstanden|perfect|entstanden
entstehen||Hier entstanden viele Häuser|past|entstanden
student|m|Ich kenne den Studenten|s.acc|Studenten
student|m|mit dem Studenten|s.dat|Studenten
student|m|die Studenten lernen|-|Studenten
präsident|m|Sie begrüßt den Präsidenten|s.acc|Präsidenten
mädchen|n|Die Mädchen spielen|-|Mädchen
brötchen|n|Wir kaufen die Brötchen|p.acc|Brötchen
machen||Die Kinder machen Lärm|present
spielen||Die Hunde spielen im Garten|present
erzählen||Er erzählt, dass er Hunger hat|present|erzählt
übersetzen||Er hat es übersetzt|perfect|übersetzt
übersetzen||Sie übersetzt den Brief|present|übersetzt
öffnen||Er öffnete die Tür|past|öffnete
besuchen||Peter besucht uns|present|besucht
haben||Ich hab keine Zeit|present|hab
kaffee|m|Ich trinke jeden Morgen Kaffee|s.acc|Kaffee
geld|n|Er gibt dem Bruder Geld|-|Geld
kaffee|m|Ich gebe ihr Kaffee|-|Kaffee
kaffee|m|Ich trinke den Tee, aber Kaffee mag ich nicht|s.acc|Kaffee
kaffee|m|ich trinke jeden morgen kaffee|s.acc|kaffee
geld|n|er gibt dem bruder geld|-|geld
empfehlen||Er empfiehlt den Film|present|empfiehlt
sammeln||Ich sammle Briefmarken|present|sammle
besuchen||Das ist toll. Er besucht uns|present|besucht
begegnen||Ich bin ihm gestern begegnet|perfect|begegnet
gehören||Das hat mir gehört|perfect|gehört
gehören||Das gehört mir|present|gehört
sich freuen||Ich habe mich gefreut|perfect|gefreut
besuchen||Sein Bruder besucht uns|present|besucht
koffer|m|ein richtig guter Koffer|s.nom|Koffer
koffer|m|einen sehr großen alten Koffer|s.acc|Koffer
koffer|m|mit seinem kleinen Koffer|s.dat|Koffer
wort|n|Mir fehlen die Wörter|p.nom|Wörter
kuchen|m|Ich esse den Kuchen|s.acc|Kuchen
kuchen|m|Die Kuchen sind fertig|p.nom|Kuchen
mensch|mn|Er ist ein guter Mensch|s.nom|Mensch
kunde|mf|Der Kunde wartet|s.nom|Kunde
fragen||Weil die Leute immer fragen|present
kochen||Er ist zu müde und will kochen|base
kochen||Wir gehen heute kochen|base
kochen||Nicht kochen|-
kochen||Um besser zu kochen|base
vergessen||hast du den Schlüssel vergessen|perfect
gefallen||das Lied hat mir sehr gefallen|perfect
gefallen||die neuen Schuhe gefallen mir|present
erfahren||wir haben gestern davon erfahren|perfect
verlieren||die Mannschaft hat schon wieder verloren|perfect|verloren
beschließen||sie haben beschlossen zu bleiben|perfect|beschlossen
beschließen||sie beschlossen dann zu gehen|past|beschlossen
wiederholen||kannst du das wiederholen|base
wiederholen||er wiederholt den Satz|present|wiederholt
wiederholen||ich habe den Satz wiederholt|perfect|wiederholt
verkaufen||meine Eltern verkaufen das Haus|present
verkaufen||das Haus wurde verkauft|perfect|verkauft
verkaufen||das Haus wird bald verkauft|perfect|verkauft
verkaufen||wer verkauft hier Brot|present|verkauft
bezahlen||der Mann hat noch nicht bezahlt|perfect|bezahlt
bezahlen||meine Chefin bezahlt das Essen|present|bezahlt
warten||wir müssen noch warten|base
warten||alle warten auf dich|present
kommen||kommen Sie bitte rein|command
lachen||die Leute lachen laut|present
schlafen||ich will nur noch schlafen|base
schlafen||lass ihn doch schlafen|base
schlafen||die Kinder können hier schlafen|base
schlafen||weil die Kinder schon schlafen|present
schwimmen||er lernt gerade schwimmen|base
helfen||um dir zu helfen|base
helfen||und dann helfen wir dir|present
essen||mein Bruder und ich essen Suppe|present
gewinnen||hoffentlich gewinnen wir das Spiel|present
gewinnen||sie hat das Spiel gewonnen|perfect|gewonnen
brauchen||ich brauch eine Pause|present|brauch
glauben||das glaub ich dir nicht|present|glaub
unterschreiben||haben Sie schon unterschrieben|perfect|unterschrieben
versuchen||ich hab es versucht|perfect|versucht
versuchen||sie versucht es noch mal|present|versucht
hund|m|mein kleiner Hund bellt|s.nom|Hund
hund|m|ich sehe deinen Hund|s.acc|Hund
hund|m|sie spielt mit ihrem Hund|s.dat|Hund
hund|m|ihr Hund ist weg|s.nom|Hund
hund|m|das ist ihr Hund|-|Hund
hund|m|er gibt ihr Hund und Katze|-|Hund
hund|m|der schwarze Hund da|s.nom|Hund
auto|n|mit dem alten auto|s.dat|auto
auto|n|er kauft seiner frau ein auto|s.acc|auto
auto|n|ein neues auto|-|auto
auto|n|ich leihe dem nachbarn ein paar autos|-|autos
tasche|f|in der kleinen Tasche|s.dat|Tasche
tasche|f|eine rote Tasche|-|Tasche
tasche|f|die Frau mit Tasche|s.dat|Tasche
tasche|f|der Mann ohne Tasche|s.acc|Tasche
lehrer|m|die Lehrer streiken|-|Lehrer
lehrer|m|der Lehrer wartet|s.nom|Lehrer
zimmer|n|in den Zimmern|p.dat|Zimmern
zimmer|n|das ist ein schönes Zimmer|s.nom|Zimmer
kollege|m|ich frage meinen Kollegen|s.acc|Kollegen
kollege|m|zwei Kollegen sind krank|p.nom|Kollegen
kollege|m|ein Kollege von mir|s.nom|Kollege
herr|m|kennst du den Herrn da|s.acc|Herrn
name|m|ich habe deinen Namen vergessen|s.acc|Namen
brot|n|jeden Tag frisches Brot|-|Brot
fenster|n|mach bitte das Fenster zu|-|Fenster
fenster|n|am offenen Fenster|s.dat|Fenster
wasser|n|ich gebe den Blumen Wasser|-|Wasser
stadt|f|sie wohnt in einer sehr schönen Stadt|s.dat|Stadt`.split('\n')) {
  const [b, g, line, want, form] = row.split('|');
  check(line + ' (' + (form || b) + ')', hear(real(b, g), line, form || b) || '-', want);
}
for (const [b, g, line, form, want] of [['pagar', '', 'Él paga la cuenta', 'paga', 'present'], ['ser', '', 'Quiero ser feliz', 'ser', 'base'], ['comer', '', 'Ella come pan', 'come', 'present'], ['romper', '', 'El vaso está roto', 'roto', 'perfect'],
  ['vez', 'f', 'muchas veces', 'veces', 'plural'], ['luz', 'f', 'dos luces', 'luces', 'plural'], ['estudiante', 'mf', 'los estudiantes', 'estudiantes', 'plural']]) check(line, hear(real(b, g, 'es'), line, form), want);
// What the gray pieces show.
for (const [b, g, want, l] of [['student', 'm', 'der Student, den Studenten, dem Studenten, des Studenten, die Studenten, die Studenten, den Studenten, der Studenten'], ['herr', 'm', 'der Herr, den Herrn, dem Herrn, des Herrn, die Herren, die Herren, den Herren, der Herren'], ['mensch', 'mn', 'der Mensch, den Menschen, dem Menschen, des Menschen, die Menschen, die Menschen, den Menschen, der Menschen'],
  ['wagen', 'm', 'der Wagen, den Wagen, dem Wagen, des Wagens, die Wagen, die Wagen, den Wagen, der Wagen'], ['mädchen', 'n', 'das Mädchen, das Mädchen, dem Mädchen, des Mädchens, die Mädchen, die Mädchen, den Mädchen, der Mädchen'], ['monat', 'm', 'der Monat, den Monat, dem Monat, des Monats, die Monate, die Monate, den Monaten, der Monate'], ['staat', 'm', 'der Staat, den Staat, dem Staat, des Staats, die Staaten, die Staaten, den Staaten, der Staaten'],
  ['sich freuen', '', 'sich freuen, freut sich, sich gefreut, freu, freute sich, hatte gefreut, würde freuen'], ['levantarse', '', 'levantarse, se levanta, se levantó, se levantaba, levantado, se levante, ', 'es'], ['bekommen', '', 'bekommen, bekommt, bekommen, bekomm, bekam, hatte bekommen, würde bekommen'],
  ['schreiben', '', 'schreiben, schreibt, geschrieben, schreib, schrieb, hatte geschrieben, würde schreiben'], ['öffnen', '', 'öffnen, öffnet, geöffnet, öffne, öffnete, hatte geöffnet, würde öffnen'], ['wiederholen', '', 'wiederholen, wiederholt, wiederholt, wiederhol, wiederholte, hatte wiederholt, würde wiederholen'], ['romper', '', 'romper, rompe, rompió, rompía, roto, rompa, rompe', 'es'],
  ['vez', 'f', 'vez, veces', 'es']]) check('pieces of ' + b, real(b, g, l).pieces.map(p => p.example).join(', '), want);
check('two plurals, each its own', real('wort', 'n').hit('Wörter', ['die', 'wörter'], [1], false, 'die ', 'die Wörter'), { text: 'Wörter', box: 'p.?' });
check('also an adjective: only as a verb', [data.de.other.has('modern'), data.es.other.has('militar'), data.de.other.has('vergessen')], [true, true, false]);
// Common verbs have all their pieces, and none shows a form nobody says.
for (const [l, words] of [['de', 'öffnen rechnen zeichnen regnen atmen begegnen gehen fahren geben nehmen empfehlen sammeln klingeln verstehen bestehen entstehen verlieren beschließen bekommen vergessen erhalten verlassen erfahren gefallen übersetzen überlegen wiederholen unterschreiben anfangen einladen vorschlagen ausprobieren funktionieren begleiten bereiten verlaufen'],
  ['es', 'ser estar tener hacer decir poder querer comer vivir deber buscar pagar conocer romper escribir abrir volver elegir dar jugar automatizar sudar construir pedir dormir']])
  for (const v of words.split(' ')) check('no example in ' + v, bar(v, '', [], l).pieces.filter(p => !p.example).map(p => p.key), []);
{
  const wrong = /^(schrob|ries|frug|funden|gewachst|übergesetzt|übergelegt|wiedergeholt|untergeschrieben|rompido|pagan|empfehlt|beritten|gescheht)$/, shown = [];
  for (const l of ['de', 'es']) for (const v in data[l].verbs) for (const p of bar(v, '', [], l).pieces) if (wrong.test(p.example)) shown.push(v + ': ' + p.example);
  check('forms nobody says', shown, []);
}
// Read in 500 random examples (2026-12-30): the seam of split verbs, der-nouns with -en, adjectives used as nouns, two genders, amigo / amigas.
const shown = (b, g, l, from = 1) => real(b, g, l).pieces.slice(from).map(p => p.example).join(', ');
for (const [b, g, want, l] of [
  ['herabsetzen', '', 'setzt … herab, herabgesetzt, setz … herab, setzte … herab, hatte herabgesetzt, würde herabsetzen'], ['darstellen', '', 'stellt … dar, dargestellt, stell … dar, stellte … dar, hatte dargestellt, würde darstellen'], ['kennenlernen', '', 'lernt … kennen, kennengelernt, lern … kennen, lernte … kennen, hatte kennengelernt, würde kennenlernen'], ['entlangfahren', '', 'fährt … entlang, entlanggefahren, fahr … entlang, fuhr … entlang, war entlanggefahren, würde entlangfahren'],
  ['übereinstimmen', '', 'stimmt … überein, übereingestimmt, stimm … überein, stimmte … überein, hatte übereingestimmt, würde übereinstimmen'], ['bevormunden', '', 'bevormundet, bevormundet, bevormunde, , hatte bevormundet, würde bevormunden'], ['bewegen', '', 'bewegt, bewegt, beweg, bewegte, hatte bewegt, würde bewegen'], ['hängen', '', 'hängt, gehängt, häng, hing, hatte gehängt, würde hängen'], ['überwiegen', '', 'überwiegt, überwogen, überwieg, überwog, hatte überwogen, würde überwiegen'], ['saugen', '', 'saugt, gesaugt, saug, saugte, hatte gesaugt, würde saugen'],
  ['therapeut', 'm', 'den Therapeuten, dem Therapeuten, des Therapeuten, die Therapeuten, die Therapeuten, den Therapeuten, der Therapeuten'], ['automat', 'm', 'den Automaten, dem Automaten, des Automaten, die Automaten, die Automaten, den Automaten, der Automaten'], ['doktorand', 'm', 'den Doktoranden, dem Doktoranden, des Doktoranden, die Doktoranden, die Doktoranden, den Doktoranden, der Doktoranden'], ['zeuge', 'm', 'den Zeugen, dem Zeugen, des Zeugen, die Zeugen, die Zeugen, den Zeugen, der Zeugen'], ['glaube', 'm', 'den Glauben, dem Glauben, des Glaubens'],
  ['doktor', 'm', 'den Doktor, dem Doktor, des Doktors, die Doktoren, die Doktoren, den Doktoren, der Doktoren'], ['mast', 'm', 'den Mast, dem Mast, des Masts, die Masten, die Masten, den Masten, der Masten'], ['see', 'mf', 'den See, dem See, des Sees, die Seen, die Seen, den Seen, der Seen'], ['bundesstaat', 'm', 'den Bundesstaat, dem Bundesstaat, des Bundesstaats, die Bundesstaaten, die Bundesstaaten, den Bundesstaaten, der Bundesstaaten'],
  ['vermisste', 'f', 'die Vermisste, der Vermissten, der Vermissten, die Vermissten, die Vermissten, den Vermissten, der Vermissten'], ['härte', 'f', 'die Härte, der Härte, der Härte, die Härten, die Härten, den Härten, der Härten'], ['geisel', 'mf', 'die Geisel, der Geisel, der Geisel, die Geiseln, die Geiseln, den Geiseln, der Geiseln'], ['konsulat', 'mn', 'das Konsulat, dem Konsulat, des Konsulats, die Konsulate, die Konsulate, den Konsulaten, der Konsulate'], ['klimawandel', 'm', 'den Klimawandel, dem Klimawandel, des Klimawandels'],
  ['amigo', 'm', 'amigos', 'es'], ['muchacho', 'm', 'muchachos', 'es'], ['cliente', 'm', 'clientes', 'es'], ['anfitrión', 'm', 'anfitriones', 'es'], ['robot', 'm', 'robots', 'es']])
  check('pieces of ' + b, shown(b, g, l), want);
for (const [line, want] of [['Die Vermisste ist wieder da.', 's.nom'], ['Wir helfen der Vermissten.', 's.dat'], ['Die Vermissten sind wieder da.', 'p.nom'], ['Wir suchen nach den Vermissten.', 'p.dat'], ['Der Vermisste ist wieder da.', '']])
  check(line, hear(real('vermisste', 'f'), line, line.match(/Vermisst\w+/)[0]), want);
// Since v0.80.0: the base form after "und", with a helper before it or without. word | sentence | piece ("-" = not sure; "a/b" = both fine)
for (const row of `abholen|Ich muss einkaufen und die Kinder abholen.|base
schließen|Kannst du aufstehen und die Fenster schließen?|base
kaufen|Ich will in die Stadt und neue Schuhe kaufen.|base
lesen|Am liebsten im Bett liegen und Bücher lesen.|-
abholen|Wir müssen kochen oder die Kinder abholen.|base
lesen|Ich will nicht schlafen, sondern Bücher lesen.|base
trinken|Ich will aufstehen, die Fenster öffnen und Kaffee trinken.|base
öffnen|Ich will aufstehen, die Fenster öffnen und Kaffee trinken.|base/-
umarmen|Ich will sie sehen und sie umarmen.|base
abholen|Morgen die Kinder abholen.|-/base
lesen|Am liebsten Bücher lesen.|-/base
spielen|Die Kinder spielen im Garten und die Eltern kochen.|present
kochen|Die Kinder spielen im Garten und die Eltern kochen.|present/-
spielen|Ich koche und die Kinder spielen im Garten.|present
schlafen|Ich muss los, weil es regnet und die Kinder schlafen.|present
schlafen|Es ist ruhig, weil die Kinder schlafen.|present
schlafen|Es ist ruhig, wenn die Eltern lesen und die Kinder schlafen.|present
schlafen|Ich kann nicht raus, weil die Kinder schlafen.|present
vergessen|Ich habe gegessen und die Schlüssel vergessen.|perfect
vergessen|Sie hat den Termin und die Schlüssel vergessen.|perfect
lachen|Wir tanzen und sie lachen.|present
helfen|Ich gehe einkaufen und die Nachbarn helfen mir.|present
kommen|Ich will feiern und die Freunde kommen um acht.|present
gefallen|Die neuen Schuhe gefallen mir.|present
gefallen|Diese drei Lieder gefallen mir.|present
brauchen|Kinder brauchen Liebe.|present
fragen|Viele Leute fragen mich das.|present
fragen|Weil viele Leute immer fragen.|present
wohnen|Ich kenne die Leute, die hier wohnen.|present
wohnen|Das sind Leute, die in Berlin wohnen.|present
abholen|Du sollst die Wäsche waschen und die Pakete abholen und kochen.|base
kochen|Du sollst die Wäsche waschen und die Pakete abholen und kochen.|base
kaufen|Lass uns losgehen und Blumen kaufen.|base
kaufen|Ich würde gern bleiben und Blumen kaufen.|-
kaufen|Wir kaufen Blumen.|present
kaufen|Heute kaufen wir ein und morgen kaufen die Kinder Eis.|present
essen|Wir sitzen im Park und essen Äpfel.|present/-
warten|Du musst hier bleiben und warten.|base
warten|Die Männer stehen da und warten.|present/-
arbeiten|Die Nachbarn arbeiten viel.|present
arbeiten|Meine beiden Brüder arbeiten hier.|present
verkaufen|Er will umziehen, aber die Eltern verkaufen das Haus nicht.|present
schlafen|Ich will reden, aber die Kinder schlafen.|present/-
putzen|Wir können kochen und die Fenster putzen.|base
essen|Man soll früh aufstehen und viele Äpfel essen.|base
malen|Den ganzen Tag im Garten sitzen und Bilder malen.|-
sammeln|Die Kinder wollen am Strand spielen und Muscheln sammeln.|base
backen|Zum Geburtstag Freunde einladen und Kuchen backen.|-
schreiben|Er muss noch arbeiten und ein paar Briefe schreiben.|base
schreiben|Ich werde zu Hause bleiben und Briefe schreiben.|base
holen|Könntest du bitte aufstehen und die Teller holen?|base
bellen|Der Mann schläft und die Hunde bellen.|present/-
bellen|Der Mann schläft und die Hunde bellen laut.|present
bellen|Nachts bellen die Hunde.|present
bellen|Die Hunde bellen.|present
bellen|Ich höre die Hunde bellen.|base
bringen|Er will die Kinder in die Schule bringen.|base
bringen|Die Eltern bringen die Kinder in die Schule.|present
gießen|Kannst du die Blumen gießen und die Katzen füttern?|base
füttern|Kannst du die Blumen gießen und die Katzen füttern?|base
füttern|Heute Abend noch die Katzen füttern.|-/base
füttern|Vergiss nicht, die Katzen zu füttern.|base
lernen|Sie will nach Köln ziehen und dort Sprachen lernen.|base
lernen|Alle Schüler lernen Sprachen.|present
lernen|Weil alle Schüler Sprachen lernen.|present
trinken|Die Gäste trinken Tee und essen Kuchen.|present
essen|Die Gäste trinken Tee und essen Kuchen.|present/-
bekommen|Ich habe angerufen und die Karten bekommen.|perfect
bekommen|Du kannst anrufen und die Karten bekommen.|base
verlassen|Sie haben gepackt und die Häuser verlassen.|perfect
singen|Die Vögel singen und die Sonne scheint.|present
singen|Morgens singen die Vögel.|present
suchen|Wenn die Kinder die Schuhe suchen, wird es spät.|present
suchen|Ich muss jetzt gehen und meine Schuhe suchen.|base
suchen|Ob ich kommen und die Schuhe suchen kann?|base
zahlen|Dass wir bleiben und Steuern zahlen, ist klar.|present/-
zahlen|Ich finde, dass man hier wohnen und Steuern zahlen soll.|base`.split('\n')) {
  const [word, line, want] = row.split('|'), b = bar(word), words = LombHeard.words(line).map(w => w.toLowerCase());
  b.hit(word, words, [words.lastIndexOf(word)], true, '', line);
  const got = b.pieces.filter(p => p.counts.size).map(p => p.key).join() || '-';
  check(line + ' (' + word + ')', want.split('/').includes(got) ? want : got, want);
}
console.log(n + ' forms bar checks passed');
