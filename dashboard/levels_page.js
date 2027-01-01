// The page "How word levels work" of the dashboard (index.html#levels), in the user's language.
// The names of the levels come from core/i18n.js (freq.*, tier.*), so they are the same here as on the words. The long texts are only here:
// the extension does not need them. tools/test_levels_page.js checks the numbers against tools/level_bands.js.
//   LombLevelsPage.html({ learning, mine, yours })   learning: "de" | "es", whose coverage is shown; mine: the user's level "1", "2.1" … "5.3" or null;
//                                                   yours: HTML of "Your level … Change", at the top right;
//   LombLevelsPage.examHtml()                        the page "Exam words" (index.html#exams), only for a user who has the exam labels
(function (g) {
  'use strict';
  const { t, num, langName } = g.LombI18n;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The last rank of each sub-level (Level 1 has none), and the share of all words heard that the words up to the end of a level cover, in percent.
  const TOP = { 1: 1000, 2.1: 1500, 2.2: 2000, 3.1: 2800, 3.2: 4000, 4.1: 5700, 4.2: 8000, 5.1: 10200, 5.2: 13200, 5.3: 18500 };
  const COVERAGE = { de: [81, 87, 92, 96, 99], es: [83, 89, 94, 98, 99.7] };

  const m = w => `<b class="lomb-c-m">${w}</b>`, f = w => `<b class="lomb-c-f">${w}</b>`, n = w => `<b class="lomb-c-n">${w}</b>`;
  const out = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  const FREQ = out('https://github.com/rspeer/wordfreq', 'wordfreq'), WIKT = out('https://en.wiktionary.org', 'Wiktionary');
  const CC = out('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0');

  // key -> [English, Deutsch, Español]; HTML
  const TEXTS = {
    lead: ['Lomb sorts words by how often people use them. The more common a word is, the lower its level, and the sooner it pays off to learn it.',
      'Lomb ordnet Wörter danach, wie oft sie benutzt werden. Je häufiger ein Wort ist, desto niedriger ist seine Stufe und desto eher lohnt es sich, es zu lernen.',
      'Lomb ordena las palabras según la frecuencia con que se usan. Cuanto más común es una palabra, más bajo es su nivel y antes vale la pena aprenderla.'],
    five: ['The five levels', 'Die fünf Stufen', 'Los cinco niveles'],
    fiveSub: ['Five levels by how common a word is. Levels 2 to 5 have sub-levels.', 'Fünf Stufen danach, wie häufig ein Wort ist. Die Stufen 2 bis 5 haben Teilstufen.', 'Cinco niveles según lo común que es una palabra. Los niveles 2 a 5 tienen subniveles.'],
    range: ['{from} to {to}', '{from} bis {to}', '{from} a {to}'],
    yours: ['Your level', 'Deine Stufe', 'Tu nivel'],
    coverage: ['Coverage', 'Abdeckung', 'Cobertura'],
    sub: ['Sub-level', 'Teilstufe', 'Subnivel'],
    byHow: ['Words by how common they are', 'Wörter nach Häufigkeit', 'Palabras por frecuencia'],
    rare: ['Less common words are “{name}”. Lomb never suggests them: even native speakers may not know them.', 'Seltenere Wörter heißen „{name}“. Lomb schlägt sie nie vor: Auch Muttersprachler kennen sie vielleicht nicht.', 'Las palabras menos comunes son «{name}». Lomb nunca las sugiere: puede que ni los hablantes nativos las conozcan.'],
    covNote: ['<b>What is coverage?</b> If you know every word up to that level, you know about this share of the words you hear. It can be a little different from video to video.',
      '<b>Was heißt Abdeckung?</b> Wenn du alle Wörter bis zu dieser Stufe kennst, kennst du etwa diesen Anteil der Wörter, die du hörst. Von Video zu Video kann er etwas anders sein.',
      '<b>¿Qué es la cobertura?</b> Si conoces todas las palabras hasta ese nivel, conoces más o menos esta parte de las palabras que oyes. Puede variar un poco de un vídeo a otro.'],
    good: ['Good to know', 'Gut zu wissen', 'Conviene saber'],
    c1: ['Common, not easy', 'Häufig heißt nicht leicht', 'Común no significa fácil'],
    c1t: ['A level says how common a word is, not how hard it is for you.', 'Eine Stufe sagt, wie häufig ein Wort ist, nicht, wie schwer es für dich ist.', 'Un nivel dice lo común que es una palabra, no lo difícil que es para ti.'],
    c2: ['Forms count together', 'Formen zählen zusammen', 'Las formas cuentan juntas'],
    c2t: ['<i>gehe</i>, <i>ging</i> and <i>gegangen</i> all have the level of <i>gehen</i>.', '<i>gehe</i>, <i>ging</i> und <i>gegangen</i> haben alle die Stufe von <i>gehen</i>.', '<i>gehe</i>, <i>ging</i> y <i>gegangen</i> tienen todas el nivel de <i>gehen</i>.'],
    c3: ['Beginner words stay low', 'Anfängerwörter bleiben unten', 'Las palabras básicas van abajo'],
    c3t: ['Words every beginner learns, like <i>Suppe</i> and <i>Strand</i>, are {1} or {2}, even if they are rare in writing.', 'Wörter, die alle am Anfang lernen, wie <i>Suppe</i> und <i>Strand</i>, sind „{1}“ oder „{2}“, auch wenn sie in Texten selten sind.', 'Las palabras que se aprenden al principio, como <i>Suppe</i> y <i>Strand</i>, son «{1}» o «{2}», aunque sean poco comunes en los textos.'],
    c4: ['A dashed label is an estimate', 'Gestrichelt heißt geschätzt', 'Borde discontinuo: estimación'],
    c4t: ['We estimate the level of a long German word from its parts when it is not in our list.', 'Steht ein langes deutsches Wort nicht in unserer Liste, schätzen wir seine Stufe nach seinen Teilen.', 'Si una palabra alemana larga no está en nuestra lista, estimamos su nivel a partir de sus partes.'],
    c5: ['Some words have no level', 'Manche Wörter haben keine Stufe', 'Algunas palabras no tienen nivel'],
    c5t: ['Names, numbers and foreign words show a dash (–).', 'Namen, Zahlen und fremdsprachige Wörter zeigen einen Strich (–).', 'Los nombres propios, los números y las palabras extranjeras muestran una raya (–).'],
    c6: ['Colors show the gender', 'Farben zeigen das Genus', 'Los colores muestran el género'],
    c6t: [`${m('der')}, ${f('die')}, ${n('das')} in German; ${m('el')}, ${f('la')} in Spanish. Hard to tell apart? On My Words the button with the articles switches the colors off, on the video Article Hunter does.`,
      `${m('der')}, ${f('die')}, ${n('das')} im Deutschen; ${m('el')}, ${f('la')} im Spanischen. Schwer zu unterscheiden? Auf „Meine Wörter“ schaltet der Knopf mit den Artikeln die Farben aus, im Video die Artikeljagd.`,
      `${m('der')}, ${f('die')}, ${n('das')} en alemán; ${m('el')}, ${f('la')} en español. ¿Te cuesta distinguirlos? En «Mis palabras» los apagas con el botón de los artículos; en el vídeo, con la caza de artículos.`],
    // The page "Exam words": where A1, A2 and B1 come from (checked against the private list, see ops/eng/dev_log.md, 0.78.0).
    examLead: ['A1, A2 and B1 show for which German exam it helps to know a word. This is how each word got its label.', 'A1, A2 und B1 zeigen, für welche Deutschprüfung ein Wort wichtig ist. So hat jedes Wort seine Angabe bekommen.', 'A1, A2 y B1 indican para qué examen de alemán conviene saber una palabra. Así recibió cada palabra su etiqueta.'],
    examOnH: ['On the list', 'Auf der Liste', 'En la lista'],
    examOn: ['The Goethe-Institut publishes a word list for each exam: A1, A2 and B1. A word gets the level of the list it is on.', 'Das Goethe-Institut veröffentlicht für jede Prüfung eine Wortliste: A1, A2 und B1. Ein Wort bekommt das Niveau der Liste, auf der es steht.', 'El Goethe-Institut publica una lista de palabras para cada examen: A1, A2 y B1. Una palabra recibe el nivel de la lista en la que está.'],
    examOn1: ['On more than one list? The lowest level counts.', 'Steht es auf mehreren Listen, zählt das niedrigste Niveau.', '¿Está en varias listas? Cuenta el nivel más bajo.'],
    examOn2: ['The related words under an entry count too, and so do the word groups, such as days, family and jobs.', 'Verwandte Wörter unter einem Eintrag zählen mit, ebenso die Wortgruppen, zum Beispiel Tage, Familie und Berufe.', 'También cuentan las palabras relacionadas de cada entrada y los grupos de palabras, como los días, la familia y las profesiones.'],
    examOn3: ['A word that only appears in an example sentence doesn’t count.', 'Ein Wort, das nur in einem Beispielsatz vorkommt, zählt nicht.', 'Una palabra que solo aparece en una frase de ejemplo no cuenta.'],
    examEstH: ['Estimated', 'Geschätzt', 'Estimada'],
    examEst: ['The word is not on a list, but you can work it out from words that are. Lomb does this for three kinds of words:', 'Das Wort steht auf keiner Liste, lässt sich aber aus Wörtern von den Listen erschließen. Das macht Lomb bei drei Arten von Wörtern:', 'La palabra no está en ninguna lista, pero se deduce de otras que sí están. Lomb lo hace con tres tipos de palabras:'],
    examEst1: ['<b>Compounds</b>, like <i>Haustür</i> from <i>Haus</i> and <i>Tür</i>. The harder part counts: an A1 word and a B1 word together make B1.', '<b>Zusammengesetzte Wörter</b> wie <i>Haustür</i> aus <i>Haus</i> und <i>Tür</i>. Der schwerere Teil zählt: Ein A1-Wort und ein B1-Wort ergeben zusammen B1.', '<b>Palabras compuestas</b>, como <i>Haustür</i>, de <i>Haus</i> y <i>Tür</i>. Cuenta la parte más difícil: una palabra de A1 y otra de B1 dan B1.'],
    examEst2: ['<b>Nouns made from a verb</b> get the level of the verb.', '<b>Nomen, die aus einem Verb gebildet sind,</b> bekommen das Niveau des Verbs.', '<b>Sustantivos formados a partir de un verbo</b>: reciben el nivel del verbo.'],
    examEst3: ['<b>Words for women with <i>-in</i></b> get the level of the word without <i>-in</i>.', '<b>Weibliche Formen auf <i>-in</i></b> bekommen das Niveau des Wortes ohne <i>-in</i>.', '<b>Formas femeninas en <i>-in</i></b>: reciben el nivel de la palabra sin <i>-in</i>.'],
    examNoH: ['No label', 'Ohne Angabe', 'Sin etiqueta'],
    examNo: ['All other words have no exam label. That includes compounds you can’t work out from their parts: <i>Schlüsselbein</i> looks like “key” and “leg”, but it means collarbone.', 'Alle anderen Wörter haben keine Prüfungsangabe. Das gilt auch für zusammengesetzte Wörter, die sich nicht aus ihren Teilen erschließen lassen: Ein <i>Schlüsselbein</i> ist weder ein Schlüssel noch ein Bein.', 'Las demás palabras no tienen etiqueta de examen. Tampoco las compuestas que no se deducen de sus partes: <i>Schlüsselbein</i> parece «llave» y «pierna», pero significa clavícula.'],
    examMoreH: ['Not the same as word levels', 'Etwas anderes als die Stufen', 'No es lo mismo que los niveles'],
    examMore: ['Lomb’s levels 1 to 5 go by how often a word is used. Exam labels go by the lists. So a common word can have no exam label, and a B1 word can be rare.', 'Lombs Stufen 1 bis 5 richten sich danach, wie oft ein Wort vorkommt. Die Prüfungsangaben richten sich nach den Listen. Ein häufiges Wort kann also ohne Angabe sein und ein B1-Wort selten.', 'Los niveles 1 a 5 de Lomb dependen de lo frecuente que es una palabra. Las etiquetas de examen dependen de las listas. Por eso, una palabra común puede no tener etiqueta, y una de B1 puede ser poco común.'],
    examFilter: ['To see only words on the lists, open Filter on All words or Saved words, choose “{name}” and switch on “{only}”.', 'Nur Wörter von den Listen sehen: Öffne „Filter“ bei „Alle Wörter“ oder „Gespeicherte Wörter“, wähle „{name}“ und schalte „{only}“ ein.', 'Para ver solo palabras de las listas, abre «Filtro» en todas las palabras o en las guardadas, elige «{name}» y activa «{only}».'],
    examNot: ['Lomb is not connected to the Goethe-Institut, and the exam can use other words too.', 'Lomb steht in keiner Verbindung zum Goethe-Institut, und in der Prüfung können auch andere Wörter vorkommen.', 'Lomb no tiene relación con el Goethe-Institut, y en el examen pueden aparecer otras palabras.'],
    sources: [`Word frequencies: ${FREQ} (Robyn Speer, CC BY-SA 4.0), built from subtitles, Wikipedia, news and the web up to 2021. Dictionary: ${WIKT} (CC BY-SA 4.0). Our level file is shared under ${CC}.`,
      `Worthäufigkeiten: ${FREQ} (Robyn Speer, CC BY-SA 4.0), aus Untertiteln, Wikipedia, Nachrichten und dem Web bis 2021. Wörterbuch: ${WIKT} (CC BY-SA 4.0). Unsere Stufendatei steht unter ${CC}.`,
      `Frecuencias de palabras: ${FREQ} (Robyn Speer, CC BY-SA 4.0), a partir de subtítulos, Wikipedia, noticias y la web hasta 2021. Diccionario: ${WIKT} (CC BY-SA 4.0). Nuestro archivo de niveles se comparte bajo ${CC}.`]
  };
  const CODES = ['en', 'de', 'es'], LOCALE = { en: 'en-US', de: 'de-DE', es: 'es-ES' };
  const x = (key, vars = {}) => TEXTS[key][Math.max(0, CODES.indexOf(g.LombI18n.lang))].replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  const percent = p => new Intl.NumberFormat(LOCALE[g.LombI18n.lang] || 'en-US', { style: 'percent', maximumFractionDigits: 1 }).format(p / 100);

  function html({ learning, mine, yours } = {}) {
    const lang = Object.hasOwn(COVERAGE, learning) ? learning : 'de', steps = Object.keys(TOP).sort();
    const row = (step, i) => {
      const level = step[0], first = !i || steps[i - 1][0] !== level, share = COVERAGE[lang][level - 1], you = mine === step;
      return `<tr class="${first ? 'first' : ''}${you ? ' mine' : ''}"><th scope="row">${first ? `<b>${level} ${esc(t('freq.' + level))}</b><small>${esc(t('tier.' + level))}</small>` : ''}</th>
        <td class="lad-sub"><b>${step}</b></td><td>${x('range', { from: num(i ? TOP[steps[i - 1]] + 1 : 1), to: num(TOP[step]) })}${you ? ` <span class="lad-you">${x('yours')}</span>` : ''}</td>${first ? `
        <td class="lad-cov" rowspan="${steps.filter(s => s[0] === level).length}"><span class="meter" aria-hidden="true"><i style="width:${share}%"></i></span><b>${percent(share)}</b></td>` : ''}</tr>`;
    };
    const card = i => `<div class="panel"><h3>${x('c' + i)}</h3><p>${x('c' + i + 't', { 1: esc(t('freq.1')), 2: esc(t('freq.2')) })}</p></div>`;
    return `<div class="lead">${yours ? `<p class="your-level">${yours}</p>` : ''}<h1>${esc(t('d.howLevels'))}</h1><p>${x('lead')}</p></div>
      <section class="panel"><div class="panel-top"><div><h2>${x('five')}</h2><p>${x('fiveSub')}</p></div>
        <div class="seg" role="group" aria-label="${x('coverage')}">${Object.keys(COVERAGE).map(l => `<button type="button" data-cov="${l}" aria-pressed="${l === lang}">${esc(langName(l))}</button>`).join('')}</div></div>
        <table class="ladder"><thead><tr><th>${esc(t('d.cLevel'))}</th><th>${x('sub')}</th><th>${x('byHow')}</th><th>${x('coverage')}</th></tr></thead><tbody>${steps.map(row).join('')}</tbody></table>
        <p class="lad-rare">${x('rare', { name: esc(t('lv.rare')) })}</p>
        <p class="lad-note">${x('covNote')}</p></section>
      <h2 class="sect">${x('good')}</h2><div class="good">${[1, 2, 3, 4, 5, 6].map(card).join('')}</div>
      <p class="note">${x('sources')}</p>`;
  }
  // "Exam words", a page of its own since v0.78.0. Shown only to a user who has the exam labels (a private file, see core/exam.js).
  function examHtml() {
    const list = keys => `<ul>${keys.map(k => `<li>${x(k)}</li>`).join('')}</ul>`, part = (head, tag, body) => `<section class="panel"><h2>${x(head)}${tag}</h2>${body}</section>`;
    return `<div class="exam-info"><div class="lead"><h1 tabindex="-1">${esc(t('d.examWords'))}</h1><p>${x('examLead')}</p></div>
      ${part('examOnH', ' <span class="tag exam">B1</span>', `<p>${x('examOn')}</p>${list(['examOn1', 'examOn2', 'examOn3'])}`)}
      ${part('examEstH', ` <span class="tag exam est">${esc(t('d.examEst', { level: 'B1' }))}</span>`, `<p>${x('examEst')}</p>${list(['examEst1', 'examEst2', 'examEst3'])}`)}
      ${part('examNoH', '', `<p>${x('examNo')}</p>`)}
      ${part('examMoreH', '', `<p>${x('examMore')}</p><p>${x('examFilter', { name: esc(t('d.cExam')), only: esc(t('d.fOnList')) })}</p>`)}
      <p class="note">${x('examNot')}</p></div>`;
  }
  g.LombLevelsPage = { html, examHtml, TOP, COVERAGE, TEXTS };
})(typeof globalThis !== 'undefined' ? globalThis : self);
