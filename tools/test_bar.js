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
// Since v0.79.0: the word table. Verbs with herunter-, heraus-, hinein- … split at the long particle.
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
}
console.log(n + ' forms bar checks passed');
