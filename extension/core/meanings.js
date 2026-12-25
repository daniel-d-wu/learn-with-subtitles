// Meanings in the user's language (settings.nativeLang), in the background service worker. Per word, in this order:
//   1. our dictionary in that language: dict/<learned>-<native>/ (made by tools/build_meanings.js from Wiktionary's
//      translation lists; about 9 in 10 of the 5,000 most common words), looked up by base word                          -> src "dict"
//   2. Chrome's on-device translation of the short English meaning (translate/translate.js)                              -> src "mt"
//   3. nothing: the English meaning stays, with a note
// A video in the user's own language (German words for a German speaker, since v0.24.0): definitions in that language, from
// dict/<lang>-<lang>/ (tools/build_definitions.js). No machine translation: from English back into German it would only give the word.
// Forms, gender and word parts always come from the big dictionaries (core/dict.js).
//
// A meaning: { lang, short, src: "dict" | "mt", full? }   full = the dictionary's fuller definitions, if they say more.
// Saved records keep it as meanings: { <lang>: { short, src, full? } } (core/saved.js).
//
// create({ dict, translate }): dict = LombDict.create(…); translate(text, to) -> Promise of the translation, or null.
(function (g) {
  'use strict';
  // Raise this when the dictionaries are rebuilt: saved words then get the new meanings, once per language (storage: meaningsDict).
  const DICT_VERSION = 3;
  // A word may only take the meaning of the same kind of word: essen (verb), Essen (noun).
  const kind = pos => pos === 'noun' || pos === 'name' || pos === 'verb' ? pos : 'other';
  // Made from a base word but with a meaning of its own: "cafecito" is not simply "café".
  const MADE = new Set(['diminutive', 'augmentative', 'superlative']);
  // Nouns spelled the same: der See (lago) must not get the meaning of die See (mar). Unknown genders fit anything.
  const fits = (a, b) => !/^[mfn]/.test(a || '') || !b || b.split('|').some(x => a.split('|').includes(x));
  const AUX = /^(can|could|may|might|must|shall|should|will|would|to)\b/;
  const first = short => String(short || '').split(/[;,]\s*/)[0].trim();
  // Is there anything to look up? Not for English: the big dictionaries have those meanings.
  const wanted = (lang, to) => !!to && to !== 'en' && !!lang;
  const SEP = ' · ';                // between full definitions (they can have commas and semicolons themselves)

  function create({ dict, translate }) {
    // english: the English meaning of the reading; two readings can differ in nothing else.
    async function fromDict(lang, to, word, pos, gender, english) {
      const list = ((await dict.probe(`${lang}-${to}`, word)) || []).filter(u => (!pos || kind(u[1]) === kind(pos)) && fits(gender, u[4]));
      const u = (english && list.find(x => x[0] === word && x[1] === pos && x[5] === english)) || list.find(x => x[0] === word && x[1] === pos) || list.find(x => x[0] === word) || list[0];
      if (!u) return null;
      const full = (u[3] || []).map(s => s || u[2]).join(lang === to ? SEP : '; ');
      return Object.assign({ lang: to, short: u[2], src: 'dict' }, full && full !== u[2] ? { full } : {});
    }
    // Verbs are translated as "to go; to leave": "leave" alone could be read as an order.
    async function byMachine(lang, gloss, pos, to) {
      const text = String(gloss || '').trim();
      if (!text || lang === to) return null;
      const asVerb = pos === 'verb' && !text.endsWith('…');
      const out = await translate(asVerb ? text.split('; ').map(x => AUX.test(x) ? x : 'to ' + x).join('; ') : text, to);
      let short = String(out || '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
      if (asVerb && to === 'de') short = short.split('; ').map(x => x.replace(/^zu (?=\S+$)/, '')).join('; ');
      return short ? { lang: to, short, src: 'mt' } : null;
    }
    // One word with its English meaning (no dictionary reading: expressions, live Wiktionary).
    const ofWord = async (lang, to, word, pos, gloss, gender) => !wanted(lang, to) ? null : (await fromDict(lang, to, word, pos, gender, gloss)) || byMachine(lang, gloss, pos, to);

    // A reading from core/dict.js.
    async function ofUse(lang, to, u) {
      if (!wanted(lang, to) || !u) return null;
      // sich umziehen is not umziehen (mudarse): our own meaning, or the dictionary's if the verb means the same without sich.
      if (u.self) {
        if (u.selfIn && u.selfIn[to]) return { lang: to, short: u.selfIn[to], src: 'dict' };
        const plain = await dict.probe(lang, u.base), own = (plain || []).find(x => x[1] === 'verb' && x[2]);
        return own && first(own[2]) === first(u.gloss) ? fromDict(lang, to, u.base, u.pos) : byMachine(lang, u.gloss, u.pos, to);
      }
      const split = u.parts && u.parts.length > 1, verbSplit = String(u.base || '').includes(' + ');
      if (split && !verbSplit && lang === to) {  // its own definition, or that of its last part: a Krämerbrücke is a Brücke
        const own = await fromDict(lang, to, u.word, u.pos, u.gender), last = u.parts[u.parts.length - 1].word;
        const part = own || await fromDict(lang, to, last, u.pos) || await fromDict(lang, to, last, '');
        return !part || own ? own : { lang: to, short: `${last}: ${part.short}`, src: 'dict' };
      }
      if (split && !verbSplit) {                // Krämer + Brücke: the parts' meanings, as in English
        const parts = await Promise.all(u.parts.map(async p => p.gloss ? ofWord(lang, to, p.word, '', p.gloss) : { short: p.word, src: 'dict' }));
        return parts.every(Boolean) ? { lang: to, short: parts.map(p => first(p.short)).join(' + '), src: parts.some(p => p.src === 'mt') ? 'mt' : 'dict' } : null;
      }
      const base = verbSplit ? u.base.split(' + ').pop() : MADE.has(u.tag) && lang !== to ? null : u.nounBase || u.base;
      // Small words with a meaning of their own here: muy is "sehr", not "viel" (mucho).
      const own = !verbSplit && kind(u.pos) === 'other' && u.pos !== 'adjective' && u.word !== base && await fromDict(lang, to, u.word, u.pos);
      return own || (base && await fromDict(lang, to, base, u.pos, u.gender, u.gloss)) || (!verbSplit && await fromDict(lang, to, u.word, u.pos, u.gender, u.gloss)) || byMachine(lang, u.gloss, u.pos, to);
    }

    // Adds `local` to every reading and "Did you mean…?" word of a lookup. Waits at most `ms` for translations: `late` is
    // set if one is not ready (it is remembered when it comes, so the next lookup has it).
    async function addTo(res, lang, to, ms = 700) {
      if (!wanted(lang, to)) return res;
      const items = [...(res.uses || []).map(u => [u, ofUse(lang, to, u)]), ...(res.suggest || []).map(s => [s, ofWord(lang, to, s.word, '', s.gloss)])];
      let timer = 0;
      const limit = new Promise(done => { timer = setTimeout(() => done('late'), ms); });
      await Promise.all(items.map(async ([x, p]) => {
        const local = await Promise.race([p.catch(() => null), limit]);
        if (local === 'late') res.late = true; else if (local) x.local = local;
      }));
      clearTimeout(timer);
      // English has "good", "well" and "okay" for gut; the German definition can be the same one: say it once.
      if (lang === to && res.uses) res.uses = res.uses.filter((u, i, all) => !u.local || all.findIndex(x => x.local && x.local.short === u.local.short && x.base === u.base && x.gender === u.gender) === i);
      return res;
    }

    // Fills in the meanings of saved words that have none in this language yet. Safe to run again.
    // After a dictionary update, words that have one are looked up again too, in the dictionary only (no translation needed).
    async function fillSaved(store, to) {
      const S = g.LombSaved, all = await store.get(null), seen = all.meaningsDict || {};
      const update = !!to && to !== 'en' && seen[to] !== DICT_VERSION, hasOne = r => !!(r && r.meanings && r.meanings[to]);
      const todo = Object.keys(all).filter(k => k.startsWith('s:') && S.isMerged(all[k]) && (S.needsMeaning(all[k], to) || (update && hasOne(all[k]))));
      const dictOnly = update ? create({ dict, translate: async () => null }) : null;
      let filled = 0, failed = false;
      for (const k of todo) {
        const r = all[k], lang = String(r.lang).split('-')[0].toLowerCase(), latest = r.occurrences[r.occurrences.length - 1] || {};
        const again = hasOne(r), by = again ? dictOnly : { ofUse, ofWord };
        let local = null;
        try {
          // The reading it was saved with has the same English meaning.
          // A verb with several pieces ("ziehe mich um"): by its first piece, at its place in the line.
          const res = r.phrase || (r.verb && !latest.at) ? null : r.verb ? await dict.lookup(lang, r.words[0], latest.cue_text || '', false, undefined, latest.at[0])
            : await dict.lookup(lang, r.text, latest.cue_text || '');
          const use = res && res.found && res.uses.find(u => u.gloss === r.short_gloss);
          local = use ? await by.ofUse(lang, to, use) : await by.ofWord(lang, to, r.base || r.entry || r.text, r.gender ? 'noun' : '', r.short_gloss, r.gender);
        } catch (e) { failed = true; continue; }
        const now = local && (await store.get(k))[k];       // may have been deleted or saved again meanwhile
        if (!now || !(again ? hasOne(now) : S.needsMeaning(now, to))) continue;
        if (again && local.short === now.meanings[to].short && now.meanings[to].src === 'dict') continue;
        const { [to]: _old, ...others } = now.meanings || {};
        await store.set({ [k]: Object.assign({}, now, S.withMeaning(again ? Object.assign({}, now, { meanings: others }) : now, local)) });
        filled++;
      }
      if (update && !failed) await store.set({ meaningsDict: Object.assign({}, (await store.get('meaningsDict')).meaningsDict, { [to]: DICT_VERSION }) });
      return { checked: todo.length, filled };
    }
    return { ofWord, ofUse, addTo, fillSaved };
  }
  g.LombMeanings = { create, wanted, SEP };
})(typeof globalThis !== 'undefined' ? globalThis : self);
