// deno run --allow-read --allow-write=dashboard/data tools/build_plurals.js <kaikki German .jsonl.gz>
// Run after build_bar.js. Adds to dashboard/data/bar_de.json what the dictionary itself says about the plural of a noun (since v0.90.0), for the nouns
// whose plural has no entry of its own there, and so none in genders_de.json:
//   made  noun -> its plural (Abendblatt: abendblätter)
//   none  nouns without one (Sonnenschein)
//   tails last parts of which most known words have none (-schutz is one, -stuhl is not): a word the dictionary lacks gets no plural from them
// Input: the same file as build_dict_de.js, English Wiktionary via Wiktextract (kaikki.org), CC BY-SA 4.0.
const file = 'dashboard/data/bar_de.json', bar = JSON.parse(Deno.readTextFileSync(file)), genders = JSON.parse(Deno.readTextFileSync('dashboard/data/genders_de.json')).words;
const listed = new Set(Object.values(genders).map(v => (v.match(/\+([^?]+)/) || [])[1]?.toLowerCase()).filter(Boolean)), same = new Set(bar.same), seen = new Map();
const text = (await Deno.open(Deno.args[0])).readable.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream());
let rest = '';
function read(line) {
  if (!line.includes('"noun"')) return;
  const d = JSON.parse(line), w = d.word.toLowerCase();
  if (d.pos !== 'noun' || !/^\p{Lu}[\p{Ll}]+$/u.test(d.word) || !/^[mfn]+\??$/.test(genders[w] || '')) return;
  const senses = d.senses.filter(s => !(s.tags || []).includes('form-of') && !s.form_of);
  if (!senses.length) return;
  const code = genders[w].replace('?', ''), kind = { masculine: 'm', feminine: 'f', neuter: 'n' }, own = new Set(senses.flatMap(s => s.tags || []).map(t => kind[t]).filter(Boolean));
  if (own.size && ![...own].some(x => code.includes(x))) return;             // another word with the same spelling
  const said = (d.head_templates || []).map(h => h.expansion || '').join(' ');
  const plural = (d.forms || []).filter(f => f.tags?.length === 1 && f.tags[0] === 'plural').map(f => f.form.toLowerCase()).filter(f => /^\p{Ll}+$/u.test(f));
  const rare = senses.every(s => (s.tags || []).includes('uncountable') || (s.tags || []).includes('no-plural')) || /no plural/.test(said);
  const got = seen.get(w) || seen.set(w, { plural: [], none: 0, all: 0 }).get(w);
  got.all++;
  if (rare || !plural.length && senses.some(s => (s.tags || []).includes('no-plural'))) got.none++; else if (!senses.every(s => (s.tags || []).includes('rare'))) got.plural.push(...plural);
}
for await (const chunk of text) { const lines = (rest + chunk).split('\n'); rest = lines.pop(); lines.forEach(read); }
if (rest) read(rest);

const made = {}, none = [];
// By hand: listed, but hardly said, or the plural of another word (die Schläfe).
const RARELY = new Set(['schlaf', 'polizei', 'musik']);
// A bank for money has Banken, one to sit or work on has Bänke. The dictionary mixes them up here.
const MONEY = /^(?:hypotheken|noten|zentral|landes|haus|kantonal|investment|volks|groß|privat|spar|kredit|handels|geschäfts|direkt|online|förder|bundes|staats|genossenschafts)bank$/;
for (const [w, x] of seen) {
  if (x.none === x.all || RARELY.has(w)) none.push(w);
  else if (x.plural.length && !listed.has(w) && !same.has(w) && !Object.hasOwn(bar.pl, w)) made[w] = MONEY.test(w) ? w + 'en' : x.plural[0];
}
none.sort();
// Last parts: of the known words that end in one, more than a third without a plural.
const tails = new Map(), nones = new Set(none);
for (const w of seen.keys()) for (let i = 3; i <= w.length - 4; i++) { const t = w.slice(i); if (!Object.hasOwn(genders, t)) continue; const x = tails.get(t) || tails.set(t, [0, 0]).get(t); x[nones.has(w) ? 0 : 1]++; }
bar.made = Object.fromEntries(Object.entries(made).sort(([a], [b]) => a < b ? -1 : 1));
bar.none = none.join(' ');
bar.tails = [...tails].filter(([t, [no, yes]]) => no > (no + yes) / 3).map(([t]) => t).sort().join(' ');
Deno.writeTextFileSync(file, JSON.stringify(bar) + '\n');
console.log(`${seen.size} nouns read: ${Object.keys(made).length} more with a plural, ${none.length} without one, ${bar.tails.split(' ').length} last parts mostly without`);
