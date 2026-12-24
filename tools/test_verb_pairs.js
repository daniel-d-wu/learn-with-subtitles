import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
const dict = LombDict.create(async path => JSON.parse(await Deno.readTextFile('extension/dict/' + path)));
async function test(line, pair, base) {
  const words = LombHeard.words(line);
  for (const [i, word] of words.entries()) {
    const result = await dict.lookup('de', word, line, false, 5, i);
    const use = result.uses?.[0];
    if (pair.includes(i)) {
      const res = LombSaved.fromOffline(result);
      if (String(use.pair) !== String(pair) || res.lemma !== base || !res.short ||
          result.uses.length !== 1 || (base === 'aushalten' && !res.short.includes('stand'))) {
        throw Error(JSON.stringify({ line, word, use }));
      }
    } else if (use?.pair) throw Error('False match: ' + line + ' / ' + word);
  }
}
await test('Ich halte das nicht aus.', [1, 4], 'aushalten');
await test('Das hält er aus!', [1, 3], 'aushalten');
await test('Hielt sie das aus?', [0, 3], 'aushalten');
await test('Er ruft mich an.', [1, 3], 'anrufen');
await test('Ich stehe früh auf.', [1, 3], 'aufstehen');
await test('Ich halte das Glas, aber ich halte es aus.', [6, 8], 'aushalten');
await test('Ich halte das aus und gehe.', [1, 3], 'aushalten');
await test('Er kommt aus Berlin.', []);
await test('Ich halte das Glas. Aus Berlin.', []);
await test('Ich muss das aushalten.', []);
await test('Das Haus ist aus Holz.', []);
console.log('German verb pairs passed');
