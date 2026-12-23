// Spoken language for the translation line (core/spoken.js, core/spoken_de.js, `whole` in core/sentences.js; since v0.34.0).
// Run: deno run --allow-read tools/test_spoken.js
import '../extension/core/sentences.js';
import '../extension/core/spoken_de.js';
import '../extension/core/spoken.js';
const S = globalThis.LombSpoken, Q = globalThis.LombSentences;
let ok = 0, bad = 0;
const check = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log(`FAIL ${name}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`); } };
const clean = (t, w, l = 'de') => check(`clean: ${t}`, S.clean(l, t), w);
const plain = (t, w) => check(`plain: ${t}`, S.plainWords('de', t), w);
const plan = (t, w, to = 'en') => check(`plan ${to}: ${t}`, S.plan('de', to, t).map(x => x.done ? '=' + x.done : x.text), w);

clean('Äh, und dann sieht man alles.', 'Und dann sieht man alles.');
clean('den Lend äh Hafen, Minimundus, äh die Altstadt', 'den Lend Hafen, Minimundus, die Altstadt');
clean('Das ist, ähm, schön.', 'Das ist, schön.');
clean('Ich ich weiß es nicht.', 'Ich weiß es nicht.');
clean('Wir waren in der in der Stadt.', 'Wir waren in der Stadt.');
clean('Das ist sehr sehr gut.', 'Das ist sehr sehr gut.');
clean('Leute, die die Stadt kennen', 'Leute, die die Stadt kennen');
clean('Er kommt aus Baden Baden.', 'Er kommt aus Baden Baden.');
clean('Mhm.', 'Mhm.');
clean('Ähm …', 'Ähm …');
clean('Das kostet 3,50 Euro.', 'Das kostet 3,50 Euro.');
clean('Die Ähre ist reif, ehrlich.', 'Die Ähre ist reif, ehrlich.');
clean('Eh, em, no lo sé.', 'Eh, no lo sé.', 'es');
clean('Bonjour euh  toi.', 'Bonjour euh toi.', 'fr');
plain("Da gibt's einfach zwei Ecken.", 'Da gibt es einfach zwei Ecken.');
plain('Das ist schön, oder?', 'Das ist schön, nicht wahr?');
plain('Kaffee oder Tee?', 'Kaffee oder Tee?');
plain('Das ist halt so.', 'Das ist so.');
plain('Ich halt das nicht aus.', 'Ich halt das nicht aus.');
plain('Das kommt drauf an, ob es regnet.', 'Das hängt davon ab, ob es regnet.');
plain('Das ist mir wurst, ehrlich.', 'Das ist mir egal, ehrlich.');
plain('Ich hab keinen Bock auf Schule.', 'Ich hab keine Lust auf Schule.');
plain('Der Bock auf der Wiese', 'Der Bock auf der Wiese');
plain('Hast du Bock auf Pizza?', 'Hast du Lust auf Pizza?');
plain('Das Wasser im Eimer', 'Das Wasser im Eimer');
plain('Alles in Butter anbraten.', 'Alles in Butter anbraten.');
plain("Und los geht's!", 'Und es geht los!');
clean('Ja. Hm.', 'Ja.');
clean('Ja. Äh, in Klagenfurt die Altstadt.', 'Ja. In Klagenfurt die Altstadt.');
clean("Jetzt geht's. Ähm, ich bin hier.", "Jetzt geht's. Ich bin hier.");
clean('Ja. Äh, ähm, gut.', 'Ja. Gut.');
clean('Eine keine keine Wohnung keine Wohnung.', 'Eine keine Wohnung.');
clean('Los EE. UU. miden 5 mm.', 'Los EE. UU. miden 5 mm.', 'es');
plain('Kannste mir helfen?', 'Kannst du mir helfen?');
plain("Peter's Auto", "Peter's Auto");
plan('Kommt drauf an.', ['=It depends.']);
plan('Ja, genau.', ['=Yes, exactly.']);
plan('Kommt drauf an.', ['=Depende.'], 'es');
plan('Echt?', ['=Really?']);
plan('Echt?', ['=¿En serio?'], 'es');
plan('Echt.', ['Echt.']);
plan('Keine Ahnung! Wir fahren morgen.', ['=No idea!', 'Wir fahren morgen.']);
plan('Wir fahren morgen. Es regnet.', ['Wir fahren morgen. Es regnet.']);
plan('Bitte.', ['Bitte.']);
plan('Genau.', ['Genau.'], 'fr');
plan('Ach so, ich weiß nicht.', ["=Oh, I see, I don't know."]);

// the list itself
const rows = globalThis.LombSpokenDe.split('\n').map(l => l.trim()).filter(Boolean).map(l => l.split('|').map(x => x.trim()));
check('list: 3 or 4 columns, small letters', rows.filter(r => r.length < 3 || r.length > 4 || r[0] !== r[0].toLowerCase()), []);
check('list: English and Spanish together, or only plain German', rows.filter(r => !!r[1] !== !!r[2] || (!r[1] && !r[3])), []);
check('list: nothing twice', rows.map(r => r[0]).filter((x, i, a) => a.indexOf(x) !== i), []);
check('list: Spanish questions open with ¿', rows.filter(r => r[0].endsWith('?') !== r[2].startsWith('¿')).map(r => r[0]), []);

// a piece of a long sentence knows the whole one
const long = 'Mittlerweile gefällt es mir hier wirklich gut, weil die Leute sehr freundlich sind, aber am Anfang war es ein bisschen schwierig für mich.';
const cues = Q.toSentences([{ s: 0, e: 9, t: long }, { s: 9, e: 12, t: 'Ja, das stimmt wirklich.' }]);
check('sentences: every piece has the whole sentence', cues.length > 2 && cues.slice(0, -1).every(c => c.whole === long && c.t.length < long.length), true);
check('sentences: a short sentence has none', cues.at(-1).whole, undefined);
console.log(`${ok} passed, ${bad} failed`);
if (bad) Deno.exit(1);
