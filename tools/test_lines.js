// deno run --allow-read tools/test_lines.js
// The whole sentence around a heard line (dashboard/lines.js), and the plural of words made of two parts (dashboard/family.js).
for (const p of ['extension/core/heard', 'extension/core/sentences', 'dashboard/lines', 'dashboard/family', 'dashboard/forms_bar']) await import('../' + p + '.js');
const { clean, join, find, cut } = globalThis.LombLines;
let n = 0;
const check = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw Error(what + ': ' + JSON.stringify(got) + ' expected ' + JSON.stringify(want)); n++; };

for (const [old, want] of [
  ['Ich habe, äh, den Koffer', 'Ich habe, den Koffer'], ['Ähm, das ist gut.', 'das ist gut.'], ['[Musik] Hallo [Applaus] zusammen', 'Hallo zusammen'], ['Das war es [Musik].', 'Das war es.'],
  ['Er fährt ♪ nach  Hause', 'Er fährt nach Hause'], ['Die Nähmaschine, die Ähre', 'Die Nähmaschine, die Ähre'], ['ähm', ''], ['Das ist ähm gut', 'Das ist gut'],
]) check('clean ' + old, clean(old).text, want);

const track = (...lines) => ({ lang: 'de', cues: lines.map((t, i) => [i * 2, i * 2 + 1.9, t]) });
const ref = (tr, i, at = '2026-01-01') => ({ text: tr.cues[i][2], s: tr.cues[i][0], i, at, x: { content_id: 'v', ext_ver: '0.90.0' }, track: tr });
const collect = (refs, base, more = {}) => LombFamily.collect({ lang: 'de', base, noun: true, refs, baseOf: w => w, marksOf: () => [], ...more }).forms.map(f => [f.text, f.n, f.lines.map(l => l.text)]);

// An article in one caption, its noun in the next.
const split = track('Gestern habe ich endlich den', 'Koffer gepackt. Der Koffer', 'war, äh, schwer.');
const both = join([ref(split, 1)], 'de');
check('one caption in two sentences', both.map(r => r.text), ['Gestern habe ich endlich den Koffer gepackt.', 'Der Koffer war, schwer.']);
check('each place counts once', collect(both, 'koffer').map(f => [f[0], f[1], f[2].length]), [['Koffer', 2, 2]]);
// The same word twice in one sentence, in two captions: two times heard, one sentence. Only one of them heard: one time.
const twice = track('Der Hund bellt und', 'der andere Hund schläft.');
check('two captions of one sentence', collect(join([ref(twice, 0), ref(twice, 1)], 'de'), 'hund'), [['Hund', 2, ['Der Hund bellt und der andere Hund schläft.']]]);
check('only what was heard counts', collect(join([ref(twice, 1)], 'de'), 'hund'), [['Hund', 1, ['Der Hund bellt und der andere Hund schläft.']]]);
check('another day counts again', collect(join([ref(twice, 1), ref(twice, 1, '2026-01-02')], 'de'), 'hund')[0][1], 2);
check('the link stays at the caption with the word', join([ref(twice, 1)], 'de')[0].s, 2);
check('a line without a track stays', join([{ text: 'Der Hund', at: '' }], 'de')[0].text, 'Der Hund');
// A verb in two pieces, over two captions.
const verb = track('Wir ziehen nächste Woche', 'mit allen Möbeln um.');
check('split verb', LombFamily.collect({ lang: 'de', base: 'umziehen', noun: false, refs: join([ref(verb, 0)], 'de'), baseOf: w => w, marksOf: () => [{ base: 'umziehen', at: [1, 7] }] }).forms.map(f => [f.text, f.n]), [['ziehen um', 1]]);

// A saved line finds its sentence; its hits move along.
const saved = find([split], { text: 'Koffer gepackt.', s: 2, hits: [0] }, 'de');
check('saved line', [saved.text, saved.hits], ['Gestern habe ich endlich den Koffer gepackt.', [5]]);
const other = find([split], { text: 'Der äh Zug [Musik] fährt', s: 2, hits: [2] }, 'de');
const end = find([split], { text: 'Koffer gepackt. Der Koffer', s: 2, hits: [3] }, 'de'), start = find([split], { text: 'Koffer gepackt. Der Koffer', s: 2, word: 'Koffer' }, 'de');
check('a line with the end of one sentence and the start of the next', [end.text, end.hits, start.text], ['Der Koffer war, schwer.', [1], 'Gestern habe ich endlich den Koffer gepackt.']);
check('not in the captions: cleaned', [other.text, other.hits], ['Der Zug fährt', [1]]);
check('no captions', find(undefined, { text: 'Der Zug', hits: [1] }, 'de').hits, [1]);
check('the same words far away', find([track(...Array(60).fill('Ja.'), 'Hier ist der Zug.')], { text: 'der Zug', s: 0, hits: [1] }, 'de').text, 'der Zug');
check('a saved filler stays as it is', find([], { text: 'Das ist äh gut', hits: [2] }, 'de').text, 'Das ist äh gut');

