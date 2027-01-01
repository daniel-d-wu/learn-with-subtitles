// deno run --allow-read --allow-write=dashboard/data tools/build_bar.js <large_de.msgpack.gz>
// Then run build_plurals.js: it adds the plurals the dictionary names to bar_de.json.
// Compact reverse index for My Words: the forms of each verb by piece of the bar, and the plurals that need a decision.
// The first form of a group is the example on the bar. A group that starts with a space has no example: none of its forms is common enough.
// The file is wordfreq's German list (see wordfreq.js); only the order of the forms comes from it. For Spanish no list is needed:
// the example is the form for él / ella, and an irregular participle goes before a regular one (roto, not rompido).
import { fold, readWordfreq } from './wordfreq.js';
await import('../extension/core/heard.js'); await import('../dashboard/family.js');
const USUAL = {
  m: 'finne gummi ketchup stack treff',
  f: 'geisel jade kiwi nutella salsa wallet zucchini',
  n: 'alias barometer bauteil beachvolleyball beige biathlon corpus dings drittel emoji event facelift fax final flair fünftel gehalt gör hasch haschisch kalkül karaoke komplott konsulat level loft log logo match modem modul ozon patriarchat pfand pfefferspray photo pogrom poster ram review schmalz selfie spray tattoo terminal thermometer token viertel virus yard yoga zehntel zen zepter'
};
const list = await readWordfreq(Deno.args[0]), freq = w => (list.get(fold(w)) || {}).freq || 0;
const SPECIAL = { essen:'isst', lesen:'liest', sehen:'sieht', geben:'gibt', nehmen:'nimmt', treten:'tritt', sprechen:'spricht', brechen:'bricht', helfen:'hilft', werfen:'wirft', sterben:'stirbt', treffen:'trifft', vergessen:'vergisst', laufen:'läuft', fahren:'fährt', fallen:'fällt', halten:'hält', lassen:'lässt', schlafen:'schläft', tragen:'trägt', fangen:'fängt', schlagen:'schlägt', waschen:'wäscht', laden:'lädt', raten:'rät', wachsen:'wächst', stoßen:'stößt', gelten:'gilt', wissen:'weiß', stechen:'sticht', werben:'wirbt', bergen:'birgt', befehlen:'befiehlt', empfehlen:'empfiehlt', geschehen:'geschieht', graben:'gräbt', blasen:'bläst', schwellen:'schwillt', fechten:'ficht', flechten:'flicht', schmelzen:'schmilzt', saufen:'säuft', stehlen:'stiehlt', verderben:'verdirbt', quellen:'quillt', dreschen:'drischt', schelten:'schilt', schrecken:'schrickt', backen:'bäckt', melken:'milkt' };
const CHANGE = new RegExp('(' + Object.keys(SPECIAL).sort((a, b) => b.length - a.length).join('|') + ')$');
// Nouns whose plural looks like the singular; the dictionary has no plural entry for them. -chen always.
const SAME = /(?:(?<!^ra|dornrös|schneewitt)chen|abkommen|einkommen|becken|balken|barren|besen|bissen|bolzen|brunnen|daumen|degen|beben|felsen|flecken|streifen|fohlen|galgen|gaumen|wagen|verfahren|vorhaben|treffen|gulden|gutachten|guthaben|happen|haufen|hoden|hufeisen|karpfen|kissen|klumpen|knoten|kolben|küken|lappen|lumpen|anliegen|darlehen|anwesen|^wesen|lebewesen|rahmen|reifen|riemen|samen|schatten|schinken|schlitten|spaten|sticker|stollen|tresen|tropfen|unternehmen|unterfangen|volksbegehren|pfosten|wappen|(?:^|suppen|unter)teller|ellbogen|nacken|kragen|^tower|vergnügen|^knie|finale)$/;
// Listed with a plural that nobody says, or with another one (die Singles).
const NOT_SAME = /(?:mangel|handel|wandel|ekel|^(?:beige|geisel|geheiß|mosel|randale|single|puzzle|triple|rummel|nickel|tage|isolierstoff|verbundstoff))$/;
// Decided by hand: the most common spelling is another word there (die Bande, das Alter – die Alten).
const PLURAL = { band: 'bänder', floß: 'flöße', bund: 'bünde', alter: 'alter', geisel: 'geiseln', single: 'singles', puzzle: 'puzzles' };
const PERFECT = { abstreuen: 'abgestreut', bewegen: 'bewegt bewogen', fortbewegen: 'fortbewegt', niesen: 'geniest', rächen: 'gerächt', hängen: 'gehangen gehängt', abhängen: 'abgehangen abgehängt', anhängen: 'angehängt angehangen',
  überbacken: 'überbacken', überwiegen: 'überwogen', übereinstimmen: 'übereingestimmt', bevormunden: 'bevormundet', umhinkönnen: 'umhingekonnt' };
