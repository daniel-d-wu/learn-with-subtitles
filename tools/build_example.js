// Makes dashboard/data/example_de.json, the example words of My Words (index.html?example, since v0.36.0): invented videos and saved
// words, written for this page, with the meanings Lomb's own dictionary gives them in English, German and Spanish (the page has no
// dictionary). Never run it on a real export.
//   deno run --allow-read --allow-write tools/build_example.js <example .jsonl> [out .json]
// The example is written by the PM (ops/pm/data/example, not in the repo). Run it again when that file, the dictionary or the levels change.
// What the dictionary lacks or gets wrong there is written by hand in tools/example_meanings_de.json. It stops if a meaning is missing.
// Out: { newest: "2026-12-20", records: [as in an export, saved words with German and Spanish meanings], lines: [text], meanings }
//   newest    the day of the newest video: the page moves all days so that it was yesterday
//   marks     [line number, [[word index, gender]], [[word indexes of a verb]], [{ base, at }], patterns] for "Show" (since v0.46.0), a word that opens and the filter Pattern
//   bases     { "zieht": "ziehen" } for every heard word that is not a base word itself, for a word that opens (since v0.47.0)
//   meanings  [word, line number, English, German, Spanish] for every word that Suggested words can show, at any level
import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/lemma_de.js';
import '../extension/core/lemma_es.js';
import '../extension/core/gloss.js';
import '../extension/core/saved.js';
import '../extension/core/levels.js';
import '../extension/core/reflexive.js';
import '../extension/core/dict.js';
import '../extension/core/preps.js';
import '../extension/core/marks.js';
import '../extension/core/reading.js';
import '../extension/core/meanings.js';
import '../extension/core/my_level.js';
import '../extension/core/suggest.js';
const g = globalThis, [input, output = 'dashboard/data/example_de.json'] = Deno.args;
if (!input) { console.error('usage: build_example.js <example .jsonl> [out .json]'); Deno.exit(1); }
const records = Deno.readTextFileSync(input).split('\n').filter(Boolean).map(l => JSON.parse(l));
if (records.some(r => r.content_id && !String(r.content_id).startsWith('example:'))) { console.error('not an example: it has a real video in it'); Deno.exit(1); }

const cache = new Map();
const file = p => { if (!cache.has(p)) cache.set(p, Deno.readTextFile('extension/dict/' + p).then(JSON.parse)); return cache.get(p); };
const levels = g.LombLevels.create(await file('levels_de.json'), 'de'), dict = g.LombDict.create(file, async () => levels);
const local = g.LombMeanings.create({ dict, translate: async () => null });          // only our dictionary, no machine translation
// As background.js answer() and dashboard_bridge.js lookup() do it; one record with the meanings of all three languages.
async function fieldsOf(word, line, at) {
  const found = await dict.lookup('de', word, line, false, 5);
  if (!found.found) return null;
  // The cards are about the word alone, not "sich unterscheiden": not every verb with sich has a meaning in all three languages.
  const plain = found.uses.filter(u => !u.self);
  if (plain.length) found.uses = plain;
  let out = null;
  for (const to of ['en', 'de', 'es']) {
    const uses = g.LombReading.choose(found.uses, { lang: 'de', word, line, at, keep: g.LombDict.MAX_USES }).uses;
    const r = await local.addTo(Object.assign({}, found, { uses }), 'de', to);
    const f = g.LombSaved.fieldsOf(g.LombSaved.fromOffline(r), to);
    out = Object.assign(out || f, { meanings: Object.assign({}, out && out.meanings, f.meanings) });
  }
  return out;
}
const atOf = (line, form) => g.LombHeard.words(line).findIndex(x => g.LombHeard.wordKey(x) === g.LombHeard.wordKey(form));