// Too long: cut at a space, always with the word.
const long = 'eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig';
for (const w of long.split(' ')) for (const max of [30, 56, 80]) {
  const at = long.search(new RegExp('\\b' + w + '\\b', 'u')), a = at < 0 ? long.indexOf(w) : at, [from, to] = cut(long, [[a, a + w.length]], max), s = long.slice(from, to);
  if (!s.includes(w) || to - from > max || from && long[from - 1] !== ' ' || to < long.length && long[to] !== ' ') throw Error('cut ' + w + ' ' + max + ': ' + s);
  n++;
}

// The plural: from the dictionary, and for a word it lacks from the last part.
const genders = JSON.parse(Deno.readTextFileSync('dashboard/data/genders_de.json')).words, data = JSON.parse(Deno.readTextFileSync('dashboard/data/bar_de.json'));
const levels = JSON.parse(Deno.readTextFileSync('dashboard/data/levels_de.json')), ranks = new Set([...Object.keys(levels.bases).map(x => x.toLowerCase()), ...Object.keys(levels.forms)]);
const has = Object.hasOwn, same = new Set(data.same), none = new Set(data.none.split(' ')), tails = new Set(data.tails.split(' ')), list = {};
for (const [k, v] of Object.entries(genders)) { const m = v.match(/\+([^?]+)/); if (m) (list[m[1].toLowerCase()] ??= []).push(k); }
for (const [w, want] of [['schirmmütze', 'schirmmützen'], ['sandbank', 'sandbänke'], ['hypothekenbank', 'hypothekenbanken'], ['gartenstuhl', undefined], ['abendblatt', 'abendblätter']]) check('dictionary: ' + w, data.made[w], want);
for (const w of ['datenschutz', 'umweltschutz', 'klimaschutz', 'wohlstand', 'sonnenschein', 'eifersucht', 'langeweile']) check('no plural: ' + w, [none.has(w), has(data.made, w), has(list, w)], [true, false, false]);
check('none of them has both', Object.keys(data.made).filter(w => none.has(w)), []);
const genderOf = w => has(genders, w) ? genders[w].replace('?', '') : '', listed = w => LombFamily.plurals(w, has(list, w) ? list[w] : []);
const fixed = w => has(data.pl, w) ? [data.pl[w]] : has(data.made, w) ? [data.made[w]] : same.has(w) ? [w] : listed(w);
const plural = (base, gender) => LombFamily.compoundPlural({ base, gender, genderOf, rarely: w => tails.has(w) || none.has(w), pluralsOf: w => { const all = listed(w); return all.length > 1 ? all : fixed(w); }, known: w => has(genders, w) || ranks.has(w) });
for (const [w, g, want] of [['gartenstuhl', 'm', 'gartenstühle'], ['küchenfenster', 'n', 'küchenfenster'], ['holzregal', 'n', 'holzregale'], ['gartenbank', 'f', ''], ['insektenschutz', 'm', ''], ['gartenwasser', 'n', ''],
  ['gartenstuhl', 'f', ''], ['hunger', 'm', ''], ['stuhl', 'm', '']]) check('plural of ' + w, plural(w, g), want);
const nouns = Object.keys(genders).filter(k => /^[mfn]\??$/.test(genders[k])), before = nouns.filter(k => has(data.pl, k) || same.has(k) || listed(k).length), gained = nouns.filter(k => !before.includes(k) && has(data.made, k));
console.log(`${n} checks ok. German nouns with a plural: ${before.length} of ${nouns.length} before, ${before.length + gained.length} now; ${nouns.filter(k => none.has(k)).length} have none`);
if (Deno.args[0]) Deno.writeTextFileSync(Deno.args[0], gained.map(k => k + '\t' + data.made[k]).join('\n'));
