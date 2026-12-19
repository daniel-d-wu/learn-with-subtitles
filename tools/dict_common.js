// Shared by the dictionary builders (build_dict_es.js, build_meanings.js): reading a kaikki.org file, the short meaning
// line, and writing the sorted chunk files core/dict.js reads. (build_dict_de.js has its own copy of these.)

export const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
export const ONE_WORD = /^[\p{L}\p{M}][\p{L}\p{M}'’-]*$/u;

// Each entry of a .jsonl.gz file.
export async function* readEntries(path) {
  const stream = (await Deno.open(path)).readable.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream());
  let buf = '';
  for await (const chunk of stream) {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line) yield JSON.parse(line); }
  }
  if (buf.trim()) yield JSON.parse(buf);
}

// The first phrase of a definition, without notes in brackets.
export function phraseOf(t) {
  let x = String(t || '').replace(/^\s*as an? [^:]{1,40}:\s*/i, '');
  for (let i = 0; i < 3; i++) x = x.replace(/\[[^\[\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ');
  for (let p of x.split(/[;,]/)) {
    p = p.replace(/\s+/g, ' ').trim().replace(/^to\s+(?=\S)/i, '').replace(/^[\s.:–-]+|[\s.:–-]+$/g, '');
    if (p) return p;
  }
  return '';
}
// Short meaning line: the first phrase of the first two different senses ("house; home").
const USAGE_NOTE = /^\s*(forms|used|indicates|expresses|denotes|introduces|marks)\b/i;
export function shortOf(texts, max = 48) {
  const meanings = texts.filter(t => !USAGE_NOTE.test(t)), parts = [];
  for (const t of meanings.length ? meanings : texts) {
    const p = phraseOf(t);
    if (p && !parts.some(x => x.toLowerCase() === p.toLowerCase())) parts.push(p);
    if (parts.length === 2) break;
  }
  return cut(parts.join('; '), max);
}

// entries: Map(key -> value) -> NNN.json files of about chunkBytes each, and index.json with the first key of each.
export function writeChunks(outDir, entries, meta, chunkBytes = 48 * 1024) {
  const keys = [...entries.keys()].sort();
  Deno.mkdirSync(outDir, { recursive: true });
  for (const old of Deno.readDirSync(outDir)) if (/^\d+\.json$|^index\.json$/.test(old.name)) Deno.removeSync(`${outDir}/${old.name}`);
  const chunks = [], enc = new TextEncoder();
  let cur = {}, size = 0, bytes = 0;
  const flush = () => {
    if (!size) return;
    const data = enc.encode(JSON.stringify(cur));
    Deno.writeFileSync(`${outDir}/${String(chunks.length).padStart(3, '0')}.json`, data);
    bytes += data.length;
    chunks.push(Object.keys(cur)[0]);
    cur = {}; size = 0;
  };
  for (const k of keys) {
    const v = entries.get(k);
    cur[k] = v;
    size += k.length + JSON.stringify(v).length + 4;
    if (size >= chunkBytes) flush();
  }
  flush();
  const counts = Object.assign({ keys: keys.length, chunks: chunks.length, bytes }, meta.counts);
  Deno.writeTextFileSync(`${outDir}/index.json`, JSON.stringify(Object.assign({}, meta, { license: 'CC BY-SA 4.0', built: new Date().toISOString().slice(0, 10), chunks, counts })));
  return counts;
}
