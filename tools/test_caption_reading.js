import '../extension/core/sentences.js';
const { toSentences } = globalThis.LombSentences;
const cues = lines => lines.map((t, i) => ({ s: i * 2, e: i * 2 + 2, t }));
function check(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(JSON.stringify({ actual, expected }));
}
const raw = cues(['Hallo!', 'Ich glaube', 'dass wir heute', 'früher gehen', 'wir fahren morgen', '[Musik]']);
raw[3].e = 7;
const before = structuredClone(raw);
const rows = toSentences(raw, 'de');
check(rows.map(r => r.t), ['Hallo!', 'Ich glaube, dass wir heute früher gehen.', 'wir fahren morgen.', '[Musik]']);
check(rows[1], { s: 2, e: 7, t: rows[1].t, from: 1, to: 3 });
check(raw, before);
check(toSentences(cues(['Ich glaube,', 'dass es klappt.', 'Du auch?']), 'de').map(r => r.t),
  ['Ich glaube, dass es klappt.', 'Du auch?']);
check(toSentences(cues(['yo creo', 'que está bien']), 'es')[0].t, 'yo creo que está bien');
check(toSentences(cues(['Heute gehen wir', 'in die Stadt', 'und kaufen Brot']), 'de')[0].t,
  'Heute gehen wir in die Stadt und kaufen Brot');
check(toSentences([], 'de'), []);
const stream = cues(Array(100).fill('wir laufen immer weiter'));
const result = toSentences(stream, 'de');
check(result.map(c => c.t).join(' '), stream.map(c => c.t).join(' '));
check(result.every(c => c.e > c.s && c.t.length <= 100 && c.from <= c.to), true);
check(result.at(-1).e, 200);
check(result[0].whole.includes(result[1].t), true);
const mixed = cues(['Guten Tag.', 'wir haben eine lange Reise hinter uns', 'jetzt geht es weiter']);
check(toSentences(mixed, 'de').map(c => c.t), ['Guten Tag.', 'wir haben eine lange Reise hinter uns.', 'jetzt geht es weiter']);
const paused = cues(['We need to', 'get home']);
paused[0].e = 0.9;
check(toSentences(paused, 'en')[0].t, 'We need to get home');
// In a punctuated track, a sound cue must not split the translation or
// become a separate auto-pause stop. Keep the original cue/time span.
const roof = cues(['Guten Morgen.', 'Das Dach ist aus vergoldetem', '[Musik]', 'Kupfer.', 'Es glänzt.']);
const grouped = toSentences(roof, 'de');
check(grouped.map(c => c.t), ['Guten Morgen.', 'Das Dach ist aus vergoldetem [Musik] Kupfer.', 'Es glänzt.']);
check([grouped[1].from, grouped[1].to, grouped[1].s, grouped[1].e], [1, 3, 2, 8]);
const applause = cues(['Danke.', '[Applaus]', 'Weiter geht es.']);
applause[1].e = applause[2].s = 2.3;
check(toSentences(applause, 'de').map(c => c.t), ['Danke.', '[Applaus] Weiter geht es.']);
// Every piece of a long sentence knows the whole sentence; a short one has none.
const long = 'Mittlerweile gefällt es mir hier wirklich gut, weil die Leute sehr freundlich sind, aber am Anfang war es ein bisschen schwierig für mich.';
const pieces = toSentences([{ s: 0, e: 9, t: long }, { s: 9, e: 12, t: 'Ja, das stimmt wirklich.' }], 'de');
check(pieces.length > 2 && pieces.slice(0, -1).every(c => c.whole === long && c.t.length < long.length), true);
check(pieces.at(-1).whole, undefined);
// Spanish without punctuation (since v0.77.0): a line starts at a clause word, never ends on "los" or "de", and no word is lost.
const spanish = ['ayer fuimos al mercado de la', 'plaza y compramos pan para los', 'vecinos porque mañana viene mi', 'hermana con sus hijos y quiero', 'que todos coman algo rico cuando',
  'lleguen de la estación aunque sea', 'muy tarde pero no tengo que', 'cocinar mucho si mi padre me', 'ayuda con la sopa que siempre', 'hace los domingos en su casa'];
