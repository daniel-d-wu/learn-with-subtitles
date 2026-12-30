// The grouped English meanings (one line per meaning, most common first), from lists that name an entry by its number in today's
// dictionary, into lists that name it by what it is: tools/meanings_<lang>.tsv. Those survive a new dictionary; the numbers don't.
// usage: deno run --allow-read --allow-write=tools tools/import_meaning_groups.js <folder with de_001.txt …> [more.json]
//   in    einsatz:0#use, deployment|mission, operation#left out        (+ and * in front of a meaning are notes of whoever wrote it)
//   more  { "de": [{ word, pos, chatgpt: [meanings], en: [the dictionary's own] }] }   words that were done apart
//   out   Einsatz <tab> noun <tab> m <tab> first meaning in the dictionary, only if two entries are the same so far <tab> use, deployment | mission, operation
// Existing lines stay unless the same word comes again. Then run tools/build_meaning_groups.js.
const [folder, more] = Deno.args;
const clean = s => s.replace(/^[+*\s]+/, '').replace(/\s+/g, ' ').trim();
const read = lang => { const all = new Map(); for (const { name } of Deno.readDirSync(`extension/dict/${lang}`)) if (/^\d+\.json$/.test(name)) for (const [k, v] of Object.entries(JSON.parse(Deno.readTextFileSync(`extension/dict/${lang}/${name}`)))) all.set(k, v); return all; };
const extra = more ? JSON.parse(Deno.readTextFileSync(more)) : {};
for (const lang of ['de', 'es']) {
  const dict = read(lang), out = new Map(), bad = [];
  const file = `tools/meanings_${lang}.tsv`;
  try { for (const l of Deno.readTextFileSync(file).split(/\r?\n/)) if (l && l[0] !== '#') out.set(l.split('\t').slice(0, 4).join('\t'), l.split('\t')[4]); } catch { /* the first time */ }
  const own = u => !!u[2];                                   // a meaning of its own, not a form of another word
  const genderOf = u => typeof u[6] === 'string' ? u[6] : '';     // a verb has its meaning with sich there
  const add = (key, i, meanings, from) => {
    const list = dict.get(key) || [], u = list[i];
    if (!u || !own(u) || !meanings.length) { bad.push(from); return; }
    const twins = list.filter(x => own(x) && x[0] === u[0] && x[1] === u[1] && genderOf(x) === genderOf(u));
    out.set([u[0], u[1], genderOf(u), twins.length > 1 ? u[2] : ''].join('\t'), meanings.join(' | '));
  };
  for (const name of [...Deno.readDirSync(folder)].map(f => f.name).filter(n => new RegExp(`^${lang}\\d*_\\d+\\.txt$`).test(n)).sort()) {
    for (const line of Deno.readTextFileSync(folder + '/' + name).split(/\r?\n/)) {
      if (!line.trim()) continue;
      const m = line.match(/^(.+):(\d+)#([^#]*)(#.*)?$/);
      if (!m) { bad.push(name + ' ' + line); continue; }
      add(m[1], Number(m[2]), [...new Set(m[3].split('|').map(clean).filter(Boolean))], name + ' ' + line);
    }
  }
  for (const x of extra[lang] || []) {
    const key = x.word.toLowerCase(), list = dict.get(key) || [];
    let fit = list.map((u, i) => [u, i]).filter(([u]) => own(u) && u[0] === x.word && u[1] === x.pos);
    if (fit.length > 1) fit = fit.filter(([u]) => (x.en || [])[0] && (u[3] || [])[0] === x.en[0]);
    const meanings = (Array.isArray(x.chatgpt) ? x.chatgpt : String(x.chatgpt || '').split('|')).map(clean).filter(Boolean);
    if (fit.length === 1) add(key, fit[0][1], [...new Set(meanings)], 'more: ' + x.word); else bad.push(`more: ${x.word} ${x.pos} fits ${fit.length} entries`);
  }
  Deno.writeTextFileSync(file, '# word, kind, gender, first meaning (only to tell two entries apart), meanings with | between them. English, most common first.\n' +
    [...out].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => k + '\t' + v).join('\n') + '\n');
  console.log(lang, out.size, 'lines;', bad.length, 'not used'); for (const b of bad.slice(0, 30)) console.log('  ', b);
}
