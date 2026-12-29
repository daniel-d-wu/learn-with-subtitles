// "Your level": the user's level in each language they learn, settings.myLevel = { de: "3.1", es: "estimate" }. Since v0.59.0 it is a
// sub-level ("2.1" … "5.3"); Level 1 is one choice ("1"). Before that it was "1" … "5", before v0.30.0 A1 … C1: clean() reads
// those as the first sub-level of the same level, for which Hunt marks what it marked before.
// A missing language = not chosen yet. Shared by the popup and the dashboard.
//   myLevelFor(lang)      the level to use: the chosen one, or our estimate, or null. Everything that needs the level calls this.
//   estimateLevel(lang)   our estimate, or null. There is no model yet, so always null (ops/pm/specs/level-estimate-scoping.md).
(function (g) {
  'use strict';
  const { t, langName } = g.LombI18n;
  const LEVELS = ['1', '2', '3', '4', '5'], LEARN = ['de', 'es'];          // the languages that have word levels
  const SUBS = { 1: ['1'], 2: ['2.1', '2.2'], 3: ['3.1', '3.2'], 4: ['4.1', '4.2'], 5: ['5.1', '5.2', '5.3'] }, STEPS = Object.values(SUBS).flat();
  const OLD = { A1: '1', A2: '2.1', B1: '3.1', B2: '4.1', C1: '5.1', 1.1: '1', 1.2: '1', 2: '2.1', 3: '3.1', 4: '4.1', 5: '5.1' };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let chosen = {};
  const isStep = x => x === 'estimate' || STEPS.includes(x), canLearn = lang => LEARN.includes(lang);
  // Only known languages and levels, from settings or from the dashboard page.
  const fromOld = x => Object.hasOwn(OLD, x) ? OLD[x] : x;
  const isChoice = x => isStep(fromOld(x));          // also a whole level: the first question has only those
  const clean = map => Object.fromEntries(LEARN.filter(l => map && isChoice(map[l])).map(l => [l, fromOld(map[l])]));
  const set = map => { chosen = clean(map); };
  const choiceFor = lang => chosen[lang] || null;
  // A copy of the setting with one language changed (choice null = not chosen).
  const withChoice = (map, lang, choice) => { const out = clean(map); if (isChoice(choice)) out[lang] = fromOld(choice); else delete out[lang]; return out; };

  const levelOf = step => String(step)[0];                          // "3.1" -> "3"
  const stepName = step => levelOf(step) === '1' ? '1' : String(step);          // as shown: Level 1 has no sub-levels for the user
  const nameOf = step => stepName(step) + ' ' + t('freq.' + levelOf(step));     // "3.1 Conversational"
  // "more common words", "in between", "less common words"
  const sayStep = step => { const all = SUBS[levelOf(step)]; return t(step === all[0] ? 'my.common' : step === all[all.length - 1] ? 'my.rarer' : 'my.between'); };

  const estimateLevel = lang => null;
  const myLevelFor = lang => choiceFor(lang) === 'estimate' ? estimateLevel(lang) : choiceFor(lang);

  // The languages to ask about, the one being watched or shown first. The interface language only if it is the one being watched:
  // some learn German with everything in German (since v0.24.0).
  const languages = (native, first) => LEARN.filter(l => l !== native || l === first).sort((a, b) => (b === first) - (a === first));
  // <option>s of the popup's dropdown, the sub-levels under their level. "Let us estimate for you" reads "Estimating…" once chosen.
  function optionsHtml(lang) {
    const now = choiceFor(lang), est = now === 'estimate' && estimateLevel(lang);
    const row = (value, text) => `<option value="${value}"${(now || '') === value ? ' selected' : ''}>${esc(text)}</option>`;
    const name = l => l + ' ' + t('freq.' + l) + ' · ' + t('tier.' + l);
    return row('', t('my.choose')) + LEVELS.map(l => SUBS[l].length < 2 ? row(l, name(l)) : `<optgroup label="${esc(name(l))}">${SUBS[l].map(s => row(s, s + ' ' + sayStep(s))).join('')}</optgroup>`).join('') +
      row('estimate', now !== 'estimate' ? t('my.estimate') : est ? t('my.estimated', { level: nameOf(est) }) : t('my.estimating'));
  }
  // The five levels on the page Settings of My Words: the chosen one is open and shows its sub-levels.
  // note(step) -> what the choice does, one sentence.
  function chooserHtml(lang, note) {
    const now = choiceFor(lang), cap = s => s[0].toUpperCase() + s.slice(1);
    return LEVELS.map(l => {
      const on = !!now && now !== 'estimate' && levelOf(now) === l;
      return `<div class="lvl${on ? ' on' : ''}"><label><input type="radio" name="myLevel" value="${l}"${on ? ' checked' : ''}><b>${esc(t('tier.' + l))}</b><span>${l} ${esc(t('freq.' + l))}</span></label>` +
        (on ? `<div class="lvl-in">${SUBS[l].length < 2 ? '' : `<div class="lvl-steps">${SUBS[l].map(s => `<button type="button" data-level="${s}" aria-pressed="${s === now}"><b>${s}</b><small>${esc(cap(sayStep(s)))}</small></button>`).join('')}</div>`}<p>${esc(note(now))}</p></div>` : '') + '</div>';
    }).join('') + `<div class="lvl-est">${now === 'estimate' ? `<b>${esc(t('my.estimating'))}</b><p>${esc(infoText(lang))}</p>` : `<button type="button" class="linkbtn" data-level="estimate">${esc(t('my.estimate'))}</button>`}</div>`;
  }
  // The line under it while there is no estimate yet, or ''.
  const infoText = lang => choiceFor(lang) === 'estimate' && !estimateLevel(lang) ? t('my.info') : '';
  // The first-run question: five levels (what you can follow, then the label its words have), then the separate sixth button.
  const buttonsHtml = () => LEVELS.map(l => `<button data-level="${l}">${esc(t('tier.' + l))} <b>${esc(t('freq.' + l))}</b></button>`).join('') +
    `<button class="estimate" data-level="estimate">${esc(t('my.estimate'))}</button>`;
  // "Your level in German"; with several languages the name is a dropdown.
  function titleHtml(langs, lang, cls) {
    const inText = x => g.LombI18n.lang === 'es' ? x.toLowerCase() : x;        // "Tu nivel de alemán"
    const name = langs.length < 2 ? esc(inText(langName(lang))) : `<select class="${cls}" aria-label="${esc(langName(lang))}">${langs.map(l => `<option value="${l}"${l === lang ? ' selected' : ''}>${esc(inText(langName(l)))}</option>`).join('')}</select>`;
    return esc(t('my.in')).replace('{lang}', () => name);
  }
  g.LombMyLevel = { LEVELS, LEARN, SUBS, STEPS, levelOf, stepName, nameOf, sayStep, chooserHtml, set, clean, isChoice, canLearn, choiceFor, withChoice, estimateLevel, myLevelFor, languages, optionsHtml, infoText, buttonsHtml, titleHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
