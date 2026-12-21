// Quality check for word splitting: runs the page's word pattern (core/heard.js) over real subtitle lines and lists what
// looks wrong, so a new kind of bad split shows up before Dan sees it in "All words".
//   deno run --allow-read tools/check_words.js <file> [<file> ...]
// A file can be: JSON lines with a "line" or "t" field, YouTube caption JSON ({ events: [{ segs: [{ utf8 }] }] }), or plain
// text, one line per subtitle line. The files are not part of the repository (subtitles stay out of it).
//
// It reports:
//   - letters left before a dot ("z" in "z.B." before v0.26.3): a single letter, or 1-3 letters glued to the next word by a
//     dot, are most likely a broken abbreviation;
//   - single-letter words, by letter (Spanish a/y/o/e/u and German "A bis Z" are fine; many others are not);
//   - words that differ from the pattern before v0.26.3 (what this version changed).
import '../extension/core/heard.js';
const H = globalThis.LombHeard;
const OLD = /[\p{L}\p{M}][\p{L}\p{M}'’\-]*/gu;          // before v0.26.3

function linesOf(path, text) {
  const t = text.trim();
  if (t.startsWith('{') && !t.includes('\n{')) {
    try { const j = JSON.parse(t); if (j.events) return j.events.map(e => (e.segs || []).map(s => s.utf8 || '').join('')).filter(Boolean); } catch { /* lines */ }
  }
  return t.split(/\r?\n/).map(l => {
    if (l.startsWith('{')) { try { const j = JSON.parse(l); return j.line ?? j.t ?? j.text ?? ''; } catch { /* text */ } }
    return l;
  }).filter(Boolean);
}

const lines = [];
for (const f of Deno.args) lines.push(...linesOf(f, Deno.readTextFileSync(f)));
if (!lines.length) { console.log('usage: deno run --allow-read tools/check_words.js <file> [...]'); Deno.exit(1); }

const tally = (m, k, line) => { const x = m.get(k) || m.set(k, { n: 0, ex: line }).get(k); x.n++; };
const leftDot = new Map(), single = new Map(), changed = new Map();
let words = 0;
for (const line of new Set(lines)) {
  for (const m of line.matchAll(H.WORD_RE)) {
    words++;
    const w = m[0], after = line.slice(m.index + w.length);
    if (!w.includes('.') && /^\.\s?\p{L}{1,3}\./u.test(after) && w.length <= 3) tally(leftDot, w + after.match(/^\.\s?\p{L}{1,3}\./u)[0], line);
    else if (!w.includes('.') && /^\.\p{L}/u.test(after)) tally(leftDot, w + '.' + after.slice(1).match(/^\p{L}*/u)[0], line);
    if ([...w].length === 1) tally(single, w, line);
  }
  const a = [...line.matchAll(OLD)].map(m => m[0]), b = H.words(line);
  if (a.join('|') !== b.join('|')) for (const w of b.filter(w => !a.includes(w))) tally(changed, w, line);
}
const show = (title, m, max = 15) => {
  const list = [...m].sort((x, y) => y[1].n - x[1].n);
  console.log(`\n${title}: ${list.length} different, ${list.reduce((s, [, x]) => s + x.n, 0)} times`);
  for (const [k, x] of list.slice(0, max)) console.log(`  ${String(x.n).padStart(5)}  ${JSON.stringify(k).padEnd(12)} ${x.ex.slice(0, 90)}`);
};
console.log(`${new Set(lines).size} lines, ${words} words`);
show('Possible broken abbreviations (letters before a dot)', leftDot);
show('Single-letter words', single);
show('Words that are new in v0.26.3 (abbreviations kept whole)', changed);