const lines = toSentences(cues(spanish), 'es');
check(lines.map(c => c.t).join(' '), spanish.join(' '));
check(lines.length >= 4 && lines.every(c => c.e > c.s && c.t.length <= 100), true);
check(lines.filter(c => /\s(la|los|mi|de|me|muy|que|cuando|y|sus?)$/.test(c.t)).map(c => c.t), []);
check(lines.slice(1).filter(c => /^(y|porque|que|cuando|aunque|pero|si)\s/.test(c.t)).length >= lines.length - 2, true);
check(lines.some(c => /tengo$/.test(c.t)), false);          // "tengo que" stays together
check(toSentences(cues(spanish), 'es-419').map(c => c.t), lines.map(c => c.t));
// A pause ends the sentence, also after a word that often goes on ("no", "todo") and before "entonces", "si" or "que".
const more = ['todas las noches', 'con la ventana abierta', 'y la radio puesta', 'hasta las tres'];
const withPause = (a, b, lang) => toSentences([{ s: 0, e: 2, t: a }, ...[b, ...more].map((t, i) => ({ s: 3.6 + i * 2, e: 5.6 + i * 2, t }))], lang)[0].t;
for (const a of ['creo que no', 'pues eso es todo', 'mi abuela ya está', 'dice que ya voy']) check(withPause(a, 'mi vecino canta fatal', 'es'), a + '.');
for (const b of ['entonces lavamos todo fuera', 'luego llovió mucho', 'además hacía frío', 'si quieres te ayudo', 'como siempre llegó tarde', 'que descanses mucho']) check(withPause('se rompió la lavadora', b, 'es'), 'se rompió la lavadora.');
check(withPause('compramos pan para los', 'vecinos de arriba', 'es').startsWith('compramos pan para los vecinos'), true);
check(withPause('der Drucker geht wieder', 'E-Mails lese ich später', 'de'), 'der Drucker geht wieder.');
check(withPause('the printer works again', "y'all can come back in", 'en'), 'the printer works again.');
// "que" stays with every form of "tener".
for (const w of ['tendría', 'tengamos', 'tuviera', 'tenido', 'habría', 'tienes']) {
  const t = toSentences(cues(['ella me contó con calma toda la', `historia y al final ${w} que`, 'arreglar pronto la puerta del', 'garaje de su prima la mayor', 'delante de la casa vieja']), 'es').map(c => c.t);
  check(t.filter(x => x.startsWith('que') || x.endsWith(' ' + w)), []);
}
// A line of 45 letters isn't closed before "que", "y" or "o" that go on with the same phrase.
const rest = ['la semana que viene', 'sin decir nada a nadie', 'delante de la casa vieja'];
for (const [x, y] of [['mañana por la tarde mis primos y mi vecina puede', 'que lleguen a la fiesta'], ['el panadero de la esquina nos saluda cada vez', 'que pasamos por delante'], ['en aquella caja tan vieja había más de veinte', 'y cinco cartas antiguas'], ['en la tienda del centro venden manzanas verdes', 'o rojas de su huerta']])
  check(toSentences(cues([x, y, ...rest]), 'es')[0].t.startsWith(x + ' ' + y.split(' ')[0]), true);
// "y que", "pero que": the line ends before both, not between them.
for (const w of ['y', 'pero', 'aunque']) {
  const t = toSentences(cues(['la directora dijo que el jardinero', `está bastante cansado ${w} que no`, 'piensa volver a cortar el césped', 'de la escuela hasta el verano', 'por culpa del calor']), 'es').map(c => c.t);
  check(t.filter(x => x.endsWith(' ' + w)), []);
}
// A real pause ends a sentence after "para" (parar) and "sobre" (the envelope) too.
for (const x of ['esa niña corre y no para', 'el dinero estaba dentro del sobre', 'eso depende mucho según']) check(withPause(x, 'mi vecino canta fatal', 'es'), x + '.');
// All frequent words: before a real pause every one ends the sentence, except those that can't stand last.
{
  const list = JSON.parse(await Deno.readTextFile(new URL('../extension/dict/levels_es.json', import.meta.url))), words = new Set();
  for (const k of ['bases', 'forms']) for (const w of (Array.isArray(list[k]) ? list[k].flat(3) : Object.keys(list[k])).join(' ').split(/[^\p{L}]+/u)) if (w && w === w.toLowerCase() && words.size < 6000) words.add(w);
  for (const w of ['nuestra', 'nuestro', 'tienda', 'para', 'sobre', 'eres', 'todo', 'hay']) words.add(w);
  const held = [...words].filter(w => ['mi vecino canta fatal', 'que descanses mucho hoy'].some(n => withPause('esa cosa vieja ' + w, n, 'es') !== 'esa cosa vieja ' + w + '.'));
  const cannot = 'el la los las un lo al del de a en con por sin hasta desde hacia y e o u ni que mi mis su sus cada muy tan me te se le les algún ningún gran buen primer tercer'.split(' ');
  check(words.size > 5000, true);
  check(held.filter(w => !cannot.includes(w)), []);
}
// "más o menos" stays in one piece, with and without punctuation.
for (const x of ['La obra en la calle de al lado de mi casa suele durar tres horas y media más o menos si no hay obras en la plaza grande del pueblo.', 'el camino hasta la casa de mis abuelos en la montaña dura dos horas y cuarto más o menos cuando no nieva y nadie se pierde por el bosque'])
  check(toSentences([{ s: 0, e: 12, t: x }], 'es').some(l => /(más|o)$/.test(l.t)), false);
console.log('Caption grouping passed');
