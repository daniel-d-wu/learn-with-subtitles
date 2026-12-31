// Konjunktiv II and the passive: which words belong to a chain, what the box says, and what is not marked (core/chains.js, since v0.76.0).
// deno run --allow-read tools/test_chains.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'preps', 'dict', 'levels', 'gloss', 'saved', 'reading', 'meanings', 'helpers', 'chains', 'marks']) await import(`../extension/core/${f}.js`);
const files = {}, lists = {}, load = p => files[p] ??= Deno.readTextFile('extension/dict/' + p).then(JSON.parse);
const dict = LombDict.create(load, async l => lists[l] ??= LombLevels.create(await load(`levels_${l}.json`), l));
const helpers = LombHelpers.create(dict), chains = LombChains.create(dict, helpers), meanings = LombMeanings.create({ dict, translate: async () => null });
let ok = 0, bad = 0;
const check = (name, got, want) => { if (got === want) ok++; else { bad++; console.log('FAIL', name, '\n  got   ', got, '\n  wanted', want); } };
// "w: muss … repariert werden = must be … | muss … reparieren = must repair". w passive, c Konjunktiv II, b both.
async function see(lang, line, to = 'en') {
  const words = LombHeard.words(line), out = [];
  for (const c of await chains.find(lang, line, false)) {
    const verb = c.base ? await helpers.verbIn(lang, words, line, c, false, to, u => meanings.ofUse(lang, to, u)) : null;
    const t = LombChains.tell(lang, to, c, words, verb && verb.v);
    out.push(`${c.kind}: ${t.name}${t.says ? ' = ' + t.says : ''}${t.not ? ` | ${t.not.name} = ${t.not.says}` : ''}`);
  }
  return out.join(' + ');
}
globalThis.see = see; globalThis.check = check;
// Since the PM read 100 real places (2026-12-30): a wish, a birth, and the meaning that takes an object.
for (const [line, want] of [
  ['Ich hätte gern einen Tee.', 'c: hätte gern = would like | hatte = had'], ['So ein Boot hätte Tom gerne.', 'c: hätte … gerne = would like | hatte = had'], ['Wir hätten gerne zwei Karten.', 'c: hätten gerne = would like | hatten = had'],
  ['Ich hätte dir gern geholfen.', 'c: hätte … geholfen = would have … | hatte … geholfen = had …'],
  ['Hier wurde meine Oma geboren.', 'w: wurde … geboren = was born'], ['Dort wurden sie geboren.', 'w: wurden … geboren = were born'], ['Er wurde nicht hier geboren.', 'w: wurde … geboren = was not born'],
  ['Die Heizung muss gewartet werden.', 'w: muss gewartet werden = must be … | muss … warten = must maintain'], ['Ich könnte hier warten.', 'c: könnte … warten = could … | konnte … warten = was able to …'],
  ['Die Suppe wird gekocht.', 'w: wird gekocht = is … | wird … kochen = will cook'], ['Das Feld wird bebaut.', 'w: wird bebaut = is … | wird … bebauen = will build on'],
  ['Das Paket wird angenommen.', 'w: wird angenommen = is … | wird … annehmen = will accept'], ['Ich werde oft daran erinnert.', 'w: werde … erinnert = am … | werde … erinnern = will remind'],
  ['Das wird nicht benutzt.', 'w: wird … benutzt = is not …']]) check(line, await see('de', line), want);
