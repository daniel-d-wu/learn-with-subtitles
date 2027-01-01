// Commands, "nähme" and "war gegangen" (since v0.92.0): what the word table of a verb doesn't say. Only logic, no page.
//   forms(v, root, list) -> { du: its command for the box, sure, spoken, ihr, changed, own: Set of nähme …, ownShown }      list: the present and past forms of the root
//   command(o) -> 'command' | '' (could be one, not certain) | null (not one)         spanishCommand(o) the same
//   usesSein(v, root, particle): war + participle is the past perfect only for these (war gegangen; "war geschlossen" says how something was)
((g) => {
  'use strict';
  const set = s => new Set(s.split(' '));
  const MODAL = set('können müssen dürfen sollen wollen mögen');
  const FIXED = { sein: ['sei', 'seid'], haben: ['hab', 'habt'], werden: ['werde', 'werdet'], wissen: ['wisse', 'wisst'], tun: ['tu', 'tut'] };
  const SEIN = set('gehen kommen fahren laufen fliegen fallen steigen sinken springen rennen reisen wandern klettern kriechen schleichen schreiten folgen begegnen passieren geschehen sterben wachsen werden sein bleiben gelingen misslingen entstehen entkommen verschwinden erscheinen aufstehen auferstehen aufwachen erwachen einschlafen schmelzen platzen scheitern explodieren landen stürzen rutschen stolpern flüchten fliehen entfliehen umziehen einziehen wegziehen auftauchen untertauchen eintreffen eintreten zurücktreten aufbrechen zusammenbrechen zerbrechen verreisen vergehen ertrinken verhungern entgehen verkommen zerfallen verfallen entfallen ' +
    'treten geraten gleiten rasen eilen sausen schweben strömen fließen tropfen dringen schwimmen tauchen segeln rudern reiten joggen marschieren spazieren bummeln huschen hüpfen pilgern radeln paddeln kehren kippen schwellen stranden kentern auswandern einwandern emigrieren ' +
    'immigrieren glücken missglücken widerfahren zustoßen unterlaufen verlaufen verarmen verrosten verschimmeln verwelken versinken ersticken erfrieren erblinden erkranken erfolgen entspringen entwischen entweichen ausweichen abweichen zurückweichen weichen eskalieren ' +
    'kollabieren kollidieren mutieren altern reifen schrumpfen starten abbiegen einbiegen durchdrehen ausrasten ausflippen einnicken abhauen ausziehen losziehen weiterziehen vorbeiziehen verunglücken gedeihen genesen verdunsten rollen wegrollen losrollen stoßen umknicken');
  // With a part in front these are no longer a movement: "ist aufgerollt", "ist abgestoßen".
  const ALONE = set('rollen stoßen weichen reifen kehren starten');
  // "ich" is often left out with these: "Glaub schon", "Find gut", "Freu mich", "Brauch ich".
  const SAYS_I = set('glauben denken finden hoffen meinen wissen brauchen haben freuen wollen vermuten schätzen lieben hassen mögen kennen');
  const umlaut = s => s.replace(/(au|a|o|u)(?=[^aeiouäöü]*$)/, x => ({ au: 'äu', a: 'ä', o: 'ö', u: 'ü' })[x]);
  const COMMON = set('kommen gehen nehmen geben lassen wissen tun finden bleiben sehen halten stehen liegen heißen brauchen');
  const OWN = { stehen: 'stünde', brauchen: 'bräuchte', helfen: 'hülfe', sterben: 'stürbe', werfen: 'würfe', verderben: 'verdürbe' };

  function forms(v, root, list) {
    const stem = root.replace(/(?<=e[lr])n$|en$|n$/, ''), present = (list?.[0] || '').split(' ').filter(Boolean), past = (list?.[1] || '').split(' ')[0];
    const i = /(?<![aeiou])e[^aeiouäöü]*$/.test(stem) && !FIXED[root] ? present.filter(x => /i[^aeiouäöü]*$/.test(x) || /ie[^aeiouäöü]*$/.test(x)).sort((a, b) => a.length - b.length)[0] : '';
    const needsE = /[td]$|ig$/.test(stem) || /(?:[^aeiouäöüylrhmn]|ch)[mn]$/.test(stem), ending = /[td]$/.test(stem) || needsE && !/ig$/.test(stem) ? 'et' : 't';
    const out = { sure: new Set(), spoken: new Set(), ihr: '', changed: false, needsE: needsE || /e[lr]$/.test(stem), du: '', own: new Set(), ownShown: '' };
    if (FIXED[root]) { [out.du, out.ihr] = FIXED[root]; if (root === 'sein') out.sure.add('sei'); else { out.spoken.add(out.du); out.spoken.add(out.du.replace(/e?$/, 'e')); } out.changed = root === 'sein' || root === 'haben' || root === 'werden' || root === 'wissen'; }
    else {
      if (i) out.sure.add(out.du = /[td]$/.test(stem) ? i : i.replace(/t$/, ''));
      else {
        for (const x of [stem, stem + 'e']) out.spoken.add(x);
        if (/el$/.test(stem)) out.spoken.add(stem.slice(0, -2) + 'le');
        if (/er$/.test(stem)) out.spoken.add(stem.slice(0, -2) + 're');
        out.du = /el$/.test(stem) ? stem.slice(0, -2) + 'le' : out.needsE ? stem + 'e' : stem;
      }
      out.ihr = stem + ending;
      out.changed = !!i || /a[^aeiouäöü]*$|au[^aeiouäöü]*$|o[^aeiouäöü]*$/.test(stem) && present.some(x => /[äö]/.test(x) && !/[äö]/.test(stem));
    }
    // The verb's own "would": from the past, and only where it looks different (nähme, ginge; not "klapperte", "machte").
    const known = new Set([...present, ...(list?.[1] || '').split(' ')]), weak = /te$/.test(past) && !/^(?:.*(?:brachte|dachte|wusste))$/.test(past);
    const base = Object.hasOwn(OWN, root) ? OWN[root] : past && !weak && !/^(?:.*[ae]nnte|.*[as]ndte)$/.test(past) ? umlaut(past.replace(/e$/, '')) + 'e' : '';
    if (base) for (const x of [base, base + 'st', base + 'n', base + 't', ...(root === 'stehen' ? ['stände', 'ständest', 'ständen', 'ständet'] : [])]) if (!known.has(x)) out.own.add(x);
    if (out.own.has(base) && COMMON.has(root)) out.ownShown = base;
    return out;
  }

  // What one does to oneself: "Setz dich" is a command. With any other verb "dich" and "dir" may be somebody else, "ich" left out: "Rufe dich später an", "Danke dir".
  const DICH = set('setzen hinsetzen beeilen entscheiden konzentrieren anziehen ausziehen umziehen entspannen beruhigen umdrehen vorbereiten melden trauen hinlegen ausruhen kümmern bewegen benehmen waschen erinnern anstrengen anmelden verstecken anschnallen bedienen hinstellen zusammenreißen gedulden verabschieden schämen fernhalten');
  const DIR = set('holen merken vorstellen nehmen anschauen ansehen anhören angucken überlegen gönnen suchen aussuchen putzen waschen anziehen ausziehen ausdenken aufschreiben mitnehmen');
  const LEAD = set('und aber oder dann bitte komm los also so jetzt ja na ach hey he oh nein okay ok gut nun und sonst'), I = /^(?:ich|er|man|wer|jemand|niemand)$/;
  const YOU = /^(?:dir|dich|dein|deine|deinen|deinem|deiner|deins|bitte)$/, NOW = /^(?:gerade|seit|schon|noch|heute|morgen|gestern|auch|gern|gerne|nur)$/, SOON = /^(?:gleich|später|nachher|nochmal|dann|bald|sofort|immer|nie|nicht|kein|keine|keinen)$/;
  // c: the words of the clause, p: the verb's place, raw: as written, caps: this line uses capitals, ask: "?" ends the sentence, sign: what ends it, open: what stands before in the sentence
  const self = (v, after) => after.includes('dich') ? DICH.has(v) : after.includes('dir') ? DIR.has(v) : null;
  function command({ w, c, p, raw, caps, open, sign, f, v, root, particle, reflex }) {
    if (MODAL.has(root) || !f) return null;
    const isDu = f.sure.has(w) || f.spoken.has(w), isIhr = w === f.ihr, isSie = (w === root || w === v || root === 'sein' && w === 'seien') && c[p + 1] === 'sie';
    if (!isDu && !isIhr && !isSie) return null;
    if (c.slice(0, p).some(x => !LEAD.has(x))) return null;
    // "Jetzt kriegen Sie den Schlüssel", "Wenn Sie klingeln, öffnen Sie …": with Sie only when nothing stands before it in the sentence.
    // "Dann machen sie die Aufgaben": they, by the small letter.
    if (isSie && (p > 0 || open.length)) return caps && raw && raw[p + 1] === 'sie' ? null : '';
    const after = c.slice(p + 1), next = after[0] || '', joined = /^(?:und|oder)$/.test(c[0]) && p > 0, ask = sign === '?', you = after.some(x => YOU.test(x));
    if (isSie) {
      if (ask || root === 'werden') return null;
      if (SAYS_I.has(root)) return after.includes('bitte') && sign && (!caps || raw?.[p + 1] === 'Sie') ? 'command' : null;
      if (caps && raw && raw[p + 1] !== 'Sie') return null;                 // "Kommen sie morgen": they
      return after.includes('bitte') || (sign === '.' || sign === '!') && !joined ? 'command' : '';
    }
    if (isDu && f.sure.has(w)) {
      if (ask && !after.includes('bitte') || I.test(next) || root === 'sein' && (/^(?:es|das|dies)$/.test(next) || !next)) return isIhr ? null : '';
      return 'command';
    }
    if (isDu && !(isIhr && !f.spoken.has(w))) {
      if (after.some(x => I.test(x)) || open.includes('ich') && joined) return null;
      if (reflex && /^(?:mich|mir)$/.test(next)) return '';
      if (root === 'haben') return /^(?:angst|geduld|mut|vertrauen)$/.test(after.at(-1)) || after.includes('bitte') ? 'command' : '';
      if (root === 'halten' && !/^(?:die|den|das|dich|dir|mal|es|ihn|sie|bitte|deine|deinen|an|durch|still|kurz)$/.test(next)) return '';
      if (you) {
        if (after.includes('bitte')) return 'command';
        const own = reflex && after.includes('dich') || self(v, after);
        if (ask || own === false) return '';
        if (own && after.includes('dich')) return 'command';
        return (w === f.du || !/e$/.test(w)) && !after.some(x => NOW.test(x) || SOON.test(x)) || after.includes('mal') ? 'command' : '';
      }
      if (ask || joined || SAYS_I.has(root)) return '';
      if (after.some(x => NOW.test(x)) && !after.includes('mal')) return '';
      // "mache" is mostly said with "ich" left out; "mach", "warte", "öffne" is how the command sounds.
      return w === f.du || !/e$/.test(w) || after.includes('mal') ? 'command' : '';
    }
    // ihr: "nehmt", "lasst" can be nothing else without "ihr" behind it; "macht" is mostly er, sie, es.
    if (ask || next === 'ihr' || after.includes('ihr')) return null;
    if (root === 'haben' || root === 'sein' || f.changed) return joined || root === 'haben' && !/^(?:angst|geduld|mut|vertrauen|spaß)$/.test(after.at(-1)) ? '' : 'command';
    if (after.some(x => /^(?:bitte|eure|euren|eurem|eurer|euer)$/.test(x))) return 'command';
    if (/^(?:es|er|man|dies|wer|jemand)$/.test(next)) return null;
    if (!particle && /^(?:gefallen|schmecken|passen|helfen|fehlen|reichen|gehören|gehen|stören|interessieren)$/.test(root)) return null;
    if (next === 'mal') return '';
    if (next === 'euch') return /^(?:das|es|der|dies|er|sie)$/.test(after[1] || '') ? '' : 'command';
    // With "!" it may be a command, or "Macht nichts!".
    if (sign === '.' && /^(?:die|das|den|eine?|einen|deine?|meine?|unsere?)$/.test(next)) return '';
    return sign !== '!' ? null : next === 'den' || next === 'alle' ? 'command' : '';
  }

  const IRREGULAR = { hacer: 'haz', venir: 'ven', salir: 'sal', poner: 'pon', tener: 'ten', decir: 'di', ir: 've', ser: 'sé' };
  const CALL = set('mirar esperar escuchar oír perdonar callar');
  const irregular = v => { const r = Object.keys(IRREGULAR).filter(x => x !== 'ir' && x !== 'ser' && v.endsWith(x)).sort((a, b) => b.length - a.length)[0]; return Object.hasOwn(IRREGULAR, v) ? IRREGULAR[v] : r && v !== 'bendecir' && v !== 'maldecir' && v !== 'predecir' && !/^(?:prevenir)$/.test(v) ? '' : null; };
  function spanishCommand({ w, c, p, sign, v, present, subjunctive }) {
    const before = c.slice(0, p), lone = before.every(x => /^(?:y|pues|bueno|venga|oye|por|favor|ahora|pero)$/.test(x));
    if (w === v.replace(/r$/, 'd') && /[aeií]d$/.test(w)) return 'command';                     // hablad
    if (Object.hasOwn(IRREGULAR, v) && w === IRREGULAR[v] && !/^(?:di|ve|sé)$/.test(w)) return 'command';
    // "No hables": nothing else can start like this.
    if (subjunctive.has(w) && before[0] === 'no' && before.slice(1).every(x => /^(?:me|te|se|nos|os|lo|la|los|las|le|les)$/.test(x)) && sign !== '?') return 'command';
    if (CALL.has(v) && w === present && lone && c.length === p + 1) return 'command';                // "Mira, …"
    return null;
  }
  const spanishExample = (v, present) => { const x = irregular(v); return x === null ? present : x; };
  const usesSein = (v, root, particle) => SEIN.has(v) || !!particle && SEIN.has(root) && !ALONE.has(root) || /^zurückkehren$|^heimkehren$|^einkehren$|^wiederkehren$/.test(v);
  g.LombVerb = { forms, command, spanishCommand, spanishExample, usesSein, MODAL };
})(globalThis);
