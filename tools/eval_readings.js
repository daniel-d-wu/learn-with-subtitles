// Measures the reading chooser (extension/core/reading.js) on Wiktionary's example sentences (tools/build_reading_bench.js).
//
// For each sentence whose marked word has several readings in the offline dictionary, of which some are the one the sentence
// means and some are not: is the first reading shown the right one?
//   order     the dictionary's own order (before the chooser)
//   grammar   the chooser with the line (expression and grammar signals)
// Sentences are split in two halves by their place in the file: "tune" (to set weights on) and "test" (the score to report).
//
//   deno run --allow-read tools/eval_readings.js <bench .jsonl> [dict dir, default extension/dict] [lang, default de] [--show=N] [--half=tune|test|all] [--w=name:value,…]
import '../extension/core/i18n.js';
import '../extension/core/heard.js';
import '../extension/core/lemma_de.js';
import '../extension/core/lemma_es.js';
import '../extension/core/levels.js';
import '../extension/core/dict.js';
import '../extension/core/reading.js';

const args = Deno.args.filter(a => !a.startsWith('--'));
const flag = (name, def) => { const a = Deno.args.find(x => x.startsWith(`--${name}=`)); return a ? a.split('=')[1] : def; };
const [benchFile, dir = 'extension/dict', LANG = 'de'] = args;
const SHOW = Number(flag('show', 0)), HALF = flag('half', 'test');
const file = async p => JSON.parse(await Deno.readTextFile(`${dir}/${p}`));
const levels = globalThis.LombLevels.create(await file(`levels_${LANG}.json`));
const D = globalThis.LombDict.create(file, async () => levels);
const R = globalThis.LombReading;
// --w=alone:2,det:1.5 tries other weights (for tuning).
for (const kv of String(flag('w', '')).split(',').filter(Boolean)) { const [k, v] = kv.split(':'); if (!(k in R.W)) throw new Error('no weight ' + k); R.W[k] = Number(v); }

const L = s => String(s || '').toLowerCase();
const hit = (u, it) => u.pos === it.pos &&
  [u.word, u.base, u.nounBase].some(w => w && (L(w) === L(it.w) || (it.alt && L(w) === L(it.alt)))) &&
  (!it.g || !u.gender || it.g.split('|').some(x => String(u.gender).split('|').includes(x)));
// The meaning shown is the right one, though the reading is not: an adjective for an adverb of the same word (langsam = slow /
// slowly), or the other way round. In German they are the same word with the same meaning.
const AA = new Set(['adjective', 'adverb']);
const near = (u, it) => hit(u, it) || (AA.has(u.pos) && AA.has(it.pos) && [u.word, u.base].some(w => w && L(w) === L(it.w)));
const show = u => `${u.pos}${u.gender ? ' ' + u.gender : ''} ${u.base ? u.base + ': ' : ''}${String(u.gloss).slice(0, 40)}`;

const items = (await Deno.readTextFile(benchFile)).split('\n').filter(Boolean).map(l => JSON.parse(l))
  .filter((_, i) => HALF === 'all' || (HALF === 'tune' ? i % 2 === 0 : i % 2 === 1));
const n = { all: items.length, found: 0, ambiguous: 0, missing: 0, order: 0, grammar: 0, orderNear: 0, grammarNear: 0 };
const flips = { fixed: {}, broken: {} }, broken = [], fixed = [], wrong = {}, wrongEx = {};
for (const it of items) {
  const r = await D.lookup(LANG, it.tok, it.line, false, 5);
  if (!r.found) continue;
  n.found++;
  const ok = r.uses.map(u => hit(u, it));
  if (!ok.some(Boolean)) { if (r.uses.length > 1) n.missing++; continue; }      // the meant reading is not in the dictionary
  if (ok.every(Boolean)) continue;                                              // nothing to choose
  n.ambiguous++;
  const base = ok[0];
  const gr = R.choose(r.uses, { lang: LANG, word: it.tok, line: it.line });
  const g1 = hit(gr.uses[0], it);
  n.order += base; n.grammar += g1; n.orderNear += near(r.uses[0], it); n.grammarNear += near(gr.uses[0], it);
  if (!g1) { const k = `${it.pos} shown as ${gr.uses[0].pos}`; wrong[k] = (wrong[k] || 0) + 1; (wrongEx[k] = wrongEx[k] || []).push(`${it.tok} | ${it.line.slice(0, 70)}`); }
  if (base !== g1) {
    const key = gr.why[0].join('+') || 'order';
    (g1 ? flips.fixed : flips.broken)[key] = ((g1 ? flips.fixed : flips.broken)[key] || 0) + 1;
    (g1 ? fixed : broken).push(`${it.tok} | ${it.line.slice(0, 90)} | meant: ${it.pos} ${it.w} | shown: ${show(gr.uses[0])} [${gr.why[0].join('+')}]`);
  }
}
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-';
console.log(`${LANG}, ${HALF} half: ${n.all} sentences, word found in ${n.found}; ${n.ambiguous} with a choice to make; ${n.missing} where the meant reading is missing`);
console.log(`  first reading right   order ${pct(n.order, n.ambiguous)}   grammar ${pct(n.grammar, n.ambiguous)}      (right meaning: ${pct(n.orderNear, n.ambiguous)} -> ${pct(n.grammarNear, n.ambiguous)})`);
console.log('  fixed by: ' + JSON.stringify(flips.fixed) + '\n  broken by: ' + JSON.stringify(flips.broken));
console.log('  still wrong (meant, shown): ' + Object.entries(wrong).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(' · '));
if (Deno.args.includes('--wrong')) for (const [k, v] of Object.entries(wrongEx).sort((a, b) => b[1].length - a[1].length).slice(0, 6)) console.log(`--- ${k}\n` + v.slice(0, 8).join('\n'));
if (SHOW) { console.log('--- broken'); console.log(broken.slice(0, SHOW).join('\n')); console.log('--- fixed'); console.log(fixed.slice(0, SHOW).join('\n')); }