const PAST = { schwören: 'schwor', knien: 'kniete', betreiben: 'betrieb', hängen: 'hing', bellen: 'bellte', bleichen: 'bleichte', kreischen: 'kreischte', küren: 'kürte', saugen: 'saugte', weben: 'webte', rauslassen: 'rausließ' };                                        // der Schwur is a noun
const SEPARABLE = [...LombFamily.LONG, ...'zurück zusammen weiter fest statt teil fern nach her hin los mit vor weg auf aus bei ab an ein zu da wieder'.split(' ')];
// Split verbs whose participle has -ge-, by hand: "durchschnitten" is also "we cut", so counting words can't tell (ist durchgeschnitten).
const GE = new Set(('durchblicken durchessen durchfädeln durchhängen durchklingen durchkoppeln durchkriechen durchkönnen durchlüften durchmüssen durchpausen durchputzen durchrinnen durchscheinen durchschimmern durchschneiden '
  + 'durchseihen durchsteigen durchtragen durchwursteln durchzappen durchzwicken durchzwängen umblicken umhaben umkleiden umlaufen umlauten umlügen umschlichten umschütten umtragen umtreiben umwenden unterdöppen '
  + 'unterkriegen untersinken volllaufen vollmachen vollschöpfen widerhallen wiederhaben wiederkehren überbeugen überhelfen überkochen überrinnen überschießen überschäumen').split(' '));
const STAYS = /^(be|emp|ent|er|ge|miss|ver|zer)/, EITHER = /^(hinter|über|unter|wieder|wider|durch|voll|um)/;

