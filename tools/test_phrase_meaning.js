// Checks the translation of saved phrases (extension/core/phrase_meaning.js) with a made-up server and storage.
//   deno run --allow-read tools/test_phrase_meaning.js
for (const f of ['i18n', 'lemma_es', 'saved', 'translate_one', 'phrase_meaning']) await import('../extension/core/' + f + '.js');
const S = globalThis.LombSaved, P = globalThis.LombPhraseMeaning, I = globalThis.LombI18n;
let ok = 0, bad = 0;
const check = (name, pass, got = '') => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : '   got ' + JSON.stringify(got)}`); };

let all, asked, reply, day, to, during;
const store = { get: async k => structuredClone(k === null ? all : k in all ? { [k]: all[k] } : {}), set: async o => { Object.assign(all, structuredClone(o)); } };
const start = (records = [], native = 'en') => {
  all = {}; asked = []; day = '2026-01-05'; to = native; during = null; reply = (f, t, text) => ({ text: `${t}: ${text}` });
  for (const r of records) all['s:' + r.lang.split('-')[0] + ':' + r.text.toLowerCase()] = r;
  return P.create({ store, native: async () => to, today: () => day, gap: 0, ask: async (...a) => { asked.push(a); if (during) await during(); return reply(...a); } });
};
const rec = (text, lang = 'de', more = {}) => ({ rec: 'saved', schema: 4, key: text.toLowerCase(), text, words: text.split(' '), lang, phrase: true, short_gloss: '', gloss: null, cue_text: 'Secret line: ' + text + '.', title: 'Secret title',
  occurrences: [{ t: '2026-01-01T10:00:00Z', cue_text: 'Secret line: ' + text + '.' }], last_saved: '2026-01-01T10:00:00Z', save_count: 1, ...more });
const at = text => Object.values(all).find(r => r.text === text), short = (text, l = to) => at(text)?.meanings?.[l]?.short;

// ---------- right after saving ----------
for (const [lang, native, text] of [['de', 'en', 'zum Glück schon'], ['de', 'es', 'zum Glück schon'], ['es', 'en', 'de vez en nada'], ['es', 'de', 'de vez en nada'], ['de-DE', 'en', 'zum Glück schon']]) {
  const p = start([rec(text, lang)], native), key = Object.keys(all)[0];
  await p.saved(key);
  check(`${lang} → ${native}: only the languages and the phrase are asked for`, JSON.stringify(asked) === JSON.stringify([[lang.slice(0, 2), native, text]]), asked);
  check(`${lang} → ${native}: kept as machine-translated`, JSON.stringify(at(text).meanings) === JSON.stringify({ [native]: { short: `${native}: ${text}`, src: 'mt' } }), at(text));
  I.setLang(native);
  check(`${lang} → ${native}: shown with the small sign`, S.bulletsHtml(at(text)).includes(I.t('box.machine')) && S.meaningText(at(text)) === `${native}: ${text}`, S.bulletsHtml(at(text)));
  await p.saved(key);
  check(`${lang} → ${native}: asked once`, asked.length === 1);
}
I.setLang('en');
for (const [name, r, native = 'en'] of [['the dictionary knows it', rec('auf der Hut', 'de', { short_gloss: 'careful' })], ['it knows only the long meaning', rec('auf der Hut', 'de', { gloss: 'careful' })], ['the user speaks the language of the video', rec('auf der Hut'), 'de'],
  ['a single word', rec('Hut', 'de', { phrase: false })], ['a verb with its pieces', rec('ziehe mich um', 'de', { phrase: false, verb: 'umziehen' })], ['another language', rec('tout de suite', 'fr')], ['a sound', rec('[laute Musik]')], ['too long', rec('sehr '.repeat(130).trim())]]) {
  const p = start([r], native), before = JSON.stringify(all);
  await p.saved(Object.keys(all)[0]); await p.older('de');
  check('nothing is sent or changed: ' + name, !asked.length && JSON.stringify(all) === before, asked);
}

// ---------- the answer comes too late ----------
{
  let p = start([rec('ab und wann')]); const key = Object.keys(all)[0];
  during = async () => { delete all[key]; };
  await p.saved(key);
  check('deleted before the answer: it does not come back', !(key in all));
  p = start([rec('ab und wann')]); during = async () => { all[key].short_gloss = 'now and when'; };
  await p.saved(key);
  check('the dictionary was faster: its meaning stays the only one', !all[key].meanings && all[key].short_gloss === 'now and when', all[key]);
  p = start([rec('ab und wann')]); during = async () => { all[key].save_count = 2; };
  await p.saved(key);
  check('saved again meanwhile: both are kept', all[key].save_count === 2 && short('ab und wann') === 'en: ab und wann');
  all[key].short_gloss = 'from the dictionary';
  check('the dictionary learns it later: its meaning is shown', S.meaningText(all[key]) === 'from the dictionary' && !S.bulletsHtml(all[key]).includes(I.t('box.machine')), S.bulletsHtml(all[key]));
}

// ---------- no answer ----------
{
  const p = start([rec('ab und wann')]), key = Object.keys(all)[0];
  reply = () => ({ error: 'none' });
  await p.saved(key); await p.saved(key); await p.older('de');
  check('offline: asked once that day, nothing written into the phrase', asked.length === 1 && !all[key].meanings, asked);
  check('no text in the count', !/ab und wann|Secret/.test(JSON.stringify(all.phraseTr)), all.phraseTr);
  day = '2026-01-06'; reply = () => ({ text: 'now and then' });
  await p.older('de');
  check('another day: tried again', short('ab und wann') === 'now and then' && asked.length === 2);
}

// ---------- the page Saved phrases is opened ----------
const many = n => Array.from({ length: n }, (_, i) => rec('Wort und Zahl ' + String.fromCharCode(97 + i), 'de', { last_saved: `2026-01-01T10:${String(i).padStart(2, '0')}:00Z` }));
{
  let p = start([...many(25), rec('de vez en nada', 'es')]);
  await p.older('de');
  check('old ones: 20 a day, the newest first, only this language', asked.length === 20 && asked[0][2].endsWith(' y') && asked[19][2].endsWith(' f') && asked.every(a => a[0] === 'de'), asked.map(a => a[2]));
  await p.older('de'); await p.older('es');
  check('opened again the same day: nothing more', asked.length === 20);
  const key = 's:de:neu und jetzt'; all[key] = rec('neu und jetzt');
  await p.saved(key);
  check('one saved now is still translated', short('neu und jetzt') === 'en: neu und jetzt');
  day = '2026-01-06'; await p.older('de');
  check('the rest the next day', asked.length === 26 && many(25).every(r => short(r.text)));

  p = start(many(8)); reply = () => ({ error: 'none' });
  await p.older('de');
  check('no internet: two tries, the others stay for another day', asked.length === 2);
  p = start(many(8)); reply = () => ({ error: 'day' });
  await p.older('de');
  check("today's 100 are used up: stops at once", asked.length === 1);

  p = start(many(8)); let let1; during = () => new Promise(r => { let1 = r; });
  const run = p.older('de'); await new Promise(r => setTimeout(r, 5));
  all['s:de:neu und jetzt'] = rec('neu und jetzt'); const now = p.saved('s:de:neu und jetzt'); during = null; let1(); await now;
  check('a new one does not wait for all the old ones', asked.length <= 3 && short('neu und jetzt') === 'en: neu und jetzt', asked.length);
  await run;
}
{
  const p = start([rec('ab und wann')], 'en'); await p.saved(Object.keys(all)[0]);
  to = 'es'; await p.older('de');
  check('another language is chosen the same day: not asked twice', asked.length === 1);
  day = '2026-01-06'; await p.older('de');
  check('the next day in that language too, the first one stays', short('ab und wann', 'es') === 'es: ab und wann' && short('ab und wann', 'en') === 'en: ab und wann', at('ab und wann'));
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
