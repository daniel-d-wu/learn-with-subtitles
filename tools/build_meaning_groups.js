// tools/meanings_<lang>.tsv -> extension/dict/meanings_<lang>.json, what core/dict.js shows as bullet points.
// usage: deno run --allow-read --allow-write=extension/dict tools/build_meaning_groups.js   (again after a new dictionary or new lines)
//   { "einsatz": [["Einsatz", "noun", "m", "something inserted; insertion", "use, deployment | mission, operation"]] }
// The fourth field is the entry's short meaning in the dictionary. The meanings are shown only next to that text: a word whose meaning we
// corrected (fixes_<lang>.json) or that a new dictionary describes otherwise keeps its own. A line that fits no entry, or more than one, is listed and left out.
export function build(lines, dict) {
  const out = {}, left = [];
  for (const line of lines) {
    if (!line.trim() || line[0] === '#') continue;
    const [word, pos, gender, first, meanings] = line.split('\t'), key = word.toLowerCase();
    const fit = (dict.get(key) || []).filter(u => u[2] && u[0] === word && u[1] === pos && (typeof u[6] === 'string' ? u[6] : '') === gender && (!first || u[2] === first));
    if (fit.length !== 1 || !meanings) { left.push(line + '   (' + fit.length + ' entries)'); continue; }
    (Object.hasOwn(out, key) ? out[key] : out[key] = []).push([word, pos, gender, fit[0][2], meanings]);
  }
  return { out, left };
}
if (import.meta.main) for (const lang of ['de', 'es']) {
  const dict = new Map(), dir = `extension/dict/${lang}`;
  for (const { name } of Deno.readDirSync(dir)) if (/^\d+\.json$/.test(name)) for (const [k, v] of Object.entries(JSON.parse(Deno.readTextFileSync(dir + '/' + name)))) dict.set(k, v);
  const { out, left } = build(Deno.readTextFileSync(`tools/meanings_${lang}.tsv`).split(/\r?\n/), dict);
  Deno.writeTextFileSync(`extension/dict/meanings_${lang}.json`, '{\n' + Object.entries(out).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}\n');
  console.log(lang, Object.values(out).flat().length, 'entries;', left.length, 'left out'); for (const l of left) console.log('  ', l);
}
