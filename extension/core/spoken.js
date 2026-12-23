// Spoken language for the translation line (since v0.34.0). Chrome's translator is made for written sentences: fillers, stutters
// and everyday phrases come out word for word. This prepares ITS copy of a sentence; the subtitle the user sees never changes.
//
// plan(from, to, text) -> [{ done } | { text }]
//   done   a sentence that is a phrase from the list (core/spoken_de.js), already translated
//   text   for the translator: without fillers and repeated words, contractions written out, phrases in plain words
// Used by background.js translateLine. No page access, no storage.
(function (g) {
  'use strict';
  const FILLERS = { de: 'äh+m?|öh+m?|ehm+|hm+|mhm+', es: 'e+h+m+|eeh+|eee+h*|em+|mmm+|hm+' };
  // Said twice on purpose, or two different words ("die, die …"): kept.
  const TWICE = new Set('die der das den dem sie sehr ja nein doch viel ganz lange immer weiter nur so mehr no sí muy más nos'.split(' '));
  // Contractions of spoken German -> written. Only ones with a single reading ("musste" is also "had to").
  const SHORT = { de: { nix: 'nichts', haste: 'hast du', biste: 'bist du', kannste: 'kannst du', willste: 'willst du', weißte: 'weißt du', siehste: 'siehst du',
    aufm: 'auf dem', aufn: 'auf den', mitm: 'mit dem', "so'n": 'so ein', "so'ne": 'so eine', "so'nen": 'so einen', "so'nem": 'so einem' } };
  const APO = /(?<![\p{L}\p{N}])(gibt|geht|war|ist|hat|wird|macht|kommt|sieht|wäre|wär|brauch|hab|find|mach|wie|wo|was|wenn|ob|ich|du|er|wir|weil|dass)['’]s(?![\p{L}])/giu;
  const EDGE = ['(?<![\\p{L}\\p{N}])', '(?![\\p{L}\\p{N}])'];
  const upper = s => s.charAt(0).toUpperCase() + s.slice(1);
  const startsUpper = s => /^\p{Lu}/u.test(s);
  const keyOf = s => s.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}'\s?]/gu, ' ').replace(/\s+/g, ' ').trim();

  const lists = new Map();
  function listOf(from) {
    if (lists.has(from)) return lists.get(from);
    const whole = new Map(), plain = [];
    for (const line of String(from === 'de' && g.LombSpokenDe || '').split('\n')) {
      const [said, en, es, simple] = line.split('|').map(x => x.trim());
      if (!said) continue;
      if (en) whole.set(said, { en, es });
      if (simple) plain.push([said, simple]);
    }
    plain.sort((a, b) => b[0].length - a[0].length);                  // the longest phrase first
    const by = new Map(plain);
    const re = plain.length ? new RegExp(EDGE[0] + '(' + plain.map(([s]) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]").replace(/ /g, '\\s+')).join('|') + ')' + EDGE[1], 'giu') : null;
    const list = { whole, by, re };
    lists.set(from, list);
    return list;
  }

  // Without "äh", "ähm" and stutters ("ich ich", "in der in der"). Never empties a sentence.
  function clean(from, text) {
    const src = String(text || '').replace(/\s+/g, ' ').trim();
    if (!FILLERS[from]) return src;
    const cap = startsUpper(src);
    let t = src.replace(new RegExp(`(^|[\\s,–-]+)(?:${FILLERS[from]})(?![\\p{L}\\p{N}'’-])(,?)`, 'giu'), (m, before, comma, at) => {
      if (/[.!?…]/.test(src[at - 1] || '')) return '\u0001';                       // the filler opened a sentence: see the next line
      return before && !/^\s*[-–]/.test(before) && (comma || before.includes(',')) ? ',' : '';
    });
    t = t.replace(/\u0001[\s,.!?…]*(\p{L}?)/gu, (m, next) => ' ' + next.toUpperCase());
    for (let k = 0, was = ''; k < 3 && was !== t; k++) { was = t; t = t.replace(/(?<![\p{L}\p{N}])(\p{L}+(?: \p{L}+)?) \1(?![\p{L}\p{N}])/giu, (m, w) => {
      const second = m.slice(w.length + 1);
      return TWICE.has(w.toLowerCase()) || startsUpper(second) ? m : w;
    }); }
    t = t.replace(/\s+([,.!?…])/g, '$1').replace(/,(?=[,.!?…])/g, '').replace(/,(?=[^\s\d])/g, ', ').replace(/^[\s,–-]+/, '').replace(/\s+/g, ' ').trim();
    if (!/[\p{L}\p{N}]/u.test(t)) return src;
    return cap ? upper(t) : t;
  }

  // Everyday phrases and contractions in plain words.
  function plainWords(from, text) {
    let t = text;
    const keep = (said, now) => startsUpper(said) ? upper(now) : now;
    const { re, by } = listOf(from);
    if (re) t = t.replace(re, m => keep(m, by.get(m.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' '))));      // before the contractions: "los geht's"
    if (from === 'de') {
      t = t.replace(APO, (m, w) => w + ' es');
      t = t.replace(/,\s*(oder|ne|gell|gelle|nich)\?/giu, ', nicht wahr?');                       // "…, oder?" is not "or?"
      t = t.replace(/(?<![\p{L}\p{N}])oder so(?=[,.!?…]|$)/gu, 'oder so etwas').replace(/(?<![\p{L}\p{N}])und so(?=[,.!?…]|$)/gu, 'und solche Sachen');
      t = t.replace(/(?<=\p{L}) halt(?= \p{L})/gu, (m, at, all) => /(^|[^\p{L}])ich$/iu.test(all.slice(0, at)) ? m : '');      // the particle, not "ich halt …"
    }
    const short = SHORT[from];
    if (short) t = t.replace(/[\p{L}]+(?:['’]\p{L}+)?/gu, w => { const s = w.toLowerCase().replace('’', "'"); return Object.hasOwn(short, s) ? keep(w, short[s]) : w; });
    return t;
  }

  // A sentence that is a phrase, or phrases with commas between them ("Ja, genau."): its translation, else null.
  function phrase(from, to, sentence) {
    const { whole } = listOf(from);
    if (!whole.size || (to !== 'en' && to !== 'es')) return null;
    const end = (sentence.match(/[.!?…]+["“”»«]*$/) || [''])[0].replace(/["“”»«]/g, ''), ask = end.includes('?');
    const find = s => { const e = whole.get(keyOf(s).replace(/ ?\?$/, '') + (ask ? '?' : '')); return e && e[to] ? e[to] : null; };
    const show = s => to === 'es' ? (ask ? (s.startsWith('¿') ? s : '¿' + s) + '?' : s + end) : s.replace(/\?$/, '') + end;
    const all = find(sentence);
    if (all) return show(all);
    const parts = sentence.split(/,\s*/);
    if (ask || parts.length < 2 || parts.length > 4) return null;
    const got = parts.map(find);
    if (got.some(x => !x)) return null;
    return show(got.map((x, i) => i && !/^I\b/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x).join(', '));
  }

  function plan(from, to, text) {
    const line = clean(from, text);
    const ends = g.LombSentences ? g.LombSentences.splitLine({ s: 0, e: 1, t: line }).map(x => x.t) : [line];
    const out = [];
    for (const s of ends) {
      const done = phrase(from, to, s), last = out[out.length - 1];
      if (done) out.push({ done });
      else if (last && last.text) last.text += ' ' + s;                 // neighbours stay together: the translator sees more
      else out.push({ text: s });
    }
    return out.map(x => x.text ? { text: plainWords(from, x.text) } : x);
  }

  g.LombSpoken = { plan, clean, plainWords, phrase, listOf };
})(typeof globalThis !== 'undefined' ? globalThis : self);
