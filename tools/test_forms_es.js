// Checks Spanish lookups: base word, note under the word, article and color (the table in the PM's spanish-learning spec), levels,
// "Did you mean…?", and idioms in real lines.
//   deno run --allow-read tools/test_forms_es.js
import '../extension/core/i18n.js';
import '../extension/core/lemma_es.js';
import '../extension/core/dict.js';
import '../extension/core/levels.js';
import '../extension/core/saved.js';
const { formNote, nounHtml, nounFields, savedMeaning, upsertSaved, formName } = globalThis.LombSaved;
const read = async p => JSON.parse(await Deno.readTextFile(new URL('../extension/dict/' + p, import.meta.url)));
const L = globalThis.LombLevels.create(await read('levels_es.json'), 'es');
const D = globalThis.LombDict.create(read, async lang => lang === 'es' ? L : null);
let ok = 0, bad = 0;
const check = (name, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); pass ? ok++ : bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };
const record = (u, word) => Object.assign({ text: u.word || word, lang: 'es', base: u.base, base_alt: u.orBase, form_tag: u.tag, short_gloss: u.gloss }, nounFields(u));
// "el[f]" = the article el in the color of feminine nouns.
const article = r => [...nounHtml(r.text, Object.assign({}, r), true).matchAll(/<span class="(?:lomb-g )?lomb-g-([mfx])">(?:(el|las|la|los)\b)?/g)].filter(m => m[2]).map(m => `${m[2]}[${m[1]}]`).join('/');

// [word, line, base, note, article]
for (const [w, line, base, note, art] of [
  ['fui', 'Ayer fui al cine.', 'ser', 'preterite of ser · or ir', ''],
  ['dámelo', 'Dámelo, por favor.', 'dar', 'from da + me + lo', ''],
  ['vámonos', '¡Vámonos!', 'ir', 'from vamos + nos', ''],
  ['diciéndole', 'Estaba diciéndole la verdad.', 'decir', 'from diciendo + le', ''],
  ['acuerdo', 'No me acuerdo de nada.', 'acordarse', 'present of acordarse', ''],
  ['hablaba', 'Ella hablaba mucho.', 'hablar', 'imperfect of hablar', ''],
  ['tenga', 'Que tenga suerte.', 'tener', 'subjunctive of tener', ''],
  ['dijeron', '', 'decir', 'preterite of decir', ''],
  ['canciones', 'Me gustan las canciones.', 'canción', 'pl. of la canción', 'las[f]'],
  ['luces', 'Apaga las luces.', 'luz', 'pl. of la luz', 'las[f]'],
  ['jóvenes', 'los jóvenes', 'joven', 'pl. of el/la joven', 'los[m]/las[f]'],
  ['bonita', 'Es muy bonita.', 'bonito', 'f. of bonito', ''],
  ['bonitas', 'Son muy bonitas.', 'bonito', 'f. pl. of bonito', ''],
  ['cafecito', 'un cafecito', 'café', 'small form of el café', 'el[m]'],
  ['rapidísimo', 'Va rapidísimo.', 'rápido', 'very rápido', ''],
  ['agua', 'Quiero agua.', undefined, '', 'el[f]'], ['aguas', '', 'agua', 'pl. of el agua', 'las[f]'], ['águila', '', undefined, '', 'el[f]'],
  ['estudiante', '', undefined, '', 'el[m]/la[f]'], ['artista', '', undefined, '', 'el[m]/la[f]'],
  ['mano', '', undefined, '', 'la[f]'], ['problema', '', undefined, '', 'el[m]'], ['día', '', undefined, '', 'el[m]'], ['libro', '', undefined, '', 'el[m]'], ['casa', '', undefined, '', 'la[f]'],
  ['libros', '', 'libro', 'pl. of el libro', 'los[m]'], ['gafas', '', undefined, '', 'las[f]'],
  ['capital', 'Madrid es la capital.', undefined, '', 'la[f]'], ['capital', 'Invierte el capital.', undefined, '', 'el[m]'],
  ['orden', 'El orden importa.', undefined, '', 'el[m]'], ['orden', 'Es una orden.', undefined, '', 'la[f]'],
  ['está', 'Está aquí.', 'estar', 'present of estar', ''], ['esta', 'esta casa', 'este', 'f. of este', ''],
  ['cancion', 'una cancion', undefined, '', 'la[f]'],
  // more of the spec's examples, and their counterparts
  ['cómpralo', '', 'comprar', 'from compra + lo', ''], ['fue', 'Se fue a casa.', 'irse', 'preterite of irse', ''], ['fue', 'Fue ayer.', 'ser', 'preterite of ser · or ir', ''],
  ['dijo', 'Me dijo que no.', 'decir', 'preterite of decir', ''], ['siéntate', '', 'sentarse', 'from sienta + te', ''], ['hacerlo', '', 'hacer', 'from hacer + lo', ''],
  ['creo', 'Creo que sí.', 'creer', 'present of creer · or crear', ''], ['habla', 'Ella habla español.', 'hablar', 'present of hablar', ''], ['como', 'Yo como pan.', 'comer', 'present of comer', ''],
  ['hablamos', '', 'hablar', 'present or preterite of hablar', ''], ['profesora', '', 'profesor', 'f. of profesor', 'la[f]'], ['dia', 'todo el dia', undefined, '', 'el[m]'], ['razon', 'sin razon', undefined, '', 'la[f]'],
]) {
  const r = await D.lookup('es', w, line), u = r.found ? r.uses[0] : {}, rec = record(u, w);
  check(`${w}${line ? ` (${line})` : ''}`, [u.base, formNote(rec), article(rec)], [base, note, art]);
}
// Real pairs that differ only by the accent are never mixed up.
for (const w of ['esta', 'está', 'el', 'él', 'si', 'sí', 'tu', 'tú', 'mas', 'más', 'que', 'qué', 'solo', 'sólo']) {
  const r = await D.lookup('es', w, '');
  check(`${w} stays ${w}`, [r.found, r.via, r.found && r.uses[0].word], [true, 'word', w]);
}
const fui = (await D.lookup('es', 'fui', '')).uses;
check('fui: both meanings', fui.map(u => [u.base, /^go/.test(u.gloss) || /^be/.test(u.gloss)]), [['ser', true], ['ir', true]]);
const cap = (await D.lookup('es', 'capital', 'la capital')).uses.filter(u => u.pos === 'noun');
check('capital: both meanings, the one in the line first', cap.map(u => [u.gender, u.gloss]), [['f', 'capital (city)'], ['m', '(finance) capital']]);
check('no compounds in Spanish', (await D.lookup('es', 'casalibro', '')).found, false);
const saved = upsertSaved(null, { text: 'fui', words: ['fui'], ...record(fui[0], 'fui'), meaning_lang: 'en' }, { t: '2026-12-19T10:00:00Z', vid: 'v', cue_text: 'Ayer fui.' });
check('saved: both verbs', [formNote(saved), formName(saved)], ['preterite of ser · or ir', 'preterite']);

