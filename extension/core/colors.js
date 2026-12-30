// The colors of nouns on My Words (der blue, die red, das green), switched with the button "der die das" there. The page's <html> gets
// data-lomb-colors="gender" | "none"; the CSS does the rest, so nothing is redrawn. In the extension Noun Hunter decides since v0.65.0
// (sites/youtube/youtube.js colorNouns); an old settings.colorTheme stays stored and is not read there any more.
(function (g) {
  'use strict';
  const themeOf = settings => settings && settings.colorTheme === 'none' ? 'none' : 'gender';
  const apply = (settings, doc = document) => { doc.documentElement.dataset.lombColors = themeOf(settings); };
  g.LombColors = { themeOf, apply };
})(typeof globalThis !== 'undefined' ? globalThis : self);
