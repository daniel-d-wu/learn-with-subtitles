// Builds the dictionaries of meanings in the user's language (extension/dict/de-es/, es-de/): German words with Spanish
// meanings, Spanish words with German meanings. Meanings only: forms, gender and word parts come from the big dictionaries
// (German–English, Spanish–English), and core/dict.js looks up the base word here.
//
// Sources, from two Wiktionary editions, as extracted by Wiktextract and published on kaikki.org. For de-es:
//   1. translations: the Spanish translations listed in the German edition's entries of German words
//      https://kaikki.org/dewiktionary/Deutsch/kaikki.org-dictionary-Deutsch.jsonl.gz       (316 MB)
//   2. backwards: the German translations listed in the Spanish edition's entries of Spanish words (después -> danach)
//      https://kaikki.org/eswiktionary/Español/kaikki.org-dictionary-Español.jsonl.gz       (109 MB)
//   3. definitions: the Spanish edition's entries of German words (short definitions written for Spanish readers)
//      https://kaikki.org/eswiktionary/Alemán/kaikki.org-dictionary-Alemán.jsonl.gz
// For es-de the same with the editions swapped: Español, Deutsch, and the German edition's "Spanisch".
// Run (deno), once per pair:
//   deno run --allow-read --allow-write tools/build_meanings.js de-es|es-de <1> <2> <3> [--report] [--show=word,…]
//
// The sources list translations by sense, not by how common they are (Wein = vid, uva, vino). So the candidates of a word are
// ordered: how many sources have it, how early they list it, and above all whether its English meaning in our big dictionaries
// is the same (Wein "wine", vino "wine", vid "vine"). What only one source lists backwards and English contradicts is left out.
// Corrections by hand: tools/meanings_overrides.json.
//
// Output: chunk files like the big dictionaries': { "<lower-case word>": [[word, pos, short, senses, gender?], …] }
// gender ("m", "f", "n", "m|f") keeps nouns apart that are spelled the same: der See (lago), die See (mar).
// Wiktionary content is licensed CC BY-SA 4.0; the generated files carry the same license (see extension/dict/LICENSE.md).
import { cut, ONE_WORD, readEntries, shortOf, writeChunks } from './dict_common.js';

const [pair, forwardFile, backwardFile, definitionsFile, report] = Deno.args;
if (!/^(de-es|es-de)$/.test(pair || '') || !definitionsFile) { console.error('usage: build_meanings.js de-es|es-de <translations> <backwards> <definitions> [--report] [--show=word,…]'); Deno.exit(1); }
const [FROM, TO] = pair.split('-');
const show = new Set((Deno.args.find(a => a.startsWith('--show=')) || '--show=').slice(7).split(','));      // --show=Wein,gehen: how these were ordered
const path = p => decodeURIComponent(new URL(p, import.meta.url).pathname).replace(/^\/(?=[A-Z]:)/i, '');
const json = p => JSON.parse(Deno.readTextFileSync(path(p)));
const POS = {
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'name', pron: 'pronoun', prep: 'preposition', conj: 'conjunction',
  intj: 'interjection', det: 'determiner', article: 'article', num: 'numeral', particle: 'particle', phrase: 'phrase', prep_phrase: 'phrase',
  proverb: 'proverb', contraction: 'contraction', postp: 'postposition', unknown: 'phrase',
};
const kind = pos => pos === 'noun' || pos === 'name' || pos === 'verb' ? pos : 'other';
const SENSE_MAX = 3, SENSE_CHARS = 110, SHORT_CHARS = 48;
const GENDER = [['masculine', 'm'], ['feminine', 'f'], ['neuter', 'n']];
const genderOf = e => GENDER.filter(([t]) => (e.tags || []).includes(t)).map(x => x[1]).join('|');
const sameGender = (a, b) => !a || !b || a.split('|').some(x => b.split('|').includes(x));

