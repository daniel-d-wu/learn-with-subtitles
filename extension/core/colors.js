// The color theme of nouns (settings.colorTheme): "gender" (der blue, die red, das green; the default) | "custom" (reserved:
// shown but not selectable yet) | "none". Shared by the popup, the YouTube script and the dashboard.
// The page's <html> gets data-lomb-colors="gender" | "none"; the CSS of each surface does the rest, so nothing is redrawn.
// Articles stay in both themes. Level badges and expression underlines are not part of it.
(function (g) {
  'use strict';
  const { t } = g.LombI18n;
  const SAMPLE = { de: [['der', 'm'], ['die', 'f'], ['das', 'n']], es: [['el', 'm'], ['la', 'f']] };
  // The theme in use. Missing (settings from before v0.20), unknown, or "custom" without a palette = gender colors.
  const themeOf = settings => settings && settings.colorTheme === 'none' ? 'none' : 'gender';
  const apply = (settings, doc = document) => { doc.documentElement.dataset.lombColors = themeOf(settings); };
  const isTheme = x => x === 'gender' || x === 'none';

  // The three options as radio buttons; Gender colors with a tiny preview (lang = the language being learned: der · die · das
  // or el · la; the dashboard passes a list, since the colors apply to every language: "der · die · das / el · la").
  // The preview has classes of its own (lomb-c-m …), so it keeps its colors when "No colors" is chosen.
  function optionsHtml(settings, lang) {
    const langs = [].concat(lang).filter(l => Object.hasOwn(SAMPLE, l)), on = themeOf(settings);
    const preview = (langs.length ? langs : ['de']).map(l => SAMPLE[l].map(([w, x]) => `<i class="lomb-c-${x}">${w}</i>`).join(' · ')).join(' / ');
    const row = (value, key, after, off) => `<label class="lomb-color-opt"${off ? ' data-off' : ''}><input type="radio" name="colorTheme" value="${value}"` +
      `${on === value ? ' checked' : ''}${off ? ' disabled' : ''}> <span>${t(key)}</span>${after ? ` <small>${after}</small>` : ''}</label>`;
    return row('gender', 'colors.gender', preview) + row('custom', 'colors.custom', t('colors.soon'), true) + row('none', 'colors.none', '');
  }
  g.LombColors = { themeOf, isTheme, apply, optionsHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
