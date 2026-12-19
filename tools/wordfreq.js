// Reads a wordfreq word list (https://github.com/rspeer/wordfreq, wordfreq/data/large_de.msgpack.gz).
// The file is a msgpack list: a header, then one list of words per frequency step of 1 centibel
// (step i = frequency 10^(-i/100)), most frequent first.
//
// The words are case-folded: lower case, and "ß" is written "ss" ("strasse"). Use fold() on a German
// spelling before looking it up.
export const fold = w => w.toLowerCase().replaceAll('ß', 'ss');

// -> Map(folded word -> { freq, n })   n = 1 for the most frequent word
export async function readWordfreq(path) {
  const stream = (await Deno.open(path)).readable.pipeThrough(new DecompressionStream('gzip'));
  const b = new Uint8Array(await new Response(stream).arrayBuffer()), dv = new DataView(b.buffer), td = new TextDecoder();
  let i = 0;
  const read = () => {
    const t = b[i++];
    const many = n => Array.from({ length: n }, read), str = n => td.decode(b.subarray(i, i += n));
    if (t < 0x80) return t;
    if (t < 0x90) return many((t & 15) * 2);                 // map, as a flat list (only the header)
    if (t < 0xa0) return many(t & 15);
    if (t < 0xc0) return str(t & 31);
    if (t === 0xd9) return str(b[i++]);
    if (t === 0xda) { i += 2; return str(dv.getUint16(i - 2)); }
    if (t === 0xdc) { i += 2; return many(dv.getUint16(i - 2)); }
    if (t === 0xdd) { i += 4; return many(dv.getUint32(i - 4)); }
    throw new Error('msgpack type ' + t);
  };
  const out = new Map();
  read().slice(1).forEach((words, step) => { for (const w of words) out.set(w, { freq: 10 ** (-step / 100), n: out.size + 1 }); });
  return out;
}

// For other languages: lower case only. Accents and ñ are kept (Spanish año and ano are different words).
export const lower = w => w.toLowerCase();
