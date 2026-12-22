// Prints the word reports from the newest lomb_reports*.json (My Words → Reports → Download reports; core/reports.js),
// for fixing them. Chrome names a second download "lomb_reports (1).json": the newest file wins.
//   deno run --allow-read --allow-env tools/read_reports.js [folder, default ~/Downloads] [--done=<file>] [--all]
//   --done=<file>  skip the reports whose id is in that file (a list of handled reports, any format)
//   --all          also the reports already in the --done file
const args = Deno.args.filter(a => !a.startsWith('--'));
const opt = name => (Deno.args.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3);
const home = Deno.env.get('USERPROFILE') || Deno.env.get('HOME') || '.';
const dir = args[0] || `${home}/Downloads`;

const files = [];
for await (const e of Deno.readDir(dir)) {
  if (e.isFile && /^lomb_reports(?: \(\d+\))?\.json$/.test(e.name)) files.push({ name: e.name, at: (await Deno.stat(`${dir}/${e.name}`)).mtime });
}
if (!files.length) { console.log(`No lomb_reports*.json in ${dir}.`); Deno.exit(0); }
files.sort((a, b) => b.at - a.at);
const file = JSON.parse(await Deno.readTextFile(`${dir}/${files[0].name}`));
if (file.format !== 'lomb-reports') { console.log(`${files[0].name} is not a Lomb reports file.`); Deno.exit(1); }

let done = new Set();
if (opt('done')) { try { done = new Set((await Deno.readTextFile(opt('done'))).match(/[\w-]{6,60}/g) || []); } catch { /* no list yet */ } }
const all = Deno.args.includes('--all'), list = file.reports.filter(r => all || !done.has(r.id));
console.log(`${files[0].name} (${files[0].at.toISOString().slice(0, 16)}): made ${file.made}, extension ${file.extension}, user language ${file.native}; ` +
  `${file.reports.length} reports, ${list.length} to look at${done.size && !all ? ` (${file.reports.length - list.length} already handled)` : ''}.\n`);
const time = t => t == null ? '' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
for (const r of list) {
  const sh = r.shown || {};
  console.log(`■ ${r.id}  ${r.lang}  "${r.word}"  (${r.where}${sh.level ? ', ' + sh.level : ''}${sh.gender ? ', gender ' + sh.gender : ''})  ${r.at.slice(0, 16)}`);
  if (r.reason) console.log(`  wrong:  ${{ definition: 'wrong definition', not_word: 'not a real word', other: 'other' }[r.reason] || r.reason}`);
  if (r.note) console.log(`  note:   ${r.note}`);
  if (sh.readings && sh.readings.length) sh.readings.forEach((x, i) => console.log(`  ${i ? '      ' : 'shown:'}  ${i + 1}. ${x.pos}: ${x.gloss}${x.base ? ` (base ${x.base})` : ''}${x.gender ? ` [${x.gender}]` : ''}${x.local ? ` · ${x.local}` : ''}`));
  else console.log(`  shown:  ${sh.missing ? '(not in the dictionary)' : sh.meaning || '–'}`);
  if (r.line) console.log(`  line:   ${r.line}${r.at_word != null ? `   (word ${r.at_word})` : ''}`);
  if (r.vid) console.log(`  video:  https://www.youtube.com/watch?v=${r.vid}${r.t != null ? `&t=${Math.max(0, Math.floor(r.t - 2))}s` : ''}  ${time(r.t)}  ${r.title || ''}`);
  console.log('');
}