for (const lang of ['de', 'es']) {
  const de = lang === 'de', byBase = new Map(), same = new Set(), plurals = new Map(), genders = new Map(), first = new Map(), other = new Map();
  const folder = 'extension/dict/' + lang;
  for (const { name } of Deno.readDirSync(folder)) {
    if (!/^\d+\.json$/.test(name)) continue;
    for (const [word, entries] of Object.entries(JSON.parse(Deno.readTextFileSync(folder + '/' + name)))) {
      // The gender of the first noun that has a meaning (der Mensch, der Teil), and words that are a verb only in second place (modern, militar).
      const real = entries.filter(x => !x[4]), named = real.filter(x => x[1] === 'noun' && x[2] && /^[mfn]$/.test(x[6]));
      if (new Set(real.filter(x => x[1] === 'noun').map(x => x[6])).size > 1 && named.length) first.set(word, named[0][6]);
      if (real.some(x => x[1] === 'verb') && (de ? real.some(x => x[1] === 'adjective') : real[0][1] !== 'verb')) other.set(word, 1);
      for (const [spelling, pos, , , base, tag, person, subtype] of entries) {
        if (de && pos === 'noun' && base && subtype === 'c' && tag === 'plural' && word === base.toLowerCase() + 'n') same.add(base.toLowerCase());
        if (de && pos === 'noun' && base && tag === 'plural') { const b = base.toLowerCase(); (plurals.get(b) || plurals.set(b, new Set()).get(b)).add(word); }
        if (de && pos === 'noun' && !base && person && !genders.has(spelling.toLowerCase())) genders.set(spelling.toLowerCase(), person);
        if (de && pos === 'noun' && !base && SAME.test(spelling.toLowerCase())) same.add(spelling.toLowerCase());
        if (pos !== 'verb' || !base || !/^\p{Ll}+$/u.test(base) || !(de ? /n$/ : /[aeií]r(se)?$/).test(base)) continue;
        if (!byBase.has(base)) byBase.set(base, []);
        byBase.get(base).push({ word, tag, person });
      }
    }
  }
  const has = (v, w) => (byBase.get(v) || []).some(x => x.word === w);
  const stemOf = v => v.replace(/(?<=e[lr])n$|en$|n$/, '');
  const weakT = v => { const s = stemOf(v); return /[td]$/.test(s) || /(?:[^aeiouäöüylrhmn]|ch)[mn]$/.test(s) ? s + 'et' : s + 't'; };       // arbeitet, öffnet, atmet; lernt, wohnt
  // The dictionary names two genders in no order (Konsulat: m or n). The usual one, by hand; every other word keeps the first letter.
  if (de) for (const [x, list] of Object.entries(USUAL)) for (const w of list.split(' ')) first.set(w, x);
  // The participles, the most common first.
  const memo = new Map();
  function participles(v) {
    if (memo.has(v)) return memo.get(v);
    memo.set(v, []);
    if (PERFECT[v]) { memo.set(v, PERFECT[v].split(' ')); return memo.get(v); }
    const tagged = (byBase.get(v) || []).filter(x => x.tag === 'past participle').map(x => x.word).filter(freq), out = new Set(tagged);          // "verloffen" is in no text
    const p = SEPARABLE.filter(x => v.startsWith(x) && byBase.has(v.slice(x.length))).sort((a, b) => b.length - a.length)[0];
    const strong = (byBase.get(v) || []).some(x => x.tag === 'past' && !x.word.endsWith('te'));
    const stays = STAYS.exec(v), either = EITHER.exec(v), prefix = (stays || either || [])[0];
    if (!tagged.length && v.endsWith('ieren')) out.add(weakT(v));
    else if (!tagged.length && p && p.length > (either ? either[0].length : 0)) for (const x of participles(v.slice(p.length))) out.add(p + x);
    else if (prefix && (either || !tagged.length)) {
      const root = v.slice(prefix.length), of = byBase.has(root) ? participles(root).filter(x => freq(x) >= freq(participles(root)[0]) / 20) : [];
      const weak = weakT(v), old = byBase.get(v).filter(x => x.tag === 'past').map(x => freq(x.word));
      const regular = has(v, weak + 'e') && old.every(x => x <= freq(weak + 'e'));        // bereiten, bereitete: not from reiten
      const made = regular ? [weak] : of.length ? of.map(x => prefix + x.replace(/^ge/, '')) : tagged.length || strong ? [] : [weak];
      const sure = tagged.some(x => freq(x) > 1e-7);
      for (const x of made) if (x === v ? !sure : has(v, x)) out.add(x);
      if (!out.size && strong) out.add(v);                                   // vergessen, vergaß, vergessen
    }
    if (GE.has(v)) { const root = v.slice(either[0].length), of = participles(root); memo.set(v, (of.length ? of : ['ge' + weakT(root)]).map(x => either[0] + x)); return memo.get(v); }
    const words = [...out].sort((a, b) => freq(b) - freq(a)), top = freq(words[0] || '');
    memo.set(v, words.filter(x => freq(x) >= top / 50));
    return memo.get(v);
  }
  const verbs = Object.create(null);
  for (const base of [...byBase.keys()].sort()) {
    const forms = byBase.get(base), groups = (de ? [0, 1, 2] : [0, 1, 2, 3, 4]).map(() => new Set());
    let examples;
    if (de) {
      const stem = stemOf(base), exists = w => has(base, w), t = weakT(base), regular = exists(t) || !exists(stem + 'et') ? t : stem + 'et', weak = t + 'e';
      // Present: only indicative endings. Untagged forms also include the two subjunctives.
      const change = CHANGE.exec(base), changed = change ? base.slice(0, change.index) + SPECIAL[change[0]] : '';
      const third = [changed, regular, stem + 't'].filter(w => w && exists(w));
      for (const w of [...third, stem + 'e', stem + 'st', ...(regular.endsWith('et') ? [stem + 'est'] : []), ...(/e[lr]$/.test(stem) ? [stem.replace(/e([lr])$/, '$1e')] : [])]) if (exists(w)) groups[0].add(w);
      if (exists(changed)) for (const you of [changed.slice(0, -1) + 'st', changed + 'st']) if (exists(you)) groups[0].add(you);
      // Past: what the dictionary calls past, and the regular -te.
      const past = forms.filter(x => x.tag === 'past').map(x => x.word), regularPast = past.some(w => w.endsWith('te') && w !== weak && w !== stem + 'te') ? '' : [weak, stem + 'te'].find(exists) || (!past.length && freq(weak) ? weak : '');
      for (const w of past) groups[1].add(w);
      if (regularPast) for (const end of ['', 'n', 'st', 't']) if (!end || exists(regularPast + end) || !past.length) groups[1].add(regularPast + end);
      const he = [...groups[1]].filter(w => ![...groups[1]].some(x => x !== w && ['n', 'st', 't', 'en', 'est', 'et'].some(e => x + e === w)));
      for (const w of he) if (!w.endsWith('e')) for (const end of ['st', 'est', 'en', 't', 'et']) if (exists(w + end)) groups[1].add(w + end);
      // Every participle the dictionary knows is recognized (untergekriegt), unless it is the present tense too (verzeiht); shown is the usual one.
      groups[2] = new Set([...participles(base), ...forms.filter(x => x.tag === 'past participle' && !groups[0].has(x.word)).map(x => x.word)]);
      const now = exists(changed) && !/(schrecken|backen|melken)$/.test(base) ? [changed] : third;      // these three also have the regular form
      examples = [now, PAST[base] ? [PAST[base]] : he, participles(base)].map(x => x.filter(freq).sort((a, b) => freq(b) - freq(a))[0] || '');
      if (GE.has(base)) examples[2] = participles(base)[0];
      if (examples[2] && base.endsWith('essen') && groups[2].has(base.slice(0, -5) + 'gegessen')) examples[2] = base.slice(0, -5) + 'gegessen';
    } else {
      const slots = ['present', 'preterite', 'imperfect', 'past participle', 'subjunctive'], first = slots.map(() => []);
      for (const { word: w, tag, person } of forms) {
        const i = slots.indexOf(tag);
        if (i < 0 || i === 3 && (!/([dts]|ch)[oa]s?$/.test(w) || /[ae]ndo$/.test(w))) continue;           // "paga" is no participle
        groups[i].add(w);
        if (i === 3 ? w.endsWith('o') : String(person).split(/[ ,|]/).includes('3s')) first[i].push(w);
      }
      const v = base.replace(/se$/, ''), stem = v.slice(0, -2), ar = v.endsWith('ar'), put = (i, w) => { groups[i].add(w); first[i].push(w); };
      const odd = /^(estar|dar|andar|desandar)$/.test(v), strip = i => [...groups[i]].filter(w => w.length > 3 && /[aeiéá][ns]$/.test(w) && !/(mos|[aeé]is)$/.test(w)).map(w => w.slice(0, -1))[0];
      if (!first[0].length) { const he = strip(0) || ar && !odd && [...groups[0]].filter(w => w.endsWith('o')).map(w => w.slice(0, -1) + 'a')[0]; if (he) put(0, he); }       // pagan, pagas, pago: paga
      if (!first[0].length && ar && /[aiu][^aeiou]+$/.test(stem) && !/^(des|en)?jug$/.test(stem)) put(0, stem + 'a');       // automatiza; with e or o it may change (cuela)
      if (!first[1].length && ar && !odd) put(1, stem + 'ó');
      if (!first[1].length && !ar && groups[1].has(stem + 'ieron')) put(1, stem + 'ió');
      const ERIR = /(hacer|poner|tener|traer|querer|poder|saber|caber|[eaon]?[eao]er|(^|pre|entre)ver|ser|ñer|ller|uir|decir|ducir|venir|ñir|llir|[eo][^aeiou]{1,3}ir|^ir|^asir)$/;
      if (!first[1].length && !ar && !ERIR.test(v)) put(1, stem + 'ió');
      if (!first[2].length && !/(^|pre|entre)ver$|^(ser|ir)$/.test(v)) put(2, stem + (ar ? 'aba' : 'ía'));
      if (!first[2].length) { const he = strip(2) || [...groups[2]].find(w => /a$/.test(w)); if (he) put(2, he); }
      if (!first[3].length && !/(abrir|cubrir|scribir|morir|romper|solver|volver|ver|poner|hacer|decir)$/.test(v)) put(3, stem + (ar ? 'ado' : /[aeo]$/.test(stem) ? 'ído' : 'ido'));
      const made = Object.entries({ poner: 'puesto', decir: 'dicho', ver: 'visto', abrir: 'abierto', cubrir: 'cubierto', scribir: 'scrito', solver: 'suelto', volver: 'vuelto', romper: 'roto', hacer: 'hecho', morir: 'muerto' }).find(([x]) => v.endsWith(x));
      if (!first[3].length && made) put(3, v.slice(0, -made[0].length) + made[1]);
      if (!first[4].length) { const he = [...groups[4]].filter(w => /[aeé]$/.test(w)); if (!he.length && strip(4)) he.push(strip(4)); for (const w of he) put(4, w); }
      if (!first[4].length && ar && !odd && first[0].length) put(4, first[0][0].replace(/(c|gu|g|z)?a$/, (_, x) => ({ c: 'que', gu: 'güe', g: 'gue', z: 'ce' }[x] || 'e')));      // paga: pague
      if (!first[4].length && !ar && !/^(ser|ir|haber|saber)$/.test(v)) { const yo = [...groups[0]].find(w => /[^aeiou]o$/.test(w)); if (yo) put(4, yo.slice(0, -1) + 'a'); }      // conozco: conozca
      const vowel = w => /ue|ie|üe|^ye|^hue/.test(w) && !/ue|ie|üe/.test(v);
      first[0].sort((a, b) => vowel(b) - vowel(a)); if (first[0].length && vowel(first[0][0])) first[4].sort((a, b) => vowel(b) - vowel(a));        // cuela, not cola
      const regular = /(elegir|decir|chequear|proveer)$/.test(v);                 // elegido, bendecido: the short ones are adjectives
      first[3].sort((a, b) => (/[aií]do$/.test(a) - /[aií]do$/.test(b)) * (regular && !/(^|contra|pre)decir$/.test(v) ? -1 : 1));
      examples = first.map(x => x[0] || '');
    }
    if (groups.some(x => x.size)) verbs[base] = groups.map((x, i) => (examples[i] ? [examples[i], ...[...x].filter(w => w !== examples[i])] : x.size ? ['', ...x] : []).join(' '));
  }
  // The plural for the bar, only where the page can't tell it from the list of genders: several of them, or the same as the singular.
  const pl = Object.create(null);
  const verbal = b => b.endsWith('chen') && byBase.has(b) && !/(brechen|sprechen|^rechen)$/.test(b);                 // das Lachen
  for (const b of same) if (verbal(b)) same.delete(b); else if (SAME.test(b)) pl[b] = b;
  for (const [b, all] of plurals) {
    if (pl[b]) continue;
    const dative = /(er|el)$/.test(b) && genders.get(b) !== 'f' && !/(muskel|stachel|bauer|vetter|pantoffel)$/.test(b) ? b + 'n' : '';
    const own = [...all].filter(w => w !== dative && w.slice(0, 1) === b.slice(0, 1) && ![...all].some(x => x !== w && x + 'n' === w));       // without the dative: Bänke, not Bänken
    if (PLURAL[b]) pl[b] = PLURAL[b];
    else if (!own.some(w => freq(w) >= freq(b) / 100) && (same.has(b) || dative && all.has(dative))) pl[b] = b;       // Animes, Bauern; but die Lehrer
    else if (own.length > 1 || own.length && same.has(b)) pl[b] = own.sort((x, y) => freq(y) - freq(x))[0];
  }
  // vergisst is said, so vergessen is a verb first of all; modert isn't.
  const said = v => { const p = SEPARABLE.some(x => v.startsWith(x) && verbs[v.slice(x.length)]); return p || Math.max(...verbs[v].slice(0, 2).map(x => freq(x.split(' ')[0]))) > freq(v) / 60; };
  // No plural at all, or the one said instead of the singular's spelling.
  if (de) for (const b of new Set([...same, ...Object.keys(pl), 'glaube', 'aberglaube', 'friede'])) if (NOT_SAME.test(b) && pl[b] !== PLURAL[b] || /^(aberglaube|glaube|friede)$/.test(b)) { const own = [...(plurals.get(b) || [])].filter(w => w !== b && w !== b + 'n' || /^(geisel|single|puzzle)$/.test(b)).filter(w => w !== b); pl[b] = PLURAL[b] || own.sort((x, y) => freq(y) - freq(x))[0] || ''; }
  const data = { source: 'Wiktionary contributors via Wiktextract, grouped by Lomb. See extension/dict/LICENSE.md', license: 'CC BY-SA 4.0', verbs, same: [...same].filter(w => !NOT_SAME.test(w)).sort(), ...(de ? { pl } : {}), first: Object.fromEntries([...first].sort()), other: [...other.keys()].filter(w => verbs[w] && !(de && said(w))).sort() };
  Deno.writeTextFileSync('dashboard/data/bar_' + lang + '.json', JSON.stringify(data) + '\n');
}
