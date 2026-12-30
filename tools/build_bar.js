// deno run --allow-read --allow-write=dashboard/data tools/build_bar.js
// Compact reverse index for My Words. Keep the example form first in each group.
for (const lang of ['de', 'es']) {
  const de = lang === 'de', byBase = new Map(), same = new Set();
  const folder = 'extension/dict/' + lang;
  for (const { name } of Deno.readDirSync(folder)) {
    if (!/^\d+\.json$/.test(name)) continue;
    for (const [word, entries] of Object.entries(JSON.parse(Deno.readTextFileSync(folder + '/' + name)))) {
      for (const [, pos, , , base, tag, person, subtype] of entries) {
        if (de && pos === 'noun' && base && subtype === 'c' && tag === 'plural' && word === base.toLowerCase() + 'n') same.add(base.toLowerCase());
        if (pos !== 'verb' || !base || !/^\p{Ll}+$/u.test(base)) continue;
        if (!byBase.has(base)) byBase.set(base, []);
        byBase.get(base).push({ word, tag, person });
      }
    }
  }
  const verbs = Object.create(null);
  for (const base of [...byBase.keys()].sort()) {
    const forms = byBase.get(base).sort((a, b) => a.word.length - b.word.length || a.word.localeCompare(b.word));
    const slots = de ? ['present', 'past', 'past participle'] : ['present', 'preterite', 'imperfect', 'past participle', 'subjunctive'];
    const groups = slots.map(() => new Set());
    const stem = base.replace(/e?n$/, ''), weak = stem + (/[td]$/.test(stem) ? 'ete' : 'te');
    const add = (i, w, first) => {
      if (first) groups[i] = new Set([w, ...groups[i]]);
      else groups[i].add(w);
    };
    for (const { word: w, tag, person } of forms) {
      if (!de) {
        const i = slots.indexOf(tag);
        if (i >= 0) add(i, w, i === 3 ? w.endsWith('o') : String(person).includes('3s'));
      } else if (tag === 'past participle') add(2, w);
      else if (tag === 'past' || w.startsWith(weak) && /^(n|st|t)?$/.test(w.slice(weak.length))) add(1, w);
    }
    if (de) {
      // Only indicative endings. Untagged forms also include the two subjunctives.
      const exists = w => forms.some(x => x.word === w);
      const third = stem + (exists(stem + 't') ? 't' : 'et');
      for (const w of [third, stem + 'e', stem + 'st', ...(third.endsWith('et') ? [stem + 'est'] : [])]) if (exists(w)) add(0, w);
      const change = base.match(/(essen|lesen|sehen|geben|nehmen|treten|sprechen|brechen|helfen|werfen|sterben|treffen|vergessen|laufen|fahren|fallen|halten|lassen|schlafen|tragen|fangen|schlagen|waschen|laden|raten|wachsen|stoßen|gelten|wissen|stechen|werben|bergen|befehlen|empfehlen|geschehen|graben|blasen|schwellen|fechten|flechten|schmelzen|saufen|stehlen|verderben|quellen|dreschen|schelten|schrecken|backen|melken)$/);
      if (change) {
        const special = { essen:'isst', lesen:'liest', sehen:'sieht', geben:'gibt', nehmen:'nimmt', treten:'tritt', sprechen:'spricht', brechen:'bricht', helfen:'hilft', werfen:'wirft', sterben:'stirbt', treffen:'trifft', vergessen:'vergisst', laufen:'läuft', fahren:'fährt', fallen:'fällt', halten:'hält', lassen:'lässt', schlafen:'schläft', tragen:'trägt', fangen:'fängt', schlagen:'schlägt', waschen:'wäscht', laden:'lädt', raten:'rät', wachsen:'wächst', stoßen:'stößt', gelten:'gilt', wissen:'weiß',
          // since v0.78.0
          stechen:'sticht', werben:'wirbt', bergen:'birgt', befehlen:'befiehlt', empfehlen:'empfiehlt', geschehen:'geschieht', graben:'gräbt', blasen:'bläst', schwellen:'schwillt', fechten:'ficht', flechten:'flicht', schmelzen:'schmilzt', saufen:'säuft', stehlen:'stiehlt', verderben:'verdirbt', quellen:'quillt', dreschen:'drischt', schelten:'schilt', schrecken:'schrickt', backen:'bäckt', melken:'milkt' };
        const w = base.slice(0, change.index) + special[change[0]];
        if (exists(w)) {
          add(0, w, !/^(schrecken|backen|melken)$/.test(change[0]));      // these also have the regular form: backt, schreckt
          for (const you of [w.slice(0,-1) + 'st', w + 'st']) if (exists(you)) add(0, you);
        }
      }
      const past = [...groups[1]][0];
      if (past && !past.endsWith('e')) for (const end of ['st','en','t']) if (exists(past + end)) add(1, past + end);
      if (base.endsWith('essen') && exists(base.slice(0,-5) + 'gegessen')) add(2, base.slice(0,-5) + 'gegessen', true);
      if (!groups[2].size && (base.endsWith('ieren') || /^(be|emp|ent|er|miss|ver|zer)/.test(base))) {
        const part = weak.slice(0, -1);
        if (groups[0].has(part)) add(2, part);
      }
    }
    if (groups.some(g => g.size)) verbs[base] = groups.map(g => [...g].join(' '));
  }
  const data = { source: 'Wiktionary contributors via Wiktextract, grouped by Lomb. See extension/dict/LICENSE.md', license: 'CC BY-SA 4.0', verbs, same: [...same].sort() };
  Deno.writeTextFileSync('dashboard/data/bar_' + lang + '.json', JSON.stringify(data) + '\n');
}
