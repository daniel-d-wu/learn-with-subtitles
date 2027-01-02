// The page "How labels work" of the dashboard: the word levels (index.html#levels) and, for a user who has them, the exam words (#exams), in the user's language.
// The names of the levels come from core/i18n.js (freq.*, tier.*), so they are the same here as on the words. The long texts are only here:
// the extension does not need them. tools/test_levels_page.js checks the numbers against tools/level_bands.js.
//   LombLevelsPage.html({ learning, mine, yours })   learning: "de" | "es", whose coverage is shown; mine: the user's level "1", "2.1" … "5.3" or null;
//                                                   yours: HTML of "Your level … Change", at the top right;
//   LombLevelsPage.examHtml({ tagOf, rare, badge, pick, small })   the page "Exam words" (index.html#exams), only for a user who has the exam labels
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
    partLevels: ['Word levels', 'Stufen', 'Niveles'],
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
    c3: ['We adjust some words by hand', 'Manche Wörter passen wir von Hand an', 'Ajustamos algunas palabras a mano'],
    c3t: ['The levels come from a list of how often words appear in texts. Simple everyday words can look rarer there than they are. So we make some of them easier by hand: <i>Suppe</i> is {1}, <i>Zahnpasta</i> is {2} and <i>Igel</i> is {3}. We never make a word harder.',
      'Die Stufen kommen aus einer Liste, die zeigt, wie oft Wörter in Texten stehen. Einfache Alltagswörter wirken dort manchmal seltener, als sie sind. Einige davon stufen wir deshalb von Hand niedriger ein: <i>Suppe</i> ist „{1}“, <i>Zahnpasta</i> „{2}“ und <i>Igel</i> „{3}“. Höher stufen wir kein Wort ein.',
      'Los niveles salen de una lista que muestra con qué frecuencia aparecen las palabras en los textos. Allí, algunas palabras sencillas del día a día parecen menos comunes de lo que son. Por eso bajamos algunas a mano: <i>Suppe</i> es «{1}», <i>Zahnpasta</i> es «{2}» e <i>Igel</i> es «{3}». Nunca subimos el nivel de una palabra.'],
    c4: ['A dashed label is an estimate', 'Gestrichelt heißt geschätzt', 'Borde discontinuo: estimación'],
    c4t: ['We estimate the level of a long German word from its parts when it is not in our list.', 'Steht ein langes deutsches Wort nicht in unserer Liste, schätzen wir seine Stufe nach seinen Teilen.', 'Si una palabra alemana larga no está en nuestra lista, estimamos su nivel a partir de sus partes.'],
    c5: ['Some words have no level', 'Manche Wörter haben keine Stufe', 'Algunas palabras no tienen nivel'],
    c5t: ['Names, numbers and foreign words show a dash (–).', 'Namen, Zahlen und fremdsprachige Wörter zeigen einen Strich (–).', 'Los nombres propios, los números y las palabras extranjeras muestran una raya (–).'],
    c6: ['Colors show the gender', 'Farben zeigen das Genus', 'Los colores muestran el género'],
    c6t: [`${m('der')}, ${f('die')}, ${n('das')} in German; ${m('el')}, ${f('la')} in Spanish. Hard to tell apart? On My Words the button with the articles switches the colors off, on the video Article Hunter does.`,
      `${m('der')}, ${f('die')}, ${n('das')} im Deutschen; ${m('el')}, ${f('la')} im Spanischen. Schwer zu unterscheiden? Auf „Meine Wörter“ schaltet der Knopf mit den Artikeln die Farben aus, im Video die Artikeljagd.`,
      `${m('der')}, ${f('die')}, ${n('das')} en alemán; ${m('el')}, ${f('la')} en español. ¿Te cuesta distinguirlos? En «Mis palabras» los apagas con el botón de los artículos; en el vídeo, con la caza de artículos.`],
    // The page "Exam words" (new since v0.89.0, ops/pm/specs/exam-words-new.md).
    examLead: ['See which German exam a word can help you with.', 'Sieh nach, für welche Deutschprüfung dir ein Wort hilft.', 'Mira para qué examen de alemán te sirve una palabra.'],
    examLabels: ['What the labels mean', 'Was die Angaben bedeuten', 'Qué significan las etiquetas'],
    examWhy: ['Why does a word get its label?', 'Woher hat ein Wort seine Angabe?', '¿Por qué recibe una palabra su etiqueta?'],
    whyOn: ['It’s on the official {level} list. That’s all.', 'Es steht auf der offiziellen Liste für {level}. Das ist alles.', 'Está en la lista oficial de {level}. Eso es todo.'],
    whyTwo: ['Two words in one. The harder one decides.', 'Zwei Wörter in einem. Das schwerere entscheidet.', 'Dos palabras en una. Decide la más difícil.'],
    whyVerb: ['A noun made from a verb gets the verb’s label.', 'Ein Nomen aus einem Verb bekommt die Angabe des Verbs.', 'Un sustantivo formado a partir de un verbo recibe la etiqueta del verbo.'],
    whyIn: ['The word for a woman gets the same label as the word for a man.', 'Die weibliche Form bekommt dieselbe Angabe wie die männliche.', 'La forma femenina recibe la misma etiqueta que la masculina.'],
    whyNot: ['Key + leg? No, it means collarbone. You can’t guess that, so it gets no label.', 'Schlüssel + Bein? Nein, es ist ein Knochen an der Schulter. Das kann man nicht erraten, also keine Angabe.', '¿Llave + pierna? No, significa clavícula. No se puede adivinar, así que no lleva etiqueta.'],
    examOnH: ['On the official list', 'Auf der offiziellen Liste', 'En la lista oficial'],
    examOn: ['The word is on the Goethe-Institut’s word list for that exam.', 'Das Wort steht auf der Wortliste des Goethe-Instituts für diese Prüfung.', 'La palabra está en la lista del Goethe-Institut para ese examen.'],
    examEstH: ['Our estimate', 'Unsere Schätzung', 'Nuestra estimación'],
    examEst: ['Not on a list, but close to words that are.', 'Auf keiner Liste, aber nah an Wörtern von den Listen.', 'No está en ninguna lista, pero se parece a palabras que sí están.'],
    examNoH: ['No label', 'Ohne Angabe', 'Sin etiqueta'],
    examNo: ['Not on a list, and we don’t guess.', 'Auf keiner Liste, und wir raten nicht.', 'No está en ninguna lista, y no adivinamos.'],
    examRareH: ['A rare word can still be in the exam', 'Auch ein seltenes Wort kann in der Prüfung vorkommen', 'Una palabra poco frecuente también puede salir en el examen'],
    examRare1: ['<b>Word level:</b> how often people use it', '<b>Stufe:</b> wie oft man es benutzt', '<b>Nivel:</b> con qué frecuencia se usa'],
    examRare2: ['<b>Exam word:</b> which exam it’s for', '<b>Prüfungswort:</b> für welche Prüfung es ist', '<b>Palabra de examen:</b> para qué examen es'],
    examGo: ['Show only words on the official lists', 'Nur Wörter von den offiziellen Listen zeigen', 'Mostrar solo palabras de las listas oficiales'],
    examSmall: ['The small print', 'Das Kleingedruckte', 'La letra pequeña'],
    examSmall1: ['On more than one list? The easiest exam counts.', 'Auf mehreren Listen? Die leichteste Prüfung zählt.', '¿En varias listas? Cuenta el examen más fácil.'],
    examSmall2: ['Related words in an entry count too. So do word groups, such as days, family and jobs. Words that are only in an example sentence don’t.', 'Verwandte Wörter in einem Eintrag zählen mit, ebenso Wortgruppen wie Tage, Familie und Berufe. Wörter, die nur in einem Beispielsatz stehen, nicht.', 'También cuentan las palabras relacionadas de una entrada y los grupos, como los días, la familia y las profesiones. Las que solo salen en una frase de ejemplo, no.'],
    examSmall3: ['The exam can use other words as well.', 'In der Prüfung können auch andere Wörter vorkommen.', 'En el examen pueden salir otras palabras.'],
    examSmall4: ['Lomb is not connected to the Goethe-Institut.', 'Lomb steht in keiner Verbindung zum Goethe-Institut.', 'Lomb no tiene relación con el Goethe-Institut.'],
    sources: [`Word frequencies: ${FREQ} (Robyn Speer, CC BY-SA 4.0), built from subtitles, Wikipedia, news and the web up to 2021. Dictionary: ${WIKT} (CC BY-SA 4.0). Our level file is shared under ${CC}.`,
      `Worthäufigkeiten: ${FREQ} (Robyn Speer, CC BY-SA 4.0), aus Untertiteln, Wikipedia, Nachrichten und dem Web bis 2021. Wörterbuch: ${WIKT} (CC BY-SA 4.0). Unsere Stufendatei steht unter ${CC}.`,
      `Frecuencias de palabras: ${FREQ} (Robyn Speer, CC BY-SA 4.0), a partir de subtítulos, Wikipedia, noticias y la web hasta 2021. Diccionario: ${WIKT} (CC BY-SA 4.0). Nuestro archivo de niveles se comparte bajo ${CC}.`]
  };
  const CODES = ['en', 'de', 'es'], LOCALE = { en: 'en-US', de: 'de-DE', es: 'es-ES' };
  const x = (key, vars = {}) => TEXTS[key][Math.max(0, CODES.indexOf(g.LombI18n.lang))].replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  const percent = p => new Intl.NumberFormat(LOCALE[g.LombI18n.lang] || 'en-US', { style: 'percent', maximumFractionDigits: 1 }).format(p / 100);

  // The top of both parts: one title, and a switch between them. parts: there is something to switch to.
  const top = (now, parts, lead, before = '') => `<div class="lead">${before}<h1 tabindex="-1">${esc(t('d.howLevels'))}</h1>${parts ? `<nav class="seg parts" aria-label="${esc(t('d.howLevels'))}">${[['levels', x('partLevels')], ['exams', esc(t('d.examWords'))]].map(([v, name]) => `<a href="#${v}"${v === now ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav>` : ''}<p>${lead}</p></div>`;

  function html({ learning, mine, yours, parts = false } = {}) {
    const lang = Object.hasOwn(COVERAGE, learning) ? learning : 'de', steps = Object.keys(TOP).sort();
    const row = (step, i) => {
      const level = step[0], first = !i || steps[i - 1][0] !== level, share = COVERAGE[lang][level - 1], you = mine === step;
      return `<tr class="${first ? 'first' : ''}${you ? ' mine' : ''}"><th scope="row">${first ? `<b>${level} ${esc(t('freq.' + level))}</b><small>${esc(t('tier.' + level))}</small>` : ''}</th>
        <td class="lad-sub"><b>${step}</b></td><td>${x('range', { from: num(i ? TOP[steps[i - 1]] + 1 : 1), to: num(TOP[step]) })}${you ? ` <span class="lad-you">${x('yours')}</span>` : ''}</td>${first ? `
        <td class="lad-cov" rowspan="${steps.filter(s => s[0] === level).length}"><span class="meter" aria-hidden="true"><i style="width:${share}%"></i></span><b>${percent(share)}</b></td>` : ''}</tr>`;
    };
    const about = i => `<div><h3>${x('c' + i)}</h3><p>${x('c' + i + 't', { 1: esc(t('freq.1')), 2: esc(t('freq.2')), 3: esc(t('freq.3')) })}</p></div>`;
    return `${top('levels', parts, x('lead'), yours ? `<p class="your-level">${yours}</p>` : '')}
      <section class="panel"><div class="panel-top"><div><h2>${x('five')}</h2><p>${x('fiveSub')}</p></div>
        <div class="seg" role="group" aria-label="${x('coverage')}">${Object.keys(COVERAGE).map(l => `<button type="button" data-cov="${l}" aria-pressed="${l === lang}">${esc(langName(l))}</button>`).join('')}</div></div>
        <table class="ladder"><thead><tr><th>${esc(t('d.cLevel'))}</th><th>${x('sub')}</th><th>${x('byHow')}</th><th>${x('coverage')}</th></tr></thead><tbody>${steps.map(row).join('')}</tbody></table>
        <p class="lad-rare">${x('rare', { name: esc(t('lv.rare')) })}</p>
        <p class="lad-note">${x('covNote')}</p></section>
      <h2 class="sect">${x('good')}</h2><div class="panel good">${[1, 2, 3, 4, 5, 6].map(about).join('')}</div>
      <p class="note">${x('sources')}</p>`;
  }
  // "Exam words", a page of its own since v0.78.0, in this form since v0.89.0. Shown only to a user who has the exam labels (a private file,
  // see core/exam.js). The labels of the examples are never in the code: tagOf asks the same data as the tables, and what the data does not
  // bear out is left out. word -> [parts, the sentence's text]; meanings [English, Spanish], none on a German page.
  const EXAMPLES = { Haus: [[], 'whyOn'], Haustür: [['Haus', 'Tür'], 'whyTwo'], Bestellung: [['bestellen'], 'whyVerb'], Ärztin: [['Arzt'], 'whyIn'], Schlüsselbein: [['Schlüssel', 'Bein'], 'whyNot'] };
  const MEANS = { Haus: ['house', 'casa'], Tür: ['door', 'puerta'], Haustür: ['front door', 'puerta de casa'], bestellen: ['to order', 'pedir'], Bestellung: ['order', 'pedido'], Arzt: ['doctor', 'médico'], Ärztin: ['doctor (woman)', 'médica'],
    Schlüssel: ['key', 'llave'], Bein: ['leg', 'pierna'], Schlüsselbein: ['collarbone', 'clavícula'], Fundbüro: ['lost and found', 'oficina de objetos perdidos'] };
  const RARE = 'Fundbüro', EXAM_WORDS = Object.keys(MEANS);
  // Which part decides: [index of each part with the word's own label]; null when the data says something else than the sentence.
  function examCase(word, tagOf) {
    const [parts, why] = EXAMPLES[word], own = tagOf(word), tags = parts.map(tagOf);
    if (tags.some(x => !x)) return null;
    if (why === 'whyNot') return own ? null : { own, tags, wins: [] };
    if (!own || own.est !== parts.length > 0) return null;
    const top = tags.map(x => x.level).sort().pop();
    return !parts.length || own.level === top ? { own, tags, wins: tags.flatMap((x, i) => x.level === top ? [i] : []) } : null;
  }
  const tagHtml = (y, win) => `<span class="tag exam${y && y.est ? ' est' : y ? '' : ' no'}${win ? ' win' : ''}">${esc(!y ? x('examNoH') : y.est ? t('d.examEst', { level: y.level }) : y.level)}</span>`;
  const meanOf = w => { const i = ['en', 'es'].indexOf(g.LombI18n.lang); return i < 0 ? '' : `<small>${esc(MEANS[w][i])}</small>`; };
  const nameOf = (w, labels) => `<div class="ex-name"><b lang="de">${w}</b>${labels}${meanOf(w)}</div>`;
  // One of the five words: itself on the left, its parts and the sentence beside it. null: the data says something else.
  function examRow(word, tagOf) {
    const c = examCase(word, tagOf);
    if (!c) return null;
    const [parts, why] = EXAMPLES[word], part = (w, i) => `<span class="ex-part"><span lang="de">${w}</span>${meanOf(w)}${tagHtml(c.tags[i], c.wins.includes(i))}</span>`;
    return `<div data-exam="${word}">${nameOf(word, tagHtml(c.own))}<div>${parts.length ? `<p class="ex-parts">${parts.map(part).join('<span aria-hidden="true">+</span>')}</p>` : ''}<p>${x(why, { level: c.own ? esc(c.own.level) : '' })}</p></div></div>`;
  }
  // In this form since 2027: two cards with a row for each label and each word, instead of boxes in boxes and words to click.
  // tagOf(word) -> { level, est } or null; rare: the word level of Fundbüro (LombLevels) or null; badge: its HTML; small: the small print is open.
  function examHtml({ tagOf = () => null, rare = null, badge = '', small = false, parts = true } = {}) {
    const rows = Object.keys(EXAMPLES).map(w => examRow(w, tagOf)).filter(Boolean), rareTag = tagOf(RARE);
    const label = (tag, k) => `<div><h3 class="ex-name">${tag}${x(k + 'H')}</h3><p>${x(k)}</p></div>`;
    if (rare && rare.band === 'Rare' && rareTag && !rareTag.est) rows.push(`<div class="ex-rare">${nameOf(RARE, badge + tagHtml(rareTag))}<div><p><b>${x('examRareH')}.</b></p><p>${x('examRare1')}</p><p>${x('examRare2')}</p></div></div>`);
    return `<div class="exam-info">${top('exams', parts, x('examLead'))}
      <section class="panel"><h2>${x('examLabels')}</h2><div class="ex-rows">${label(tagHtml({ level: 'B1' }), 'examOn')}${label(tagHtml({ level: 'B1', est: true }), 'examEst')}${label('<span class="tag exam no">–</span>', 'examNo')}</div></section>
      ${rows.length ? `<section class="panel"><h2>${x('examWhy')}</h2><div class="ex-rows ex-words">${rows.join('')}</div></section>` : ''}
      <button type="button" class="btn ex-go" data-exam-go>${x('examGo')}</button>
      <details class="ex-small"${small ? ' open' : ''}><summary>${x('examSmall')}</summary><ul>${[1, 2, 3, 4].map(i => `<li>${x('examSmall' + i)}</li>`).join('')}</ul></details></div>`;
  }
  g.LombLevelsPage = { html, examHtml, EXAM_WORDS, RARE, TOP, COVERAGE, TEXTS };
})(typeof globalThis !== 'undefined' ? globalThis : self);
