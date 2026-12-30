# Dictionary data

The files in this folder are Lomb's offline German–English (`de/`) and Spanish–English (`es/`) dictionaries.

- **Source:** the German and Spanish entries of the English Wiktionary (https://en.wiktionary.org), as extracted by
  Wiktextract (Tatu Ylonen, https://github.com/tatuylonen/wiktextract) and published on https://kaikki.org.
  Wiktionary dump dated 2026-10-01, extracted 2026-10-30.
- **Changes:** shortened to one short meaning and up to three definitions per word and part of speech; inflected
  forms point to their base word; split into files for fast lookup. Built by `tools/build_dict_de.js` and
  `tools/build_dict_es.js`. Spanish forms are limited to the 100,000 most frequent words of wordfreq (see below).
- **License:** Wiktionary text is available under the Creative Commons Attribution-ShareAlike 4.0 license
  (https://creativecommons.org/licenses/by-sa/4.0/). These files are shared under the same license.
  Credit: Wiktionary contributors.

`de-es/` (German words, meanings in Spanish) and `es-de/` (Spanish words, meanings in German) are made from two other Wiktionary
editions, also under CC BY-SA 4.0: the German Wiktionary (https://de.wiktionary.org) and the Spanish Wiktionary
(https://es.wiktionary.org), dumps dated 2026-12-01, from kaikki.org. **Changes:** the translations each edition lists at its own words,
read in both directions, and the short definitions each has for words of the other language, are combined, put in order with the help of the
English meanings above and the wordfreq ranks, and cut to the first few. Some are corrected by hand
(`tools/meanings_overrides.json`). Built by `tools/build_meanings.js`. Credit: the contributors of each edition.

`de-de/` (German words explained in German) and `es-es/` (Spanish words explained in Spanish) are the definitions of the German and
the Spanish Wiktionary (same editions, dumps, source and license as above). **Changes:** the senses are put in order with the help of
the English meanings above, cut to the first few and shortened, and references between senses are removed or written out. Some are
replaced by definitions written by hand (`tools/definitions_overrides.json`). Built by `tools/build_definitions.js`. Credit: the
contributors of each edition.

`preps_de.json` and `preps_es.json` (here and in `dashboard/data/`, the preposition a verb needs) are read from the same Wiktionary data by
`tools/build_preps.js`, with corrections by hand in `fixes_de.json` and `fixes_es.json`, under the same license.

`dashboard/data/genders_de.json` and `genders_es.json` (the gender of common nouns) are made from the same Wiktionary data, under
the same license. They are limited to the 100,000 most frequent words of the wordfreq list (Robyn Speer,
https://github.com/rspeer/wordfreq).

`heads_de.json` (the gender compounds have whose last word has several, like der or die Leiter) is counted over the same Wiktionary data by
`tools/build_heads_de.js`, CC BY-SA 4.0.

`levels_de.json` and `levels_es.json` (here and in `dashboard/data/`) give the frequency rank and level of base words. They combine the
Wiktionary data above with the word frequencies of wordfreq (Robyn Speer, data under CC BY-SA 4.0), and are shared under
CC BY-SA 4.0. Built by `tools/build_levels_de.js` and `tools/build_levels_es.js`.

`extension/lists/de.json` and `es.json` hold the titles of Wiktionary entries from a few categories (idioms, phrases), without
meanings. The Spanish list is made by `tools/build_list_es.js`.

`meanings_de.json` and `meanings_es.json` group the English meanings of common words, the most common first. They are based on the
Wiktionary data above, shortened and put in order, and are shared under CC BY-SA 4.0. Built by `tools/build_meaning_groups.js` from
`tools/meanings_de.tsv` and `tools/meanings_es.tsv`.
