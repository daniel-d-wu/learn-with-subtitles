// The page "How word levels work" of the dashboard (index.html#levels), in the user's language.
// The names of the levels come from core/i18n.js (freq.*, tier.*), so they are the same here as on the words. The long texts are only here:
// the extension does not need them. tools/test_levels_page.js checks the numbers against tools/level_bands.js.
//   LombLevelsPage.html({ learning, mine, exam })   learning: "de" | "es", whose coverage is shown; mine: the user's level "1" … "5" or null;
//                                                   exam: true = this user has the exam labels (a private file, see core/exam.js), else they are not mentioned
(function (g) {
  'use strict';
  const { t, num, langName } = g.LombI18n;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The last rank of each level, and the share of all words heard that the levels up to it cover, in percent.
  const TOP = [1000, 2000, 4000, 8000, 18500];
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
    fiveSub: ['Pick the one that sounds most like you.', 'Wähle die Stufe, die am besten zu dir passt.', 'Elige el que mejor te describa.'],
    top: ['Top {n} words', 'Die {n} häufigsten Wörter', 'Las {n} palabras más comunes'],
    yours: ['Your level', 'Deine Stufe', 'Tu nivel'],
    coverage: ['Coverage', 'Abdeckung', 'Cobertura'],
    upTo: ['Words up to here', 'Wörter bis hier', 'Palabras hasta aquí'],
    rareTop: ['Everything else', 'Alles andere', 'Todo lo demás'],
    rareSub: ['Even native speakers may not know these', 'Auch Muttersprachler kennen sie vielleicht nicht', 'Puede que ni los hablantes nativos las conozcan'],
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
    c6t: [`${m('der')}, ${f('die')}, ${n('das')} in German; ${m('el')}, ${f('la')} in Spanish. Hard to tell apart? Choose “No colors” on My Words or in the Lomb popup.`,
      `${m('der')}, ${f('die')}, ${n('das')} im Deutschen; ${m('el')}, ${f('la')} im Spanischen. Schwer zu unterscheiden? Wähle „Keine Farben“ unter „Meine Wörter“ oder im Lomb-Popup.`,
      `${m('der')}, ${f('die')}, ${n('das')} en alemán; ${m('el')}, ${f('la')} en español. ¿Te cuesta distinguirlos? Elige «Sin colores» en «Mis palabras» o en la ventana de Lomb.`],
    exam: ['Preparing for a German exam?', 'Bereitest du dich auf eine Deutschprüfung vor?', '¿Preparas un examen de alemán?'],
    examT: ['Some German words also have an exam label. It shows that the word is on the word list for that exam, so you know what to focus on.',
      'Manche deutschen Wörter haben zusätzlich ein Prüfungsetikett. Es zeigt, dass das Wort auf der Wortliste für diese Prüfung steht. So weißt du, worauf du dich konzentrieren kannst.',
      'Algunas palabras alemanas llevan además una etiqueta de examen. Indica que la palabra está en la lista de ese examen, para que sepas en qué centrarte.'],
    examNot: ['<b>These labels are not ours.</b> They come from the Goethe-Institut’s word lists for A1, A2 and B1. If a label says “estimated”, we worked it out from related words on a list. Lomb is not connected to the Goethe-Institut, and the exam can use other words too.',
      '<b>Diese Etiketten sind nicht von uns.</b> Sie stammen aus den Wortlisten des Goethe-Instituts für A1, A2 und B1. Steht „geschätzt“ dabei, haben wir sie aus verwandten Wörtern auf einer Liste abgeleitet. Lomb steht in keiner Verbindung zum Goethe-Institut, und in der Prüfung können auch andere Wörter vorkommen.',
      '<b>Estas etiquetas no son nuestras.</b> Proceden de las listas de palabras del Goethe-Institut para A1, A2 y B1. Si una etiqueta dice «estimado», la dedujimos de palabras relacionadas de una lista. Lomb no tiene relación con el Goethe-Institut, y en el examen pueden aparecer otras palabras.'],
    sources: [`Word frequencies: ${FREQ} (Robyn Speer, CC BY-SA 4.0), built from subtitles, Wikipedia, news and the web up to 2021. Dictionary: ${WIKT} (CC BY-SA 4.0). Our level file is shared under ${CC}.`,
      `Worthäufigkeiten: ${FREQ} (Robyn Speer, CC BY-SA 4.0), aus Untertiteln, Wikipedia, Nachrichten und dem Web bis 2021. Wörterbuch: ${WIKT} (CC BY-SA 4.0). Unsere Stufendatei steht unter ${CC}.`,
      `Frecuencias de palabras: ${FREQ} (Robyn Speer, CC BY-SA 4.0), a partir de subtítulos, Wikipedia, noticias y la web hasta 2021. Diccionario: ${WIKT} (CC BY-SA 4.0). Nuestro archivo de niveles se comparte bajo ${CC}.`]
  };
  const CODES = ['en', 'de', 'es'], LOCALE = { en: 'en-US', de: 'de-DE', es: 'es-ES' };
  const x = (key, vars = {}) => TEXTS[key][Math.max(0, CODES.indexOf(g.LombI18n.lang))].replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  const percent = p => new Intl.NumberFormat(LOCALE[g.LombI18n.lang] || 'en-US', { style: 'percent', maximumFractionDigits: 1 }).format(p / 100);

  function html({ learning, mine, exam } = {}) {
    const lang = Object.hasOwn(COVERAGE, learning) ? learning : 'de';
    const row = (top, i) => {
      const level = String(i + 1), share = COVERAGE[lang][i];
      return `<li${mine === level ? ' class="mine"' : ''}><span class="lad-n">${level}</span>
        <div class="lad-name"><b>${esc(t('freq.' + level))}</b>${mine === level ? `<span class="lad-you">${x('yours')}</span>` : ''}<small>${esc(t('tier.' + level))}</small></div>
        <span class="lad-top">${x('top', { n: num(top) })}</span>
        <div class="lad-cov" data-label="${x('coverage')}"><span class="meter" aria-hidden="true"><i style="width:${share}%"></i></span><b>${percent(share)}</b></div></li>`;
    };
    const card = i => `<div class="panel"><h3>${x('c' + i)}</h3><p>${x('c' + i + 't', { 1: esc(t('freq.1')), 2: esc(t('freq.2')) })}</p></div>`;
    return `<div class="lead"><h1>${esc(t('d.howLevels'))}</h1><p>${x('lead')}</p></div>
      <section class="panel"><div class="panel-top"><div><h2>${x('five')}</h2><p>${x('fiveSub')}</p></div>
        <div class="seg" role="group" aria-label="${x('coverage')}">${Object.keys(COVERAGE).map(l => `<button type="button" data-cov="${l}" aria-pressed="${l === lang}">${esc(langName(l))}</button>`).join('')}</div></div>
        <div class="lad-head" aria-hidden="true"><span></span><span>${esc(t('d.cLevel'))}</span><span>${x('upTo')}</span><span>${x('coverage')}</span></div>
        <ol class="ladder">${TOP.map(row).join('')}<li class="rare"><span class="lad-n">–</span>
          <div class="lad-name"><b>${esc(t('lv.rare'))}</b><small>${x('rareSub')}</small></div><span class="lad-top">${x('rareTop')}</span><div class="lad-cov"></div></li></ol>
        <p class="lad-note">${x('covNote')}</p></section>
      <h2 class="sect">${x('good')}</h2><div class="good">${[1, 2, 3, 4, 5, 6].map(card).join('')}</div>
      ${exam ? `<section class="panel exam-info"><h2>${x('exam')}</h2><p>${x('examT')} <span class="tag exam">${esc(t('lv.exam', { level: 'A1' }))}</span></p><p class="fine">${x('examNot')}</p></section>` : ''}
      <p class="note">${x('sources')}</p>`;
  }
  g.LombLevelsPage = { html, TOP, COVERAGE, TEXTS };
})(typeof globalThis !== 'undefined' ? globalThis : self);
