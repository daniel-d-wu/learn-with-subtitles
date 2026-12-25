import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/lemma_de.js';
import '../extension/core/dict.js';
import '../extension/core/saved.js';
import '../extension/core/gloss.js';
import '../extension/core/reading.js';
const dict = LombDict.create(async path => JSON.parse(await Deno.readTextFile('extension/dict/' + path)));
async function test(line, pair, base, continues = false) {
  const words = LombHeard.words(line);
  for (const [i, word] of words.entries()) {
    const result = await dict.lookup('de', word, line, false, 5, i, continues);
    const own = (await dict.lookup('de', word, '', false, 5)).uses?.[0];
    if (own && !result.uses.some(u => !u.pair && u.gloss === own.gloss) &&
        (pair.includes(i) || i === words.length - 1)) throw Error('Missing ordinary meaning: ' + line + ' / ' + word);
    const use = result.uses?.[0];
    if (pair.includes(i)) {
      const ranked = LombReading.choose(result.uses, { lang: 'de', line, word, at: i, keep: 3 });
      const res = LombSaved.fromOffline({ ...result, uses: ranked.uses });
      const saved = LombSaved.fieldsOf(res, 'en');
      if (saved.base !== base || saved.verb !== base || /^with/.test(saved.form_tag || '') || LombSaved.piecesOf(res, words).text !== pair.map(i => words[i]).join(' ')) throw Error('Wrong saved hint: ' + line);
      if (String(use.pair) !== String(pair) || res.lemma !== base || !res.short ||
          result.uses.length < 2 || (base === 'aushalten' && !res.short.includes('stand'))) {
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
await test('Er kommt aus', [], null, true);
await test('Hast du heute Zeit um', [], null, true);
await test('Sie ist gestern gekommen um', []);
await test('Sie hat es gemacht mit', []);
await test('Er will gehen und macht das Licht aus.', [4, 7], 'ausmachen');
await test('Er macht die Tür auf und geht.', [1, 4], 'aufmachen', true);
await test('Ich rufe dich morgen an, wenn ich Zeit habe.', [1, 4], 'anrufen');
await test('Wir halten das aus.', [1, 3], 'aushalten');
await test('Er kommt aus', [1, 2], 'auskommen');
console.log('German verb pairs passed');
