# Dictionary data

The files in this folder (`de/`) are Lomb's offline German–English dictionary.

- **Source:** the German entries of the English Wiktionary (https://en.wiktionary.org), as extracted by
  Wiktextract (Tatu Ylonen, https://github.com/tatuylonen/wiktextract) and published on https://kaikki.org.
  Wiktionary dump dated 2026-10-01, extracted 2026-10-30.
- **Changes:** shortened to one short meaning and up to three definitions per word and part of speech; inflected
  forms point to their base word; split into files for fast lookup. Built by `tools/build_dict_de.js`.
- **Licence:** Wiktionary text is available under the Creative Commons Attribution-ShareAlike 4.0 licence
  (https://creativecommons.org/licenses/by-sa/4.0/). These files are shared under the same licence.
  Credit: Wiktionary contributors.

`dashboard/data/genders_de.json` (the gender of common German nouns) is made from the same Wiktionary data, under
the same licence. It is limited to the 100,000 most frequent words of the wordfreq list (Robyn Speer,
https://github.com/rspeer/wordfreq).

`levels_de.json` (here and in `dashboard/data/`) gives the frequency rank and level of German base words. It combines the
Wiktionary data above with the word frequencies of wordfreq (Robyn Speer, data under CC BY-SA 4.0), and is shared under
CC BY-SA 4.0. Built by `tools/build_levels_de.js`.
