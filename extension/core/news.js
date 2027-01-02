// "New in Lomb" (since v0.43.0): after an update, the sidebar shows one sentence about one new thing to try.
// A feature that users notice adds its line to ENTRIES, at the top. Small fixes don't. Nothing is sent anywhere.
//   id     never changes and is never used twice
//   since  the version whose update announces it
//   langs  only on videos in these languages
//   text   one short sentence in English, German and Spanish
// Loaded by background.js, the only one that changes what is stored, and by the YouTube page for the texts.
// Kept in chrome.storage.local, `news`: { queue: [ids still to show, newest first], seen: { id: [videos it was shown on] }, done: [ids] }
(function (g) {
  'use strict';
  // Not from an update: background.js puts it in front while Chrome hides the Lomb icon behind the puzzle piece (since v0.65.0).
  const PIN = { id: 'pin-icon', langs: ['de', 'es'], text: {
    en: 'Pin Lomb: click the puzzle piece at the top of Chrome, then the pin. Hunt and Chill are in there.',
    de: 'Hefte Lomb an: Klicke oben in Chrome auf das Puzzleteil, dann auf die Nadel. Dort sind Jagd und Chill.',
    es: 'Fija Lomb: haz clic en la pieza de puzle de Chrome, arriba, y en la chincheta. Ahí están Caza y Chill.' } };
  const ENTRIES = [
    { id: 'right-line', since: '0.96.1', langs: ['de', 'es'], text: {
      en: 'Some saved words had the line after theirs. They now show the line you clicked them in.',
      de: 'Manche gespeicherten Wörter hatten die Zeile danach. Jetzt zeigen sie die Zeile, in der du geklickt hast.',
      es: 'Algunas palabras guardadas tenían la línea siguiente. Ahora muestran la línea en la que hiciste clic.' } },
    { id: 'punctuation', since: '0.96.0', langs: ['de', 'es'], text: {
      en: 'Subtitles without periods or commas? Lomb can add them. Turn it on in Settings on My Words.',
      de: 'Untertitel ohne Punkt und Komma? Lomb kann sie ergänzen. Schalte es auf Meine Wörter in den Einstellungen ein.',
      es: '¿Subtítulos sin puntos ni comas? Lomb puede añadirlos. Actívalo en los ajustes de Mis palabras.' } },
    { id: 'save-sentence', since: '0.95.0', langs: ['de', 'es'], text: {
      en: 'A saved word now keeps its whole sentence, also when the subtitles showed only a piece of it.',
      de: 'Ein gespeichertes Wort behält jetzt seinen ganzen Satz, auch wenn nur ein Teil im Untertitel stand.',
      es: 'Una palabra guardada conserva ahora su frase entera, aunque el subtítulo mostrara solo una parte.' } },
    { id: 'simple-words', since: '0.94.0', langs: ['de'], text: {
      en: 'Word levels: 700 simple German words, such as “Zahnpasta”, now have an easier level.',
      de: 'Wortstufen: 700 einfache deutsche Wörter wie „Zahnpasta“ haben jetzt eine niedrigere Stufe.',
      es: 'Niveles: 700 palabras sencillas del alemán, como «Zahnpasta», tienen ahora un nivel más bajo.' } },
    { id: 'verb-persons', since: '0.93.0', langs: ['de', 'es'], text: {
      en: 'Saved words: a verb now shows who does it, too: I, you, we … and which of them you have heard.',
      de: 'Gespeicherte Wörter: Ein Verb zeigt jetzt auch, wer es tut: ich, du, wir … und was du schon gehört hast.',
      es: 'Palabras guardadas: un verbo muestra ahora también la persona: yo, tú, nosotros … y cuáles has oído.' } },
    { id: 'verb-tenses', since: '0.92.0', langs: ['de', 'es'], text: {
      en: 'Saved words: a verb now shows commands too, and in German its rarer forms, such as “had taken”.',
      de: 'Gespeicherte Wörter: Ein Verb zeigt jetzt auch den Imperativ und seltenere Formen wie „hatte genommen“.',
      es: 'Palabras guardadas: un verbo muestra ahora también el imperativo, como «ven» o «no hables».' } },
    { id: 'noun-bars', since: '0.91.0', langs: ['de'], text: {
      en: 'Saved words: a noun now shows its cases, singular and plural, and which of them you have heard.',
      de: 'Gespeicherte Wörter: Ein Nomen zeigt jetzt seine Fälle, Singular und Plural, und welche du schon gehört hast.',
      es: 'Palabras guardadas: un sustantivo muestra sus casos, singular y plural, y cuáles has oído ya.' } },
    { id: 'whole-sentences', since: '0.90.0', langs: ['de', 'es'], text: {
      en: 'Saved words: an opened word shows the whole sentence you heard, not just the piece from one caption.',
      de: 'Gespeicherte Wörter: Ein geöffnetes Wort zeigt jetzt den ganzen Satz, nicht nur einen Untertitel.',
      es: 'Palabras guardadas: una palabra abierta muestra la frase entera, no solo un subtítulo.' } },
    { id: 'saved-page', since: '0.88.0', langs: ['de', 'es'], text: {
      en: 'Saved words is tidier: open a word to explore its forms, the sentences you heard and its meaning.',
      de: '„Gespeicherte Wörter“ ist aufgeräumt: Öffne ein Wort und entdecke seine Formen, deine Sätze und die Bedeutung.',
      es: '«Palabras guardadas» está más ordenado: abre una palabra y explora sus formas, tus frases y su significado.' } },
    { id: 'each-color', since: '0.86.0', langs: ['de', 'es'], text: {
      en: 'Each level and each verb pattern can have its own color now. Pick them on My Words, under “Learn Modes”.',
      de: 'Jede Stufe und jedes Verbmuster kann jetzt eine eigene Farbe haben. Wähle sie auf Meine Wörter unter „Lernmodi“.',
      es: 'Cada nivel y cada patrón verbal puede tener su propio color. Elígelos en Mis palabras, en «Modos de aprendizaje».' } },
    { id: 'verb-chains', since: '0.76.0', langs: ['de'], text: {
      en: 'New for Verb Hunter: hätte, wäre, könnte and the passive. Choose them on My Words, under “Learn Modes”.',
      de: 'Neu für die Verbjagd: hätte, wäre, könnte und das Passiv. Wähle sie auf Meine Wörter unter „Lernmodi“.',
      es: 'Nuevo en la caza de verbos: hätte, wäre, könnte y la voz pasiva. Elígelos en Mis palabras: «Modos de aprendizaje».' } },
    { id: 'verb-chains-es', since: '0.76.0', langs: ['es'], text: {
      en: 'New for Verb Hunter: sería, podría and the passive. Choose them on My Words, under “Learn Modes”.',
      de: 'Neu für die Verbjagd: sería, podría und das Passiv. Wähle sie auf Meine Wörter unter „Lernmodi“.',
      es: 'Nuevo en la caza de verbos: sería, podría y la voz pasiva. Elígelos en Mis palabras, en «Modos de aprendizaje».' } },
    { id: 'own-colors', since: '0.74.0', langs: ['de', 'es'], text: {
      en: 'Pick your own colors for the marks: on My Words, under “Learn Modes”.',
      de: 'Wähle eigene Farben für die Markierungen: auf Meine Wörter unter „Lernmodi“.',
      es: 'Elige tus propios colores para las marcas: en Mis palabras, en «Modos de aprendizaje».' } },
    { id: 'meaning-lines', since: '0.72.0', langs: ['de', 'es'], text: {
      en: 'Every meaning of a word on its own line, the most common first.',
      de: 'Jede Bedeutung eines Wortes steht in einer eigenen Zeile, die häufigste zuerst.',
      es: 'Cada significado de una palabra en su propia línea, el más común primero.' } },
    { id: 'appearance', since: '0.69.0', langs: ['de', 'es'], text: {
      en: 'My Words can be light or dark now: choose it there, under “Settings”.',
      de: 'Meine Wörter gibt es jetzt hell oder dunkel: Wähle es dort unter „Einstellungen“.',
      es: 'Mis palabras puede verse ahora en claro o en oscuro: elígelo allí, en «Ajustes».' } },
    { id: 'icon-menu', since: '0.65.0', langs: ['de', 'es'], text: {
      en: 'Hunt and Chill are in the Lomb icon at the top of Chrome now.',
      de: 'Jagd und Chill sind jetzt im Lomb-Symbol oben in Chrome.',
      es: 'Caza y Chill están ahora en el icono de Lomb, arriba en Chrome.' } },
    { id: 'choose-marks', since: '0.64.0', langs: ['de', 'es'], text: {
      en: 'You now choose levels and looks on My Words: open “Learn Modes” there.',
      de: 'Stufen und Aussehen wählst du jetzt auf Meine Wörter: öffne dort „Lernmodi“.',
      es: 'Ahora eliges niveles y aspecto en Mis palabras: abre allí «Modos de aprendizaje».' } },
    { id: 'spoken-guess', since: '0.63.4', langs: ['de', 'es'], text: {
      en: 'Lomb now also works on videos without automatic subtitles. If it isn’t sure of the language, it asks you.',
      de: 'Lomb geht jetzt auch bei Videos ohne automatische Untertitel. Ist die Sprache unklar, fragt es dich.',
      es: 'Lomb funciona ahora también en vídeos sin subtítulos automáticos. Si duda del idioma, te pregunta.' } },
    { id: 'pick-levels', since: '0.63.0', langs: ['de', 'es'], text: {
      en: 'Pick the levels you want to hunt, from 1 to 5.3: on My Words, under “Learn Modes”.',
      de: 'Wähle die Stufen, auf die du Jagd machst, von 1 bis 5.3: auf Meine Wörter unter „Lernmodi“.',
      es: 'Elige los niveles que quieres cazar, del 1 al 5.3: en Mis palabras, en «Modos de aprendizaje».' } },
    { id: 'base-rows', since: '0.61.0', langs: ['de', 'es'], text: {
      en: 'My Words now lists saved words by their basic form. Open one to see every form you saved.',
      de: 'Meine Wörter zeigt gespeicherte Wörter jetzt in der Grundform. Klicke auf eins für alle Formen.',
      es: 'Mis palabras muestra ahora la forma básica de lo que guardas. Abre una palabra para ver sus formas.' } },
    { id: 'what-marks-mean', since: '0.60.0', langs: ['de', 'es'], text: {
      en: 'Wondering why a word is marked? “Learn Modes” on My Words explains every mark.',
      de: 'Warum ist ein Wort markiert? „Lernmodi“ auf Meine Wörter erklärt jede Markierung.',
      es: '¿Por qué está marcada una palabra? «Modos de aprendizaje», en Mis palabras, explica cada marca.' } },
    { id: 'sub-levels', since: '0.59.0', langs: ['de', 'es'], text: {
      en: 'My Words now suggests at most 10 words per video: the ones you hear most, near your level.',
      de: 'Meine Wörter schlägt jetzt höchstens 10 Wörter pro Video vor: die, die du am häufigsten hörst.',
      es: 'Mis palabras sugiere ahora como máximo 10 palabras por vídeo: las que más oyes, cercanas a tu nivel.' } },
    { id: 'two-modes', since: '0.58.0', langs: ['de', 'es'], text: {
      en: 'Standard mode is gone. For plain subtitles, switch all hunters off in the Lomb icon.',
      de: 'Der Standardmodus ist weg. Für Untertitel ohne Markierungen: Schalte im Lomb-Symbol jede Jagd aus.',
      es: 'Ya no hay modo estándar. Para subtítulos sin marcas, apaga todas las cazas en el icono de Lomb.' } },
    { id: 'saved-opens', since: '0.57.3', langs: ['de', 'es'], text: {
      en: 'In My Words, only saved words open now, with every sentence you heard them in, also before you saved them.',
      de: 'In Meine Wörter öffnen sich nur noch gespeicherte Wörter: mit jedem Satz, in dem du sie gehört hast.',
      es: 'En Mis palabras, ahora solo se abren las guardadas: con cada frase en la que las has oído, también antes.' } },
    { id: 'verb-da-words', since: '0.57.0', langs: ['de'], text: {
      en: 'The underline now also joins a verb with “damit”, “dazu” or “darum”: “Damit habe ich nicht gerechnet”.',
      de: 'Die Unterstreichung verbindet Verben jetzt auch mit „damit“, „dazu“ oder „darum“: „Damit habe ich nicht gerechnet“.',
      es: 'El subrayado une ahora el verbo también con «damit», «dazu» o «darum»: «Damit habe ich nicht gerechnet».' } },
    { id: 'verb-questions-es', since: '0.57.0', langs: ['es'], text: {
      en: 'In questions too, the underline now joins a verb with its preposition: “¿En qué piensas?”.',
      de: 'Auch in Fragen verbindet die Unterstreichung jetzt das Verb mit seiner Präposition: „¿En qué piensas?“.',
      es: 'También en las preguntas, el subrayado une ahora el verbo con su preposición: «¿En qué piensas?».' } },
    { id: 'clear-suggestions', since: '0.55.2', langs: ['de', 'es'], text: {
      en: 'Too many suggested words? In My Words, you can now clear all suggestions and start fresh.',
      de: 'Zu viele vorgeschlagene Wörter? In Meine Wörter kannst du jetzt alle Vorschläge löschen.',
      es: '¿Demasiadas palabras sugeridas? En Mis palabras ya puedes borrar todas las sugerencias.' } },
    { id: 'flag-phrases', since: '0.53.0', langs: ['de', 'es'], text: {
      en: 'You can flag ⚑ phrases too: Shift + click several words, or open Saved phrases.',
      de: 'Auch Wendungen kannst du melden ⚑: mit Umschalt + Klick auf mehrere Wörter oder unter Gespeicherte Wendungen.',
      es: 'También puedes marcar ⚑ frases: Mayús + clic en varias palabras, o en Frases guardadas.' } },
    { id: 'my-words-sidebar', since: '0.52.0', langs: ['de', 'es'], text: {
      en: 'My Words has a new look: your lists are on the left, and one button filters by several levels at once.',
      de: 'Meine Wörter sieht neu aus: Deine Listen stehen links, und ein Knopf filtert nach mehreren Stufen.',
      es: 'Mis palabras estrena diseño: tus listas están a la izquierda y un botón filtra por varios niveles.' } },
    { id: 'verb-preposition', since: '0.50.0', langs: ['de'], text: {
      en: 'Point at a verb like “warten”: the box now says which preposition it needs, “auf + accusative”.',
      de: 'Zeig auf ein Verb wie „warten“: Das Fenster sagt jetzt, welche Präposition es braucht.',
      es: 'Señala un verbo como «warten»: el cuadro dice ahora qué preposición necesita, «auf + acusativo».' } },
    { id: 'verb-preposition-es', since: '0.50.0', langs: ['es'], text: {
      en: 'Point at a verb like “soñar”: the box now says which preposition it needs, “con”.',
      de: 'Zeig auf ein Verb wie „soñar“: Das Fenster sagt jetzt, welche Präposition es braucht: „con“.',
      es: 'Señala un verbo como «soñar»: el cuadro dice ahora qué preposición necesita, «con».' } },
    { id: 'werden-box', since: '0.49.0', langs: ['de'], text: {
      en: 'Point at “wird” or “würde”: the box now says what it does in this sentence, like “will do” or “would buy”.',
      de: 'Zeig auf „wird“ oder „würde“: Das Fenster sagt jetzt, was das Wort in diesem Satz tut.',
      es: 'Señala «wird» o «würde»: el cuadro dice ahora qué hace en esta frase, como «va a hacer» o «compraría».' } },
    { id: 'haria-box', since: '0.49.0', langs: ['es'], text: {
      en: 'Point at “haría” or “tendría”: the box now says “would do” or “would have”.',
      de: 'Zeig auf „haría“ oder „tendría“: Das Fenster sagt jetzt „würde machen“ oder „hätte“.',
      es: 'Señala «haría» o «tendría»: el cuadro explica ahora qué significa la forma.' } },
    { id: 'pattern-filter', since: '0.48.0', langs: ['de'], text: {
      en: 'My Words can now show one pattern: split verbs, reflexive verbs, or the accusative after a preposition.',
      de: 'Meine Wörter zeigt jetzt auch Muster: trennbare Verben, reflexive Verben oder Akkusativ nach Präposition.',
      es: 'Mis palabras ahora filtra por patrón: verbos separables, reflexivos o el acusativo tras preposición.' } },
    { id: 'pattern-filter-es', since: '0.48.0', langs: ['es'], text: {
      en: 'My Words can now show only the reflexive verbs you heard, like “me acuerdo”: click “Filter”, then “Grammar”.',
      de: 'Meine Wörter kann jetzt nur reflexive Verben zeigen, etwa „me acuerdo“: „Filter“, dann „Grammatik“.',
      es: 'Mis palabras ahora puede mostrar solo los verbos reflexivos que oíste: «Filtro» y luego «Gramática».' } },
    { id: 'word-opens', since: '0.47.0', langs: ['de', 'es'], text: {
      en: 'On My Words, click a word: it opens and shows all its forms, each in a sentence you heard.',
      de: 'Klicke in Meine Wörter auf ein Wort: Es zeigt alle seine Formen, jede in einem Satz, den du gehört hast.',
      es: 'En Mis palabras, haz clic en una palabra: verás todas sus formas, cada una en una frase que oíste.' } },
    { id: 'show-row', since: '0.46.0', langs: ['de', 'es'], text: {
      en: 'My Words can now mark your level, genders and verbs in your sentences: the row “Show” at the top.',
      de: 'Meine Wörter markiert jetzt Stufe, Genus und Verben in deinen Sätzen: oben bei „Anzeigen“.',
      es: 'Mis palabras ahora marca tu nivel, el género y los verbos en tus frases: arriba, en «Mostrar».' } },
    { id: 'hunt-switches', since: '0.45.0', langs: ['de', 'es'], text: {
      en: 'Hunt can mark more: the gender of nouns, the pieces of a verb, words you saved. Click the Lomb icon.',
      de: 'Die Jagd markiert jetzt mehr: Genus, Teile von Verben, gespeicherte Wörter. Klicke auf das Lomb-Symbol.',
      es: 'La caza marca más: el género, las partes de un verbo, tus palabras guardadas. Haz clic en el icono de Lomb.' } },
    { id: 'reflexive-verbs', since: '0.44.0', langs: ['de', 'es'], text: {
      en: 'Point at one word of “ich freue mich” or “me acuerdo”: the whole verb lights up, and Save keeps all of it.',
      de: 'Zeig bei „ich freue mich“ oder „me acuerdo“ auf ein Wort: Das ganze Verb leuchtet auf und wird so gespeichert.',
      es: 'Pasa el ratón por una palabra de «ich freue mich» o «me acuerdo»: se ilumina y se guarda el verbo entero.' } },
    { id: 'translate-sentence', since: '0.43.0', langs: ['de', 'es'], text: {
      en: 'Don’t understand a line? Point at it here and click the translate button on the right.',
      de: 'Eine Zeile nicht verstanden? Zeig hier darauf und klicke rechts auf den Übersetzen-Knopf.',
      es: '¿No entiendes una línea? Pasa el ratón por ella aquí y haz clic en el botón de traducir, a la derecha.' } },
    { id: 'split-verbs', since: '0.43.0', langs: ['de'], text: {
      en: 'Point at one half of a split verb, like “rufe … an”: the other half lights up too.',
      de: 'Zeig auf eine Hälfte eines getrennten Verbs, etwa „rufe … an“: Die andere leuchtet auch auf.',
      es: 'Pasa el ratón por una mitad de un verbo separado, como «rufe … an»: la otra también se ilumina.' } },
    { id: 'longer-lines', since: '0.43.0', langs: ['de'], text: {
      en: 'Automatic subtitles without punctuation now come in longer lines that end in natural places.',
      de: 'Automatische Untertitel ohne Satzzeichen kommen jetzt in längeren Zeilen, die an passenden Stellen enden.',
      es: 'Los subtítulos automáticos sin puntuación ahora forman líneas más largas que terminan en lugares naturales.' } },
  ];
  const AT_MOST = 3, VIDEOS = 3;      // three things per update; each is gone after three videos

  const stateOf = x => Object.assign({ queue: [], seen: {}, done: [] }, x);
  function newer(a, b) {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  // After an update from version `from` to `to`: what came in between, newest first, and what was still waiting.
  function updated(state, from, to, entries = ENTRIES) {
    const s = stateOf(state);
    const queue = entries.filter(e => !s.done.includes(e.id) && (s.queue.includes(e.id) || (newer(e.since, from) && !newer(e.since, to)))).slice(0, AT_MOST).map(e => e.id);
    return Object.assign({}, s, { queue, seen: Object.fromEntries([...queue, PIN.id].filter(id => s.seen[id]).map(id => [id, s.seen[id]])) });
  }
  // hidden: is the Lomb icon behind the puzzle piece? Closed once, or pinned: the line doesn't come (back).
  function pin(state, hidden) {
    const s = stateOf(state), rest = s.queue.filter(id => id !== PIN.id);
    return hidden && !s.done.includes(PIN.id) ? Object.assign({}, s, { queue: [PIN.id, ...rest] }) : rest.length < s.queue.length ? Object.assign({}, s, { queue: rest }) : state;
  }
  const waiting = (state, id) => stateOf(state).queue.includes(id);
  const find = (id, entries) => id === PIN.id ? PIN : entries.find(x => x.id === id);
  // Does a note fit the video's language and the user's? The translate button is missing on videos in the user's own language.
  const suits = (id, { lang, native }, entries = ENTRIES) => { const e = find(id, entries); return !!e && e.langs.includes(lang) && !(id === 'translate-sentence' && lang === native); };
  // The one thing for this video: the one shown least so far. The same video keeps its own (a reload, a second tab).
  // -> { state, id } ; id = null: nothing to show.
  function pick(state, vid, who, entries = ENTRIES) {
    const s = stateOf(state), times = id => (s.seen[id] || []).length;
    const had = Object.keys(s.seen).find(id => s.seen[id].includes(vid));
    if (had) return { state, id: s.queue.includes(had) && suits(had, who, entries) ? had : null };
    const fits = id => suits(id, who, entries) && times(id) < VIDEOS;
    const id = s.queue.filter(fits).sort((a, b) => times(a) - times(b))[0] || null;
    return id ? { id, state: Object.assign({}, s, { seen: Object.assign({}, s.seen, { [id]: [...(s.seen[id] || []), vid] }) }) } : { state, id: null };
  }
  function close(state, id) {
    const s = stateOf(state);
    return Object.assign({}, s, { queue: s.queue.filter(x => x !== id), done: s.done.includes(id) || !find(id, ENTRIES) ? s.done : [...s.done, id] });
  }
  const textOf = (id, native) => { const e = find(id, ENTRIES); return e ? e.text[native] || e.text.en : ''; };
  g.LombNews = { ENTRIES, PIN, pin, waiting, updated, suits, pick, close, textOf, newer };
})(typeof globalThis !== 'undefined' ? globalThis : self);
