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
console.log('Caption grouping passed');