// In the user's language.
const I = globalThis.LombI18n, inLang = (lang, r) => { I.setLang(lang); const n = formNote(r); I.setLang('en'); return n; };
const dame = record((await D.lookup('es', 'dámelo', '')).uses[0]);
check('Deutsch', [inLang('de', saved), inLang('de', dame)], ['Präteritum von ser · oder ir', 'aus da + me + lo']);
check('Español', [inLang('es', saved), inLang('es', dame)], ['pretérito de ser · o ir', 'de da + me + lo']);

// Levels of common words, and no level for names and numbers.
for (const [w, base, band] of [['fui', 'ser', 'A1'], ['casa', 'casa', 'A1'], ['casas', 'casa', 'A1'], ['habla', 'hablar', 'A1'], ['sé', 'saber', 'A1'], ['canciones', 'canción', 'A1'], ['agua', 'agua', 'A1'],
  ['el', 'el', 'A1'], ['quizás', 'quizá', 'A1'], ['increíble', 'increíble', 'A1'], ['zapato', 'zapato', 'A2'], ['cerveza', 'cerveza', 'A2'], ['bruja', 'bruja', 'B1'], ['mariposa', 'mariposa', 'B2'], ['relámpago', 'relámpago', 'C1+'], ['dámelo', 'dar', 'A1'],
  ['niñas', 'niña', 'A1'], ['Madrid', null], ['tres', null], ['xyzzyq', null]]) {
  const l = L.find(w, { base: ((await D.lookup('es', w, '')).uses || [])[0]?.base });
  check(`level of ${w}`, l && [l.base, l.band], base && [base, band]);
}
check('año and ano are different words', [L.baseOf('año'), L.baseOf('ano')], ['año', 'ano']);

// "Did you mean…?"
for (const [w, want] of [['tanbién', 'también'], ['espanta', null], ['hombe', 'hombre'], ['llover', null], ['cabayo', 'caballo'], ['baca', null], ['nesesario', 'necesario'], ['xqzwk', undefined]]) {
  const r = await D.lookup('es', w, ''), s = r.found ? null : (await D.suggest('es', w))[0];
  if (want !== null) check(`${w}: did you mean`, s && s.word, want);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
