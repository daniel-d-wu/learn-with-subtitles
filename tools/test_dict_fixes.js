// Checks the German word box on everyday words: the first meaning shown must be the one people mean (extension/dict/fixes_de.json,
// core/dict.js, core/reading.js), looked up as the extension does it (background.js answer()), without an English subtitle line.
// It checks what is shown, not where it comes from: run it as it is after changing the dictionary behind it.
//   deno run --allow-read tools/test_dict_fixes.js [dict dir, default extension/dict]
import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/lemma_de.js';
import '../extension/core/lemma_es.js';
import '../extension/core/levels.js';
import '../extension/core/dict.js';
import '../extension/core/reading.js';

const dir = Deno.args[0] || 'extension/dict', cache = new Map();
const file = p => { if (!cache.has(p)) cache.set(p, Deno.readTextFile(`${dir}/${p}`).then(JSON.parse)); return cache.get(p); };
const L = globalThis.LombLevels.create(await file('levels_de.json')), D = globalThis.LombDict.create(file, async () => L), R = globalThis.LombReading;
let ok = 0, bad = 0;
const check = (name, good, got) => { if (good) ok++; else { bad++; console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + got)); } };

const LS = globalThis.LombLevels.create(await file('levels_es.json')), DS = globalThis.LombDict.create(file, async () => LS);
async function first(word, line, d = D, lang = 'de') {
  const r = await d.lookup(lang, word, line, false, 5);
  return r.found ? R.choose(r.uses, { lang, word, line, keep: 3 }).uses[0] : null;
}
// [word, line, a word its first meaning must have, its base word (if it is a form)]
const WORDS = [
  ['hast', 'Was hast du gesagt?', 'have', 'haben'], ['eine', 'Das ist eine gute Idee.', 'a', 'ein'], ['einen', 'Ich habe einen Hund.', 'a', 'ein'], ['ein', 'Das ist ein Hund.', 'a'],
  ['uns', 'Er hat uns gesehen.', 'us', 'wir'], ['mir', 'Kannst du mir helfen?', 'me', 'ich'], ['mich', 'Er kennt mich.', 'me', 'ich'], ['dir', 'Ich helfe dir.', 'you', 'du'],
  ['ihm', 'Ich helfe ihm.', 'him', 'er'], ['ihn', 'Ich kenne ihn.', 'him', 'er'], ['ihnen', 'Ich helfe ihnen.', 'them', 'sie'], ['Ihnen', 'Kann ich Ihnen helfen?', 'formal', 'Sie'],
  ['meine', 'Das ist meine Mutter.', 'my', 'mein'], ['deine', 'Ist das deine Tasche?', 'your', 'dein'], ['unsere', 'Das sind unsere Kinder.', 'our', 'unser'], ['ihre', 'Sie sucht ihre Tasche.', 'her', 'ihr'], ['seine', 'Er sucht seine Tasche.', 'his', 'sein'],
  ['paar', 'Ich war ein paar Tage weg.', 'few'], ['alle', 'Wir sind alle hier.', 'all'], ['wollen', 'Wir wollen nach Hause gehen.', 'want'], ['aus', 'Ich komme aus Berlin.', 'from'],
  ['das', 'Das Auto steht vor dem Haus und das Kind spielt.', 'the'], ['den', 'Ich sehe den Mann.', 'the'], ['den', 'Ich sehe den alten Mann.', 'the'], ['das', 'Ich finde, das ist gut.', 'that'], ['den', 'Ja, den kenne ich.', 'that'],
  ['gerade', 'Ich esse gerade.', 'just'], ['wirklich', 'Das ist wirklich gut.', 'really'], ['natürlich', 'Ich komme natürlich mit dir.', 'course'], ['gar', 'Das ist gar nicht schlecht.', 'at'], ['endlich', 'Wir sind endlich da.', 'finally'],
  ['nämlich', 'Ich habe nämlich keine Zeit.', 'because'], ['früher', 'Das war früher anders.', 'earlier'], ['lieber', 'Ich trinke lieber Tee.', 'rather'], ['führt', 'Der Weg führt nach Berlin.', 'lead', 'führen'], ['gehört', 'Das gehört mir.', 'belong', 'gehören'],
  ['Platz', 'Hier ist noch ein Platz frei.', 'seat'], ['Bild', 'Das ist ein schönes Bild.', 'picture'], ['Grund', 'Es gibt keinen Grund.', 'reason'], ['dein', 'Ist das dein Hund?', 'your'], ['ob', 'Ich weiß nicht, ob er kommt.', 'whether'],
  ['als', 'Er ist größer als ich.', 'than'], ['schwer', 'Das ist schwer.', 'difficult'], ['lassen', 'Wir lassen ihn schlafen.', 'let'], ['verstehen', 'Ich kann dich nicht verstehen.', 'understand'], ['Rolle', 'Das spielt keine Rolle.', 'role'],
  ['nächsten', 'Wir fahren am nächsten Tag.', 'next'], ['anderen', 'Das sagen die anderen Leute.', 'other'], ['zur', 'Ich gehe zur Schule.', 'to'], ['vom', 'Er kommt vom Arzt.', 'from'], ['Bayern', 'Wir wohnen in Bayern.', 'bavaria'],
];
for (const [word, line, want, base] of WORDS) {
  const u = await first(word, line), has = u && new RegExp(`(^|[^a-z])${want}($|[^a-z])`, 'i').test(u.gloss);
  check(`${word} (${line}) should say "${want}"`, has && (!base || u.base === base), u ? `${u.base ? u.base + ': ' : ''}${u.gloss}` : 'not found');
}