// ---------- the big dictionaries: which words exist, and their English meanings ----------
function loadBig(lang) {
  const out = new Map(), idx = json(`../extension/dict/${lang}/index.json`);
  for (let i = 0; i < idx.chunks.length; i++) for (const [k, list] of Object.entries(json(`../extension/dict/${lang}/${String(i).padStart(3, '0')}.json`))) out.set(k, list);
  return out;
}
const big = { [FROM]: loadBig(FROM), [TO]: loadBig(TO) };
const bases = { [FROM]: json(`../extension/dict/levels_${FROM}.json`).bases, [TO]: json(`../extension/dict/levels_${TO}.json`).bases };
// "honour" = "honor", "centre" = "center", "realise" = "realize"
const american = t => t.replace(/(\p{L}{2,})our(s|ed|ing|able|ite|)\b/gu, (x, a, b) => /^(f|y|h|p|t|s|fl|det|cont|sc|dev)$/.test(a) ? x : a + 'or' + b).replace(/\b(cent|theat|met|lit|fib)re(s?)\b/g, '$1er$2').replace(/(\p{L}{3,})is(e|ed|ing|ation)\b/gu, '$1iz$2').replace(/lled\b/g, 'led').replace(/lling\b/g, 'ling').replace(/\bmum\b/g, 'mom');
const phrases = t => american(String(t || '').toLowerCase()).replace(/\([^()]*\)|\[[^\[\]]*\]/g, ' ').split(/[;,:]/)
  .map(p => p.replace(/[“”"….]/g, '').replace(/\s+/g, ' ').trim().replace(/^(to be|to|an?|the) (?=\S)/, '').trim()).filter(Boolean);
const STOP = new Set('a an the to of or and in on at for with by from as is be it its that this which one ones some any used not sth someone something somebody very more person thing make do have get go'.split(' '));
const content = list => new Set(list.flatMap(p => p.split(/[^\p{L}]+/u)).filter(w => w.length > 2 && !STOP.has(w)));
// English meanings of a reading, in order: those of the short line first.
const english = u => { const main = phrases(u[2]), all = [...new Set([...main, ...(u[3] || []).flatMap(phrases)])]; return { main: main.length, all, words: content(all) }; };
// How well do two readings agree in English? 5 = the same first meaning … 0 = nothing in common.
function agree(a, b) {
  let best = 0;
  for (let i = 0; i < Math.min(a.all.length, 8); i++) {
    const j = b.all.indexOf(a.all[i]);
    if (j < 0) continue;
    best = Math.max(best, (i === 0 ? 5 : i < a.main ? 3.6 : 2.2) * (j === 0 ? 1 : j < b.main ? 0.85 : 0.6));
  }
  if (!best) for (const w of a.words) if (b.words.has(w)) { best = 0.9; break; }
  return best;
}
const ownOf = (lang, word, pos) => (big[lang].get(word.toLowerCase()) || []).filter(u => u[2] && u[0] === word && (!pos || kind(u[1]) === kind(pos)));
const englishCache = new Map();
const englishOf = u => englishCache.get(u) || englishCache.set(u, english(u)).get(u);

// ---------- cleaning up one listed translation -> [words] ----------
const NOISE = /[\d=*+<>{}|„“"…→\[\]()]/;
function clean(text, lang, pos) {
  let x = String(text || '').replace(/\([^()]*\)|\[[^\[\]]*\]/g, ' ').replace(/[()].*$/, ' ').replace(/[¡!¿?]/g, '').replace(/ /g, ' ');
  const out = [];
  for (let p of x.split(/[,;/]|\s+o\s+(?=\p{L}+$)/u)) {
    p = p.replace(/\s+/g, ' ').trim().replace(/[.:]+$/, '').trim();
    if (pos === 'noun') p = lang === 'de' ? p.replace(/^(der|die|das|ein|eine) (?=\p{Lu})/u, '') : p.replace(/^(el|la|los|las|una?) (?=\p{L}{3})/u, '');
    if (pos === 'verb') p = lang === 'de' ? p.replace(/^zu (?=\p{Ll}+n$)/u, '') : p.replace(/^(\p{L}+)-se$/u, '$1se');
    if (!p || SLURS.test(p) || /^-|-$/.test(p) || NOISE.test(p) || p.length > 40 || p.split(' ').length > 5) continue;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}
// Does a translation fit the kind of word? German nouns are capitalized; otherwise the big dictionary knows ("ser" is not "Wesen").
function fitsPos(word, pos, lang, plural) {
  const head = word.replace(/^sich /, ''), k = kind(pos);
  if (lang === 'de' && k !== 'name' && pos !== 'phrase' && pos !== 'proverb' && pos !== 'interjection' && !head.includes(' ') && (/^\p{Lu}/u.test(head) !== (k === 'noun'))) return false;
  const list = (big[lang].get(head.toLowerCase()) || []).filter(u => u[0] === head);
  if (!list.length || word.includes(' ')) return true;
  if (pos === 'adjective' && list.some(u => !u[2] && u[1] === 'verb' && (PARTICIPLE.test(u[5] || '') || /[ai]do$/.test(head)))) return true;      // verkauft: vendido
  const ok = list.some(u => kind(u[1]) === k) || pos === 'phrase' || pos === 'proverb' || pos === 'interjection' || (lang === 'es' && k === 'verb' && /[aeií]rse$/.test(head));
  return ok && (list.some(u => u[2]) || k === 'other' || plural);          // not an inflected form, except padres = Eltern
}
const PARTICIPLE = /participle|past/;
const SLURS = /^(Neger|Nigger|Mohr$|Mohrin$)/;                               // listed without a warning at neutral words (negro)
const senseNo = x => { const m = /\d+/.exec(String(x || '')); return m ? Number(m[0]) : 0; };

// ---------- reading the sources ----------
const readings = new Map();                    // lower-case word -> [{ word, pos, gender, cands: Map(word -> {...}), defs }]
const readingsOf = (word, pos, gender, make) => {
  const k = word.toLowerCase(), list = readings.get(k) || [];
  const alike = list.filter(r => r.word === word && r.pos === pos), same = alike.filter(r => r.gender === gender);
  const hit = gender && same.length ? same : alike.filter(r => sameGender(r.gender, gender));
  if (hit.length || !make) return hit;
  const r = { word, pos, gender, cands: new Map(), defs: [], defShort: '' };
  list.push(r); readings.set(k, list);
  return [r];
};
// Also small words that are forms of others there: muy (mucho), tu (tuyo), ellos (él).
const SMALL = new Set(['pronoun', 'determiner', 'adverb', 'preposition', 'conjunction', 'numeral', 'contraction', 'article']);
for (const list of big[FROM].values()) for (const u of list) if (u[2] || SMALL.has(u[1])) {
  const [r] = readingsOf(u[0], u[1], u[6] && u[6] !== 'pl' ? u[6] : '', true);
  if (u[2] && !r.en) r.en = englishOf(u);
  if (u[6] === 'pl' || u[7] === 'p') r.plural = true;
}
const cand = (r, w) => r.cands.get(w) || r.cands.set(w, { word: w, fwd: 0, sense: 0, back: 0, def: 0 }).get(w);

let read = 0;
const PHRASE = w => w.includes(' ') && w.length <= 60;
// 1. translations listed at the word itself
for await (const e of readEntries(forwardFile)) {
  const pos = POS[e.pos], tr = (e.translations || []).filter(t => (t.lang_code || t.code) === TO && t.word);
  if (!pos || !e.word || !tr.length || (!ONE_WORD.test(e.word) && !PHRASE(e.word))) continue;
  read++;
  const gender = pos === 'noun' ? genderOf(e) : '', phrase = PHRASE(e.word);
  let list = readingsOf(e.word, phrase ? 'phrase' : pos, phrase ? '' : gender, phrase);
  // "viel" is an adverb there, a determiner here.
  if (!list.length && kind(pos) === 'other') list = (readings.get(e.word.toLowerCase()) || []).filter(r => r.word === e.word && kind(r.pos) === 'other');
  // No sense numbers for this entry: delgado (noun) lists "dünn" of the adjective (senses 1-3, its own is 5).
  const own = new Set((e.senses || []).map(s => senseNo(s.sense_index)).filter(Boolean)), from = own.size ? Math.min(...own) : 0;
  const old = new Set((e.senses || []).filter(s => (s.tags || []).some(x => /obsolete|archaic|outdated|dated/.test(x))).map(s => senseNo(s.sense_index)));
  const atSense = new Map();
  for (const t of tr) {
    const s = senseNo(t.sense_index);
    if (s && own.size && !own.has(s)) continue;
    const at = atSense.get(s) || 0; atSense.set(s, at + 1);
    const order = s ? s - from : 0;
    const value = 3 / (1 + 0.35 * order) / (1 + 0.15 * at) * (old.has(s) ? 0.4 : 1) * ((t.raw_tags || []).some(x => /amerika|Mexi|Kolumb|Chile|Argent|Peru|Venez|Kuba|Österreich|Schweiz/i.test(x)) ? 0.6 : 1);
    for (const r of list) for (const w of clean(t.word, TO, r.pos)) if (fitsPos(w, r.pos, TO, r.plural)) { const c = cand(r, w); if (value > c.fwd) { c.fwd = value; c.sense = s; } }
  }
}
// 2. the other edition, read backwards
for await (const e of readEntries(backwardFile)) {
  const pos = POS[e.pos], tr = (e.translations || []).filter(t => (t.lang_code || t.code) === FROM && t.word);
  if (!pos || !e.word || !tr.length || !ONE_WORD.test(e.word) || (e.senses || []).length && e.senses.every(s => (s.tags || []).some(x => /form-of|obsolete|archaic/.test(x)))) continue;
  read++;
  const own = new Set((e.senses || []).map(s => senseNo(s.sense_index)).filter(Boolean)), from = own.size ? Math.min(...own) : 0, atSense = new Map();
  for (const t of tr) {
    const s = senseNo(t.sense_index);
    if (s && own.size && !own.has(s)) continue;
    const at = atSense.get(s) || 0; atSense.set(s, at + 1);
    const value = 2 / (1 + 0.35 * (s ? s - from : 0)) / (1 + 0.15 * at), gender = genderOf(t);
    for (const w of clean(t.word, FROM, pos)) {
      if (!fitsPos(w, pos, FROM)) continue;
      const all = (readings.get(w.toLowerCase()) || []).filter(r => r.word === w);
      let list = all.filter(r => kind(r.pos) === kind(pos) && (r.pos === pos || kind(pos) !== 'other' || !all.some(x => x.pos === pos)) && sameGender(r.gender, gender));
      for (const r of list) if (fitsPos(e.word, r.pos, TO)) { const c = cand(r, e.word); c.back = Math.max(c.back, value); if (!gender && list.length > 1) c.unsure = true; }
    }
  }
}
// 3. short definitions written for readers of the other language
const GRAMMAR = /^(forma |plural de |(primera|segunda|tercera) persona|participio |gerundio |femenino de |grafía |variante de )|\b(des Verbs|des Substantivs|des Adjektivs)\b|^(Plural|Partizip|Gerundium|\d\. Person)\b/i;
// "acordarse + sich besinnen, sich erinnern", "Wasser n", "Casa.": without labels, gender letters and the final stop.
const tidy = s => String(s || '').replace(/^\S+ \+ /, '').replace(/(^|[,;] )(?:der|die|das) (?=\p{Lu}[\p{L}-]*(?:$|[,;]))/gu, '$1').replace(/\s+(?:n|m|f|mf|Pl\.?)(?=$|[,;])/g, '').replace(/[₀-₉]+/g, '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
const lowerFirst = s => TO === 'es' && /^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s;      // "Caminar": Spanish editions start definitions with a capital
for await (const e of readEntries(definitionsFile)) {
  const pos = POS[e.pos];
  if (!pos || !e.word || (!ONE_WORD.test(e.word) && pos !== 'phrase' && !PHRASE(e.word))) continue;
  read++;
  const defs = [];
  for (const s of e.senses || []) {
    const t = tidy((s.glosses || []).slice(-1)[0]);
    if (!t || s.form_of || s.alt_of || (s.tags || []).some(x => /form-of|alt-of|obsolete|archaic/.test(x)) || GRAMMAR.test(t)) continue;
    const d = e.pos === 'name' ? t : lowerFirst(t);
    if (!defs.includes(d)) defs.push(d);
  }
  let short = shortOf(defs.map(d => d.replace(/^\p{L}+:\s+/u, '')));
  if (!short) continue;
  if (e.pos !== 'name') short = lowerFirst(short);               // "(gastronomía) Cebollino": the capital came after the note
  const phrase = !ONE_WORD.test(e.word);
  for (const r of readingsOf(e.word, phrase ? 'phrase' : pos, pos === 'noun' && !phrase ? genderOf(e) : '', true)) {
    if (!r.defs.length) { r.defs = defs.slice(0, SENSE_MAX).map(d => cut(d, SENSE_CHARS)); r.defShort = short; }
    defs.slice(0, 4).forEach((d, i) => clean(d.replace(/^\p{L}+:\s+/u, ''), TO, r.pos).forEach((w, at) => { if (w.split(' ').length <= 2 && fitsPos(w, r.pos, TO, r.plural)) { const c = cand(r, w); c.def = Math.max(c.def, 3 / (1 + 0.35 * i) / (1 + 0.15 * at)); } }));
  }
}

// ---------- ordering the candidates ----------
// How much a common word counts. More for German meanings (schnell before flugs); for Spanish ones that made 8 of 19 first
// meanings in a sample of 1,250 words worse (Spaß = broma).
const COMMON_WORD = TO === 'de' ? 3 : 1.6;
const rank = w => { const b = bases[TO][w] || bases[TO][w.replace(/^sich /, '')]; return b ? b.rank : 0; };
const fixes = json('meanings_overrides.json')[pair];
const entries = new Map(), stats = { byHand: 0, readings: 0, fromTranslations: 0, onlyDefinition: 0, leftOut: 0 };
for (const [k, list] of readings) for (const r of list) {
  const scored = [];
  for (const c of r.cands.values()) {
    const heads = ownOf(TO, c.word.replace(/^sich /, ''), r.pos);
    const en = r.en && heads.length ? Math.max(...heads.map(u => agree(r.en, englishOf(u)))) : null;
    const sources = (c.fwd > 0) + (c.back > 0) + (c.def > 0);
    const weak = !c.fwd && !c.def;             // only listed backwards
    if (weak && c.unsure && !(en >= 2)) { stats.leftOut++; continue; }        // a noun with two genders, and the source does not say which
    const n = rank(c.word);
    scored.push({ c, en, weak, score: c.fwd + c.back + c.def + (sources - 1) * 0.8 + (en == null ? 1 : weak ? Math.min(en, 3) : en) + (n ? COMMON_WORD * (1 - Math.log10(n) / 5) : 0) });
  }
  scored.sort((a, b) => b.score - a.score);
  // Listed backwards only: out if English contradicts it and another one is confirmed (andere is not "opuesto"), and behind
  // what the word's own entry lists (Bühne: escenario, not etapa).
  const sure = scored.some(s => s.en >= 2 || !s.weak), listed = scored.some(s => !s.weak && s.en >= 2);
  for (let i = scored.length - 1; i >= 0; i--) if (scored[i].weak && ((sure && scored[i].en === 0) || (listed && scored[i].score < 0.85 * scored[0].score))) { scored.splice(i, 1); stats.leftOut++; }
  if (show.has(r.word)) console.log(r.word, r.pos, r.gender, '|', [...r.cands.values()].map(c => { const s = scored.find(x => x.c === c); return `${c.word} ${s ? s.score.toFixed(1) : 'out'} (${c.fwd.toFixed(1)}/${c.back.toFixed(1)}/${c.def.toFixed(1)}, English ${s ? s.en : 0})`; }).join('  '));
  let short = '', senses = [];
  if (scored.length) {
    const picks = [];
    for (const s of scored) {
      if (picks.length === 3 || s.score < 0.55 * scored[0].score) break;
      // "bonito; bonita", "acordar; acordarse": one is enough
      if (picks.some(p => p.slice(0, -1) === s.c.word.slice(0, -1) || p + 'se' === s.c.word || s.c.word + 'se' === p)) continue;
      if ([...picks, s.c.word].join('; ').length > SHORT_CHARS) { if (!picks.length) picks.push(cut(s.c.word, SHORT_CHARS)); continue; }
      picks.push(s.c.word);
    }
    short = picks.join('; ');
    const bySense = new Map();                 // fuller: every translation the word's own entry lists, grouped by sense
    for (const s of scored) if (s.c.fwd && s.score > 0.25 * scored[0].score) (bySense.get(s.c.sense) || bySense.set(s.c.sense, []).get(s.c.sense)).push(s.c.word);
    senses = r.defs.length ? r.defs : [...bySense.values()].slice(0, SENSE_MAX).map(x => cut(x.slice(0, 5).join(', '), SENSE_CHARS));
    stats.fromTranslations++;
  } else if (r.defShort) { short = r.defShort; senses = r.defs; stats.onlyDefinition++; }
  const fixed = fixes[`${r.word} ${r.pos} ${r.gender}`] || fixes[`${r.word} ${r.pos}`];
  if (fixed) { short = fixed; stats.byHand++; }
  if (!short) continue;
  stats.readings++;
  const out = entries.get(k) || entries.set(k, []).get(k);
  const twin = out.find(u => u[0] === r.word && u[1] === r.pos && u[4] && r.gender && u[2] === short);       // el / la dentista: one meaning, both genders
  if (twin) { twin[4] = [...new Set((twin[4] + '|' + r.gender).split('|'))].join('|'); continue; }
  if (senses.length === 1 && senses[0].replace(/, /g, '; ') === short) senses = [];
  out.push([r.word, r.pos, short, senses, ...(r.gender ? [r.gender] : [])]);
}
const edition = { de: 'German', es: 'Spanish' };
const counts = writeChunks(path(`../extension/dict/${pair}/`), entries, { version: 2, lang: FROM, meanings: TO,
  source: `${edition[FROM]} and ${edition[TO]} Wiktionary via Wiktextract (kaikki.org), dumps 2026-12-01`, counts: { entries: stats.readings } });
console.log(JSON.stringify({ pair, read, ...stats, ...counts }));

if (report === '--report') {
  const top = Object.entries(bases[FROM]).sort((a, b) => a[1].rank - b[1].rank).slice(0, 5000).map(x => x[0]);
  const has = w => (entries.get(w.toLowerCase()) || []).some(u => u[0] === w || big[FROM].get(w.toLowerCase())?.every(x => x[0] !== u[0])), share = list => `${list.filter(has).length} of ${list.length} (${Math.round(100 * list.filter(has).length / list.length)}%)`;
  for (const n of [500, 1000, 2000, 5000]) console.log(`top ${n}:`, share(top.slice(0, n)));
  console.log('missing among the top 1000:', top.slice(0, 1000).filter(w => !has(w)).slice(0, 80).join(' '));
}
