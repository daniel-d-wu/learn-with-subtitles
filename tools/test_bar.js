// deno run --allow-read tools/test_bar.js
for (const path of ['extension/core/heard', 'dashboard/family', 'dashboard/forms_bar']) await import('../' + path + '.js');
const data = {};
for (const l of ['de','es']) {
  const d = JSON.parse(Deno.readTextFileSync('dashboard/data/bar_' + l + '.json'));
  data[l] = { verbs: d.verbs, same: new Set(d.same) };
}
let n = 0;
const check = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(what + ': ' + JSON.stringify(actual) + ' expected ' + JSON.stringify(expected));
  n++;
};
const bar = (base, gender = '', plurals = [], l = 'de', split = '') => LombBar.create(l, base, gender, plurals, data[l], split);
function hear(b, line, word) {
  const words = LombHeard.words(line).map(w => w.toLowerCase());
  const at = word.toLowerCase().split(' ').map(w => words.indexOf(w));
  b.hit(word, words, at, true, line.slice(0, line.indexOf(word)));
  return b.pieces.filter(p => p.counts.size).map(p => p.key).join();
}
for (const [article, slot] of [['der','der'],['ein','der'],['den','den'],['einen großen','den'],["'nen",'den'],['keinen sehr großen','den'],['meinen','den'],['im','dem'],['diesem','dem'],['nem','dem'],['die','plural'],['viele','plural'],['meine','plural'],['3','plural'],['','']]) {
  check(article, hear(bar('koffer','m'), article + ' Koffer', 'Koffer'), slot);
}
for (const [base, gender, word, want] of [['küche','f','zur','der'],['küche','f','ne','die'],['haus','n','ans','das'],['haus','n','beim','dem'],['milch','f','ner','der']]) {
  check(base + word, hear(bar(base, gender), word + ' ' + base, base), want);
}
check('dative plural', hear(bar('tisch','m',['tische']), 'den Tischen', 'Tischen'), 'plural');
for (const [base, word, line, slot] of [
  ['junge','Jungen','Mit dem Jungen reden.','dem'], ['name','Namen','Ich habe deinen Namen vergessen.','den'],
  ['student','Studenten','Ich kenne den Studenten.',''], ['student','Studenten','Mit den Studenten','plural'],
  ['junge','Jungen','die Jungen','plural'], ['junge','Jungen','Jungen lesen','plural'],
  ['kunde','Kunden','zum Kunden','dem'], ['zimmer','Zimmern','In den Zimmern','plural']
]) check(line, hear(bar(base,base === 'zimmer' ? 'n' : 'm',[base === 'zimmer' ? 'zimmer' : word.toLowerCase()]),line,word),slot);
for (const [line, slot] of [
  ['Du musst sie fragen','base'], ['Da können wir heute noch fragen','base'],
  ['Würde ich sie jetzt fragen','base'], ['Wir wollen gehen, aber wir fragen','present'],
  ['Wir fragen morgen.','present'], ['Wir fragen','present'], ['Wir lassen sie lieber fragen','base']
]) check(line, hear(bar('fragen'), line, 'fragen'), slot);
check('Milk', bar('milch','f').pieces.length, 2);
check('plural only', bar('leute','p'), null);
check('adjective', bar('schön'), null);
check('Spanish adjective', bar('bonito','',[],'es'), null);
check('Spanish noun', hear(bar('mano','f',['manos'],'es'),'dos manos','manos'), 'plural');
check('German plural', hear(bar('küche','f',['küchen']),'Küchen','Küchen'), 'plural');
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
check('past hint',bar('anziehen').pieces[2].example,'zog … an');
check('würde',bar('werden').pieces[4].example,'würde');
check('short form without a dictionary verb tag', LombFamily.sameKind('de', 'sein', true, 'wär', []), true);
check('short form outside the possessive', LombFamily.sameKind('de', 'sein', false, 'wär', []), false);
check('disputed mood', hear(bar('machen'), 'Er mache das.', 'mache'), '');
check('indicative', hear(bar('machen'), 'Ich mache das.', 'mache'), 'present');
check('wär under sein', LombFamily.rowBase('de',{text:'wär',base:'sein'},null,()=>null),'sein');
const es = bar('llevar','',[],'es');
check('empty', hear(es,'llevamos','llevamos'),'');
for (const w of ['llevar','llevo','llevó','llevaba','llevado','lleve']) hear(es,'que ' + w,w);
check('full',es.pieces.map(p=>p.counts.size),[1,1,1,1,1,1]);
check('Spanish examples',es.pieces.map(p=>p.example),['llevar','lleva','llevó','llevaba','llevado','lleve']);
check('reflexive',hear(bar('acordarse','',[],'es'),'me acuerdo','me acuerdo'),'present');
const b = bar('koffer','m');
const got = LombFamily.collect({lang:'de',base:'koffer',noun:true,bar:b,baseOf:w=>w,marksOf:()=>[],
  refs:['den Koffer','einen Koffer','den Koffer','mein Koffer'].map((text,i)=>({text,at:String(i)}))});
check('rows per article',got.forms.map(f=>[f.text,f.n]),[['den Koffer',3],['der Koffer',1]]);
check('counts include repeated lines',[...b.pieces[1].counts],[['den',2],['einen',1]]);
console.log(n + ' forms bar checks passed');