// At the start of a sentence every word is capitalized: not the noun (since v0.41.0).
for (const [word, line, pos] of [['Wegen', 'Wegen des Wetters bleiben wir hier.', 'preposition'], ['Trotz', 'Trotz des Regens gehen wir raus.', 'preposition'], ['Statt', 'Statt Kaffee trinke ich Tee.', 'preposition'],
  ['Dank', 'Dank meiner Mutter habe ich ein Auto.', 'preposition'], ['Schau', 'Schau mal, da ist er!', 'verb'], ['Eher', 'Eher nicht, glaube ich.', 'adverb'], ['Gerade', 'Gerade im Winter ist es schön.', 'adverb'], ['Mitten', 'Mitten in der Nacht klingelte es.', 'adverb'],
  ['Dank', 'Vielen Dank!', 'noun'], ['Trotz', 'Das macht er nur aus Trotz.', 'noun'], ['Wegen', 'Auf allen Wegen liegt Schnee.', 'noun'], ['Böse', 'Das Böse gewinnt nie.', 'noun'],
  ['gespannt', 'Ich bin gespannt, was passiert.', 'adjective'], ['aufgeregt', 'Ich bin total aufgeregt.', 'adjective'], ['geeignet', 'Das ist nicht geeignet.', 'adjective'], ['eh', 'Das weiß ich eh.', 'adverb'], ['solange', 'Solange du hier bist, ist alles gut.', 'conjunction'], ['erklärt', 'Sie hat mir alles erklärt.', 'verb']]) {
  const u = await first(word, line); check(`${word} (${line}) is a ${pos}`, u && u.pos === pos, u && u.pos);
}
// The plural of a common noun before a rare noun spelled like it, anywhere in a sentence; the rare one still comes after it (since v0.83.0).
for (const [w, line, base, next] of [['Finken', 'Im Garten sitzen zwei Finken.', 'Fink', 'slipper'], ['Boxen', 'Die Boxen sind zu laut.', 'Box', 'boxing'], ['Gräber', 'Gräber aus alter Zeit', 'Grab', 'digger'], ['Karten', 'Ich habe zwei Karten.', 'Karte', '']]) {
  const l = (await D.lookup('de', w, line)).uses.filter(u => u.pos === 'noun'); check(`${w} is the plural of ${base}`, l[0].base === base && l[0].tag === 'plural' && (next ? l[1] && l[1].gloss.includes(next) : l.length === 1), l.map(u => u.gloss));
}
// But not after an article that is for one thing (since v0.83.0): the main meaning is that of the line.
for (const [w, line, many] of [['Boxen', 'Ich gehe zum Boxen.', 0], ['Boxen', 'Er liebt das Boxen.', 0], ['Boxen', 'Boxen ist gesund.', 0], ['Boxen', 'Der Ton der Boxen ist gut.', 1], ['Boxen', 'Die Musik kommt aus den Boxen.', 1], ['Boxen', 'Ich habe zwei Boxen gekauft.', 1],
  ['Fächer', 'Sie kauft einen Fächer.', 0], ['Fächer', 'Der Fächer ist schön.', 0], ['Fächer', 'Ist der Fächer teuer?', 0], ['Fächer', 'Sie nimmt den roten Fächer.', 0], ['Fächer', 'Mein alter Fächer ist kaputt.', 0], ['Fächer', 'Meine Fächer sind schwer.', 1],
  ['Fächer', 'Die Zahl der Fächer steigt.', 1], ['Fächer', 'Das ist eines der schweren Fächer.', 1], ['Platten', 'Wir hatten unterwegs einen Platten.', 0], ['Platten', 'Ich muss den Platten flicken.', 0], ['Platten', 'Auf den Platten steht Staub.', 1],
  ['Platten', 'Er sammelt alte Platten.', 1], ['Platten', 'Ein paar Platten fehlen.', 1], ['Häfen', 'Das Boot liegt in einem der Häfen.', 1]]) {
  const u = await first(w, line); check(`${w} (${line}) is ${many ? 'several' : 'one'}`, u && (u.tag === 'plural') === !!many, u && u.gloss);
}
for (const [w, line, want] of [['einiger', 'Nach einiger Zeit ging er.', 'some'], ['uncool', 'Das ist uncool.', 'not cool'], ['ungeplante', 'Eine ungeplante Pause', 'unplanned'], ['Unpünktlichkeit', 'Seine Unpünktlichkeit nervt.', 'lateness'], ['deshalb', 'Deshalb bleibe ich.', 'therefore']]) {
  const u = await first(w, line); check(`${w}: ${want}`, u && u.gloss.includes(want), u && u.gloss);
}
// Spanish
for (const [word, line, pos, want] of [['cara', 'La falda es muy cara.', 'adjective', 'expensive'], ['cara', 'Tienes la cara roja.', 'noun', 'face'], ['dado', 'Me ha dado un beso.', 'verb', 'give'], ['dado', 'El dado es rojo.', 'noun', 'dice'],
  ['solo', 'Solo quiero dormir.', 'adverb', 'only'], ['cuenta', '¿Nos trae la cuenta, por favor?', 'noun', 'bill'], ['cuenta', 'Mi abuela me cuenta historias.', 'verb', 'tell'], ['bajo', 'Mi hermano es muy bajo.', 'adjective', 'short']]) {
  const u = await first(word, line, DS, 'es'); check(`${word} (${line}) is a ${pos}: ${want}`, u && u.pos === pos && u.gloss.includes(want), u && u.pos + ' ' + u.gloss);
}
// Words that every JavaScript object also knows (qa's finding, since v0.45.1)
for (const [w, line, want] of [['constructor', 'El constructor trabaja mucho.', 'constructor'], ['valueOf', 'valueOf', null], ['toString', 'toString', null], ['__proto__', '__proto__', null]]) {
  let got = null, error = ''; try { const r = await DS.lookup('es', w, line, false, 5); got = r && r.uses && r.uses[0] ? r.uses[0].gloss : null; } catch (e) { error = e.message; }
  check(`Spanish "${w}": ${want || 'nothing, and no error'}`, !error && (want ? String(got).includes(want) : !got), error || got);
}
check('German "constructor": no error', !(await D.lookup('de', 'constructor', 'constructor', false, 5).then(() => null, e => e)));
const fs = await file('fixes_es.json');
for (const [k, v] of Object.entries(fs.first)) check(`Spanish first "${k}"`, ((await DS.probe('es', k)) || []).some(u => u[1] === v), v);
for (const k of Object.keys(fs.meanings)) { const [w, pos] = k.split(' '); check(`Spanish meanings "${k}"`, ((await DS.probe('es', w)) || []).some(u => u[0] === w && u[1] === pos && u[2] === fs.meanings[k])); }