const exps = records.filter(r => r.rec === 'exposure'), tracks = {}, saved = records.filter(r => r.rec === 'saved'), known = {};
for (const r of records) if (r.rec === 'track') (tracks[r.content_id] = tracks[r.content_id] || []).push(r);
for (const r of records) if (r.rec === 'known') known[g.LombSuggest.wordKey(r.lang, r.word)] = r;
const newest = exps.map(x => x.watched_on).sort().pop(), now = Date.parse(newest + 'T23:00:00Z') + 864e5;
// Meanings: by hand first (example_meanings_de.json), then the dictionary's. A list per word: [English, German, Spanish].
const hand = JSON.parse(Deno.readTextFileSync('tools/example_meanings_de.json')), used = new Set(), gaps = [];
const take = (part, w) => { if (hand[part][w]) used.add(part + ' ' + w); return hand[part][w] || []; };
const lines = [], lineNo = new Map(), numberOf = l => { if (!lineNo.has(l)) { lineNo.set(l, lines.length); lines.push(l); } return lineNo.get(l); };
const wanted = new Map();
for (const level of g.LombMyLevel.LEVELS) for (const v of g.LombSuggest.forVideos({ exps, tracks, listFor: l => l === 'de' ? levels : null, levelFor: () => level, saved, known, later: {}, now }))
  for (const w of v.words) wanted.set(w.word + '\n' + w.line, w);
const meanings = [];
for (const { word, line, form } of wanted.values()) {
  const f = await fieldsOf(word, line, atOf(line, form)) || { meanings: {} }, [en, de, es] = take('better', word);
  const missing = l => (f.meanings[l] || {}).short || (hand.missing[l][word] ? (used.add('missing ' + word), hand.missing[l][word]) : '');
  const m = [en || f.short_gloss || '', de || missing('de'), es || missing('es')];
  m.forEach((x, i) => { if (!x) gaps.push(['en', 'de', 'es'][i] + ' ' + word); });
  meanings.push([word, numberOf(line), ...m]);
}
for (const s of saved) {
  const f = s.phrase ? null : await fieldsOf(s.text, s.cue_text, atOf(s.cue_text, s.text)), own = take('saved', s.text);
  s.meanings = {};
  ['de', 'es'].forEach((l, i) => {
    const short = own[i] || f && f.meanings[l] && f.meanings[l].short;
    if (short) s.meanings[l] = { short, src: 'dict' }; else gaps.push(l + ' saved ' + s.text);
  });
}
for (const part of ['saved', 'better']) for (const w of Object.keys(hand[part])) if (!used.has(part + ' ' + w)) console.log('not in the example any more:', part, w);
if (gaps.length) { console.error('no meaning:', gaps.join(', ')); Deno.exit(1); }
// What "Show" marks: [line number, genders, verbs in pieces] for every line of the videos and saved words (core/marks.js).
const marker = g.LombMarks.create(dict, async () => levels), marks = [];
for (const line of new Set([...Object.values(tracks).flat().flatMap(r => r.cues.map(c => c[2])), ...saved.flatMap(s => s.cue_text || (s.occurrences || []).map(o => o.cue_text))])) {
  if (!line) continue;
  const m = await marker.line('de', line, !/[.,;:!?…]["”“»«]?\s*$/.test(line));
  const hits = await marker.patterns('de', line, !/[.,;:!?…]["”“»«]?\s*$/.test(line));
  if (m.g.length || m.v.length || m.p.length || hits.length) marks.push([numberOf(line), m.g, m.v, m.p, hits]);
}
const heardWords = new Set();
for (const c of Object.values(tracks).flat().flatMap(r => r.cues)) for (const x of g.LombHeard.tokens(c[2])) { const w = g.LombHeard.wordKey(x.word); heardWords.add(w); if (x.noun !== null) heardWords.add(w + (x.noun ? '#n' : '#l')); }
const found = await marker.bases('de', [...heardWords]), bases = {};
for (const w of [...heardWords].sort()) bases[w] = found[w] || w.replace(/#[nl]$/, '');
for (const w of Object.keys(bases)) if (/#/.test(w) ? bases[w] === bases[w.slice(0, -2)] : false) delete bases[w];
const out = JSON.stringify({ newest, records, lines, meanings, marks, bases });
Deno.writeTextFileSync(output, out + '\n');
console.log(`${exps.length} videos, ${saved.length} saved, ${meanings.length} meanings of suggested words, ${Math.round(out.length / 1024)} KB`);
