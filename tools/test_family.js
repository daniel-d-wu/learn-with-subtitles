// A word opens on My Words (dashboard/family.js, since v0.47.0), with the real dictionary and marks. Run: deno run --allow-read tools/test_family.js
for (const f of ['i18n', 'heard', 'lemma_de', 'lemma_es', 'reflexive', 'dict', 'levels', 'reading', 'sentences', 'marks']) await import(`../extension/core/${f}.js`);
await import('../dashboard/family.js');
const { LombFamily: F, LombDict, LombMarks, LombLevels, LombHeard } = globalThis;
const files = new Map(), load = async p => { if (!files.has(p)) files.set(p, JSON.parse(await Deno.readTextFile('extension/dict/' + p))); return files.get(p); };
const lists = {}, levels = async l => lists[l] ??= LombLevels.create(await load(`levels_${l}.json`), l);
const M = LombMarks.create(LombDict.create(load, levels), levels);
let ok = 0, bad = 0;
const check = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); a === b ? ok++ : (bad++, console.log(`FAIL ${name}\n  got  ${a}\n  want ${b}`)); };

const LINES = {
  de: ['Wir ziehen morgen um.', 'Er zieht sich schnell um.', 'Sie ist gestern umgezogen.', 'Sie hat sich umgezogen.', 'Ich ziehe die Jacke an.', 'Er zieht den Wagen.',
    'Ich warte auf den Bus.', 'Sie wartet schon lange.', 'Er ruft dich an.', 'Sie ruft ihre Mutter an.', 'Ich habe dich angerufen.', 'Er ruft laut.',
    'In der Küche ist es warm.', 'Die Küchen sind klein.', 'Ich bleibe hier, weil es regnet.', 'Er schläft, weil er müde ist.', 'Wir sitzen auf der Bank.',
    'Das Essen ist fertig.', 'Wir essen heute spät.', 'Zieht ihr morgen um?'],
  es: ['Me acuerdo de ti.', 'No se acuerda de nada.', 'Llegaron a un acuerdo.', 'Ayer soñé contigo.', 'Siempre sueña con el mar.', 'Dame la mano.', 'Tiene las manos frías.'],
};
const words = {}, bases = {}, verbs = {}, marks = {};
for (const lang of ['de', 'es']) {
  words[lang] = new Map(); marks[lang] = new Map();
  LINES[lang].forEach((text, i) => LombHeard.tokens(text).forEach(t => {
    const k = LombHeard.wordKey(t.word); (words[lang].get(k) || words[lang].set(k, []).get(k)).push(LINES[lang].ref?.[i] || ((LINES[lang].ref ??= [])[i] = { text, s: i, at: '2026-01-' + String(i + 1).padStart(2, '0') }));
  }));
  const all = [...words[lang].keys()];
  bases[lang] = await M.bases(lang, all.flatMap(w => lang === 'de' ? [w, w + '#n', w + '#l'] : [w])); verbs[lang] = await M.verbs(lang, all);
  for (const text of LINES[lang]) marks[lang].set(text, (await M.line(lang, text, false)).p);
}
function open(lang, base, noun = null) {
  const baseOf = (w, n) => bases[lang][w + (n === true ? '#n' : n === false ? '#l' : '')] || bases[lang][w] || w, want = new Set(F.stems(lang, base));
  const refs = [...words[lang]].filter(([w]) => want.has(baseOf(w, null)) || want.has(baseOf(w, true)) || want.has(baseOf(w, false)) || (verbs[lang][w] || []).some(b => want.has(b))).flatMap(([, r]) => r);
  return F.collect({ lang, base, noun, refs, baseOf, marksOf: t => marks[lang].get(t) });
}
const forms = r => r.forms.map(f => f.text + ' ' + f.n);
let r = open('de', 'umziehen', false);
check('umziehen', forms(r).sort(), ['zieht um 1', 'umgezogen 1', 'ziehen um 1'].sort());
check('umziehen: link', F.related('umziehen', r.others), ['sich umziehen']);
r = open('de', 'sich umziehen', false);
check('sich umziehen', forms(r).sort(), ['sich umgezogen 1', 'zieht sich um 1']);
check('sich umziehen: link', F.related('sich umziehen', new Map([['umziehen', 2], ['anziehen', 1]])), ['umziehen']);
check('sich umziehen: split', r.split, 'zieht … um');
r = open('de', 'ziehen', false);
check('ziehen: only itself', forms(r), ['zieht 1']);
check('ziehen: links', F.related('ziehen', r.others).sort(), ['anziehen', 'sich umziehen', 'umziehen']);
check('warten', forms(open('de', 'warten', false)).sort(), ['warte 1', 'wartet 1']);
r = open('de', 'anrufen', false);
check('anrufen', forms(r), ['ruft an 2', 'angerufen 1']);
check('anrufen: its newest sentence, its pieces', [r.forms[0].lines[0].text, r.forms[0].lines[0].hits, r.split], ['Sie ruft ihre Mutter an.', [1, 4], 'ruft … an']);
check('Küche', forms(open('de', 'küche', true)).sort(), ['Küche 1', 'Küchen 1']);
check('das Essen', forms(open('de', 'essen', true)), ['Essen 1']);
check('essen', forms(open('de', 'essen', false)), ['essen 1']);
check('auf', forms(open('de', 'auf', false)), ['auf 2']);
r = open('de', 'weil', false);
check('weil: one form, two sentences', [forms(r), r.forms[0].lines.length], [['weil 2'], 2]);
check('Bank', forms(open('de', 'bank', true)), ['Bank 1']);
r = open('es', 'acordarse');
check('acordarse', forms(r).sort(), ['me acuerdo 1', 'se acuerda 1'].sort());
check('soñar', forms(open('es', 'soñar')).sort(), ['soñé 1', 'sueña 1'].sort());
check('mano', forms(open('es', 'mano')).sort(), ['mano 1', 'manos 1']);
check('el acuerdo is not acordarse', forms(open('es', 'acuerdo')), ['acuerdo 1']);
// The sentence a word was saved from: the one of the earliest save.
{
  const save = (text, first_saved, line) => ({ text, first_saved, occurrences: [{ t: first_saved, cue_text: line }, { t: first_saved, cue_text: 'later' }] });
  const s = F.start([save('Küchen', '2026-03-12T12:00:00.000Z', 'Die Küchen sind klein.'), save('Küche', '2026-03-10T12:00:00.000Z', 'Die Küche ist warm.')]);
  check('the earliest save', [s.save.text, s.line.cue_text], ['Küche', 'Die Küche ist warm.']);
  check('nothing saved', F.start([]), { save: null, line: null });
  check('a save without a sentence', F.start([{ text: 'x', first_saved: '2026-03-10', occurrences: [] }]).line, null);
}
// The same line on another day counts again, but is one sentence.
const twice = F.collect({ lang: 'de', base: 'warten', refs: [{ text: 'Ich warte.', at: '2026-01-01' }, { text: 'Ich warte.', at: '2026-01-02' }], baseOf: () => 'warten', marksOf: () => [] });
check('two days', [twice.forms.find(f => f.text === 'warte').n, twice.forms.find(f => f.text === 'warte').lines.map(l => l.at)], [2, ['2026-01-02']]);
// Grammar.
const list = await levels('de'), isVerb = v => { const l = v.length > 3 && list.find(v, { noun: false }); return !!l && l.source === 'rank' && l.base === v && F.isVerbName('de', v); };
for (const [v, want] of [['anrufen', 'rufen … an'], ['zurückkommen', 'kommen … zurück'], ['sich ausruhen', 'ruhen … aus'], ['mitbringen', 'bringen … mit'], ['übersetzen', ''], ['wiederholen', ''], ['unterhalten', ''], ['antworten', ''], ['warten', ''], ['einigen', ''], ['beantragen', ''], ['herrschen', '']]) check('separable ' + v, F.separable(v, isVerb), want);
check('plurals', [F.plurals('küche', ['küchen']), F.plurals('haus', ['häuser']), F.plurals('mano', ['manitos', 'manos']), F.plurals('canción', ['canciones'])], [['küchen'], ['häuser'], ['manos'], ['canciones']]);
// A sound label counts only in viewings from before v0.60.3.
{
  const text = '[Musik] Ich mag Musik.', n = ext_ver => F.collect({ lang: 'de', base: 'musik', noun: true, refs: [{ text, at: '2026-12-28', x: { ext_ver } }], baseOf: w => w, marksOf: () => [] }).forms.reduce((s, f) => s + f.n, 0);
  check('sound label, new and old', [n('0.60.3'), n('0.60.2')], [1, 2]);
}
console.log(`${ok} ok, ${bad} failed`);
if (bad) Deno.exit(1);