for (const [lang, w, want] of [['de', 'warten', 'to maintain, to service'], ['de', 'annehmen', 'to accept, to receive'], ['de', 'erinnern', 'to remind'], ['de', 'kochen', 'to cook'], ['de', 'abstimmen', 'to vote'], ['de', 'achten', 'to pay attention'], ['es', 'rezar', 'to pray'], ['es', 'volar', 'to blow up']]) {
  const u = (await dict.withList(lang, (await dict.lookup(lang, w, '')).uses)).find(x => x.pos === 'verb');
  check('passive: ' + w, String(helpers.withObject(lang, u)[0]).startsWith(want) ? want : helpers.withObject(lang, u)[0], want);
}
const all = async (lang, list, to) => { for (const [line, want] of list) check(line, await see(lang, line, to), want); };
await all('de', [
  // Alone.
  ['Ich hätte mehr Zeit.', 'c: hätte = would have | hatte = had'], ['Das wäre schön!', 'c: wäre = would be | war = was'], ['Wir wären froh.', 'c: wären = would be | waren = were'], ['Du hättest Glück.', 'c: hättest = would have | hattest = had'],
  ['Ich bräuchte einen Stift.', 'c: bräuchte = would need | brauchte = needed'], ['Er wüsste das.', 'c: wüsste = would know | wusste = knew'], ['Sie käme gern.', 'c: käme = would come | kam = came'], ['Das ginge auch.', 'c: ginge = would go; would work | ging = went'],
  ['Dann gäbe es keinen Kuchen.', 'c: gäbe'], ['Dann gäbe es Kuchen.', 'c: gäbe = there would be | es gab = there was'], ['Sie ließe uns rein.', 'c: ließe = would let | ließ = let'],
  // With a second verb.
  ['Du könntest mir helfen.', 'c: könntest … helfen = could … | konntest … helfen = were able to …'], ['Ich hätte dich angerufen.', 'c: hätte … angerufen = would have … | hatte … angerufen = had …'], ['Er wäre nach Hause gegangen.', 'c: wäre … gegangen = would have … | war … gegangen = had …'],
  ['Wir müssten früher gehen.', 'c: müssten … gehen = would have to …; should … | mussten … gehen = had to …'], ['Du hättest mir helfen können.', 'c: hättest … helfen können = could have …'], ['Ihr hättet früher kommen sollen.', 'c: hättet … kommen sollen = should have …'],
  ['Wenn du mir helfen könntest, wäre das toll.', 'c: helfen könntest = could … | konntest … helfen = were able to … + c: wäre = would be | war = was'],
  // Passive.
  ['Das Rad wird gerade repariert.', 'w: wird … repariert = is … | wird … reparieren = will repair'], ['Die Räder werden repariert.', 'w: werden repariert = are … | werden … reparieren = will repair'], ['Das Rad wurde gestern repariert.', 'w: wurde … repariert = was …'],
  ['Das Rad ist repariert worden.', 'w: ist repariert worden = has been …'], ['Die Räder waren schon verkauft worden.', 'w: waren … verkauft worden = had been …'], ['Ich werde abgeholt.', 'w: werde abgeholt = am … | werde … abholen = will pick up'],
  ['Er sagt, dass es repariert wird.', 'w: repariert wird = is … | wird … reparieren = will repair'], ['Ich warte, weil die Räder repariert werden.', 'w: repariert werden = are … | werden … reparieren = will repair'],
  // With a modal.
  ['Es muss bis morgen repariert werden.', 'w: muss … repariert werden = must be … | muss … reparieren = must repair'], ['Kann das repariert werden?', 'w: kann … repariert werden = can be … | kann … reparieren = can repair'], ['Die Räder mussten repariert werden.', 'w: mussten repariert werden = had to be … | mussten … reparieren = had to repair'],
  ['Es ist klar, dass es repariert werden muss.', 'w: repariert werden muss = must be … | muss … reparieren = must repair'], ['Das soll verkauft werden.', 'w: soll verkauft werden = is supposed to be … | soll … verkaufen = is supposed to sell'], ['Der Tisch wird morgen repariert werden.', 'w: wird … repariert werden = will be … | wird … repariert = is …'],
  // Both.
  ['Das könnte repariert werden.', 'b: könnte repariert werden = could be … | konnte … repariert werden = was able to be …'], ['Das müsste repariert werden.', 'b: müsste repariert werden = ought to be …; would have to be … | musste … repariert werden = had to be …'], ['Das sollte repariert werden.', 'b: sollte repariert werden = should be … | sollte … reparieren = should repair'],
  ['Das würde repariert werden.', 'b: würde repariert werden = would be … | wurde … repariert = was …'], ['Das Rad wäre repariert worden.', 'b: wäre repariert worden = would have been … | war … repariert worden = had been …'],
  ['Das hätte gestern repariert werden sollen.', 'b: hätte … repariert werden sollen = should have been … | sollte … repariert werden = should be …'], ['Das hätte repariert werden können.', 'b: hätte repariert werden können = could have been … | könnte … repariert werden = could be …'], ['Ich weiß, dass es hätte repariert werden müssen.', 'b: hätte repariert werden müssen = would have had to be … | müsste … repariert werden = would have to be …'],
  // nicht, kein.
  ['Das muss nicht repariert werden.', 'w: muss … repariert werden = doesn’t have to be …'], ['Die Räder müssen nicht repariert werden.', 'w: müssen … repariert werden = don’t have to be …'], ['Das darf nicht vergessen werden.', 'w: darf … vergessen werden = must not be …'], ['Kein Rad muss repariert werden.', 'w: muss repariert werden'], ['Das hätte nie verkauft werden dürfen.', 'b: hätte … verkauft werden dürfen'], ['Ich hätte das nicht gekauft.', 'c: hätte … gekauft = would not have …'],
  // Far apart, over two lines; two chains; split and reflexive verbs.
  ['Das alte Rad muss heute Abend noch vor dem Essen\nin der Werkstatt meines Bruders repariert werden.', 'w: muss … repariert werden = must be … | muss … reparieren = must repair'],
  ['Das muss gemacht werden, aber das könnte verkauft werden.', 'w: muss gemacht werden = must be … | muss … machen = must do + b: könnte verkauft werden = could be … | konnte … verkauft werden = was able to be …'],
  ['Die Kinder müssen abgeholt werden.', 'w: müssen abgeholt werden = must be … | müssen … abholen = must pick up'], ['Er wird morgen angerufen.', 'w: wird … angerufen = is … | wird … anrufen = will call'], ['Ich könnte mich umziehen.', 'c: könnte … umziehen = could … | konnte … umziehen = was able to …'],
  // Not marked.
  ['Ich würde bleiben.', ''], ['Das sollte gehen.', ''], ['Er wollte kommen.', ''], ['Er wird alt.', ''], ['Er wird Lehrer.', ''], ['Sie wird das reparieren.', ''], ['Das Rad ist repariert.', ''], ['Sie ist verheiratet.', ''], ['Er wird bekannt.', ''], ['Das kann bekannt werden.', ''], ['Er wurde verrückt.', ''], ['Die Würde des Menschen.', ''], ['Sie gingen nach Hause.', ''], ['Sie ließen uns rein.', ''], ['Er muss Arzt werden.', ''], ['Ich habe das Rad repariert.', ''], ['Er möchte Lehrer werden.', ''], ['Sie wird müde.', ''],
]);
await all('es', [
  ['¡Sería genial!', 'c: sería = would be | era = was'], ['Yo haría un pastel.', 'c: haría = would do; would make | hacía = did; used to do'], ['Me gustaría quedarme aquí.', 'c: gustaría = would like | gustaba = liked'], ['Tendría más tiempo.', 'c: tendría = would have | tenía = had'], ['Hablaríamos con ella.', 'c: hablaríamos = would speak | hablábamos = used to speak'],
  ['Podría ayudarte.', 'c: podría ayudarte = could … | podía ayudar = was able to …'], ['Habría llamado antes.', 'c: habría llamado = would have … | había llamado = had …'], ['Deberías haber venido.', 'c: deberías haber venido = should have …'], ['Tendría que salir.', 'c: tendría que salir = would have to … | tenía que salir = had to …'],
  ['El barco fue construido aquí.', 'w: fue construido = was …'], ['Las casas fueron construidas aquí.', 'w: fueron construidas = were …'], ['Es considerado el mejor.', 'w: es considerado = is …'], ['La casa ha sido vendida.', 'w: ha sido vendida = has been … | ha vendido = has …'],
  ['Tiene que ser reparado mañana.', 'w: tiene que ser reparado = has to be … | tiene que reparar = has to fix'], ['Las bicis tienen que ser reparadas.', 'w: tienen que ser reparadas = have to be … | tienen que reparar = have to fix'], ['Puede ser reparado.', 'w: puede ser reparado = can be … | puede reparar = can fix'], ['Debe ser reparado.', 'w: debe ser reparado = must be … | debe reparar = must fix'],
  ['Podría ser vendido.', 'b: podría ser vendido = could be … | podía ser vendido = was able to be …'], ['Debería haber sido revisado ayer.', 'b: debería haber sido revisado = should have been … | debería ser revisado = should be …'], ['No puede ser reparado.', 'w: puede ser reparado = cannot be …'], ['No tiene que ser reparado.', 'w: tiene que ser reparado = doesn’t have to be …'], ['Nunca fue vendido.', 'w: fue vendido'], ['¿Puede ser reparado?', 'w: puede ser reparado = can be … | puede reparar = can fix'],
  // Not marked: the past of verbs in -r, what something is like, "se", hubiera.
  ['Quería un café.', ''], ['Corría por el parque.', ''], ['Abría la puerta.', ''], ['Se moría de risa.', ''], ['Es complicado.', ''], ['Fue divertido.', ''], ['Es un hecho.', ''], ['Se vende la casa.', ''], ['Se puede hacer.', ''], ['Si tuviera tiempo.', ''], ['Es muy conocido.', ''], ['La casa está vendida.', ''],
]);
// Since the Tester's round (2026-12-30): nouns that look like a participle, "bestimmt", "bekommen wird" = will get, "haberlo", "habría que".
await all('es', [
  ['Mi hermana es abogada.', ''],
  ['Mi hermano es abogado.', ''],
  ['El pescado es fresco.', ''],
  ['Eso es pescado.', ''],
  ['Eso fue comida para todos.', ''],
  ['Habría comida de sobra.', 'c: habría = there would be | había = there was'],
  ['Habría pescado fresco.', 'c: habría = there would be | había = there was'],
  ['Habría pescado un atún.', 'c: habría pescado = would have … | había pescado = had …'],
  ['La cena será comida italiana.', ''],
  ['Fue soldado muchos años.', ''],
  ['El coche fue vendido ayer.', 'w: fue vendido = was …'],
  ['Ella fue elegida presidenta.', 'w: fue elegida = was …'],
  ['La carta fue enviada por él.', 'w: fue enviada = was …'],
  ['El ladrón fue detenido.', 'w: fue detenido = was …'],
  ['La casa será vendida.', 'w: será vendida = will be …'],
  ['Debería haberlo sabido.', 'c: debería haberlo sabido = should have …'],
  ['Tendría que haberte llamado.', 'c: tendría que haberte llamado = should have …'],
  ['Podría haberse roto.', 'c: podría haberse roto = could have …'],
  ['Habría que hacerlo.', 'c: habría que hacerlo = one would have to … | había que hacer = one had to …'],
  ['Habría que llamar al médico.', 'c: habría que llamar = one would have to … | había que llamar = one had to …'],
  ['No habría que hacerlo.', 'c: habría que hacerlo'],
  ['Habría que esperar.', 'c: habría que esperar = one would have to … | había que esperar = one had to …'],
  ['Podría haberlo comprado.', 'c: podría haberlo comprado = could have …'],
  ['La puerta fue abierta.', 'w: fue abierta = was …'],
  ['Puede ser abogado.', ''],
  ['Puede ser reparado.', 'w: puede ser reparado = can be … | puede reparar = can fix'],
  ['Fue herido en el brazo.', 'w: fue herido = was …']
]);
await all('de', [
  ['Morgen wirst du bestimmt nach Hause fahren.', ''],
  ['Das wird bestimmt gut.', ''],
  ['Der Preis wird vom Markt bestimmt.', 'w: wird … bestimmt = is … | wird … bestimmen = will determine'],
  ['Er wird wiederholt mit dem Zug fahren.', ''],
  ['Er sagt, dass sie das Paket bekommen wird.', ''],
  ['Ich glaube, dass er das vergessen wird.', ''],
  ['Er sagt, dass sie das Haus verlassen wird.', ''],
  ['Er sagt, dass sie das Paket bekommen werden.', ''],
  ['Er sagt, dass es repariert wird.', 'w: repariert wird = is … | wird … reparieren = will repair'],
  ['Er sagt, dass das Haus verlassen wurde.', 'w: verlassen wurde = was …'],
  ['Er wäre fast ertrunken.', 'c: wäre … ertrunken = would have … | war … ertrunken = had …'],
  ['Er wäre fast abgestürzt.', 'c: wäre … abgestürzt = would have … | war … abgestürzt = had …'],
  ['Sie wäre fast erfroren.', 'c: wäre … erfroren = would have … | war … erfroren = had …'],
  ['Er wäre beinahe gestürzt.', 'c: wäre … gestürzt = would have … | war … gestürzt = had …'],
  ['Sie wäre eingeschlafen.', 'c: wäre eingeschlafen = would have … | war … eingeschlafen = had …'],
  ['Das Auto wird in der Werkstatt repariert.', 'w: wird … repariert = is … | wird … reparieren = will repair'],
  ['Der Tisch wird von Hand gemacht.', 'w: wird … gemacht = is … | wird … machen = will do'],
  ['Er wird gezwungen zu gehen.', ''],
  ['Du wirst gebeten zu warten.', ''],
  ['Die Kinder werden morgen vom Bus abgeholt.', 'w: werden … abgeholt = are … | werden … abholen = will pick up'],
  ['Er wäre fast ausgerutscht.', 'c: wäre … ausgerutscht = would have … | war … ausgerutscht = had …'],
  ['Es wäre fast verkauft.', 'c: wäre = would be | war = was']
]);
// The Tester's second round (2026-12-30): the no that stands further away, adjectives after ser, the right person in the other language.
await all('es', [
  ['No todo puede ser vendido.', 'w: puede ser vendido'],
  ['No siempre puede ser limpiado.', 'w: puede ser limpiado'],
  ['Ninguna puerta fue pintada.', 'w: fue pintada'],
  ['Ningún coche será reparado hoy.', 'w: será reparado'],
  ['No puede ser vendido.', 'w: puede ser vendido = cannot be …'],
  ['No sé si puede ser vendido.', 'w: puede ser vendido = can be … | puede vender = can sell'],
  ['Nadie cree que fue robado.', 'w: fue robado = was …'],
  ['La casa no fue vendida.', 'w: fue vendida = was not …'],
  ['La puerta fue abierta por nadie.', 'w: fue abierta'],
  ['La siesta fue relajada.', ''],
  ['La obra fue entretenida.', ''],
  ['Sería arriesgado.', 'c: sería = would be | era = was'],
  ['Sería vendido.', 'b: sería vendido = would be … | era vendido = was …'],
  ['El viaje fue agitado.', ''],
  ['La carrera fue reñida.', ''],
  ['El puente fue construido.', 'w: fue construido = was …'],
  ['Una correría sin fin.', ''],
  ['La compraría mañana.', 'c: compraría = would buy | compraba = used to buy'],
  ['Compraría pan.', 'c: compraría = would buy | compraba = used to buy'],
  ['Puedes ser elegido.', 'w: puedes ser elegido = can be … | puedes elegir = can choose'],
  ['Has sido invitado.', 'w: has sido invitado = have been … | has invitado = have …'],
  ['He sido invitado.', 'w: he sido invitado = have been … | he invitado = have …'],
  ['Soy invitado por Ana.', 'w: soy invitado = am …']
], 'en');
await all('es', [
  ['Puedes ser elegido.', 'w: puedes ser elegido = kannst … werden | puedes elegir = kannst wählen'],
  ['Puedo ser elegido.', 'w: puedo ser elegido = kann … werden | puedo elegir = kann wählen'],
  ['Fuiste invitado.', 'w: fuiste invitado = wurdest …'],
  ['He sido invitado.', 'w: he sido invitado = bin … worden | he invitado = habe …'],
  ['Has sido invitado.', 'w: has sido invitado = bist … worden | has invitado = hast …'],
  ['No puedes ser elegido.', 'w: puedes ser elegido = kannst nicht … werden'],
  ['Somos invitados.', ''],
  ['Podemos ser elegidos.', 'w: podemos ser elegidos = können … werden | podemos elegir = können wählen'],
  ['Podéis ser elegidos.', 'w: podéis ser elegidos'],
  ['Tienes que ser operado.', 'w: tienes que ser operado = musst … werden | tienes que operar = musst operieren'],
  ['Deberías ser elegido.', 'b: deberías ser elegido = solltest … werden | debías ser elegido = musstest … werden'],
  ['Podrías venir.', 'c: podrías venir = könntest … | podías venir = konntest …'],
  ['Fui invitado.', 'w: fui invitado = wurde …'],
  ['Deberías haber llamado.', 'c: deberías haber llamado = hättest … sollen'],
  ['Podrían venir.', 'c: podrían venir = könnten … | podían venir = konnten …'],
  ['Habrías ganado.', 'c: habrías ganado = hättest …; wärst … | habías ganado = hattest …; warst …'],
  ['No debes ser visto.', 'w: debes ser visto = darfst nicht … werden'],
  ['Tendrías que haber sido operado.', 'b: tendrías que haber sido operado = hättest … werden müssen | tendrías que ser operado = müsstest … werden'],
  ['Vas a ser elegido.', 'w: vas a ser elegido = wirst … werden | vas a elegir = wirst wählen'],
  ['Sería vendido.', 'b: sería vendido = würde … werden | era vendido = wurde …']
], 'de');
await all('de', [
  ['Ich bin eingeladen worden.', 'w: bin eingeladen worden = have been …'],
  ['Du bist eingeladen worden.', 'w: bist eingeladen worden = have been …'],
  ['Ich wurde eingeladen.', 'w: wurde eingeladen = was …'],
  ['Ich werde nicht eingeladen.', 'w: werde … eingeladen = am not …'],
  ['Du könntest recht haben.', 'c: könntest … haben = could … | konntest … haben = were able to …'],
  ['Das könnte teuer werden.', 'c: könnte … werden = could … | konnte … werden = was able to …'],
  ['Er müsste krank werden.', 'c: müsste … werden = would have to …; should … | musste … werden = had to …'],
  ['Das dürfte nicht mehr als zehn Euro kosten.', 'c: dürfte … kosten'],
  ['Die Lage wird angespannt.', ''],
  ['Ich muss operiert werden.', 'w: muss operiert werden = must be … | muss … operieren = must operate'],
  ['Das wäre nicht übel.', 'c: wäre']
], 'en');
await all('de', [
  ['Das wäre nicht übel.', 'c: wäre = no sería; no estaría'],
  ['Das wäre schön.', 'c: wäre = sería; estaría | war = era; estaba'],
  ['Ich bin eingeladen worden.', 'w: bin eingeladen worden = he sido …'],
  ['Du bist eingeladen worden.', 'w: bist eingeladen worden = has sido …'],
  ['Er ist eingeladen worden.', 'w: ist eingeladen worden = ha sido …'],
  ['Wir sind eingeladen worden.', 'w: sind eingeladen worden'],
  ['Ihr seid eingeladen worden.', 'w: seid eingeladen worden'],
  ['Du könntest helfen.', 'c: könntest helfen = podrías … | konntest … helfen = podías …'],
  ['Ich könnte helfen.', 'c: könnte helfen = podría … | konnte … helfen = podía …'],
  ['Wir könnten helfen.', 'c: könnten helfen'],
  ['Sie könnten helfen.', 'c: könnten helfen = podrían … | konnten … helfen = podían …'],
  ['Du wirst operiert.', 'w: wirst operiert = eres … | wirst … operieren = vas a operar'],
  ['Ich muss operiert werden.', 'w: muss operiert werden = tengo que ser … | muss … operieren = tengo que operar'],
  ['Du musst nicht operiert werden.', 'w: musst … operiert werden = no tienes que ser …'],
  ['Du wärst froh.', 'c: wärst = serías; estarías | warst = eras; estabas'],
  ['Ich wurde abgeholt.', 'w: wurde abgeholt = fui …'],
  ['Das ginge nicht.', 'c: ginge = no iría; no funcionaría'],
  ['Du hättest gern Tee.', 'c: hättest gern = querrías | hattest = tenías'],
  ['Du hättest mir helfen können.', 'c: hättest … helfen können = podrías haber …'],
  ['Wenn ich reich wäre.', 'c: wäre = sería; estaría | war = era; estaba'],
  ['Du darfst nicht gesehen werden.', 'w: darfst … gesehen werden = no debes ser …'],
  ['Du hättest gewonnen.', 'c: hättest gewonnen = habrías … | hattest … gewonnen = habías …'],
  ['Er wäre gekommen.', 'c: wäre gekommen = habría … | war … gekommen = había …'],
  ['Wir wären froh.', 'c: wären'],
  ['Das könnte nicht repariert werden.', 'b: könnte … repariert werden = no podría ser …'],
  ['Die Räder werden repariert.', 'w: werden repariert = son … | werden … reparieren = van a reparar'],
  ['Du würdest gesehen werden.', 'b: würdest gesehen werden = serías … | wurdest … gesehen = fuiste …']
], 'es');
// The third round: who does it stands in the same clause; verschlossen and cumplido can be a passive, in a story or with por.
await all('de', [
  ['Ich denke, unser Nachbar wurde verhaftet.', 'w: wurde verhaftet = fue …'],
  ['Ich denke unser Nachbar wurde verhaftet.', 'w: wurde verhaftet = fue …'],
  ['Ich glaube, dass Tom verhaftet wurde.', 'w: verhaftet wurde = fue …'],
  ['Ich glaube, dass ich verhaftet wurde.', 'w: verhaftet wurde = fui …'],
  ['Ich wurde verhaftet.', 'w: wurde verhaftet = fui …'],
  ['Gestern wurde ich verhaftet.', 'w: wurde … verhaftet = fui …'],
  ['Als ich ankam, wurde Tom verhaftet.', 'w: wurde … verhaftet = fue …'],
  ['Weil ich im Park gesehen wurde.', 'w: gesehen wurde = fui …'],
  ['Ich kenne den Mann, der verhaftet wurde.', 'w: verhaftet wurde = fue …'],
  ['Ich selbst wurde gewählt.', 'w: wurde gewählt = fui …'],
  ['Wir denken, die Häuser werden verkauft.', 'w: werden verkauft = son … | werden … verkaufen = van a vender'],
  ['Wenn ich könnte.', 'c: könnte = podría | konnte = podía'],
  ['Ich habe gehört, meine Tante müsste operiert werden.', 'b: müsste operiert werden = tendría que ser … | musste … operiert werden = tuvo que ser …'],
  ['Ich muss operiert werden.', 'w: muss operiert werden = tengo que ser … | muss … operieren = tengo que operar'],
  ['Obwohl ich nicht eingeladen wurde.', 'w: eingeladen wurde = no fui …'],
  ['Ich hoffe, der Zaun könnte repariert werden.', 'b: könnte repariert werden = podría ser … | konnte … repariert werden = pudo ser …'],
  ['Ich weiß nicht, warum mein Rad gestohlen wurde.', 'w: gestohlen wurde = fue …']
], 'es');
await all('de', [
  ['Ich weiß, Tom muss nicht abgeholt werden.', 'w: muss … abgeholt werden = doesn’t have to be …'],
  ['Ich muss nicht abgeholt werden.', 'w: muss … abgeholt werden = don’t have to be …'],
  ['Ich glaube, dass der Brief geschickt worden ist.', 'w: geschickt worden ist = has been …'],
  ['Die Tür wurde verschlossen.', 'w: wurde verschlossen = was …'],
  ['Der Verlust wird ausgeglichen.', 'w: wird ausgeglichen = is … | wird … ausgleichen = will balance'],
  ['Ich wurde allein gelassen.', 'w: wurde … gelassen = was …'],
  ['Er wurde als Trainer engagiert.', 'w: wurde … engagiert = was …'],
  ['Das Tor wäre verschlossen.', 'c: wäre = would be | war = was'],
  ['Die Lage wird angespannt.', ''],
  ['Der Zug wurde angesagt.', 'w: wurde angesagt = was …']
], 'en');
await all('es', [
  ['La promesa fue cumplida.', 'w: fue cumplida = was …'],
  ['El debate fue moderado por mi tía.', 'w: fue moderado = was …'],
  ['El debate fue moderado.', ''],
  ['El niño fue aislado.', 'w: fue aislado = was …'],
  ['Mi primo es cumplido.', ''],
  ['La siesta fue relajada por la tarde.', ''],
  ['La cena fue preparada por mi abuela.', 'w: fue preparada = was …'],
  ['La cena fue preparada.', 'w: fue preparada = was …'],
  ['El plan será frustrado.', 'w: será frustrado = will be …'],
  ['El aumento fue moderado por la mañana.', ''],
  ['La fiesta ha sido entretenida.', ''],
  ['El sitio ha sido ocupado.', 'w: ha sido ocupado = has been … | ha ocupado = has …'],
  ['El discurso fue pronunciado por la alcaldesa.', 'w: fue pronunciado = was …']
], 'en');
await all('es', [
  ['Mi tío fue criado en una granja.', 'w: fue criado = was …'],
  ['Su nombre fue agregado a la lista.', 'w: fue agregado = was …'],
  ['Mi tía fue abogada.', '']
], 'en');
console.log(`${ok} ok, ${bad} failed`); if (bad) Deno.exit(1);
