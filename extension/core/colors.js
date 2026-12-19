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

  // The three options as radio buttons, each with a tiny preview (lang = the language being learned: der · die · das / el · la).
  // The preview has classes of its own (lomb-c-m …), so it keeps its colors when "No colors" is chosen.
  function optionsHtml(settings, lang) {
    const words = SAMPLE[lang] || SAMPLE.de, on = themeOf(settings);
    const preview = colored => words.map(([w, x]) => `<i${colored ? ` class="lomb-c-${x}"` : ''}>${w}</i>`).join(' · ');
    const row = (value, key, after, off) => `<label class="lomb-color-opt"${off ? ' data-off' : ''}><input type="radio" name="colorTheme" value="${value}"` +
      `${on === value ? ' checked' : ''}${off ? ' disabled' : ''}> <span>${t(key)}</span> <small>${after}</small></label>`;
    return row('gender', 'colors.gender', preview(true)) + row('custom', 'colors.custom', t('colors.soon'), true) + row('none', 'colors.none', preview(false));
  }
  g.LombColors = { themeOf, isTheme, apply, optionsHtml };
})(typeof globalThis !== 'undefined' ? globalThis : self);