// The corrections file: every part is well-formed and names something that is there.
const fx = await file('fixes_de.json'), POS = new Set('noun verb adjective adverb name pronoun preposition conjunction interjection determiner article numeral particle phrase contraction postposition'.split(' '));
const bare = globalThis.LombDict.create(p => p.startsWith('fixes_') ? Promise.reject(new Error('left out')) : file(p), async () => L);
for (const [k, m] of Object.entries(fx.meanings)) {
  const [w, pos] = k.split(' '), there = ((await bare.probe('de', w)) || []).some(u => u[0] === w && u[1] === pos && u[2]);
  check(`meanings "${k}"`, POS.has(pos) && there && m && m.length <= 48, there ? m : 'no such entry in the dictionary: the correction does nothing');
}
for (const [k, l] of Object.entries(fx.readings)) check(`readings "${k}"`, k === k.toLowerCase() && l.length && l.every(u => u[0].toLowerCase() === k && POS.has(u[1]) && (u[2] || u[4])));
for (const [k, v] of Object.entries(fx.first)) check(`first "${k}"`, k === k.toLowerCase() && ((await D.probe('de', k)) || []).some(u => u[1] === v.split(' ')[0] && (!v.split(' ')[1] || u[4] === v.split(' ')[1])), v);
for (const [k, v] of Object.entries(fx.hide)) check(`hide "${k}"`, k === k.toLowerCase() && v.every(p => { const [pos, one, more] = p.split(" "); return POS.has(pos) && (one === undefined || pos === "noun" && /^([mfn]|own)$/.test(one)) && more === undefined; }) && ((await D.probe('de', k)) || []).length > 0);
// Another dictionary, or none of our corrections: the word box still works, and the corrections do not depend on the data behind them.
check('works without the corrections file', (await first('Haus', 'Das ist ein Haus.', bare)).gloss.startsWith('house'));
const other = globalThis.LombDict.create(async p => p === 'de/index.json' ? { chunks: ['a'] } : p === 'de/000.json' ? { platz: [['Platz', 'noun', 'plaza', ['plaza'], 0, 0, 'm']], haus: [['Haus', 'noun', 'building', ['building'], 0, 0, 'n']] } : file(p), async () => L);
check('another dictionary: our correction wins', (await first('Platz', 'Hier ist ein Platz.', other)).gloss === fx.meanings['Platz noun']);
check('another dictionary: its own meaning where we have none', (await first('Haus', 'Hier ist ein Haus.', other)).gloss === 'building');
check('the level list counts führt for führen', L.baseOf('führt') === 'führen' && L.baseOf('fährt') === 'fahren');
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
