// The interface texts in the user's language (settings.nativeLang): English, Deutsch, Español.
// Shared by the popup, the YouTube script, the hover card, the notes under words and the dashboard.
// Not chrome.i18n: that follows the browser's language and cannot be switched by a setting.
//
//   t(key, vars)      the text; {name} is filled in from vars. Missing key -> English -> the key itself.
//   tn(key, n, vars)  key + ".one" for 1, key + ".other" otherwise; {n} is the formatted number.
//   Texts are plain text: escape them before putting them into HTML. Keys starting with "html." contain HTML.
//   num(n), date("2026-12-19"), langName("de")   written the way the language does it.
//   nativeOf(settings, browserLanguage)          the user's language, also for settings from before v0.17.
//
// STRINGS: key -> [English, Deutsch, Español]. English uses American spelling.
(function (g) {
  'use strict';

  const LANGS = { en: 'English', de: 'Deutsch', es: 'Español' };          // each in its own language
  const CODES = Object.keys(LANGS);

  const STRINGS = {
    // ---------- shared ----------
    'yourLang': ['Your language', 'Deine Sprache', 'Tu idioma'],
    'my.in': ['Your level in {lang}', 'Dein Niveau in {lang}', 'Tu nivel de {lang}'],
    'my.choose': ['not chosen', 'nicht gewählt', 'sin elegir'],
    'my.A1': ['just starting', 'ganz am Anfang', 'estoy empezando'],
    'my.A2': ['simple everyday topics', 'einfache Alltagsthemen', 'temas cotidianos sencillos'],
    'my.B1': ['follow clear everyday speech', 'klare Alltagssprache verstehen', 'entiendo el habla cotidiana clara'],
    'my.B2': ['follow most videos', 'die meisten Videos verstehen', 'entiendo la mayoría de los vídeos'],
    'my.C1': ['follow almost everything', 'fast alles verstehen', 'entiendo casi todo'],
    'my.estimate': ['Not sure? Let us estimate for you', 'Nicht sicher? Lass uns schätzen', '¿No lo sabes? Lo estimamos por ti'],
    'my.estimating': ['Estimating…', 'Wird geschätzt …', 'Estimando…'],
    'my.estimated': ['{level} · our estimate', '{level} · unsere Schätzung', '{level} · nuestra estimación'],
    'my.info': ["We'll estimate your level from what you watch and look up. Coming soon. Until then, pick a level to see your progress.",
      'Wir schätzen dein Niveau danach, was du ansiehst und nachschlägst. Kommt bald. Wähle bis dahin ein Niveau, um deinen Fortschritt zu sehen.',
      'Estimaremos tu nivel según lo que ves y consultas. Próximamente. Hasta entonces, elige un nivel para ver tu progreso.'],
    'my.skip': ['Skip', 'Überspringen', 'Omitir'],
    'colors': ['Colors', 'Farben', 'Colores'],
    'colors.gender': ['Gender colors', 'Genusfarben', 'Colores por género'],
    'colors.custom': ['Custom', 'Eigene Farben', 'Personalizado'],
    'colors.none': ['No colors', 'Keine Farben', 'Sin colores'],
    'colors.soon': ['coming soon', 'kommt bald', 'próximamente'],
    'unknownLang': ['Unknown language', 'Unbekannte Sprache', 'Idioma desconocido'],
    'undo': ['Undo', 'Rückgängig', 'Deshacer'],
    'deleted': ['Deleted “{text}”', '„{text}“ gelöscht', 'Se eliminó «{text}»'],
    'deleteTip': ['Delete “{text}” from saved', '„{text}“ aus den gespeicherten Wörtern löschen', 'Eliminar «{text}» de tus guardados'],

    // ---------- the line under a word: what it is a form of ----------
    'form.of': ['{tag} of {base}', '{tag} von {base}', '{tag} de {base}'],
    'form.ofWith': ['form of {base} ({tag})', 'Form von {base} ({tag})', 'forma de {base} ({tag})'],
    'form.nounPlural': ['pl. of {noun}', 'Pl. von „{noun}“', 'pl. de {noun}'],
    'form.nounCase': ['form of {noun}', 'Form von „{noun}“', 'forma de {noun}'],
    'form.or': ['{note} · or {base}', '{note} · oder {base}', '{note} · o {base}'],
    'form.small': ['small form of {noun}', 'Verkleinerung von „{noun}“', 'diminutivo de {noun}'],
    'form.short': ['short for {noun}', 'kurz für „{noun}“', 'forma corta de {noun}'],
    'form.oneWord': ['also written {noun}', 'auch „{noun}“ geschrieben', 'también se escribe {noun}'],
    'form.big': ['big form of {noun}', 'Vergrößerung von „{noun}“', 'aumentativo de {noun}'],
    'form.very': ['very {noun}', 'sehr {noun}', 'muy {noun}'],
    'form.pl': ['pl.', 'Pl.', 'pl.'],
    'form.literal': ['literal', 'wörtlich', 'literal'],
    'tag.form': ['form', 'Form', 'forma'],
    'tag.past': ['past', 'Präteritum', 'pasado'],
    'tag.past participle': ['past participle', 'Partizip II', 'participio pasado'],
    'tag.present participle': ['present participle', 'Partizip I', 'participio presente'],
    'tag.zu-infinitive': ['zu-infinitive', 'Infinitiv mit zu', 'infinitivo con zu'],
    'tag.comparative': ['comparative', 'Komparativ', 'comparativo'],
    'tag.superlative': ['superlative', 'Superlativ', 'superlativo'],
    'tag.plural': ['plural', 'Plural', 'plural'],
    'tag.present': ['present', 'Präsens', 'presente'],
    'tag.preterite': ['preterite', 'Präteritum', 'pretérito'],
    'tag.present or preterite': ['present or preterite', 'Präsens oder Präteritum', 'presente o pretérito'],
    'tag.imperfect': ['imperfect', 'Imperfekt', 'imperfecto'],
    'tag.future': ['future', 'Futur', 'futuro'],
    'tag.conditional': ['conditional', 'Konditional', 'condicional'],
    'tag.subjunctive': ['subjunctive', 'Konjunktiv', 'subjuntivo'],
    'tag.imperfect subjunctive': ['imperfect subjunctive', 'Konjunktiv Imperfekt', 'imperfecto de subjuntivo'],
    'tag.future subjunctive': ['future subjunctive', 'Konjunktiv Futur', 'futuro de subjuntivo'],
    'tag.imperative': ['imperative', 'Imperativ', 'imperativo'],
    'tag.gerund': ['gerund', 'Gerundium', 'gerundio'],
    'tag.feminine': ['f.', 'f.', 'f.'],
    'tag.feminine plural': ['f. pl.', 'f. Pl.', 'f. pl.'],
    'tag.variant': ['variant', 'Variante', 'variante'],
    'tag.diminutive': ['small form', 'Verkleinerung', 'diminutivo'],
    'tag.augmentative': ['big form', 'Vergrößerung', 'aumentativo'],
    'tag.from': ['from {parts}', 'aus {parts}', 'de {parts}'],
    'tag.with': ['with “{word}”', 'mit „{word}“', 'con «{word}»'],

    // ---------- kinds of words ----------
    'pos.noun': ['noun', 'Substantiv', 'sustantivo'],
    'pos.verb': ['verb', 'Verb', 'verbo'],
    'pos.adjective': ['adjective', 'Adjektiv', 'adjetivo'],
    'pos.adverb': ['adverb', 'Adverb', 'adverbio'],
    'pos.name': ['name', 'Name', 'nombre propio'],
    'pos.proper noun': ['proper noun', 'Eigenname', 'nombre propio'],
    'pos.pronoun': ['pronoun', 'Pronomen', 'pronombre'],
    'pos.preposition': ['preposition', 'Präposition', 'preposición'],
    'pos.postposition': ['postposition', 'Postposition', 'posposición'],
    'pos.conjunction': ['conjunction', 'Konjunktion', 'conjunción'],
    'pos.interjection': ['interjection', 'Interjektion', 'interjección'],
    'pos.determiner': ['determiner', 'Artikelwort', 'determinante'],
    'pos.article': ['article', 'Artikel', 'artículo'],
    'pos.numeral': ['numeral', 'Zahlwort', 'numeral'],
    'pos.number': ['number', 'Zahlwort', 'numeral'],
    'pos.particle': ['particle', 'Partikel', 'partícula'],
    'pos.participle': ['participle', 'Partizip', 'participio'],
    'pos.phrase': ['phrase', 'Wendung', 'locución'],
    'pos.proverb': ['proverb', 'Sprichwort', 'refrán'],
    'pos.contraction': ['contraction', 'Kurzform', 'contracción'],

    // ---------- word levels ----------
    'lv.A1': ['Very common', 'Sehr häufig', 'Muy común'],
    'lv.A2': ['Common', 'Häufig', 'Común'],
    'lv.B1': ['Fairly common', 'Ziemlich häufig', 'Bastante común'],
    'lv.B2': ['Less common', 'Weniger häufig', 'Menos común'],
    'lv.C1': ['Uncommon', 'Eher selten', 'Poco común'],
    'lv.rare': ['Rare', 'Selten', 'Rara'],
    'lv.rareWhy': ["Even native speakers may not know this word. Don't worry about it.",
      'Auch Muttersprachler kennen dieses Wort vielleicht nicht. Mach dir keine Gedanken darüber.',
      'Puede que ni los hablantes nativos conozcan esta palabra. No te preocupes por ella.'],
    'stage.A1': ['Beginner', 'Anfänger', 'Principiante'],
    'stage.A2': ['Elementary', 'Grundkenntnisse', 'Elemental'],
    'stage.B1': ['Intermediate', 'Mittelstufe', 'Intermedio'],
    'stage.B2': ['Upper intermediate', 'Obere Mittelstufe', 'Intermedio alto'],
    'stage.C1': ['Advanced', 'Fortgeschritten', 'Avanzado'],
    'lv.learnedAt': ['typically learned at: {stage}', 'typische Lernstufe: {stage}', 'se suele aprender en el nivel: {stage}'],
    'lv.none': ['No level', 'Kein Niveau', 'Sin nivel'],
    'lv.noneUnlisted': ['not in our frequency list', 'nicht in unserer Häufigkeitsliste', 'no está en nuestra lista de frecuencias'],
    'lv.noneName': ['Names and numbers have no level', 'Namen und Zahlen haben kein Niveau', 'Los nombres propios y los números no tienen nivel'],
    'lv.estimate': ['Estimate', 'Schätzung', 'Estimación'],
    'html.lv.whyCompound': [
      "This word isn't in our frequency list. We estimate its level from its last part, <b>{base}</b>, plus one step.",
      'Dieses Wort steht nicht in unserer Häufigkeitsliste. Wir schätzen sein Niveau nach dem letzten Teil, <b>{base}</b>, plus eine Stufe.',
      'Esta palabra no está en nuestra lista de frecuencias. Estimamos su nivel por su última parte, <b>{base}</b>, más un nivel.'],
    'lv.whyDictionary': [
      'This word is in the dictionary but not in our frequency list, so it is probably rare.',
      'Dieses Wort steht im Wörterbuch, aber nicht in unserer Häufigkeitsliste. Es ist also wahrscheinlich selten.',
      'Esta palabra está en el diccionario, pero no en nuestra lista de frecuencias, así que probablemente es poco común.'],
    'lv.rankOf': ['Rank of {base}', 'Rang von {base}', 'Puesto de {base}'],
    'lv.rank': ['Rank', 'Rang', 'Puesto'],
    'lv.rankValue': ['#{n} most common', 'Nr. {n} der häufigsten Wörter', 'n.º {n} de las más comunes'],
    'lv.rankShort': ['#{n}', 'Nr. {n}', 'n.º {n}'],
    'lv.often': ['How often', 'Wie oft', 'Frecuencia'],
    'lv.oftenValue': ['once every {n} words', 'einmal in {n} Wörtern', 'una vez cada {n} palabras'],
    'lv.base': ['Base word', 'Grundform', 'Forma básica'],
    'lv.baseValue': ['{base}, all forms together', '{base}, alle Formen zusammen', '{base}, con todas sus formas'],
    'lv.level': ['Level {group}', 'Niveau {group}', 'Nivel {group}'],
    'lv.above': ['words above {n}', 'Wörter ab Rang {next}', 'palabras a partir de la {next}'],
    'lv.always': ['basic word, always A1', 'Grundwort, immer A1', 'palabra básica, siempre A1'],
    'lv.range': ['words {from} to {to}', 'Wörter {from} bis {to}', 'palabras {from} a {to}'],
    'lv.heard': ['You heard it', 'Von dir gehört', 'La has oído'],
    'lv.foot': [
      'Based on how common the word is in {lang}. Not an official exam level.',
      'Danach, wie häufig das Wort ist (Sprache: {lang}). Kein offizielles Prüfungsniveau.',
      'Según lo común que es la palabra (idioma: {lang}). No es un nivel oficial de examen.'],
    'lv.titleRank': ['{group} · rank {n}', '{group} · Rang {n}', '{group} · puesto {n}'],
    'lv.titleCompound': ["{group} · estimated from {base}. This word isn't in our frequency list",
      '{group} · geschätzt nach {base}. Dieses Wort steht nicht in unserer Häufigkeitsliste',
      '{group} · estimado a partir de {base}. Esta palabra no está en nuestra lista de frecuencias'],
    'lv.titleDictionary': ['{group} · estimated: not in our frequency list', '{group} · geschätzt: nicht in unserer Häufigkeitsliste',
      '{group} · estimado: no está en nuestra lista de frecuencias'],

    // ---------- popup ----------
    'pop.on': ['On', 'An', 'Activado'],
    'pop.off': ['Off', 'Aus', 'Desactivado'],
    'pop.askLang': ['What is your language?', 'Was ist deine Sprache?', '¿Cuál es tu idioma?'],
    'pop.askLangWhy': ['Lomb shows its buttons and the second subtitle line in this language. You can change it here at any time.',
      'In dieser Sprache zeigt Lomb seine Texte und die zweite Untertitelzeile. Du kannst sie hier jederzeit ändern.',
      'Lomb muestra sus textos y la segunda línea de subtítulos en este idioma. Puedes cambiarlo aquí cuando quieras.'],
    'pop.video': ['Subtitles on video', 'Untertitel im Video', 'Subtítulos en el vídeo'],
    'pop.videoYt': ['YouTube captions', 'YouTube-Untertitel', 'Subtítulos de YouTube'],
    'pop.videoNone': ['Nothing', 'Keine', 'Ninguno'],
    'pop.sidebar': ['Sidebar', 'Seitenleiste', 'Barra lateral'],
    'pop.second': ['Subtitles in your language ({lang})', 'Untertitel in deiner Sprache ({lang})', 'Subtítulos en tu idioma ({lang})'],
    'pop.sameLang': ['This video is in {lang}, your language, so there is no second line.',
      'Dieses Video ist in deiner Sprache ({lang}). Deshalb gibt es keine zweite Zeile.',
      'Este vídeo está en tu idioma ({lang}), por eso no hay segunda línea.'],
    'pop.hover': ['Hover dictionary', 'Wörterbuch beim Zeigen', 'Diccionario al pasar el ratón'],
    'pop.sentences': ['Full sentences', 'Ganze Sätze', 'Frases completas'],
    'pop.sentencesTip': [
      "Join subtitle lines into whole sentences (on the video, in the sidebar, and for auto-pause). Only when the subtitles have punctuation; most auto-generated ones don't.",
      'Untertitelzeilen zu ganzen Sätzen verbinden (im Video, in der Seitenleiste und für die automatische Pause). Nur, wenn die Untertitel Satzzeichen haben; die meisten automatischen haben keine.',
      'Une las líneas de subtítulos en frases completas (en el vídeo, en la barra lateral y para la pausa automática). Solo si los subtítulos tienen puntuación; la mayoría de los automáticos no la tienen.'],
    'pop.mtWhy': ['Our dictionary in your language has the most common words. Chrome can translate the others on this computer, after one download.',
      'Unser Wörterbuch in deiner Sprache enthält die häufigsten Wörter. Die übrigen kann Chrome auf diesem Computer übersetzen, nach einem einmaligen Download.',
      'Nuestro diccionario en tu idioma tiene las palabras más comunes. Chrome puede traducir las demás en este ordenador, tras una única descarga.'],
    'pop.lineLomb': ['Lomb translates whole sentences (on this computer)', 'Lomb übersetzt ganze Sätze (auf diesem Computer)', 'Lomb traduce frases enteras (en este ordenador)'],
    'pop.lineWhy': ['For this, Chrome needs its {from} → {to} translator (about 30 MB, once).', 'Dafür braucht Chrome seinen Übersetzer {from} → {to} (etwa 30 MB, einmalig).', 'Para esto, Chrome necesita su traductor {from} → {to} (unos 30 MB, una vez).'],
    'pop.lineGet': ['Download {from} → {to}', '{from} → {to} herunterladen', 'Descargar {from} → {to}'],
    'pop.lineNone': ['Chrome has no {from} → {to} translator on this computer: the line stays YouTube\'s.', 'Chrome hat hier keinen Übersetzer {from} → {to}: die Zeile bleibt die von YouTube.', 'Chrome no tiene aquí un traductor {from} → {to}: la línea sigue siendo la de YouTube.'],
    'pop.mtGet': ['Download translation for {lang}', 'Übersetzung für {lang} herunterladen', 'Descargar la traducción para {lang}'],
    'pop.mtBusy': ['Downloading… {n} %. Keep this window open.', 'Wird heruntergeladen … {n} %. Lass dieses Fenster offen.', 'Descargando… {n} %. No cierres esta ventana.'],
    'pop.mtReady': ['Translation for {lang} is ready on this computer.', 'Die Übersetzung für {lang} ist auf diesem Computer bereit.', 'La traducción para {lang} está lista en este ordenador.'],
    'pop.mtNone': ['This browser has no built-in translator. Meanings that are not in our dictionary stay in English.',
      'Dieser Browser hat keinen eingebauten Übersetzer. Bedeutungen, die nicht in unserem Wörterbuch stehen, bleiben auf Englisch.',
      'Este navegador no tiene traductor integrado. Los significados que no están en nuestro diccionario se quedan en inglés.'],
    'pop.mtSilent': ["Chrome's translator does not answer, so some meanings stay in English. Restart Chrome and open this window again.",
      'Der Übersetzer von Chrome antwortet nicht, deshalb bleiben manche Bedeutungen auf Englisch. Starte Chrome neu und öffne dieses Fenster noch einmal.',
      'El traductor de Chrome no responde, así que algunos significados se quedan en inglés. Reinicia Chrome y vuelve a abrir esta ventana.'],
    'pop.mtError': ["Chrome's translator reports a problem: {error}", 'Der Übersetzer von Chrome meldet ein Problem: {error}', 'El traductor de Chrome informa de un problema: {error}'],
    'pop.mtFail': ['The download did not work. Try again later.', 'Der Download hat nicht geklappt. Versuche es später noch einmal.', 'La descarga no ha funcionado. Inténtalo más tarde.'],
    'pop.logOnly': ['Logging only: Lomb shows nothing on YouTube and leaves its captions alone, but still records what you watch.',
      'Nur aufzeichnen: Lomb zeigt auf YouTube nichts an und lässt die Untertitel in Ruhe, zeichnet aber auf, was du ansiehst.',
      'Solo registro: Lomb no muestra nada en YouTube ni cambia sus subtítulos, pero registra lo que ves.'],
    'pop.paused': ['Paused: no subtitles overlay and nothing is logged until you switch it back on.',
      'Pausiert: keine Untertitel von Lomb und keine Aufzeichnung, bis du es wieder einschaltest.',
      'En pausa: no hay subtítulos de Lomb ni se registra nada hasta que lo vuelvas a activar.'],
    'pop.minToday': ['minutes today', 'Minuten heute', 'minutos hoy'],
    'pop.linesToday': ['lines heard today', 'Zeilen heute gehört', 'líneas oídas hoy'],
    'pop.videosToday': ['videos today', 'Videos heute', 'vídeos hoy'],
    'pop.byLang': ['Today by language', 'Heute nach Sprache', 'Hoy por idioma'],
    'pop.days': ['Last 7 days', 'Letzte 7 Tage', 'Últimos 7 días'],
    'pop.recent': ['Recent videos', 'Letzte Videos', 'Vídeos recientes'],
    'pop.myWords': ['My words', 'Meine Wörter', 'Mis palabras'],
    'pop.export': ['Export JSONL', 'JSONL exportieren', 'Exportar JSONL'],
    'pop.clear': ['Clear viewings', 'Verlauf löschen', 'Borrar historial'],
    'pop.clearAsk': ['Delete all logged viewings and word lookups? Subtitle tracks and saved words/phrases are kept.',
      'Alle aufgezeichneten Videos und nachgeschlagenen Wörter löschen? Untertitel und gespeicherte Wörter/Wendungen bleiben erhalten.',
      '¿Eliminar todos los vídeos registrados y las palabras consultadas? Se conservan los subtítulos y las palabras/frases guardadas.'],
    'pop.nothingToday': ['Nothing yet today.', 'Heute noch nichts.', 'Todavía nada hoy.'],
    'pop.min': ['{n} min', '{n} Min.', '{n} min'],
    'pop.lines.one': ['{n} line', '{n} Zeile', '{n} línea'],
    'pop.lines.other': ['{n} lines', '{n} Zeilen', '{n} líneas'],
    'pop.noSubs': ['no subtitles', 'keine Untertitel', 'sin subtítulos'],
    'pop.start': ['Watch a YouTube video to start.', 'Sieh dir ein YouTube-Video an, um loszulegen.', 'Mira un vídeo de YouTube para empezar.'],
    'pop.nothingExport': ['Nothing to export yet.', 'Noch nichts zu exportieren.', 'Todavía no hay nada que exportar.'],
    'pop.exported': ['Exported {views} viewings, {tracks} subtitle tracks, {lookups} lookups and {saved} saved words/phrases.',
      'Exportiert: {views} angesehene Videos, {tracks} Untertitel, {lookups} nachgeschlagene und {saved} gespeicherte Wörter/Wendungen.',
      'Exportado: {views} vídeos vistos, {tracks} pistas de subtítulos, {lookups} consultas y {saved} palabras/frases guardadas.'],

    // ---------- word box, hover bubble ----------
    'box.looking': ['Looking up…', 'Wird nachgeschlagen …', 'Buscando…'],
    'box.partOf': ['Part of: {title}', 'Teil von: {title}', 'Parte de: {title}'],
    'box.partOfMeans': ['Part of “{title}”: {meaning}', 'Teil von „{title}“: {meaning}', 'Parte de «{title}»: {meaning}'],
    'box.expression': ['Expression: “{text}”', 'Wendung: „{text}“', 'Expresión: «{text}»'],
    'box.expressionHere': ['Expression in this line: “{text}”', 'Wendung in dieser Zeile: „{text}“', 'Expresión en esta línea: «{text}»'],
    'box.saveWord': ['☆ Save', '☆ Speichern', '☆ Guardar'],
    'box.savePhrase': ['☆ Save phrase', '☆ Wendung speichern', '☆ Guardar frase'],
    'box.saved': ['★ Saved · {n}×', '★ Gespeichert · {n}×', '★ Guardada · {n}×'],
    'box.addLine': [' · + this line', ' · + diese Zeile', ' · + esta línea'],
    'box.saveTip': ['Save to your list', 'In deiner Liste speichern', 'Guardar en tu lista'],
    'box.savedHere': ['Saved from this line', 'Aus dieser Zeile gespeichert', 'Guardada desde esta línea'],
    'box.savedElsewhere': ['Already saved; click to add this line too', 'Schon gespeichert; klicken, um auch diese Zeile hinzuzufügen',
      'Ya está guardada; haz clic para añadir también esta línea'],
    'box.clear': ['Clear', 'Verwerfen', 'Descartar'],
    'box.close': ['Close', 'Schließen', 'Cerrar'],
    'box.more': ['More', 'Mehr', 'Más'],
    'box.less': ['Less', 'Weniger', 'Menos'],
    'box.pickHint': ['Shift-click more words · A / D: previous / next line', 'Weitere Wörter mit Umschalt+Klick · A / D: vorige / nächste Zeile',
      'Mayús+clic para añadir palabras · A / D: línea anterior / siguiente'],
    'box.stale': ['Lomb was updated. Refresh this page to use the dictionary again.', 'Lomb wurde aktualisiert. Lade diese Seite neu, um das Wörterbuch wieder zu nutzen.',
      'Lomb se ha actualizado. Recarga esta página para volver a usar el diccionario.'],
    'box.refresh': ['↻ Refresh page', '↻ Seite neu laden', '↻ Recargar la página'],
    'box.failed': ['The dictionary could not be reached. Try again in a moment.', 'Das Wörterbuch ist gerade nicht erreichbar. Versuch es gleich noch einmal.',
      'No se pudo acceder al diccionario. Inténtalo de nuevo en un momento.'],
    'box.missing': ['Not in the dictionary.', 'Nicht im Wörterbuch.', 'No está en el diccionario.'],
    'box.misheard': ['Possibly a caption error.', 'Vielleicht ein Fehler in den Untertiteln.', 'Puede ser un error de los subtítulos.'],
    'html.box.meant': ['Did you mean: {list}?', 'Meintest du: {list}?', '¿Quisiste decir: {list}?'],
    'box.or': ['or', 'oder', 'o'],
    'box.inEnglish': ['Meanings in English for now', 'Bedeutungen vorerst auf Englisch', 'Significados en inglés por ahora'],
    'box.onlyEnglish': ['Only explained in English', 'Nur auf Englisch erklärt', 'Solo explicado en inglés'],
    'box.getMt': ['To translate the rest, click the Lomb icon in Chrome and download the translation', 'Um auch die übrigen zu übersetzen, klicke in Chrome auf das Lomb-Symbol und lade die Übersetzung herunter', 'Para traducir el resto, haz clic en el icono de Lomb en Chrome y descarga la traducción'],
    'box.translating': ['Translating…', 'Wird übersetzt …', 'Traduciendo…'],
    'box.machine': ['machine-translated', 'maschinell übersetzt', 'traducción automática'],
    'box.english': ['English: {text}', 'Englisch: {text}', 'Inglés: {text}'],

    // ---------- sidebar ----------
    'side.loading': ['Loading…', 'Wird geladen …', 'Cargando…'],
    'side.auto': ['auto', 'automatisch', 'automáticos'],
    'side.sentences': ['sentences', 'Sätze', 'frases'],
    'side.drag': ['Drag to move', 'Zum Verschieben ziehen', 'Arrastra para mover'],
    'side.dock': ['Dock', 'Andocken', 'Acoplar'],
    'side.dockTip': ['Put back next to the video', 'Wieder neben das Video setzen', 'Volver a poner junto al vídeo'],
    'side.hideTip': ['Hide sidebar (turn back on in the popup)', 'Seitenleiste ausblenden (im Popup wieder einschalten)', 'Ocultar la barra lateral (se vuelve a activar en la ventana de Lomb)'],
    'side.expr': ['{n} expr.', '{n} Wend.', '{n} expr.'],
    'side.subs': ['Subs', 'UT', 'Subt.'],
    'side.subsTip': ['Lomb subtitles on the video (off: nothing on the video, or YouTube captions if chosen in the popup)',
      'Lombs Untertitel im Video (aus: nichts im Video, oder YouTube-Untertitel, wenn im Popup gewählt)',
      'Subtítulos de Lomb en el vídeo (desactivados: nada en el vídeo, o los de YouTube si los eliges en la ventana de Lomb)'],
    'side.secondTip': ['Subtitles in your language', 'Untertitel in deiner Sprache', 'Subtítulos en tu idioma'],
    'side.pauseTip': ['Auto-pause after each line (Q). Keys: A previous · S repeat · D next', 'Nach jeder Zeile automatisch anhalten (Q). Tasten: A zurück · S wiederholen · D weiter',
      'Pausa automática después de cada línea (Q). Teclas: A anterior · S repetir · D siguiente'],
    'side.exprFail': ['Expression list unavailable', 'Liste der Wendungen nicht verfügbar', 'Lista de expresiones no disponible'],
    'side.retry': ['Retry', 'Erneut versuchen', 'Reintentar'],
    'side.transcript': ['Transcript', 'Transkript', 'Transcripción'],
    'side.saved': ['Saved ({n})', 'Gespeichert ({n})', 'Guardadas ({n})'],
    'side.exprLoading': ['Expression list: loading…', 'Liste der Wendungen: wird geladen …', 'Lista de expresiones: cargando…'],
    'side.exprError': ['Expression list: {error}', 'Liste der Wendungen: {error}', 'Lista de expresiones: {error}'],
    'side.exprNone': ['no list', 'keine Liste', 'no hay lista'],
    'side.exprDownload': ['download failed: {list}', 'Download fehlgeschlagen: {list}', 'falló la descarga: {list}'],
    'side.exprStatus': ['Lines seen · time watched · expressions found\nExpression list: {total} entries ({usable} multi-word, {slang} slang/colloquial words)',
      'Gesehene Zeilen · angesehene Zeit · gefundene Wendungen\nListe der Wendungen: {total} Einträge ({usable} aus mehreren Wörtern, {slang} umgangssprachliche Wörter)',
      'Líneas vistas · tiempo visto · expresiones encontradas\nLista de expresiones: {total} entradas ({usable} de varias palabras, {slang} palabras coloquiales)'],
    'side.exprMissing': ['Not downloaded: {list}', 'Nicht heruntergeladen: {list}', 'Sin descargar: {list}'],
    'side.lineNoPack': ['Lomb\'s line needs Chrome\'s {from} → {to} translator: download it in the Lomb popup. Showing YouTube\'s line.', 'Lombs Zeile braucht Chromes Übersetzer {from} → {to}: lade ihn im Lomb-Fenster herunter. Bis dahin die Zeile von YouTube.', 'La línea de Lomb necesita el traductor {from} → {to} de Chrome: descárgalo en la ventana de Lomb. Mientras, la línea de YouTube.'],
    'side.secondFail': ['{lang} line unavailable: {why}', 'Zeile auf {lang} nicht verfügbar: {why}', 'Línea en {lang} no disponible: {why}'],
    'side.why429': ['YouTube is limiting requests', 'YouTube begrenzt gerade die Anfragen', 'YouTube está limitando las peticiones'],
    'side.whyEmpty': ['YouTube sent nothing', 'YouTube hat nichts geschickt', 'YouTube no envió nada'],
    'side.whyOffline': ['no connection', 'keine Verbindung', 'sin conexión'],
    'side.whyError': ['YouTube error {n}', 'YouTube-Fehler {n}', 'error {n} de YouTube'],
    'side.again': [', trying again…', ', neuer Versuch …', ', reintentando…'],
    'side.savedFrom': ['Saved from {n} lines', 'Aus {n} Zeilen gespeichert', 'Guardada desde {n} líneas'],
    'side.play': ['Play this moment', 'Diese Stelle abspielen', 'Reproducir este momento'],
    'side.latestOnly': ['Show latest only', 'Nur die letzte zeigen', 'Mostrar solo la última'],
    'side.allLines': ['All {n} lines ▾', 'Alle {n} Zeilen ▾', 'Las {n} líneas ▾'],
    'side.empty': ['Nothing saved yet. Click words in the transcript (shift-click several for a phrase), or hover a word in the subtitles, then press ☆ Save.',
      'Noch nichts gespeichert. Klicke auf Wörter im Transkript (für eine Wendung mehrere mit Umschalt+Klick) oder zeige in den Untertiteln auf ein Wort und drücke dann ☆ Speichern.',
      'Todavía no has guardado nada. Haz clic en palabras de la transcripción (Mayús+clic en varias para una frase) o pasa el ratón por una palabra de los subtítulos y pulsa ☆ Guardar.'],
    'slang.colloquial': ['colloquial', 'umgangssprachlich', 'coloquial'],
    'slang.slang': ['slang', 'Slang', 'jerga'],
    'slang.vulgar': ['vulgar', 'vulgär', 'vulgar'],

    // ---------- dashboard ----------
    'd.title': ['My Words', 'Meine Wörter', 'Mis palabras'],
    'd.sub': ["Every word you've heard in videos you watched with the extension.", 'Alle Wörter, die du in Videos mit der Erweiterung gehört hast.',
      'Todas las palabras que has oído en los vídeos que viste con la extensión.'],
    'd.live': ['live from the extension', 'direkt aus der Erweiterung', 'directamente desde la extensión'],
    'd.fromFile': ['loaded from {file}', 'geladen aus {file}', 'cargado desde {file}'],
    'd.howLevels': ['How levels work', 'So funktionieren die Niveaus', 'Cómo funcionan los niveles'],
    'd.waiting': ['Waiting for your data…', 'Warte auf deine Daten …', 'Esperando tus datos…'],
    'html.d.open': ['Open this page in Chrome with the <b>Learn with Subtitles</b> extension installed, and your words load automatically.<br>Your data stays in your browser: nothing is uploaded.',
      'Öffne diese Seite in Chrome mit der installierten Erweiterung <b>Learn with Subtitles</b>, dann werden deine Wörter automatisch geladen.<br>Deine Daten bleiben in deinem Browser: Es wird nichts hochgeladen.',
      'Abre esta página en Chrome con la extensión <b>Learn with Subtitles</b> instalada y tus palabras se cargarán automáticamente.<br>Tus datos se quedan en tu navegador: no se sube nada.'],
    'd.orFile': ['Or load an export file:', 'Oder lade eine Exportdatei:', 'O carga un archivo exportado:'],
    'd.tUnique': ['different words heard', 'verschiedene Wörter gehört', 'palabras distintas oídas'],
    'd.tTotal': ['words heard in total', 'Wörter insgesamt gehört', 'palabras oídas en total'],
    'd.tTotalNote': ['each line counted once a day, sound on', 'jede Zeile einmal am Tag, mit Ton', 'cada línea, una vez al día y con sonido'],
    'd.tMin': ['minutes watched', 'Minuten angesehen', 'minutos vistos'],
    'd.tVids': ['videos', 'Videos', 'vídeos'],
    'd.tSaved': ['saved words', 'gespeicherte Wörter', 'palabras guardadas'],
    'd.tPhrases': ['saved phrases', 'gespeicherte Wendungen', 'frases guardadas'],
    'd.tabWords': ['All words', 'Alle Wörter', 'Todas las palabras'],
    'd.tabSaved': ['Saved words', 'Gespeicherte Wörter', 'Palabras guardadas'],
    'd.tabPhrases': ['Saved phrases', 'Gespeicherte Wendungen', 'Frases guardadas'],
    'd.langTip': ['Language you are learning', 'Sprache, die du lernst', 'Idioma que estás aprendiendo'],
    'd.levelTip': ['Level', 'Niveau', 'Nivel'],
    'd.allLevels': ['All levels', 'Alle Niveaus', 'Todos los niveles'],
    'd.noLevel': ['No level', 'Kein Niveau', 'Sin nivel'],
    'd.search': ['Search words…', 'Wörter suchen …', 'Buscar palabras…'],
    'd.fLooked': ['Looked up', 'Nachgeschlagen', 'Consultadas'],
    'd.fSaved': ['Saved', 'Gespeichert', 'Guardadas'],
    'd.newest': ['↺ Newest first', '↺ Neueste zuerst', '↺ Más recientes primero'],
    'd.newestTip': ['Back to the normal order', 'Zurück zur normalen Reihenfolge', 'Volver al orden normal'],
    'd.csv': ['Download CSV', 'CSV herunterladen', 'Descargar CSV'],
    'd.more': ['Show more', 'Mehr anzeigen', 'Mostrar más'],
    'd.gone': ['“{text}” was already gone', '„{text}“ war schon gelöscht', '«{text}» ya no estaba'],
    'd.cWord': ['Word', 'Wort', 'Palabra'],
    'd.cPhrase': ['Phrase', 'Wendung', 'Frase'],
    'd.cLevel': ['Level', 'Niveau', 'Nivel'],
    'd.cHeard': ['Times heard', 'Wie oft gehört', 'Veces oída'],
    'd.cVideos': ['Videos', 'Videos', 'Vídeos'],
    'd.cFirst': ['First heard', 'Zuerst gehört', 'Oída por primera vez'],
    'd.cLast': ['Last heard', 'Zuletzt gehört', 'Oída por última vez'],
    'd.cLooked': ['Looked up', 'Nachgeschlagen', 'Consultada'],
    'd.cSaved': ['Saved', 'Gespeichert', 'Guardada'],
    'd.cExample': ['Last heard in', 'Zuletzt gehört in', 'Oída por última vez en'],
    'd.cMeaning': ['Meaning', 'Bedeutung', 'Significado'],
    'd.cLastSaved': ['Last saved', 'Zuletzt gespeichert', 'Guardada por última vez'],
    'd.cLine': ['From the line (latest)', 'Aus der Zeile (neueste)', 'De la línea (más reciente)'],
    'd.sortUp': ['Click: sort up', 'Klicken: aufsteigend sortieren', 'Clic: orden ascendente'],
    'd.sortDown': ['Click: sort down', 'Klicken: absteigend sortieren', 'Clic: orden descendente'],
    'd.sortBack': ['Click: back to newest first', 'Klicken: wieder neueste zuerst', 'Clic: volver a las más recientes primero'],
    'd.noWords': ['No words match.', 'Keine passenden Wörter.', 'Ninguna palabra coincide.'],
    'd.noSaved': ['No saved words match.', 'Keine passenden gespeicherten Wörter.', 'Ninguna palabra guardada coincide.'],
    'd.noPhrases': ['No saved phrases match.', 'Keine passenden gespeicherten Wendungen.', 'Ninguna frase guardada coincide.'],
    'd.emptySaved': ['Nothing saved yet. Use ☆ Save in the video sidebar.', 'Noch nichts gespeichert. Nutze ☆ Speichern in der Seitenleiste am Video.',
      'Todavía no has guardado nada. Usa ☆ Guardar en la barra lateral del vídeo.'],
    'd.emptyPhrases': ['No phrases saved yet. Shift-click several words in the transcript, then press ☆ Save phrase.',
      'Noch keine Wendungen gespeichert. Klicke im Transkript mit Umschalt+Klick auf mehrere Wörter und dann auf ☆ Wendung speichern.',
      'Todavía no has guardado frases. Haz Mayús+clic en varias palabras de la transcripción y pulsa ☆ Guardar frase.'],
    'd.broken': ['This list could not be shown. Please reload the page (Ctrl+Shift+R).', 'Diese Liste konnte nicht angezeigt werden. Bitte lade die Seite neu (Strg+Umschalt+R).',
      'No se pudo mostrar esta lista. Vuelve a cargar la página (Ctrl+Mayús+R).'],
    'd.missing': ['not in dictionary', 'nicht im Wörterbuch', 'no está en el diccionario'],
    'd.times.one': ['{n} time', '{n}-mal', '{n} vez'],
    'd.times.other': ['{n} times', '{n}-mal', '{n} veces'],
    'd.videos.one': ['{n} video', '{n} Video', '{n} vídeo'],
    'd.videos.other': ['{n} videos', '{n} Videos', '{n} vídeos'],
    'd.heardIn': ['{times} in {videos}', '{times} in {videos}', '{times} en {videos}'],
    'html.d.note': [
      'Words are counted as written in the subtitles, so different forms (<i>geht</i>, <i>ging</i>) are counted separately for now. A word counts as heard when at least half of its subtitle line played with the sound on. Each line counts once a day: replaying it adds nothing, watching it on another day does.',
      'Wörter werden so gezählt, wie sie in den Untertiteln stehen. Verschiedene Formen (<i>geht</i>, <i>ging</i>) zählen also vorerst getrennt. Ein Wort gilt als gehört, wenn mindestens die Hälfte seiner Untertitelzeile mit Ton gelaufen ist. Jede Zeile zählt einmal am Tag: Wiederholen ändert nichts, an einem anderen Tag zählt sie wieder.',
      'Las palabras se cuentan tal como aparecen en los subtítulos, así que por ahora las distintas formas (<i>geht</i>, <i>ging</i>) se cuentan por separado. Una palabra cuenta como oída si al menos la mitad de su línea de subtítulos se ha reproducido con sonido. Cada línea cuenta una vez al día: repetirla no suma, verla otro día sí.'],
    'html.d.nouns': [
      'German nouns: {der}, {die}, {das}. Genders from {wiktionary} ({license}).',
      'Deutsche Substantive: {der}, {die}, {das}. Genusangaben aus {wiktionary} ({license}).',
      'Sustantivos alemanes: {der}, {die}, {das}. Géneros de {wiktionary} ({license}).'],
    'html.d.nounsEs': [
      'Spanish nouns: {el}, {la}. {agua} is feminine: the color shows the gender. Genders from {wiktionary} ({license}).',
      'Spanische Substantive: {el}, {la}. {agua} ist feminin: Die Farbe zeigt das Genus. Genusangaben aus {wiktionary} ({license}).',
      'Sustantivos españoles: {el}, {la}. {agua} es femenino: el color muestra el género. Géneros de {wiktionary} ({license}).'],
    'html.d.nounsPlain': [
      'Genders of nouns from {wiktionary} ({license}).',
      'Genusangaben der Substantive aus {wiktionary} ({license}).',
      'Géneros de los sustantivos de {wiktionary} ({license}).'],
    'html.d.levels': [
      'Levels are estimates from word frequency (wordfreq, CC BY-SA 4.0): {link}.',
      'Die Niveaus sind Schätzungen nach der Worthäufigkeit (wordfreq, CC BY-SA 4.0): {link}.',
      'Los niveles son estimaciones según la frecuencia de las palabras (wordfreq, CC BY-SA 4.0): {link}.'],

    // ---------- CSV column headers (the values stay as stored) ----------
    'csv.word': ['word', 'Wort', 'palabra'],
    'csv.text': ['text', 'Text', 'texto'],
    'csv.article': ['article', 'Artikel', 'artículo'],
    'csv.gender': ['gender', 'Genus', 'género'],
    'csv.el_with_f': ['el_with_f', 'el_bei_Femininum', 'el_con_femenino'],
    'csv.form': ['form', 'Form', 'forma'],
    'csv.parts': ['parts', 'Bestandteile', 'partes'],
    'csv.level_group': ['level_group', 'Niveaugruppe', 'grupo_de_nivel'],
    'csv.level_band': ['level_band', 'Niveau', 'nivel'],
    'csv.level_source': ['level_source', 'Niveauquelle', 'fuente_del_nivel'],
    'csv.base': ['base', 'Grundform', 'forma_básica'],
    'csv.base_rank': ['base_rank', 'Rang_der_Grundform', 'puesto_de_la_forma_básica'],
    'csv.language': ['language', 'Sprache', 'idioma'],
    'csv.times_heard': ['times_heard', 'wie_oft_gehört', 'veces_oída'],
    'csv.shown': ['shown', 'angezeigt', 'mostrada'],
    'csv.heard_rule': ['heard_rule', 'Zählregel', 'regla_de_conteo'],
    'csv.videos': ['videos', 'Videos', 'vídeos'],
    'csv.first_heard': ['first_heard', 'zuerst_gehört', 'oída_por_primera_vez'],
    'csv.last_heard': ['last_heard', 'zuletzt_gehört', 'oída_por_última_vez'],
    'csv.looked_up': ['looked_up', 'nachgeschlagen', 'consultada'],
    'csv.saved': ['saved', 'gespeichert', 'guardada'],
    'csv.last_line': ['last_line', 'letzte_Zeile', 'última_línea'],
    'csv.meaning': ['meaning', 'Bedeutung', 'significado'],
    'csv.meaning_language': ['meaning_language', 'Sprache_der_Bedeutung', 'idioma_del_significado'],
    'csv.meaning_source': ['meaning_source', 'Quelle_der_Bedeutung', 'fuente_del_significado'],
    'csv.full_definition': ['full_definition', 'volle_Definition', 'definición_completa'],
    'csv.times_saved': ['times_saved', 'wie_oft_gespeichert', 'veces_guardada'],
    'csv.first_saved': ['first_saved', 'zuerst_gespeichert', 'guardada_por_primera_vez'],
    'csv.last_saved': ['last_saved', 'zuletzt_gespeichert', 'guardada_por_última_vez'],
    'csv.latest_line': ['latest_line', 'neueste_Zeile', 'línea_más_reciente'],
    'csv.latest_video': ['latest_video', 'neuestes_Video', 'vídeo_más_reciente'],
  };

  let lang = 'en', at = 0;
  const isLang = c => Object.hasOwn(LANGS, c);
  const setLang = c => { lang = isLang(c) ? c : 'en'; at = CODES.indexOf(lang); return lang; };
  const has = key => Object.hasOwn(STRINGS, key);
  function t(key, vars) {
    const all = has(key) ? STRINGS[key] : null;
    const text = all ? all[at] || all[0] : key;
    return vars ? text.replace(/\{(\w+)\}/g, (m, k) => vars[k] == null ? m : vars[k]) : text;
  }

  // Numbers as the language writes them: 1,234 in English, 1.234 in German, 1234 and 12.345 in Spanish.
  const LOCALE = { en: 'en-US', de: 'de-DE', es: 'es-ES' };
  const num = (n, digits = 0) => new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: digits }).format(Number(n));
  const tn = (key, n, vars) => t(`${key}.${n === 1 ? 'one' : 'other'}`, Object.assign({ n: num(n) }, vars));
  // A stored day "2026-12-19" -> "19.12.2026" in German, "19/12/2026" in Spanish; English keeps it as it is.
  const date = day => {
    const m = String(day || '').match(/^(\d{4})-(\d\d)-(\d\d)/);
    return !m ? String(day || '') : lang === 'en' ? m[0] : [m[3], m[2], m[1]].join(lang === 'es' ? '/' : '.');
  };
  // The name of any language in the user's language, capitalized ("Alemán"), for labels.
  function langName(code) {
    const c = String(code || '').split('-')[0].toLowerCase();
    if (!c) return t('unknownLang');
    try { const n = new Intl.DisplayNames([lang], { type: 'language' }).of(c) || c; return n[0].toUpperCase() + n.slice(1); } catch (e) { return c; }
  }
  // "verb" -> "Verb"; a kind of word we have no name for stays as it is.
  const pos = p => has('pos.' + String(p || '').toLowerCase()) ? t('pos.' + String(p).toLowerCase()) : String(p || '');
  // A stored form tag ("past", 'with “an”') in the user's language.
  function tag(x) {
    const w = String(x || '').match(/^with “(.+)”$/), from = String(x || '').match(/^from (.+)$/);      // dámelo: "from da + me + lo"
    if (from) return t('tag.from', { parts: from[1] });
    return w ? t('tag.with', { word: w[1] }) : !x ? t('tag.form') : has('tag.' + x) ? t('tag.' + x) : x;
  }

  // The user's language. Before v0.17 only the language of the second line was stored (secondLang).
  const fromBrowser = b => { const c = String(b || '').split('-')[0].toLowerCase(); return isLang(c) ? c : 'en'; };
  const nativeOf = (settings, browser) => {
    const s = settings || {};
    return isLang(s.nativeLang) ? s.nativeLang : isLang(s.secondLang) ? s.secondLang : fromBrowser(browser);
  };

  // Fill in a page's texts: data-i18n = the text, data-i18n-html = an "html." key, data-i18n-title / -placeholder = attributes.
  function apply(root) {
    for (const e of root.querySelectorAll('[data-i18n]')) e.textContent = t(e.dataset.i18n);
    for (const e of root.querySelectorAll('[data-i18n-html]')) e.innerHTML = t(e.dataset.i18nHtml);
    for (const e of root.querySelectorAll('[data-i18n-title]')) e.title = t(e.dataset.i18nTitle);
    for (const e of root.querySelectorAll('[data-i18n-placeholder]')) e.placeholder = t(e.dataset.i18nPlaceholder);
  }

  g.LombI18n = { LANGS, STRINGS, t, tn, num, date, langName, pos, tag, setLang, isLang, fromBrowser, nativeOf, apply, get lang() { return lang; } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
