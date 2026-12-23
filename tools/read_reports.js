// Prints the word reports (core/reports.js) from the newest export of the Lomb popup (Export JSONL: lomb_input_….jsonl), for fixing
// them. Files from before v0.32.0 (lomb_reports.json, My Words → Reports) are read too; the newest file that has reports wins.
//   deno run --allow-read --allow-env tools/read_reports.js [folder, default ~/Downloads] [--done=<file>] [--all]
//   --done=<file>  skip the reports whose id is in that file (a list of handled reports, any format)
//   --all          also the reports already in the --done file
const args = Deno.args.filter(a => !a.startsWith('--'));
const opt = name => (Deno.args.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3);
const home = Deno.env.get('USERPROFILE') || Deno.env.get('HOME') || '.';
const dir = args[0] || `${home}/Downloads`;

const files = [];
for await (const e of Deno.readDir(dir)) {
  if (e.isFile && /^lomb_(reports|input_[\d-]+_[\d-]+)(?: \(\d+\))?\.jsonl?$/.test(e.name)) files.push({ name: e.name, at: (await Deno.stat(`${dir}/${e.name}`)).mtime });
}
if (!files.length) { console.log(`No Lomb export in ${dir}.`); Deno.exit(0); }
files.sort((a, b) => b.at - a.at);
let file = null, name = '', at = null;
for (const f of files) {
  const text = await Deno.readTextFile(`${dir}/${f.name}`);
  let x = null;
  if (f.name.endsWith('.jsonl')) {
    const reports = text.split('\n').filter(l => l.startsWith('{"rec":"report"')).map(l => JSON.parse(l));
    x = { reports, made: f.at.toISOString(), extension: reports[0] ? reports[0].ext : '?', native: '?' };
  } else { x = JSON.parse(text); if (x.format !== 'lomb-reports') continue; }
  if (x.reports.length) { file = x; name = f.name; at = f.at; break; }
}
if (!file) { console.log(`No reports in the ${files.length} Lomb exports in ${dir}.`); Deno.exit(0); }

let done = new Set();
if (opt('done')) { try { done = new Set((await Deno.readTextFile(opt('done'))).match(/[\w-]{6,60}/g) || []); } catch { /* no list yet */ } }
const all = Deno.args.includes('--all'), list = file.reports.filter(r => all || !done.has(r.id));
console.log(`${name} (${at.toISOString().slice(0, 16)}): made ${file.made}, extension ${file.extension}, user language ${file.native}; ` +
  `${file.reports.length} reports, ${list.length} to look at${done.size && !all ? ` (${file.reports.length - list.length} already handled)` : ''}.\n`);
const time = t => t == null ? '' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
for (const r of list) {
  const sh = r.shown || {};
  console.log(`■ ${r.id}  ${r.lang}  ${r.where === 'line' ? 'SENTENCE' : `"${r.word}"`}  (${r.where}${sh.level ? ', ' + sh.level : ''}${sh.gender ? ', gender ' + sh.gender : ''})  ${r.at.slice(0, 16)}`);
  if (r.reason) console.log(`  wrong:  ${{ definition: 'wrong definition', no_definition: 'no definition', not_word: 'not a real word', literal: 'too literal', translation: 'wrong translation', caption: 'the subtitle is wrong', other: 'other' }[r.reason] || r.reason}`);
  if (r.note) console.log(`  note:   ${r.note}`);
  if (r.where === 'line') {
    if (r.before) console.log(`  before: ${r.before}`);
    if (r.whole) console.log(`  whole:  ${r.whole}`);
    console.log(`  said:   ${r.line}\n  shown:  ${r.trans || '(no translation)'}   [${r.native}, by ${r.by || '–'}${r.kind ? ', ' + r.kind : ''}, ${r.joined ? 'whole sentences' : "YouTube's pieces"}]`);
    if (r.after) console.log(`  after:  ${r.after}`);
  } else if (sh.readings && sh.readings.length) sh.readings.forEach((x, i) => console.log(`  ${i ? '      ' : 'shown:'}  ${i + 1}. ${x.pos}: ${x.gloss}${x.base ? ` (base ${x.base})` : ''}${x.gender ? ` [${x.gender}]` : ''}${x.local ? ` · ${x.local}` : ''}`));
  else console.log(`  shown:  ${sh.missing ? '(not in the dictionary)' : sh.meaning || '–'}`);
  if (r.line && r.where !== 'line') console.log(`  line:   ${r.line}${r.at_word != null ? `   (word ${r.at_word})` : ''}`);
  if (r.vid) console.log(`  video:  https://www.youtube.com/watch?v=${r.vid}${r.t != null ? `&t=${Math.max(0, Math.floor(r.t - 2))}s` : ''}  ${time(r.t)}  ${r.title || ''}`);
  console.log('');
}
