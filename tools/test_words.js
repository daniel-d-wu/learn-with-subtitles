// How a subtitle line is split into words (core/heard.js: LombHeard.WORD_RE, used by the page, the reading chooser and the
// dashboard). Since v0.26.3 abbreviations with dots are one word ("z.B." was "z" and "B").
//   deno run --allow-read tools/test_words.js
import '../extension/core/heard.js';
import '../extension/core/i18n.js';
import '../extension/core/saved.js';
const H = globalThis.LombHeard, S = globalThis.LombSaved;
let ok = 0, bad = 0;
const check = (name, cond, got) => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}   got ${JSON.stringify(got)}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const words = (line, want) => { const got = H.words(line); check(line, same(got, want), got); };

// Abbreviations stay whole.
words('Das ist z.B. ein Test.', ['Das', 'ist', 'z.B.', 'ein', 'Test']);
words('Das ist z. B. ein Test.', ['Das', 'ist', 'z. B.', 'ein', 'Test']);
words('d.h. es geht, u.a. hier, o.ä.', ['d.h.', 'es', 'geht', 'u.a.', 'hier', 'o.ä.']);
words('Das heißt, d. h. nichts.', ['Das', 'heißt', 'd. h.', 'nichts']);
words('i.d.R. ja', ['i.d.R.', 'ja']);
words('Los EE. UU. y la UE.', ['Los', 'EE. UU.', 'y', 'la', 'UE']);
words('Die USA, d.h. die U.S.A.', ['Die', 'USA', 'd.h.', 'die', 'U.S.A.']);
// A single word with a dot: the dot may end the sentence, so the word is kept without it.
words('usw. bzw. Dr. Müller', ['usw', 'bzw', 'Dr', 'Müller']);
words('Ich gehe heim. Bis dann.', ['Ich', 'gehe', 'heim', 'Bis', 'dann']);
// Sentences of short words are not abbreviations.
words('Ja. So. Gut.', ['Ja', 'So', 'Gut']);
words('Ja. B. kommt.', ['Ja', 'B', 'kommt']);
words('Plan A. Plan B.', ['Plan', 'A', 'Plan', 'B']);
// Single letters that are words.
words('Von A bis Z.', ['Von', 'A', 'bis', 'Z']);
words('Voy a casa y o tú o yo.', ['Voy', 'a', 'casa', 'y', 'o', 'tú', 'o', 'yo']);
// Unchanged: hyphens, apostrophes, fillers, sound notes.
words('E-Mail, O’Neill, wie geht\'s, Lehrer- und Schüler', ['E-Mail', 'O’Neill', 'wie', 'geht\'s', 'Lehrer-', 'und', 'Schüler']);
words('[Musik] äh ja', ['Musik', 'äh', 'ja']);
words('3.5 Prozent, 1. Mai', ['Prozent', 'Mai']);
// A letter with a number is one piece and no word (since v0.83.0): not "B", "A", "er".
words('Mein Kurs ist A2, danach kommt B1.', ['Mein', 'Kurs', 'ist', 'danach', 'kommt']);
words('Der A380 und die B7', ['Der', 'und', 'die']);
words('MP3, 3D, 4K, CO2, G20', []);
words('Musik der 80er, in den 90ern', ['Musik', 'der', 'in', 'den']);
words('Curso de nivel B2', ['Curso', 'de', 'nivel']);
words('B1-Prüfung, 5G-Netz, 20jährige, Kapitel3', ['Prüfung', 'Netz', 'jährige', 'Kapitel']);
words('U-Bahn, Plan B, y 3 o 4', ['U-Bahn', 'Plan', 'B', 'y', 'o']);

// No single letter followed by a dot is left over from an abbreviation.
for (const line of ['z.B.', 'z. B.', 'd.h.', 'd. h.', 'u.a.', 'u. a.', 'o.ä.', 'o. ä.', 'v.a.', 'v. a.', 'z.T.', 'z. T.'])
  check('one word: ' + line, H.words('Wir ' + line + ' gehen').length === 3, H.words('Wir ' + line + ' gehen'));

// One key for both spellings: the dashboard (All words), saved words and the dictionary lookup.
check('word key', H.wordKey('z. B.') === 'z.b.' && H.wordKey('Z.B.') === 'z.b.', [H.wordKey('z. B.'), H.wordKey('Z.B.')]);
check('saved key', S.savedKey('de', 'z. B.') === S.savedKey('de', 'z.B.'), [S.savedKey('de', 'z. B.'), S.savedKey('de', 'z.B.')]);
check('saved key: phrases keep their spaces', S.savedKey('de', 'auf jeden Fall') === 's:de:auf jeden fall', S.savedKey('de', 'auf jeden Fall'));

console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
