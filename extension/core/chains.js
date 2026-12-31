// Verb chains (since v0.76.0, ops/pm/specs/verb-chains.md): Konjunktiv II ("könntest … helfen", "sería") and the passive, also with a
// modal ("muss … repariert werden", "tiene que ser reparado"). Finds all pieces of a chain, says what it does, and what looks almost the
// same but means something else. Nothing is guessed: no clear chain, no mark. Used by core/marks.js (the marks) and background.js (the box).
//
// create(dict, helpers).find(lang, text, continues) -> Promise of [{ kind, at, key, main, base, pl, neg }]
//   kind  "c" Konjunktiv II · "w" passive · "b" both at once: one chain, it counts as passive when that is switched on
//   at    the places of its pieces · main, base: the full verb, where it stands · key: what it does, a line of the tables below
//   also  the place of a word that is named with them but not marked (hätte … gern)
//   neg   1 = with nicht / no, 2 = another word that turns it around (kein, nie): then the box gives no meaning
// tell(lang, to, chain, words, v) -> { name, says, not: { name, says } | null }: the texts of the box in language to; v = the verb there
(function (g) {
  'use strict';
  const set = s => new Set(s.split(' ')), lc = w => w.toLowerCase();

  // ---------- German ----------
  // Every form -> [what it is, plural or du]. "ließen" and "gingen" are the plain past too, so they are not here; sollte and wollte only
  // count inside a passive.
  const DE = Object.create(null);
  const put = (key, sg, pl) => { for (const w of sg.split(' ')) DE[w] = [key, false]; for (const w of (pl || '').split(' ').filter(Boolean)) DE[w] = [key, true]; };
  put('wird', 'werde wird', 'wirst werdet werden'); put('wurde', 'wurde', 'wurdest wurden wurdet'); put('würde', 'würde', 'würdest würden würdet');
  put('ist', 'bin ist', 'bist sind seid'); put('war', 'war', 'warst waren wart'); put('wäre', 'wäre', 'wärst wärest wären wärt wäret');
  put('hat', 'habe hat', 'hast haben habt'); put('hatte', 'hatte', 'hattest hatten hattet'); put('hätte', 'hätte', 'hättest hätten hättet');
  put('kann', 'kann', 'kannst können könnt'); put('muss', 'muss', 'musst müssen müsst'); put('soll', 'soll', 'sollst sollen sollt'); put('darf', 'darf', 'darfst dürfen dürft');
  put('konnte', 'konnte', 'konntest konnten konntet'); put('musste', 'musste', 'musstest mussten musstet'); put('durfte', 'durfte', 'durftest durften durftet'); put('sollte', 'sollte', 'solltest sollten solltet');
  put('könnte', 'könnte', 'könntest könnten könntet'); put('müsste', 'müsste', 'müsstest müssten müsstet'); put('dürfte', 'dürfte', 'dürftest dürften dürftet');
  put('will', 'will', 'willst wollen wollt'); put('wollte', 'wollte', 'wolltest wollten wolltet'); put('möchte', 'möchte', 'möchtest möchten möchtet');
  put('bräuchte', 'bräuchte', 'bräuchtest bräuchten bräuchtet'); put('wüsste', 'wüsste', 'wüsstest wüssten wüsstet'); put('käme', 'käme', 'kämst kämen kämt'); put('ginge', 'ginge'); put('gäbe', 'gäbe', 'gäbst gäben gäbt'); put('ließe', 'ließe');
  const PASSIVE = set('kann muss soll darf konnte musste durfte sollte könnte müsste dürfte wird würde');           // … repariert werden
  const ALONE = set('hätte wäre könnte müsste dürfte bräuchte wüsste käme ginge gäbe ließe'), FULL = set('bräuchte wüsste käme ginge gäbe ließe'), REAL = set('könnte müsste dürfte');
  const LAST = set('können sollen müssen dürfen wollen');                                                             // hätte … helfen können
  const WAS = { __proto__: null, 'hätte': 'hatte', 'wäre': 'war', 'könnte': 'konnte', 'müsste': 'musste', 'dürfte': 'durfte', 'bräuchte': 'brauchte', 'wüsste': 'wusste', 'käme': 'kam', 'ginge': 'ging', 'gäbe': 'gab', 'ließe': 'ließ', 'würde': 'wurde' };
  // hättest -> hattest, wären -> waren, käme -> kam: the plain past of the same person.
  const plainPast = w => { const [key] = DE[w], was = WAS[key], plain = w.replace('ä', 'a').replace('ö', 'o').replace('ü', 'u'); return /^(war|kam|ging|gab|ließ)$/.test(was) ? plain.replace(/e(st|t)?$/, '$1') : plain; };
  // Adjectives that look like a participle: "kann bekannt werden" is to become known.
  const NO_PASSIVE = set('bekannt unbekannt berühmt beliebt verrückt erwachsen betrunken verliebt vertraut bewusst erfahren verheiratet geeignet begeistert interessiert aufgeregt gestresst besorgt entspannt verwirrt frustriert genervt motiviert ' +
    'enttäuscht überzeugt verzweifelt beschäftigt gewohnt befreundet verwandt gesund gerecht gemein gewiss genau besessen bescheiden verschieden verlegen überlegen abgelegen gelegen vollkommen konzentriert kompliziert engagiert gespannt geschickt beeindruckt angespannt gereizt ausgeglichen verschlossen aufgebracht zerstritten angetan angesagt entschlossen deprimiert irritiert distanziert verkrampft verspannt routiniert unverheiratet gelassen');
  // Of these, the ones that are nearly always the passive after werden: "die Tür wurde verschlossen". After wäre they stay a state.
  const DONE_TOO = set('verschlossen ausgeglichen aufgebracht angesagt gelassen engagiert überzeugt enttäuscht beeindruckt beschäftigt geschickt gespannt erfahren irritiert');
  const STILL = w => NO_PASSIVE.has(w) && !DONE_TOO.has(w);
  const WITH_SEIN = set('gehen kommen fahren laufen fliegen reisen bleiben sein werden passieren geschehen sterben fallen steigen springen schwimmen wachsen stehen schlafen wachen verschwinden gelingen begegnen folgen rennen ziehen entstehen platzen explodieren scheitern erscheinen landen wandern flüchten umkommen treten brechen ' +
    'ertrinken stürzen erfrieren verhungern verdursten verbluten ersticken verunglücken sinken versinken eilen klettern kriechen rutschen stolpern tauchen segeln fliehen entkommen entgehen vergehen zerfallen schmelzen genesen gelangen geraten misslingen glücken erschrecken ' +
    'joggen radeln reiten rollen gleiten schleichen flitzen rasen marschieren kippen kentern kollabieren erblinden erkranken verblühen vertrocknen verreisen verwelken einschlafen auftauchen aufwachsen auswandern abhauen ausrasten eintreffen auftreten eintreten');
  const AFTER = /^(in|im|ins|an|am|ans|auf|bei|beim|mit|nach|von|vom|vor|aus|für|um|über|unter|durch|gegen|ohne|bis|seit|hinter|neben|zwischen|während|wegen|als|wie)$/;
  const SUB = set('dass weil wenn ob obwohl bevor nachdem während sodass falls sobald solange indem damit was wer wie wo wann warum wieso welche welcher welches die der das den dem denen');
  const TURNS = /^(kein\p{L}*|nie|niemals|niemand\p{L}*|nichts|weder|nirgends)$/u;
  const FAR = 14;

  async function german(text, continues, D) {
    const tokens = [...text.matchAll(g.LombHeard.WORD_RE)], low = tokens.map(m => lc(m[0])), out = [];
    if (!low.some(w => w in DE) || text.length > 12 && text === text.toUpperCase()) return out;
    const memo = new Map(), form = i => { if (!memo.has(i)) memo.set(i, D.helpers.formsOf(tokens[i][0])); return memo.get(i); };
    const part = async i => { if (STILL(low[i]) || low[i] in DE) return null; const f = await form(i); return f.part && !STILL(f.part) ? f.part : null; };
    for (let from = 0; from < low.length;) {
      const { first, last } = g.LombReflexive.clauseOf(text, from), used = new Set();
      from = last + 1;
      const neg = i => { let n = 0; for (let j = first; j <= last; j++) if (TURNS.test(low[j]) || low[j] === 'nicht' && (low[j + 1] === 'nur' || /^(mehr|weniger)$/.test(low[j + 1] || '') && low[j + 2] === 'als')) return 2; else if (low[j] === 'nicht') n = 1; return n; };
      const add = (kind, key, i, main, base, at) => { at = [...new Set(at)].sort((a, b) => a - b); if (at.some(x => used.has(x))) return; for (const x of at) used.add(x); out.push({ kind, key, i, main, base, at, pl: DE[low[i]][1], neg: neg(i), first }); };
      // A form of these verbs that is small, or the first of its sentence: not "die Würde", "das Können".
      const is = i => i >= first && i <= last && low[i] in DE && (tokens[i][0] === low[i] || i === first) ? DE[low[i]][0] : null;
      // The helper of a chain whose other pieces start at a: right after them ("… repariert werden muss"), or before, with no other in between.
      const helper = (a, b, fits) => {
        const after = is(b + 1);
        if (after) return fits.has(after) && (b + 1 === last || AFTER.test(low[b + 2])) ? b + 1 : -1;
        for (let i = a - 1; i >= Math.max(first, a - FAR); i--) if (is(i) && !(low[i] === 'haben' || low[i] === 'werden' && i !== a - 1 && false)) return fits.has(is(i)) ? i : -1;
        return -1;
      };
      // 1. "… repariert werden", "… repariert worden": the clearest pieces first.
      for (let j = first + 1; j <= last; j++) {
        if (low[j] !== 'werden' && low[j] !== 'worden' || tokens[j][0] !== low[j]) continue;
        const base = await part(j - 1);
        if (!base) continue;
        if (low[j] === 'worden') {
          if (low[j + 1] === 'sein') continue;
          const i = helper(j - 1, j, set('ist war wäre'));
          if (i >= 0) add(is(i) === 'wäre' ? 'b' : 'w', is(i) + ' worden', i, j - 1, base, [i, j - 1, j]);
          continue;
        }
        if (j < last && LAST.has(low[j + 1])) {                                        // hätte … repariert werden sollen
          let i = -1;
          for (let x = j - 2; x >= Math.max(first, j - FAR) && i < 0; x--) if (is(x)) i = x;
          if (i >= 0 && is(i) === 'hätte') { add('b', 'hätte werden ' + low[j + 1], i, j - 1, base, [i, j - 1, j, j + 1]); continue; }
          if (i >= 0) continue;
        }
        const i = helper(j - 1, j, PASSIVE);
        if (i >= 0) { const key = is(i); add(/^(könnte|müsste|dürfte|sollte|würde)$/.test(key) ? 'b' : 'w', key + ' werden', i, j - 1, base, [i, j - 1, j]); continue; }
        // "…, dass sie repariert werden": the plain passive. Without a word that opens the clause it may be the rest of a longer chain.
        let alone = j === last && (SUB.has(low[first]) || first > 0 && SUB.has(low[first + 1])) && first < j - 2 && !(await form(j - 1)).inf;
        for (let x = first; x < j - 1 && alone; x++) if (is(x)) alone = false;
        if (alone) add('w', 'wird', j, j - 1, base, [j - 1, j]);
      }
      // 2. "wird … repariert", "…, weil es repariert wurde".
      for (let i = first; i <= last; i++) {
        const key = is(i);
        if (key !== 'wird' && key !== 'wurde' || used.has(i)) continue;
        if (i === last && i > first + 1) {
          // "…, dass sie das Paket bekommen wird": will get. Only with a participle of its own look is it sure.
          const base = key === 'wird' && (await form(i - 1)).inf ? null : await part(i - 1);
          if (base && low[i] !== 'werden' && ![...Array(i - first).keys()].some(x => is(first + x))) { add('w', key, i, i - 1, base, [i - 1, i]); continue; }
        }
        for (let j = i + 1; j <= Math.min(last, i + FAR); j++) {
          if (is(j) || /^(haben|sein|zu|worden|geworden)$/.test(low[j])) break;
          if (j < last && !AFTER.test(low[j + 1])) continue;
          const base = await part(j);
          if (!base) continue;
          const f = await form(j);
          if (low[j] === 'bestimmt' && !low.slice(i + 1, last + 1).some(w => /^(von|vom|durch)$/.test(w))) break;       // "wird bestimmt": surely
          if (key === 'wird' && f.inf) break;                                          // "wird vergessen": will forget, or is forgotten
          let other = false;                                                            // "wird … von … bezahlt": only one verb at the end
          for (let x = j + 1; x <= last && !other; x++) { const y = await form(x); other = !!is(x) || low[x] === tokens[x][0] && !g.LombReflexive.NO_VERB.has(low[x]) && !!(y.part && !STILL(low[x]) || key === 'wird' && low[x - 1] !== 'zu' && (y.inf || /^(haben|sein|werden)$/.test(low[x]))); }
          if (!other) add('w', key, i, j, base, [i, j]);
          break;
        }
      }
      // 3. Konjunktiv II: with its second verb if that is clear, else alone. The form itself is never in doubt.
      for (let i = first; i <= last; i++) {
        const key = is(i);
        if (!key || !ALONE.has(key) || used.has(i)) continue;
        const others = [...Array(last - first + 1).keys()].map(x => first + x).filter(x => x !== i && is(x) && !(x === last && (LAST.has(low[x]) || REAL.has(key) && /^(haben|werden)$/.test(low[x]))));
        let end = i === last ? i - 1 : last;
        while (end > i + 1 && i !== last && end > first && !(await verbal(end)) && [...low.slice(Math.max(i + 1, end - 4), end + 1)].some(w => AFTER.test(w))) end--;      // "könnte helfen bei …"
        const clear = !others.length && end >= first && Math.abs(end - i) <= FAR && end !== i && low[end - 1] !== 'zu';
        if (clear && !FULL.has(key)) {
          const f = await form(end), near = end - 1 >= first && end - 1 !== i ? await form(end - 1) : {};
          if (key === 'hätte' && i !== last && LAST.has(low[end]) && (near.inf || /^(haben|sein|werden)$/.test(low[end - 1])) && tokens[end - 1][0] === low[end - 1]) { add('c', 'hätte ' + low[end], i, end - 1, near.inf || low[end - 1], [i, end - 1, end]); continue; }
          if (REAL.has(key)) {
            const inf = f.inf || (/^(haben|sein|werden)$/.test(low[end]) ? low[end] : null);
            if (inf && tokens[end][0] === low[end] && !near.part) { add('c', key + ' +', i, end, inf, [i, end]); continue; }
          } else if (f.part && !ADJ_WITH_SEIN(key, low[end])) {
            const sein = [...WITH_SEIN].some(b => f.part === b || f.part.endsWith(b) && g.LombLemmaDe.PARTICLES.has(f.part.slice(0, -b.length)));
            if (key === 'hätte' || sein) { add('c', key + ' +', i, end, f.part, [i, end]); continue; }
          }
        }
        // "es gäbe": there would be. "käme … an": the split verb with its pieces.
        const pair = FULL.has(key) && (await D.dict.pairsOf('de', text, continues)).find(p => p.at.includes(i) && !/^sich /.test(p.base));
        if (pair) add('c', 'split', i, i, pair.base, pair.at);
        // "Ich hätte gern …" is a wish. gern is named in the box, not marked.
        else if (key === 'hätte' && low.slice(first, last + 1).some(w => /^gerne?$/.test(w))) { add('c', 'hätte gern', i, i, null, [i]); const c = out[out.length - 1]; if (c.i === i) c.also = low.findIndex((w, x) => x >= first && /^gerne?$/.test(w)); }
        else add('c', key === 'gäbe' && (low[i + 1] === 'es' || low[i - 1] === 'es' || low.slice(first, i).includes('es') && i === last) ? 'es gäbe' : key, i, i, null, [i]);
      }
      async function verbal(i) { const f = await form(i); return !!(f.part || f.inf || LAST.has(low[i]) || /^(haben|sein|werden)$/.test(low[i])); }
    }
    return out.sort((a, b) => a.at[0] - b.at[0]);
  }
  const ADJ_WITH_SEIN = (key, w) => key === 'wäre' && NO_PASSIVE.has(w);

  // ---------- Spanish ----------
  const SER = Object.create(null);
  for (const [key, sg, pl] of [['es', 'soy es', 'eres somos sois son'], ['fue', 'fui fue', 'fuiste fuimos fuisteis fueron'], ['era', 'era', 'eras éramos erais eran'], ['será', 'seré será', 'serás seremos seréis serán'], ['sería', 'sería', 'serías seríamos seríais serían']])
    for (const [s, many] of [[sg, false], [pl, true]]) for (const w of s.split(' ')) SER[w] = [key, many];
  const HA = Object.create(null);
  for (const [key, sg, pl] of [['ha', 'he ha', 'has hemos habéis han'], ['había', 'había', 'habías habíamos habíais habían'], ['habrá', 'habré habrá', 'habrás habremos habréis habrán'], ['habría', 'habría', 'habrías habríamos habríais habrían']])
    for (const [s, many] of [[sg, false], [pl, true]]) for (const w of s.split(' ')) HA[w] = [key, many];
  const CAN = Object.create(null);
  for (const [key, sg, pl] of [['puede', 'puedo puede', 'puedes podemos podéis pueden'], ['podía', 'podía', 'podías podíamos podíais podían'], ['pudo', 'pude pudo', 'pudiste pudimos pudisteis pudieron'], ['podría', 'podría', 'podrías podríamos podríais podrían'],
    ['debe', 'debo debe', 'debes debemos debéis deben'], ['debía', 'debía', 'debías debíamos debíais debían'], ['debería', 'debería', 'deberías deberíamos deberíais deberían'],
    ['tiene que', 'tengo tiene', 'tienes tenemos tenéis tienen'], ['tenía que', 'tenía', 'tenías teníamos teníais tenían'], ['tuvo que', 'tuve tuvo', 'tuviste tuvimos tuvisteis tuvieron'], ['tendría que', 'tendría', 'tendrías tendríamos tendríais tendrían'],
    ['va a', 'voy va', 'vas vamos vais van']])
    for (const [s, many] of [[sg, false], [pl, true]]) for (const w of s.split(' ')) CAN[w] = [key, many];
  // "es complicado", "fue divertido": what something is like. And with es, son, era: only participles that are hardly ever an adjective.
  const LIKE = set('complicado divertido aburrido pesado parecido cansado querido casado educado delicado sagrado atrevido debido variado avanzado elevado limitado reducido adecuado apropiado equivocado merecido animado apasionado dedicado preparado interesado preocupado ' +
    'enamorado ocupado callado agradecido decidido demasiado pasado privado cuadrado rosado salado lado estado cuidado significado resultado sentido partido perdido adelantado obstinado desconocido desesperado afortunado desgraciado honrado confiado reservado sofisticado exagerado complejo sencillo ' +
    'relajado entretenido arriesgado acertado agitado aislado alargado alejado alocado acalorado abnegado abultado abusado accidentado acaudalado acomodado adinerado agotado ajetreado airado amargado antepasado anticuado apurado apretado arrepentido aseado asustado atinado atrasado ' +
    'avergonzado aventajado avispado civilizado colorado colorido comedido complacido comprometido concurrido controvertido crecido cualificado cumplido deprimido descabellado descansado descarado desconfiado desconsiderado descuidado desenfadado desenfrenado desequilibrado desinteresado desmedido desmesurado desorbitado ' +
    'desordenado desorganizado despejado despistado despreocupado desproporcionado despiadado detallado disciplinado indisciplinado disgustado disparatado distinguido distraído divorciado dolido emocionado encantado enfadado engreído enojado enrevesado entendido entrometido equilibrado errado esforzado esmerado espabilado estirado estresado ' +
    'exaltado experimentado fallido fingido fluido frustrado helado hinchado holgado igualado ilusionado indignado inesperado intencionado intrincado jorobado lucido malcriado malogrado mareado mimado moderado muerto nacido nutrido obsesionado osado pausado podrido ponderado porfiado pormenorizado precavido presumido prolongado pronunciado ' +
    'razonado rebuscado refinado relacionado renombrado reñido reposado resentido retorcido retraído retrasado rizado sesgado sobrado soleado sonado sosegado suelto supuesto surtido tarado templado trillado tupido valido versado vivido');
  // Of these, the ones that something is done to in a story: "la promesa fue cumplida", but "es cumplido" is how somebody is.
  const DONE_ES = set('abusado aislado alargado alejado acomodado atrasado cumplido entendido estirado fingido frustrado igualado relacionado retrasado preparado decidido dedicado ocupado adelantado nutrido vivido');
  // With "por" and somebody who does it, these are the passive too: "fue moderado por mi tía", not "fue moderado" or "por la tarde".
  const BY_ES = set('moderado prolongado pronunciado agotado educado animado reservado equilibrado detallado disciplinado distinguido descuidado refinado templado elevado limitado reducido honrado querido entretenido agitado mimado distraído civilizado supuesto razonado avanzado malcriado disgustado emocionado encantado');
  const NOT_BY = /^(la|las|lo|el|los|un|una)?(mañana|tarde|noche|día|días|eso|esto|ello|ahí|aquí|allí|fin|suerte|desgracia|supuesto|favor|ejemplo|completo|igual|momentos|ahora|entonces|desgracia|naturaleza|menos|visto|horas|años|meses|semanas|minutos|momento|rato|tiempo|qué|que)$/;
  const STATE = set('considerado conocido llamado utilizado usado hecho vendido fabricado producido dirigido creado formado visto');
  // Nouns that look like a participle: "es abogada" is a lawyer. Also after fue, será, habría …; with "por" it is the passive all the same.
  const NOUN = set('abogado abonado afiliado agregado ahijado asilado becado candado costado criado cuñado delegado diputado doctorado egresado emigrado estado hilado legado mercado obispado pecado pescado predicado principado puñado recorrido rectorado renegado resultado sindicado soldado ' +
    'sonido tejado vallado vestido helado entredicho crujido gemido gruñido latido ladrido rugido listado malentendido notariado peinado apellido tornado visado arado alumbrado altercado cercado refrito sofrito granizado guisado cocido marido partido sentido bocado ' +
    'comida bebida entrada salida subida bajada llegada caída parada partida avenida jugada medida mirada morada portada granada empanada enchilada entrevista promesa revuelta venida vida ida recaída sacudida goleada helada nevada vuelta escalada corrida cascada cebada posada retirada armada embestida acampada crecida manada tostada ensalada temporada');
  const ES_TURNS = /^(nunca|jamás|nadie|nada|ningún|ningun[ao]s?|tampoco|ni|apenas)$/;
  const ES_NEXT = /^(que|si|porque|pero|cuando|donde|aunque|como|mientras|y|pues|sino|quien|quienes)$/;      // the next clause

  async function spanish(text, continues, D) {
    const tokens = [...text.matchAll(g.LombHeard.WORD_RE)], low = tokens.map(m => lc(m[0])), out = [], used = new Set();
    if (text.length > 12 && text === text.toUpperCase()) return out;
    const near = i => i + 1 < low.length && /^\s+$/.test(text.slice(tokens[i].index + tokens[i][0].length, tokens[i + 1].index));
    const probe = async i => i < low.length ? (await D.dict.probe('es', low[i])) || [] : [];
    const has = (o, i) => i < low.length && Object.hasOwn(o, low[i]) ? o[low[i]] : null;
    const partAt = async i => { const u = (await probe(i)).find(x => x[1] === 'verb' && x[5] === 'past participle'); return u ? u[4] : null; };
    // The participle after ser, with an adverb in between at most ("fue rápidamente reparado"). many: fueron … -os / -as; null = either ("ser").
    const done = async (i, many, plain) => {
      if (!near(i)) return null;
      const j = /mente$/.test(low[i + 1]) && near(i + 1) ? i + 2 : i + 1, w = low[j], one = w.replace(/a?s?$/, '').replace(/o$/, '') + 'o';
      const by = near(j) && low[j + 1] === 'por' && near(j + 1) && !NOT_BY.test(low[j + 2]) && !(/^(la|las|lo|el|los|un|una)$/.test(low[j + 2]) && NOT_BY.test(low[j + 3] || 'eso'));
      const event = /^(fue|fui|fuiste|fuimos|fuisteis|fueron|sido|será|serán)$/.test(low[i]);
      // "fue criado en Lima", "fue agregado a la lista": these nouns hardly ever follow fue.
      if ((NOUN.has(one) || NOUN.has(w.replace(/s$/, ''))) && !(near(j) && low[j + 1] === 'por') && !(event && /^(criado|agregado|cercado|listado|cocido|predicado|alumbrado)$/.test(one))) return null;
      if (LIKE.has(one) && !(by && (BY_ES.has(one) || DONE_ES.has(one)) || event && DONE_ES.has(one)) || !/[oa]s?$/.test(w) || many !== null && /s$/.test(w) !== many) return null;
      const base = await partAt(j);
      if (!base) return null;
      if (plain && !STATE.has(one) && (await D.dict.probe('es', one) || []).some(x => x[1] === 'adjective') && !(near(j) && low[j + 1] === 'por')) return null;
      return { j, base };
    };
    const plural = pl => i => /^(somos|sois|son|fuimos|fuisteis|fueron|éramos|erais|eran|seremos|seréis|serán|seríamos|seríais|serían|hemos|habéis|han|habíamos|habíais|habían|habremos|habréis|habrán|habríamos|habríais|habrían)$/.test(low[i]);
    const many = plural();
    const neg = i => { let n = 0; for (let j = i - 1; j >= 0 && j >= i - 5; j--) { if (!near(j)) break; if (ES_TURNS.test(low[j])) return 2; if (low[j] === 'no') { n = near(j) && /^solo|sólo$/.test(low[j + 1]) ? 2 : 1; break; } if (!/^(me|te|se|lo|la|le|los|las|les|nos|os)$/.test(low[j])) break; }
      // "No todo puede …", "Ninguna puerta fue …": the no isn't right before the verb, so its meaning isn't sure.
      if (n) return n;
      for (let j = i - 1; j >= 0 && near(j) && !ES_NEXT.test(low[j]); j--) if (low[j] === 'no' || ES_TURNS.test(low[j])) return 2;
      for (let j = i + 1; j < low.length && near(j - 1) && !ES_NEXT.test(low[j]); j++) if (ES_TURNS.test(low[j]) && low[j] !== 'nada') return 2;
      return 0; };
    const add = (kind, key, i, main, base, at, pl) => { if (at.some(x => used.has(x))) return; for (const x of at) used.add(x); out.push({ kind, key, i, main, base, at, pl: !!pl, neg: neg(i) }); };
    for (let i = 0; i < low.length; i++) {
      if (used.has(i)) continue;
      const can = has(CAN, i), que = can && / (que|a)$/.exec(can[0]), k = que ? i + 1 : i;
      // puede ser reparado · tiene que ser reparado · debería haber sido revisado · podría llamar · tendría que llamar
      if (can && near(i) && (!que || low[i + 1] === que[1] && near(i + 1))) {
        const head = que ? [i, i + 1] : [i], second = /^(podría|debería|tendría que)$/.test(can[0]);
        if (low[k + 1] === 'ser') { const p = await done(k + 1, null); if (p) { add(second ? 'b' : 'w', can[0] + ' ser', i, p.j, p.base, [...head, k + 1, p.j], can[1]); continue; } }
        if (low[k + 1] === 'haber' && low[k + 2] === 'sido' && near(k + 1)) { const p = await done(k + 2, null); if (p) { add(second ? 'b' : 'w', can[0] + ' haber sido', i, p.j, p.base, [...head, k + 1, k + 2, p.j], can[1]); continue; } }
        if (second && /^haber(me|te|se|nos|os)?(lo|la|le|los|las|les)?$/.test(low[k + 1]) && near(k + 1)) { const base = await partAt(k + 2); if (base) { add('c', can[0] + ' haber', i, k + 2, base, [...head, k + 1, k + 2], can[1]); continue; } }
        if (second && /[aeií]r(me|te|se|lo|la|le|los|las|les|nos)?$/.test(low[k + 1])) {
          const r = (await probe(k + 1)).find(x => x[1] === 'verb'), base = r ? r[4] || r[0] : (await D.dict.lookup('es', low[k + 1], '')).uses?.[0]?.base;
          if (base) { add('c', can[0] + ' +', i, k + 1, base, [...head, k + 1], can[1]); continue; }
        }
      }
      const ha = has(HA, i), ser = has(SER, i);
      if (ha && near(i) && low[i + 1] === 'sido') { const p = await done(i + 1, many(i)); if (p) { add(ha[0] === 'habría' ? 'b' : 'w', ha[0] + ' sido', i, p.j, p.base, [i, i + 1, p.j], ha[1]); continue; } }
      // "habría que hacerlo": one would have to.
      if (low[i] === 'habría' && near(i) && low[i + 1] === 'que' && near(i + 1) && /[aeií]r(me|te|se|lo|la|le|los|las|les|nos)?$/.test(low[i + 2])) {
        const r = (await probe(i + 2)).find(x => x[1] === 'verb'), base = r ? r[4] || r[0] : (await D.dict.lookup('es', low[i + 2], '')).uses?.[0]?.base;
        if (base) { add('c', 'habría que +', i, i + 2, base, [i, i + 1, i + 2]); continue; }
      }
      // After haber a participle ends in -o: "habría comida" is food. "habría pescado un atún" is the verb, "habría pescado" the noun.
      const noun = low[i + 1] && (!/o$/.test(low[i + 1]) || NOUN.has(low[i + 1]) && !/^(un|una|el|la|los|las|mi|tu|su|a)$/.test(low[i + 2] || ''));
      if (ha && ha[0] === 'habría' && near(i) && !noun) { const base = await partAt(i + 1); if (base) { add('c', 'habría +', i, i + 1, base, [i, i + 1], ha[1]); continue; } }
      if (ser) { const p = await done(i, many(i), /^(es|era)$/.test(ser[0])); if (p) { add(ser[0] === 'sería' ? 'b' : 'w', ser[0], i, p.j, p.base, [i, p.j], ser[1]); continue; } }
      if (/r[ií]a(s|n|mos|is)?$/.test(low[i]) && !(i && /^(un|una|esta|esa|mi|tu|su|cada|otra)$/.test(low[i - 1]))) { const u = (await probe(i)).find(x => x[1] === 'verb' && x[5] === 'conditional'); if (u) add('c', 'ía', i, i, u[4], [i], /(s|n)$/.test(low[i])); }
    }
    return out;
  }

  // ---------- what a chain says: [English, the user's other language, English with not]; {…|…} = one | many or you ----------
  const SAYS = {
    de: { __proto__: null,
      'wird': ['{is|are} …', '{es|son} …', '{is|are} not …'], 'wird geboren': ['{is|are} born', '{nace|nacen}', '{is|are} not born'], 'wurde': ['{was|were} …', '{fue|fueron} …', '{was|were} not …'], 'wurde geboren': ['{was|were} born', '{nació|nacieron}', '{was|were} not born'],
      'ist worden': ['{has|have} been …', '{ha|han} sido …', '{has|have} not been …'], 'war worden': ['had been …', '{había|habían} sido …', 'had not been …'], 'wäre worden': ['would have been …', '{habría|habrían} sido …', 'would not have been …'],
      'wird werden': ['will be …', '{será|serán} …', 'will not be …'], 'würde werden': ['would be …', '{sería|serían} …', 'would not be …'],
      'kann werden': ['can be …', '{puede|pueden} ser …', 'cannot be …'], 'muss werden': ['must be …', '{tiene|tienen} que ser …', '{doesn’t|don’t} have to be …'], 'soll werden': ['{is|are} supposed to be …', '{debe|deben} ser …', '{is|are} not supposed to be …'],
      'darf werden': ['may be …', '{puede|pueden} ser …', 'must not be …', '{no debe|no deben} ser …'], 'konnte werden': ['could be …; {was|were} able to be …', '{pudo|pudieron} ser …', 'could not be …'], 'musste werden': ['had to be …', '{tuvo|tuvieron} que ser …', 'didn’t have to be …'],
      'durfte werden': ['{was|were} allowed to be …', '{podía|podían} ser …', '{was|were} not allowed to be …'], 'sollte werden': ['should be …', '{debería|deberían} ser …', 'should not be …'], 'könnte werden': ['could be …', '{podría|podrían} ser …', 'could not be …'],
      'müsste werden': ['ought to be …; would have to be …', '{tendría|tendrían} que ser …', 'would not have to be …'], 'dürfte werden': ['{is|are} probably …; would be allowed to be …', '{podría|podrían} ser …', null, null],
      'hätte werden können': ['could have been …', '{podría|podrían} haber sido …', 'could not have been …'], 'hätte werden sollen': ['should have been …', '{debería|deberían} haber sido …', 'should not have been …'],
      'hätte werden müssen': ['would have had to be …', '{habría|habrían} tenido que ser …', 'would not have had to be …'], 'hätte werden dürfen': ['would have been allowed to be …', '{podría|podrían} haber sido …', 'should not have been …', '{no debería|no deberían} haber sido …'], 'hätte werden wollen': ['would have wanted to be …', '{habría|habrían} querido ser …', 'would not have wanted to be …'],
      'hätte': ['would have', '{tendría|tendrían}'], 'hätte gern': ['would like', '{querría|querrían}'], 'wäre': ['would be', '{sería; estaría|serían; estarían}'], 'könnte': ['could', '{podría|podrían}'], 'müsste': ['would have to; should', '{tendría|tendrían} que'], 'dürfte': ['is probably; would be allowed to', '{podría|podrían}'],
      'bräuchte': ['would need', '{necesitaría|necesitarían}'], 'wüsste': ['would know', '{sabría|sabrían}'], 'käme': ['would come', '{vendría|vendrían}'], 'ginge': ['would go; would work', 'iría; funcionaría'], 'gäbe': ['would give', '{daría|darían}'], 'es gäbe': ['there would be', 'habría'], 'ließe': ['would let', 'dejaría'],
      'hätte +': ['would have …', '{habría|habrían} …', 'would not have …'], 'wäre +': ['would have …', '{habría|habrían} …', 'would not have …'], 'könnte +': ['could …', '{podría|podrían} …', 'could not …'], 'müsste +': ['would have to …; should …', '{tendría|tendrían} que …', 'would not have to …'], 'dürfte +': ['would be allowed to …; probably …', '{podría|podrían} …', null, null],
      'hätte können': ['could have …', '{podría|podrían} haber …', 'could not have …'], 'hätte sollen': ['should have …', '{debería|deberían} haber …', 'should not have …'], 'hätte müssen': ['would have had to …', '{habría|habrían} tenido que …', 'would not have had to …'], 'hätte dürfen': ['would have been allowed to …', '{podría|podrían} haber …', 'should not have …', '{no debería|no deberían} haber …'], 'hätte wollen': ['would have wanted to …', '{habría|habrían} querido …', 'would not have wanted to …'] },
    es: { __proto__: null,
      'es': ['{is|are} …', '{wird|werden} …', '{is|are} not …'], 'fue': ['{was|were} …', '{wurde|wurden} …', '{was|were} not …'], 'era': ['{was|were} …', '{wurde|wurden} …', '{was|were} not …'], 'será': ['will be …', '{wird|werden} … werden', 'will not be …'], 'sería': ['would be …', '{würde|würden} … werden', 'would not be …'],
      'ha sido': ['{has|have} been …', '{ist|sind} … worden', '{has|have} not been …'], 'había sido': ['had been …', '{war|waren} … worden', 'had not been …'], 'habrá sido': ['will have been …', '{wird|werden} … worden sein', 'will not have been …'], 'habría sido': ['would have been …', '{wäre|wären} … worden', 'would not have been …'],
      'puede ser': ['can be …', '{kann|können} … werden', 'cannot be …'], 'podía ser': ['could be …', '{konnte|konnten} … werden', 'could not be …'], 'pudo ser': ['{was|were} able to be …', '{konnte|konnten} … werden', 'could not be …'], 'podría ser': ['could be …', '{könnte|könnten} … werden', 'could not be …'],
      'debe ser': ['must be …', '{muss|müssen} … werden', 'must not be …', '{darf|dürfen} nicht … werden'], 'debía ser': ['had to be …', '{musste|mussten} … werden', 'was not supposed to be …', '{sollte|sollten} nicht … werden'], 'debería ser': ['should be …', '{sollte|sollten} … werden', 'should not be …'],
      'tiene que ser': ['{has|have} to be …', '{muss|müssen} … werden', '{doesn’t|don’t} have to be …'], 'tenía que ser': ['had to be …', '{musste|mussten} … werden', 'didn’t have to be …'], 'tuvo que ser': ['had to be …', '{musste|mussten} … werden', 'didn’t have to be …'], 'tendría que ser': ['would have to be …', '{müsste|müssten} … werden', 'would not have to be …'], 'va a ser': ['{is|are} going to be …', '{wird|werden} … werden', '{is|are} not going to be …'],
      'puede haber sido': ['may have been …', '{kann|können} … worden sein', 'may not have been …'], 'podría haber sido': ['could have been …', '{hätte|hätten} … werden können', 'could not have been …'], 'debe haber sido': ['must have been …', '{muss|müssen} … worden sein', null, null], 'debería haber sido': ['should have been …', '{hätte|hätten} … werden sollen', 'should not have been …'], 'tendría que haber sido': ['should have been …', '{hätte|hätten} … werden müssen', 'should not have been …', '{hätte|hätten} nicht … werden dürfen'],
      'habría +': ['would have …', '{hätte|hätten} …; {wäre|wären} …', 'would not have …', '{hätte|hätten} nicht …; {wäre|wären} nicht …'], 'podría +': ['could …', '{könnte|könnten} …', 'could not …'], 'debería +': ['should …', '{sollte|sollten} …', 'should not …'], 'tendría que +': ['would have to …', '{müsste|müssten} …', 'would not have to …'],
      'habría que +': ['one would have to …', 'man müsste …', null, null],
      'podría haber': ['could have …', '{hätte|hätten} … können', 'could not have …'], 'debería haber': ['should have …', '{hätte|hätten} … sollen', 'should not have …'], 'tendría que haber': ['should have …', '{hätte|hätten} … müssen', 'should not have …', '{hätte|hätten} nicht … dürfen'] } };
  // What looks almost the same. A line gives [the words, English, the other language]; W = the helper as written, P = the participle, V = the
  // verb, U = the helper in the plain past; {v} = the verb in the user's language.
  const NOT = {
    de: { __proto__: null,
      'wird': ['W … V', 'will {v}', '{va|van} a {v}'], 'wird geboren': ['W … V', 'will {v}', '{va|van} a {v}'], 'kann werden': ['W … V', 'can {v}', '{puede|pueden} {v}'], 'muss werden': ['W … V', 'must {v}', '{tiene|tienen} que {v}'], 'soll werden': ['W … V', '{is|are} supposed to {v}', '{debe|deben} {v}'], 'darf werden': ['W … V', 'may {v}', '{puede|pueden} {v}'],
      'konnte werden': ['W … V', 'could {v}', '{podía|podían} {v}'], 'musste werden': ['W … V', 'had to {v}', '{tuvo|tuvieron} que {v}'], 'durfte werden': ['W … V', '{was|were} allowed to {v}', '{podía|podían} {v}'], 'sollte werden': ['W … V', 'should {v}', '{debería|deberían} {v}'],
      'könnte werden': ['U … P werden', '{was|were} able to be …', '{pudo|pudieron} ser …'], 'müsste werden': ['U … P werden', 'had to be …', '{tuvo|tuvieron} que ser …'], 'dürfte werden': ['U … P werden', '{was|were} allowed to be …', '{podía|podían} ser …'],
      'wird werden': ['W … P', '{is|are} …', '{es|son} …'], 'würde werden': ['U … P', '{was|were} …', '{fue|fueron} …'], 'wäre worden': ['U … P worden', 'had been …', '{había|habían} sido …'],
      'hätte werden können': ['könnte … P werden', 'could be …', '{podría|podrían} ser …'], 'hätte werden sollen': ['sollte … P werden', 'should be …', '{debería|deberían} ser …'], 'hätte werden müssen': ['müsste … P werden', 'would have to be …', '{tendría|tendrían} que ser …'],
      'hätte': ['U', 'had', '{tenía|tenían}'], 'hätte gern': ['U', 'had', '{tenía|tenían}'], 'wäre': ['U', '{was|were}', '{era; estaba|eran; estaban}'], 'könnte': ['U', 'was able to', '{podía|podían}'], 'müsste': ['U', 'had to', '{tenía|tenían} que'], 'dürfte': ['U', '{was|were} allowed to', '{podía|podían}'], 'bräuchte': ['U', 'needed', '{necesitaba|necesitaban}'], 'wüsste': ['U', 'knew', '{sabía|sabían}'],
      'käme': ['U', 'came', '{vino|vinieron}'], 'ginge': ['U', 'went', 'fue'], 'gäbe': ['U', 'gave', '{dio|dieron}'], 'es gäbe': ['es U', 'there was', 'había'], 'ließe': ['U', 'let', 'dejó'],
      'hätte +': ['U … P', 'had …', '{había|habían} …'], 'wäre +': ['U … P', 'had …', '{había|habían} …'], 'könnte +': ['U … V', '{was|were} able to …', '{podía|podían} …'], 'müsste +': ['U … V', 'had to …', '{tenía|tenían} que …'], 'dürfte +': ['U … V', '{was|were} allowed to …', '{podía|podían} …'] },
    es: { __proto__: null,
      'puede ser': ['W V', 'can {v}', '{kann|können} {v}'], 'debe ser': ['W V', 'must {v}', '{muss|müssen} {v}'], 'tiene que ser': ['W que V', '{has|have} to {v}', '{muss|müssen} {v}'], 'tenía que ser': ['W que V', 'had to {v}', '{musste|mussten} {v}'], 'tuvo que ser': ['W que V', 'had to {v}', '{musste|mussten} {v}'], 'va a ser': ['W a V', '{is|are} going to {v}', '{wird|werden} {v}'], 'podía ser': ['W V', 'could {v}', '{konnte|konnten} {v}'], 'pudo ser': ['W V', '{was|were} able to {v}', '{konnte|konnten} {v}'], 'debía ser': ['W V', 'had to {v}', '{musste|mussten} {v}'],
      'podría ser': ['U ser P', '{was|were} able to be …', '{konnte|konnten} … werden'], 'debería ser': ['U ser P', 'had to be …', '{musste|mussten} … werden'], 'tendría que ser': ['U que ser P', 'had to be …', '{musste|mussten} … werden'], 'sería': ['U P', '{was|were} …', '{wurde|wurden} …'], 'habría sido': ['U sido P', 'had been …', '{war|waren} … worden'], 'ha sido': ['W O', '{has|have} …', '{hat|haben} …'],
      'podría haber sido': ['W ser P', 'could be …', '{könnte|könnten} … werden'], 'debería haber sido': ['W ser P', 'should be …', '{sollte|sollten} … werden'], 'tendría que haber sido': ['W que ser P', 'would have to be …', '{müsste|müssten} … werden'],
      'habría +': ['U P', 'had …', '{hatte|hatten} …; {war|waren} …'], 'habría que +': ['U que V', 'one had to …', 'man musste …'], 'podría +': ['U V', '{was|were} able to …', '{konnte|konnten} …'], 'debería +': ['U V', 'had to …', '{musste|mussten} …'], 'tendría que +': ['U que V', 'had to …', '{musste|mussten} …'] } };
  // sería: era · haría: hacía · hablaría: hablaba. The plain past of the same person.
  const ES_PAST = { __proto__: null, ser: 'era', ver: 'veía', ir: 'iba' };
  function esPast(w, base) {
    const inf = base.replace(/se$/, ''), end = w.match(/ía(s|mos|is|n)?$/), p = end && end[1] || '';
    if (!end) return null;
    let one = ES_PAST[inf] || (/ar$/.test(inf) ? inf.slice(0, -2) + 'aba' : /[eií]r$/.test(inf) ? inf.slice(0, -2) + 'ía' : null);
    if (!one) return null;
    if (p === 'mos') one = one.replace(/aba$/, 'ába').replace(/^era$/, 'éra').replace(/^iba$/, 'íba');
    return one + p;
  }
  const ES_ALONE = { __proto__: null, ser: ['would be', 'wäre', '{was|were}', 'war'], estar: ['would be', 'wäre', '{was|were}', 'war'], tener: ['would have', 'hätte', 'had', 'hatte'], haber: ['there would be', 'es gäbe', 'there was', 'es gab'], poder: ['could', 'könnte', 'was able to', 'konnte'],
    deber: ['should', 'sollte', 'had to', 'musste'], gustar: ['would like', 'würde gern', 'liked', 'mochte'], hacer: ['would do; would make', 'würde machen', 'did; used to do', 'machte'], querer: ['would like', 'würde gern', 'wanted', 'wollte'] };

  // Who does it, as far as the helper and its neighbor say: ich, du, wir, ihr, or null for the rest.
  const BETWEEN = /^(selbst|persönlich|auch|allein|alleine|ja|also|aber|jedenfalls)$/;
  function person(lang, w, low, c) {
    if (lang === 'de') {
      // The word right before or after the verb, or, with the verb at the end, the one the clause starts with: "dass ich … verhaftet wurde".
      // Not one from further up: "Ich denke, unser Nachbar wurde …" is about the neighbor.
      const does = p => {
        if (low[c.i - 1] === p || low[c.i + 1] === p || BETWEEN.test(low[c.i - 1] || '') && low[c.i - 2] === p) return true;
        if (c.at.some(x => x > c.i)) return false;
        const at = low.lastIndexOf(p, c.i - 1);
        return at >= (c.first || 0) && at > 0 && (at === (c.first || 0) || SUB.has(low[at - 1])) && !low.slice(at + 1, c.i).some(x => SUB.has(x) && !/^(der|die|das|den|dem|denen|was|indem|damit)$/.test(x));
      };
      if (/^(bin|habe|werde)$/.test(w) || !c.pl && does('ich')) return 'ich';
      if (/st$/.test(w) && w !== 'ist' && c.pl) return 'du';
      if (c.pl && does('wir')) return 'wir';
      return c.pl && (/[^s]t$/.test(w) || /^(müsst|wüsstet|ließet)$/.test(w)) && w !== 'ist' || w === 'seid' ? 'ihr' : null;
    }
    if (/^(soy|fui|seré|he|habré|puedo|pude|debo|tengo|tuve|voy)$/.test(w) || low[c.i - 1] === 'yo') return 'ich';
    if (/^(sois|fuisteis|erais)$|[áéíó]is$|ais$/.test(w)) return 'ihr';
    if (/mos$/.test(w)) return 'wir';
    return /(s|ste)$/.test(w) && w !== 'es' && c.pl ? 'du' : null;
  }
  // The form for er / él, turned into the one for ich / yo or du / tú. '' = not sure.
  const TURN = {
    de: { ich: { es: 'soy', fue: 'fui', será: 'seré', ha: 'he', puede: 'puedo', pudo: 'pude', debe: 'debo', tiene: 'tengo', tuvo: 'tuve', nace: 'nazco', nació: 'nací', va: 'voy', vino: 'vine', dio: 'di', dejó: 'dejé' },
      du: { es: 'eres', fue: 'fuiste', será: 'serás', ha: 'has', pudo: 'pudiste', tuvo: 'tuviste', nació: 'naciste', vino: 'viniste', dio: 'diste', dejó: 'dejaste', funcionaría: 'funcionarías' } },
    es: { ich: { wird: 'werde', ist: 'bin', hat: 'habe' }, du: { wird: 'wirst', ist: 'bist', hat: 'hast', war: 'warst', wäre: 'wärst', kann: 'kannst', muss: 'musst', darf: 'darfst' } } };
  function turn(lang, v, who) {
    const own = TURN[lang][who];
    if (Object.hasOwn(own, v)) return own[v];
    if (lang === 'de') return who === 'du' ? /[ae]$/.test(v) ? v + 's' : '' : /(ía|aba|era)$/.test(v) ? v : '';
    return who === 'du' ? /[td]e$/.test(v) ? v + 'st' : '' : /([td]e|wäre|war|kann|muss|darf)$/.test(v) ? v : '';
  }

  function tell(lang, to, c, words, v) {
    const at = c.also >= 0 ? [...c.at, c.also].sort((a, b) => a - b) : c.at, name = at.map((x, n) => (n ? at[n - 1] === x - 1 ? ' ' : ' … ' : '') + (n || x ? lc(words[x]) : words[x].toLowerCase())).join('');
    const other = to === (lang === 'de' ? 'es' : 'de'), en = to === 'en', w = lc(words[c.i]);
    const who = person(lang, w, words.map(lc), c);
    const say = s => {
      if (s == null) return null;
      if (en) return s.replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, one, many) => c.pl || who === 'ich' && /^(has|doesn’t)$/.test(one) ? many : one).replace(/^is /, who === 'ich' ? 'am ' : 'is ');
      if (who === 'wir' && lang === 'de' || who === 'ihr') return null;                                    // podemos, könnt: rather nothing than the wrong person
      let sure = true;
      const out = s.replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, one, many) => {
        if (who !== 'ich' && who !== 'du') return c.pl ? many : one;
        return one.split('; ').map(x => x.split(' ').map((v, k, all) => { if (k !== (all[0] === 'no' ? 1 : 0)) return v; const y = turn(lang, v, who); if (!y) sure = false; return y; }).join(' ')).join('; ');
      });
      return sure ? out : null;
    };
    let says = null, not = null;
    if (!en && !other || c.neg === 2) return { name, says, not };
    if (lang === 'es' && c.key === 'ía') {
      const own = ES_ALONE[c.base], u = esPast(w, c.base), alike = own && (en ? own[2] : own[3]) || (v && en ? 'used to ' + v : null);
      says = own ? own[en ? 0 : 1] : v ? (en ? 'would ' : 'würde ') + v : null;
      if (c.neg) says = null;
      else if (u && say(alike)) not = { name: u, says: say(alike) };
      return { name, says, not };
    }
    if (lang === 'de' && c.key === 'split') return { name, says: v && en && !c.neg ? 'would ' + v : null, not: null };
    const key = SAYS[lang][c.key + ' ' + lc(words[c.main])] ? c.key + ' ' + lc(words[c.main]) : c.key;               // wurde … geboren: was born
    const row = SAYS[lang][key];
    if (!row) return { name, says, not };
    if (!c.neg) says = say(row[en ? 0 : 1]);
    else if (en) says = say(row[2] || null);
    else says = say(row.length > 3 ? row[3] : lang === 'de' ? 'no ' + row[1].replace(/; /g, '; no ') : /^\S+ … /.test(row[1].replace(/\{[^}]*\}/g, 'x')) ? row[1].replace(' …', ' nicht …') : row[1].replace('…', 'nicht …'));
    const alike = c.neg ? null : NOT[lang][key];
    if (alike) {
      const text = alike[en ? 1 : 2], past = lang === 'de' ? WAS[DE[w][0]] && plainPast(w) : esPast(w, { podría: 'poder', debería: 'deber', tendría: 'tener', sería: 'ser', habría: 'haber' }[c.key.split(' ')[0]] || '');
      const p = lc(words[c.main]), o = p.replace(/(o|a)s?$/, 'o'), put = { W: w, U: past, P: p, O: o, V: c.base };
      const letters = alike[0].match(/\b[WUPOV]\b/g);
      const same = say(text.replace('{v}', v || '…'));
      if (same && letters.every(x => put[x])) not = { name: alike[0].replace(/\b[WUPOV]\b/g, x => put[x]), says: same };
    }
    return { name, says, not };
  }

  function create(dict, helpers) {
    const D = { dict, helpers };
    const find = async (lang, text, continues) => lang === 'de' ? german(text, !!continues, D) : lang === 'es' ? spanish(text, !!continues, D) : [];
    return { find };
  }
  g.LombChains = { create, tell };
})(typeof globalThis !== 'undefined' ? globalThis : self);
