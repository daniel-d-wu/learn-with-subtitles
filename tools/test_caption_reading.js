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
console.log('Caption grouping passed');
