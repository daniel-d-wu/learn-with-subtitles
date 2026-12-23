// "Your tier": the user's tier in each language they learn, settings.myLevel = { de: "3", es: "estimate" } (since v0.23.0; before
// v0.30.0 the values were A1 … C1: clean() reads those as 1 … 5). Users choose a tier, never a step.
// A missing language = not chosen yet. Shared by the popup and the dashboard.
//   myLevelFor(lang)      the level to use: the chosen one, or our estimate, or null. Everything that needs the level calls this.
//   estimateLevel(lang)   our estimate, or null. There is no model yet, so always null (ops/pm/specs/level-estimate-scoping.md).
(function (g) {
  'use strict';
  const { t, langName } = g.LombI18n;
  const LEVELS = ['1', '2', '3', '4', '5'], OLD = { A1: '1', A2: '2', B1: '3', B2: '4', C1: '5' }, LEARN = ['de', 'es'];          // the languages that have word levels
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let chosen = {};
  const isChoice = x => x === 'estimate' || LEVELS.includes(x), canLearn = lang => LEARN.includes(lang);
  // Only known languages and levels, from settings or from the dashboard page.
  const fromOld = x => Object.hasOwn(OLD, x) ? OLD[x] : x;
  const clean = map => Object.fromEntries(LEARN.filter(l => map && isChoice(fromOld(map[l]))).map(l => [l, fromOld(map[l])]));
  const set = map => { chosen = clean(map); };
  const choiceFor = lang => chosen[lang] || null;
  // A copy of the setting with one language changed (choice null = not chosen).
  const withChoice = (map, lang, choice) => { const out = clean(map); if (isChoice(choice)) out[lang] = choice; else delete out[lang]; return out; };

  const estimateLevel = lang => null;
  const myLevelFor = lang => choiceFor(lang) === 'estimate' ? estimateLevel(lang) : choiceFor(lang);

  // The languages to ask about, the one being watched or shown first. The interface language only if it is the one being watched:
  // some learn German with everything in German (since v0.24.0).
  const languages = (native, first) => LEARN.filter(l => l !== native || l === first).sort((a, b) => (b === first) - (a === first));
  // <option>s of the dropdown. "Let us estimate for you" reads "Estimating…" once chosen.
  function optionsHtml(lang, numbered = false) {
    const now = choiceFor(lang), est = now === 'estimate' && estimateLevel(lang);
    const row = (value, text) => `<option value="${value}"${(now || '') === value ? ' selected' : ''}>${esc(text)}</option>`;
    return row('', t('my.choose')) + LEVELS.map(l => row(l, numbered ? l + ' · ' + t('tier.' + l) + ' — ' + t('freq.' + l) : t('tier.' + l))).join('') +
      row('estimate', now !== 'estimate' ? t('my.estimate') : est ? t('my.estimated', { level: t('tier.' + est) }) : t('my.estimating'));
  }
  // The line under it while there is no estimate yet, or ''.
  const infoText = lang => choiceFor(lang) === 'estimate' && !estimateLevel(lang) ? t('my.info') : '';
  // The first-run question: five tiers (what you can follow, then the label its words have), then the separate sixth button.
  const buttonsHtml = () => LEVELS.map(l => `<button data-level="${l}">${esc(t('tier.' + l))} <b>${esc(t('freq.' + l))}</b></button>`).join('') +
    `<button class="estimate" data-level="estimate">${esc(t('my.estimate'))}</button>`;
  // "Your tier in German"; with several languages the name is a dropdown.
  function titleHtml(langs, lang, cls) {
    const inText = x => g.LombI18n.lang === 'es' ? x.toLowerCase() : x;        // "Tu nivel de alemán"
    const name = langs.length < 2 ? esc(inText(langName(lang))) : `<select class="${cls}" aria-label="${esc(langName(lang))}">${langs.map(l => `<option value="${l}"${l === lang ? ' selected' : ''}>${esc(inText(langName(l)))}</option>`).join('')}</select>`;
    return esc(t('my.in')).replace('{lang}', () => name);
  }
  g.LombMyLevel = { LEVELS, set, clean, isChoice, canLearn, choiceFor, withChoice, estimateLevel, myLevelFor, languages, optionsHtml, infoText, buttonsHtml, titleHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
