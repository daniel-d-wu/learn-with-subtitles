// Verbs with their preposition (since v0.50.0): "Ich warte auf den Bus" -> warte + auf. Which preposition a verb needs comes from the
// dictionary (dict.prepsOf). Rules about the line only; used by core/marks.js. Where or what for? "Ich warte auf dem Bahnhof" is no
// "warten auf + accusative": the article shows the case. Nothing is guessed: if it is not clear, there is no mark.
//
// find(lang, text, continues, D) -> Promise of [{ base: "warten", prep: "auf", kase: "a" | "d" | 0, short, at: [word indexes], first }]
//   D = { dict, pairs: verbs in several pieces in this line (dict.pairsOf), cases: [["a" | "d", noun, [word indexes]]] (core/marks.js) }
//   at = every piece of the verb and the preposition; i = the preposition's index
// needs(entries) -> [[preposition, case]]: what a verb always needs (its first meaning), for "Needs: auf + accusative"; at most three
// text(list) -> "Needs: auf + accusative" in the user's language
(function (g) {
  'use strict';
  const set = s => new Set(s.split(' ')), lc = s => s.toLowerCase();
  // ---------- German ----------
  const JOINED = { __proto__: null, im: 'in d', am: 'an d', vom: 'von d', beim: 'bei d', zum: 'zu d', zur: 'zu d', ins: 'in a', ans: 'an a', aufs: 'auf a', 'fürs': 'für a', ums: 'um a', 'übers': 'über a', vorm: 'vor d' };
  const PREPS = set('an auf aus bei durch für gegen hinter in mit nach neben ohne über um unter von vor zu zwischen');
  // "darauf", "worüber".
  const DA = { __proto__: null, darauf: 'auf', daran: 'an', 'darüber': 'über', davon: 'von', 'dafür': 'für', worauf: 'auf', woran: 'an', 'worüber': 'über', wovon: 'von', 'wofür': 'für', womit: 'mit', wonach: 'nach', worum: 'um', worin: 'in', wovor: 'vor', wozu: 'zu', woraus: 'aus', wobei: 'bei', wogegen: 'gegen', worunter: 'unter' };
  // Mostly words of their own (so that, then, by the way, therefore, before): only next to a verb that needs exactly this (since v0.57.0).
  const SOFT = { __proto__: null, damit: 'mit', danach: 'nach', dabei: 'bei', dazu: 'zu', darum: 'um', davor: 'vor', dagegen: 'gegen', daraus: 'aus', darunter: 'unter' };
  // With these verbs the thing after mit or bei is a person, and da- is never one: "Er spricht damit …", "Sie entschuldigt sich dabei".
  const WITH_WHOM = /^(sprechen|reden|telefonieren|diskutieren|streiten|schimpfen|(sich )?(treffen|streiten|verabreden|vertragen|unterhalten|verstehen))$/, AT_WHAT = /^helfen$/;
  // "Als Kind arbeitete er dort": when. And who works "als Anna"? A comparison.
  const AS_WHEN = /^(Kind|Kinder|Baby|Jugendliche|Jugendlicher|Teenager|Erstes?|Letztes?|Nächstes)$/;
  const WEATHER = /^(Regen|Schnee|Hitze|Kälte|Wetter|Sonne|Licht|Dunkelheit|Musik|Temperaturen|Wind|Bedarf|Problemen|Gelegenheit|\p{L}*(wetter|temperaturen|licht))$/u;      // under what conditions, not for whom
  const PRONOUN = { __proto__: null, mich: 'a', dich: 'a', ihn: 'a', wen: 'a', jemanden: 'a', niemanden: 'a', etwas: 'a d', nichts: 'a d', sie: 'a', es: 'a', uns: 'a d', euch: 'a d', sich: 'a d', mir: 'd', dir: 'd', ihr: 'd', ihm: 'd', ihnen: 'd', wem: 'd', jemandem: 'd', niemandem: 'd' };
  const ENDS = { die: 'a', das: 'a', dem: 'd', der: 'd', den: 'a d' }, STEM = /^(ein|kein|mein|dein|sein|ihr|unser|euer|eur|dies|jed|jen|welch|manch|solch|all|viel|beid|ander)(e|er|es|em|en)?$/;
  const caseOf = w => {
    if (Object.hasOwn(ENDS, w)) return ENDS[w];
    const m = w.match(STEM);
    return !m ? null : !m[2] ? 'a' : { e: 'a', es: 'a', em: 'd', er: 'd', en: 'a d' }[m[2]];
  };
  // When, not what for: "nimmt am Montag teil", "bis zum Schluss". Languages: "antwortet auf Deutsch".
  const TIME = /^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|\p{L}*(abend|morgen|nachmittag|vormittag|mittag|tag|tage|tagen)|Tag|Tage|Tagen|Morgen|Abend|Mittag|Nachmittag|Vormittag|Nacht|Wochenende|Woche|Wochen|Monat|Monate|Monaten|Jahr|Jahre|Jahren|Jahrhundert|Stunde|Stunden|Minute|Minuten|Sekunden?|Uhr|Moment|Augenblick|Anfang|Ende|Schluss|Beginn|Zeit|Zeiten|Mal|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Sommer|Winter|Herbst|Frühling|Frühjahr|Weihnachten|Ostern|Beispiel|Fall|Fällen|Glück|Teil|Stelle|Art|Weise|Hause|Haus|Fuß)$/iu;
  const SPEECH = /^(Deutsch|Englisch|Spanisch|Französisch|Italienisch|Russisch|Türkisch|Arabisch|\p{Lu}\p{Ll}+isch|jeden|einmal|alle)$/u;
  const HELPER = /^(sein|haben|werden|können|müssen|sollen|wollen|dürfen|mögen|lassen)$/;

  // The clause around word i. "mit ihr", "an sie": here ihr and sie begin no new clause.
  function clause(text, i, low, near) {
    let { first, last } = g.LombReflexive.clauseOf(text, i);
    const joins = j => j >= 0 && near(j) && PREPS.has(low[j]) && /^(ihr|sie|es)$/.test(low[j + 1] || '');
    while (joins(last)) last = g.LombReflexive.clauseOf(text, last + 1).last;
    while (joins(first - 1)) first = g.LombReflexive.clauseOf(text, first - 1).first;
    return { first, last };
  }

  async function german(text, continues, D) {
    const t = g.LombHeard.tokens(text), words = t.map(x => x.word), low = words.map(lc), places = [...text.matchAll(g.LombHeard.WORD_RE)], out = [];
    const near = i => i + 1 < places.length && /^\s+$/.test(text.slice(places[i].index + places[i][0].length, places[i + 1].index));
    const taken = new Set(D.pairs.flatMap(p => p.at));
    if (text === text.toUpperCase()) return out;
    // "Morgens freue ich mich auf" and the subtitle breaks off: the word that shows the case is on the next line. With its own pronoun
    // next to it, the verb is clear, and so is what it needs. Also over a split verb that ends the same: "konzentriere mich auf".
    const end = words.length - 1, OWN = { __proto__: null, ich: 'mich', du: 'dich', er: 'sich', es: 'sich', man: 'sich', wir: 'uns', ihr: 'euch', sie: 'sich' };
    const breaksOff = async i => {
      if (i !== end || !PREPS.has(low[i]) || /[^\s]/.test(text.slice(places[i].index + places[i][0].length))) return null;
      if (D.pairs.some(p => /^sich /i.test(p.base) && p.at.length > 2 && p.at.includes(i))) return null;      // "rege mich auf", "halte mich an": may be the split verb
      const { first } = clause(text, i, low, near), hits = [];
      for (let j = first; j < i; j++) {
        const at = [j + 1, j + 2].find(x => x < i && /^(mich|dich|sich|uns|euch)$/.test(low[x]) && !PREPS.has(low[x - 1]));
        if (at === undefined || words[j] !== low[j] && j > first || t[j].noun === true && j > first || g.LombReflexive.NO_VERB.has(low[j])) continue;
        const who = low[at] === 'sich' ? null : low.slice(first, at).find(x => Object.hasOwn(OWN, x));      // "Ich verlasse dich auf": not its own
        if (who && OWN[who] !== low[at] || at === j + 2 && !Object.hasOwn(OWN, low[j + 1])) continue;
        for (const v of await D.dict.verbForms(words[j])) if (v.form !== 'participle')
          for (const [p, kase, short, main] of await D.dict.prepsOf('de', 'sich ' + v.base)) if (p === low[i]) hits.push({ base: 'sich ' + v.base, kase, short, main, at: [j, at, i] });
      }
      return hits.length && hits.every(h => h.base === hits[0].base && h.kase === hits[0].kase) ? hits[0] : null;
    };
    for (let i = 0; i < words.length; i++) {
      const w = low[i], soft = Object.hasOwn(SOFT, w), da = soft ? SOFT[w] : Object.hasOwn(DA, w) ? DA[w] : null, joined = Object.hasOwn(JOINED, w) ? JOINED[w].split(' ') : null, as = w === 'als' && i > 0 && near(i - 1) && near(i), prep = da || (joined ? joined[0] : PREPS.has(w) || as ? w : null);
      const open = await breaksOff(i);
      if (open) { out.push({ base: open.base, prep: low[i], kase: open.kase, short: open.short, first: !!open.main, at: open.at, i }); continue; }
      if (!prep || taken.has(i) || t[i].noun === true && i) continue;
      // The verbs of the clause.
      const { first, last } = clause(text, i, low, near), verbs = [], opens = i === first;
      if (soft && opens) {
        if (/^(danach|dabei|davor)$/.test(w)) continue;                     // "Danach fragt er", "Dabei hilft sie": when, although
        // "Damit rechne ich" has its verb next, "Damit er kommt" not.
        if (i === last || !near(i) || g.LombReflexive.NO_VERB.has(low[i + 1]) || words[i + 1] !== low[i + 1] || !(await D.dict.verbForms(words[i + 1])).some(v => !v.adj || /e$/.test(low[i + 1]))) continue;
      }
      if (as) {
        // "gilt als sicher", "arbeitet als Kellner"; not "arbeitet mehr als Anna", "härter als ich".
        const before = low[i - 1], n = /^(ein|eine|der|die|das)$/.test(low[i + 1]) ? i + 2 : i + 1, noun = [n, n + 1].find(x => x <= last && t[x]?.noun === true && (x === n || words[n] === low[n]));
        if (/^(mehr|weniger|anders|so|nichts|kein\p{L}*|ander\p{L}*|doppelt|lieber|besser|eher)$/u.test(before) || /er$/.test(before) && words[i - 1] === before && ((await D.dict.probe('de', before)) || []).some(u => u[5] === 'comparative')) continue;
        if (n > last || noun !== undefined && (AS_WHEN.test(words[noun]) || !((await D.dict.lookup('de', words[noun], 'x ' + words[noun], false, 3)).uses || []).some(u => u.pos === 'noun'))) continue;
        if (noun === undefined && !((await D.dict.probe('de', low[n])) || []).some(u => u[1] === 'adjective')) continue;
      }
      for (const p of D.pairs) if (p.at[0] >= first && p.at[p.at.length - 1] <= last) verbs.push({ base: lc(p.base), at: p.at });
      for (let j = first; j <= last; j++) {
        const me = low[j - 1] === 'ich' && j > first || low[j + 1] === 'ich' && j < last;          // "ich danke", "achte ich": a verb for sure
        if (j === i || taken.has(j) || g.LombReflexive.NO_VERB.has(low[j]) && !(low[j] === 'danke' && me) || words[j] !== low[j] && j > first || t[j].noun === true && j > first) continue;
        if (low[j] === 'zusammenhang') continue;                // subtitles without capitals: the noun
        if (low[j] === 'danke') { verbs.push({ base: 'danken', at: [j] }); continue; }
        // One word can be a form of two verbs; an adjective ("bekannt") is none.
        const forms = (await D.dict.verbForms(words[j])).filter(v => !v.adj || j === last || j === first || me);
        const end = last > j && last !== i && g.LombLemmaDe.endsClause(low[last]) && words[last] === low[last] && forms.some(v => v.form !== 'participle') ? low[last] : null;
        if (end && j !== last) {
          // "hängt … ab", "nimmt … teil": the verb with its other piece.
          const whole = [];
          for (const v of forms) if (g.LombLemmaDe.goesWith(end, v.base, low.slice(first, last)) && ((await D.dict.probe('de', end + v.base)) || []).some(u => u[1] === 'verb')) whole.push(end + v.base);
          if (whole.length) { for (const base of new Set(whole)) verbs.push({ base, at: [j, last] }); continue; }
        }
        if (j === last && (low[j] === 'teil' || verbs.some(v => v.at.length > 1 && v.at.includes(j) && low[v.at[0]] !== low[j] && low[j] === 'kennen'))) continue;
        for (const base of new Set(forms.map(v => v.base))) if (!HELPER.test(base)) verbs.push({ base, at: [j] });
      }
      const hits = [];
      for (const v of verbs) for (const [p, kase, short, main] of await D.dict.prepsOf('de', v.base)) if (p === prep) hits.push({ v, kase, short, main });
      if (!hits.length || new Set(hits.map(h => h.v.at.join())).size > 1) continue;              // two verbs could own it
      if (soft && (da === 'mit' && hits.some(h => WITH_WHOM.test(h.v.base)) || da === 'bei' && !hits.every(h => AT_WHAT.test(h.v.base)))) continue;
      if (w === 'darum' && opens && hits.some(h => h.v.base === 'kämpfen')) continue;                // "Darum kämpfen wir": therefore
      if (as) {
        if (verbs.some(v => v.at[0] > i && v.at.join() !== hits[0].v.at.join()) || hits[0].v.base === 'arbeiten' && !words.slice(i + 1, i + 4).some((x, n) => t[i + 1 + n].noun === true)) continue;
        const { v, short, main } = hits[0];
        out.push({ base: v.base, prep, kase: 0, short, first: !!main, at: [...v.at, i].sort((a, b) => a - b), i });
        continue;
      }
      // The verb itself is used without sich, or with a pronoun that is not its own: "Ich verlasse dich auf …".
      const want = [...new Set(hits.map(h => h.kase))];
      let kase = null;
      if (da === 'für' && low[i] === 'dafür' && hits[0].v.base === 'stehen') continue;          // "dafür stehen hier …"
      if (da) kase = want[0];
      else {
        const next = i + 1 <= last && near(i) ? i + 1 : -1;
        // "Du kommst aus" and the line goes on: one case, so it is clear without the noun.
        if (next < 0 && continues && i === words.length - 1 && !joined && want.length === 1 && !/^(an|auf|hinter|in|neben|über|unter|vor|zwischen)$/.test(prep)) kase = want[0];
        else if (next < 0) continue;
        else {
        const found = D.cases.find(c => c[2][0] === i), one = !/^(an|auf|hinter|in|neben|über|unter|vor|zwischen)$/.test(prep);
        const noun = found ? words[found[2][found[2].length - 1]] : (words.slice(next, next + 5).find((x, n) => t[next + n].noun === true) || '');
        if (TIME.test(noun) && !/^(warten|sich freuen|denken|sprechen|reden|träumen|(sich )?erinnern)$/.test(hits[0].v.base) || TIME.test(noun) && /^(in|an|um|vor|zu|nach|bei|seit)$/.test(prep) && !(prep === 'an' && /^(denken|(sich )?erinnern)$/.test(hits[0].v.base)) || SPEECH.test(words[next])) continue;
        const can = joined ? joined[1] : found ? found[0] : Object.hasOwn(PRONOUN, low[next]) && !(caseOf(low[next]) && t[next + 1]?.noun === true) ? PRONOUN[low[next]] : caseOf(low[next]);
        if (can) kase = want.find(k => can.split(' ').includes(k)) || null;
        if (can && can.length > 1 && !one && !Object.hasOwn(PRONOUN, low[next])) kase = null;      // "auf den Straßen"
        if (!can && hits[0].v.base === 'halten' && prep === 'für' && words[next] === low[next]) kase = 'a';          // "hält ihn für klug"
        else if (!can) {
          // Without an article: "auf Hilfe", "auf gutes Wetter". "in Berlin" is a place.
          if (t[next].noun === true && !/^\d/.test(words[next])) kase = one ? want[0] : prep === 'in' || prep === 'an' && want[0] === 'd' ? null : want[0];
          else if (t[next + 1]?.noun === true && near(next) && words[next] === low[next]) { const e = low[next].match(/(e|es|em|er)$/); kase = one ? want[0] : e ? want.find(k => k === (/^(e|es)$/.test(e[1]) ? 'a' : 'd')) || null : null; }
        }
        }
      }
      if (!kase) continue;
      const hit = hits.find(h => h.kase === kase);
      if (!hit) continue;
      let { v } = hit;
      if (!da && (/^\p{Ll}+sten$/u.test(words[i + 1] || '') && low[i] === 'am' || low[i] === 'zum' && low[i + 1] === 'beispiel')) continue;      // "am liebsten"
      // "erinnere mich an …" with a line that breaks off: sich erinnern, if that needs the same preposition.
      const self = [v.at[0] + 1, v.at[0] - 1].find(j => j >= first && j <= last && !taken.has(j) && /^(mich|dich|sich|uns|euch)$/.test(low[j]) && !PREPS.has(low[j - 1] || ''));
      if (self !== undefined && !v.base.startsWith('sich ') && (await D.dict.prepsOf('de', 'sich ' + v.base)).some(x => x[0] === prep && x[1] === kase)) v = { base: 'sich ' + v.base, at: [...v.at, self] };
      if (v.base === 'arbeiten' && /^(Uni|Universität|Schule|Hochschule|Theater|Kasse|Bar|Tankstelle|Rezeption|Front)$/.test(words.slice(i + 1, i + 4).find((x, n) => t[i + 1 + n].noun === true) || '')) continue;      // where, not on what
      if (v.base === 'arbeiten' && prep === 'bei' && WEATHER.test(words.slice(i + 1, i + 5).find((x, n) => t[i + 1 + n].noun === true) || '')) continue;
      if (v.base === 'gehen' && prep === 'um' && !low.slice(first, last + 1).includes('es') && !/^worum$/.test(w)) continue;      // "geht um die Ecke"
      if (continues && last === words.length - 1 && v.at.length === 1 && g.LombLemmaDe.PARTICLES.has(low[last]) && last !== i) continue;
      out.push({ base: v.base, prep, kase, short: hit.short, first: !!hit.main, at: [...v.at, i].sort((a, b) => a - b), i });
    }
    // One preposition per verb and line: with two of them, both stay ("spricht mit ihm über das Buch").
    // "Darum kümmere ich mich um dich": the verb has its um already, so darum means therefore.
    const verbOf = x => x.at.filter(n => n !== x.i).join();
    return out.filter(x => !Object.hasOwn(SOFT, low[x.i]) || !out.some(y => y !== x && y.prep === x.prep && !Object.hasOwn(DA, low[y.i]) && !Object.hasOwn(SOFT, low[y.i]) && verbOf(y) === verbOf(x)));
  }

  // ---------- Spanish ----------
  const ES = { __proto__: null, a: 'a', al: 'a', de: 'de', del: 'de', con: 'con', conmigo: 'con', contigo: 'con', consigo: 'con', en: 'en', por: 'por', contra: 'contra', sobre: 'sobre' };
  const ADVERB = set('mucho siempre también más nunca ya bien todavía hoy ahora solo sólo tanto demasiado poco algo nada mal a_veces otra');
  const ES_TIME = /^(la|las|el|los)? ?(mañana|tarde|noche|día|días|lunes|martes|miércoles|jueves|viernes|sábado|domingo|semana|mes|año|años|verano|invierno|momento|principio|final|fin|menudo|veces|pronto|repente|nuevo|verdad|memoria|serio|general|casa|favor|ejemplo|supuesto|supuestamente)\b/;
  async function spanish(text, continues, D) {
    const places = [...text.matchAll(g.LombHeard.WORD_RE)], low = places.map(m => lc(m[0])), out = [];
    const near = i => i + 1 < places.length && /^\s+$/.test(text.slice(places[i].index + places[i][0].length, places[i + 1].index));
    // "¿En qué piensas?", "¿Con quién sueñas?", "¿De qué te acuerdas?", "¿De qué quieres hablar?" (since v0.57.0). Por qué means why.
    for (let i = 0; i + 2 < low.length; i++) {
      const prep = low[i] === 'por' ? null : Object.hasOwn(ES, low[i]) ? ES[low[i]] : null, thing = /^(qué|cuál|cuáles)$/.test(low[i + 1]);
      if (!prep || !near(i) || !near(i + 1) || !(thing || prep !== 'a' && /^(quién|quiénes)$/.test(low[i + 1]))) continue;
      let j = i + 2, self = false;
      while (j < low.length - 1 && near(j) && /^(no|me|te|se|nos|os|ya|más)$/.test(low[j])) { self = /^(me|te|se|nos|os)$/.test(low[j]); j++; }
      const read = async x => ((await D.dict.probe('es', low[x])) || []), bases = async x => [...new Set((await read(x)).filter(u => u[1] === 'verb').map(u => lc(u[4] || u[0])))];
      // A noun belongs to qué: "¿En qué trabajo …?" As the last word it can only be the verb.
      if (thing && j < low.length - 1 && near(j) && (await read(j)).some(u => u[1] === 'noun')) continue;
      let at = [j], list = await bases(j);
      if (list.some(b => /^(estar|haber|querer|poder|ir|deber|soler|necesitar|seguir)$/.test(b)) && near(j)) {
        const k = low[j + 1] === 'a' && near(j + 1) ? j + 2 : j + 1, next = low[k] || '', tied = next.match(/^(\p{L}+r)(te|me|se|nos|os)$/u);
        if (tied) { list = [tied[1] + 'se', tied[1]]; at = [k]; } else if (/(r|ndo|do|to|cho)$/.test(next)) { const more = await bases(k); if (more.length) { list = more; at = [k]; } }
      }
      const pair = D.pairs.find(p => p.at.includes(at[0]));
      if (pair) { list = [lc(pair.base)]; at = pair.at; } else if (self) { list = [...list.map(b => /se$/.test(b) ? b : b + 'se'), ...list]; }
      for (const base of list) {
        const hit = (await D.dict.prepsOf('es', base)).find(x => x[0] === prep);
        if (hit) { out.push({ base, prep, kase: 0, short: hit[2], first: !!hit[3], at: [...new Set([i, ...(self && /se$/.test(base) && !pair && at[0] === j ? [j - 1] : []), ...at])].sort((a, b) => a - b), i }); break; }
      }
    }
    for (let i = 1; i < low.length; i++) {
      const prep = Object.hasOwn(ES, low[i]) ? ES[low[i]] : null;
      if (!prep || !(i + 1 < low.length ? near(i) : continues && /\p{L}\s*$/u.test(text)) && !/migo$|tigo$|sigo$/.test(low[i]) || ES_TIME.test(low.slice(i + 1, i + 3).join(' '))) continue;
      // The verb stands right before it, or with one adverb between them.
      let j = i - 1;
      if (!near(j)) continue;
      if (ADVERB.has(low[j]) && j > 0 && near(j - 1)) j--;
      const pair = D.pairs.find(p => p.at.includes(j)), verbs = pair ? [lc(pair.base)] : [];
      const clitic = !pair && low[j].match(/^(\p{L}+(?:[aei]r|ír|ándo|iéndo|yéndo))(me|te|se|nos|os)$/u);         // "acordarme de", "olvidándose de"
      if (clitic) {
        const stem = clitic[1].replace('ándo', 'ando').replace('éndo', 'endo');
        if (/r$/.test(stem)) verbs.push(stem.replace(/ír$/, 'ir') + 'se', stem.replace(/ír$/, 'ir') + 'rse');
        else for (const u of (await D.dict.probe('es', stem)) || []) if (u[1] === 'verb' && u[4]) verbs.push(u[4] + 'se');
      } else if (!pair) {
        const has = /^(he|has|ha|hemos|habéis|han|había|habías|habíamos|habían|haber|habría|haya|hayas|hayan|hubiera)$/.test(low[j - 1] || '');
        const l = (await D.dict.probe('es', low[j])) || [], v = l.filter(u => u[1] === 'verb' && (has || u[5] !== 'past participle')), kind = new Set(l.map(u => u[1]));
        const noun = !kind.has('adjective') && j > 0 && near(j - 1) && !/^(el|la|los|las|un|una|de|del|al|su|mi|tu)$/.test(low[j - 1]) && ((await D.dict.probe('es', low[j - 1])) || []).every((u, n, all) => all.length && u[1] === 'noun');      // "la película trata de"
        if (prep === 'por' && low[i + 1] === 'eso') continue;

        if (!v.length || !has && !noun && l.some(u => /^(noun|adjective|preposition|adverb)$/.test(u[1])) && !/^(yo|tú|él|ella|nosotros|ellos|ellas|usted|ustedes|no|me|te|se|nos|lo|que|si|y|pero|porque|cuando|siempre|también|ya|nunca)$/.test(low[j - 1] || '') && !(j === 0 && /^\p{Lu}/u.test(places[0][0]) && v.some(u => u[5] === 'present'))) continue;
        verbs.push(...new Set(v.map(u => u[4] || u[0])));
        // "soñando con", "soñado con" after haber
        if (/^(me|te|se|nos|os)$/.test(low[j - 1] || '')) { const self = verbs.map(b => /se$/.test(b) ? b : b + 'se'); verbs.splice(0, verbs.length, ...self, ...verbs); }
      }
      for (const base of verbs) {
        const hit = (await D.dict.prepsOf('es', base)).find(x => x[0] === prep);
        if (hit) { out.push({ base, prep, kase: 0, short: hit[2], first: !!hit[3], at: [...new Set([...(pair ? pair.at : [j]), i])].sort((a, b) => a - b), i }); break; }
      }
    }
    return out;
  }

  const find = async (lang, text, continues, D) => lang === 'de' ? german(text, continues, D) : lang === 'es' ? spanish(text, continues, D) : [];
  const needs = entries => entries.filter(x => x[3]).slice(0, 3).map(x => [x[0], x[1]]);
  const text = list => g.LombI18n.t('box.needs', { list: list.map(([prep, kase]) => prep + (kase ? ' + ' + g.LombI18n.t('case.' + kase) : '')).join(' · ') });
  g.LombPreps = { find, needs, text };
})(typeof globalThis !== 'undefined' ? globalThis : self);
