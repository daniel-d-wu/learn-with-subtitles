// Word tiers (since v0.30.0; before: A1 … C1.3), Lomb's own scale: Tier 1 to 5 in steps (1.1 … 5.3), then "Rare", which is no tier. How common a word is, from levels_<lang>.json (made by tools/build_levels_de.js and _es.js).
// Shared by the background worker (word box), the YouTube script (badge) and the dashboard.
//
// create(data, lang).find(word, opts) -> null (no level) or
//   { group: "3.1" (the step), band: "3" (the tier),  (rare words: both "Rare", also in the CSV; name() is the text to show)
//      base: "Brücke", rank: 1394 | null, source, sort }
//   form = true when the word is not written like its base word (ging: gehen).
//   source = "rank" (from the frequency list), or estimated: "compound" (from the word's last part, German only) or
//   "dictionary_only" (in the dictionary, not in the list). Estimated levels get a dashed badge.
//   look = the spelling to look an exam tag up with (core/exam.js): Arm or arm.
//   sort = number to sort by (the rank; an estimated word comes at the start of its group at the earliest).
// opts.noun: true = the word is a noun here (a capital inside a sentence, or the reading shown), false = it is not, see LombHeard.tokens.
// Order: the form's base word; the word itself; opts.base (the base word the dictionary found); a compound by the
// longest known word it ends with, one step higher (from Tier 1 or 2: the start of the next tier); opts.known = the word is in the dictionary but not in the
// frequency list -> the last group, Rare; otherwise no level. Names, numbers and foreign words ("German") have no level.
// Everyday words (polnisch, Suppe, Strand, Igel) are Tier 1, or at most Tier 2 or 3, whatever their rank: see tools/level_guards.js.
(function (g) {
  'use strict';
  const { t, num, langName } = g.LombI18n;     // texts in the user's language (core/i18n.js, loaded before this file)

  const MIN_TAIL = 4, MIN_HEAD = 3;            // compound: "Krämer" + "brücke"
  const clean = w => String(w == null ? '' : w).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/’/g, "'").toLowerCase();
  const bandOf = group => group.split('.')[0];

  function create(data, lang = 'de') {
    const groups = data.cutoffs.map(([name]) => name);
    const starts = data.cutoffs.map((_, i) => i ? data.cutoffs[i - 1][1] + 1 : 1);     // first rank of each group
    const bases = new Map(Object.entries(data.bases).map(([base, b]) => [base.toLowerCase(), Object.assign({ base }, b)]));
    const none = new Set(data.none || []);
    // Words that only look like they end with another one: scheckig (eckig), and with "-nieren" opponieren (Niere), but still mittrainieren (trainieren).
    // "!cheimer": Milcheimer is an Eimer, Mannheimer isn't. Forms count with them: scheckige, dreizeiligen.
    const alone = data.alone || [], plain = w => w.replace(/(ig|eigen)e[nmrs]?$/, '$1');
    const falseEnd = (w, tail) => !alone.some(x => x[0] === '!' && w.endsWith(x.slice(1))) && alone.some(x => x[0] === '-' ? w.endsWith(x.slice(1)) && tail.length < x.length : w === x);
    const noPart = (w, tail, base) => falseEnd(w, tail) || plain(w) !== w && falseEnd(plain(w), plain(tail)) || !!base && base !== w && falseEnd(base, tail);

    // German: one spelling can be a noun and another word (Grad / grad). data.nouns has the noun's base word where the list
    // takes the other one, data.lower the other one where it takes the noun. noun: true, false, or null = not known.
    const nouns = data.nouns || {}, lower = data.lower || {};
    const known = (w, noun) => {
      const by = noun === true ? nouns : noun === false ? lower : null;
      return bases.get(by && Object.hasOwn(by, w) ? by[w].toLowerCase() : Object.hasOwn(data.forms, w) ? data.forms[w].toLowerCase() : w) || null;
    };
    // The ranks a group covers (to: null = no end): its step, for the order; its whole tier, for the card.
    const range = group => { const i = groups.indexOf(group); return { from: starts[i], to: data.cutoffs[i][1] }; };
    const tierRange = group => { const all = groups.filter(x => bandOf(x) === bandOf(group)); return { from: range(all[0]).from, to: range(all[all.length - 1]).to }; };
    // A noun that shares its base word with a lower-case word is shown with its capital: der Weg, not weg.
    const exact = (b, w, noun) => Object.assign({ group: b.group, band: bandOf(b.group),
      base: noun === true && Object.hasOwn(nouns, w) && nouns[w].toLowerCase() === b.base.toLowerCase() ? nouns[w] : b.base,
      form: b.base.toLowerCase() !== w, rank: b.rank,
      look: noun === false ? b.base.toLowerCase() : noun === true && Object.hasOwn(nouns, w) ? nouns[w] : b.base, zipf: b.zipf, source: 'rank', sort: Math.min(b.rank, range(b.group).to || Infinity), lang }, tierRange(b.group));   // an everyday word sorts with its level

    function find(word, opts = {}) {
      const w = clean(word);
      if (!w || /\s/.test(w)) return null;      // phrases and idioms have no level
      let b = known(w, opts.noun);
      if (b) return exact(b, w, opts.noun);
      if (none.has(w)) return null;
      b = opts.base ? known(clean(opts.base), opts.noun) : null;
      if (b) return exact(b, w);
      for (let i = MIN_HEAD; lang === 'de' && i <= w.length - MIN_TAIL; i++) {      // only German builds words this way
        b = known(w.slice(i));
        if (!b || noPart(w, w.slice(i), clean(opts.base || ''))) continue;
        const at = groups.findIndex((x, j) => j > groups.indexOf(b.group) && (b.group >= '3' || x[0] > b.group[0])), up = at < 0 ? groups.length - 1 : at;
        return { group: groups[up], band: bandOf(groups[up]), base: b.base, look: String(word), rank: b.rank, source: 'compound', sort: Math.max(b.rank, starts[up]), lang };
      }
      const last = groups[groups.length - 1];
      return opts.known ? { group: last, band: bandOf(last), base: null, look: String(word), rank: null, source: 'dictionary_only', sort: 1e9, lang } : null;
    }
    // The frequency rank of a word's base word, or null.
    const rankOf = word => { const b = known(clean(word)); return b ? b.rank : null; };
    // The base word the list counts a form for (creo: creer), or null.
    const baseOf = word => { const b = known(clean(word)); return b ? b.base : null; };
    // The known words among `list`, most common base word first: [{ word, base, rank }]. Capitalized like the base word.
    const rankedOf = list => list.map(w => ({ w, b: known(w) })).filter(x => x.b)
      .map(({ w, b }) => ({ word: b.base[0] === b.base[0].toLowerCase() ? w : w[0].toUpperCase() + w.slice(1), base: b.base, rank: b.rank }))
      .sort((a, b) => a.rank - b.rank || a.word.length - b.word.length);
    // Why a word has no level: names, numbers and foreign words never get one, other words are not in the list.
    const whyNone = word => none.has(clean(word)) ? 'name' : 'unlisted';
    return { find, whyNone, rankOf, baseOf, rankedOf, bands: [...new Set(groups.map(bandOf))] };
  }

  // The level in one line, for screen readers (what people see on hover is the card below).
  // "Conversational · rank 3,140"; "Everyday · estimated from Brücke. This word isn't in our frequency list";
  // "Rare · estimated: not in our frequency list".
  const tierName = group => group === 'Rare' ? t('lv.rare') : t('freq.' + bandOf(group));       // "Conversational"
  // Labels stored before v0.30.0 (reports, answers, your level). A1 and A2 have no step: only a new lookup of the word tells it.
  const OLD = { A1: '1', A2: '2', B1: '3', B2: '4', C1: '5', 'B1.1': '3.1', 'B1.2': '3.2', 'B2.1': '4.1', 'B2.2': '4.2', 'C1.1': '5.1', 'C1.2': '5.2', 'C1.3': '5.3' };
  const fromOld = x => Object.hasOwn(OLD, x) ? OLD[x] : x;
  function title(level) {
    if (!level) return '';
    const { base, source } = level, group = tierName(level.group);
    return source === 'compound' ? t('lv.titleCompound', { group, base }) : source === 'dictionary_only' ? t('lv.titleDictionary', { group })
      : t('lv.titleRank', { group, n: num(level.rank) });
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The small badge: the tier's label ("Conversational"), details in a card on hover (hoverCards). Dashed outline = estimated.
  // numbered: true = "3 · Conversational", 'step' = only the sub-level, "3.1" (the cards of Suggested words, since v0.59.0).
  // you (optional): the user's own history with the word, shown in the card ("5 times in 2 videos").
  const badge = (level, you, numbered = false) => {
    if (!level) return '';
    const { group, band, base, look, form, rank, zipf, source, from, to, lang, hunt, exam } = level;
    const step = numbered === 'step' && band !== 'Rare' ? band === '1' ? '1' : group : '';
    const prefix = step ? step + ' · ' : numbered && bandOf(group) !== 'Rare' ? bandOf(group) + ' · ' : '';
    return `<span class="lomb-lv${source === 'rank' ? '' : ' lomb-lv-est'}${band === 'Rare' ? ' lomb-lv-rare' : ''}" aria-label="${esc(prefix + title(level))}" data-lv="${
      esc(JSON.stringify({ group, band, base, look, form, rank, zipf, source, from, to, lang, you, hunt, exam }))}">${esc(step || prefix + tierName(group))}</span>`;
  };
  // "Exam word · A1", next to the badge in the word box (Dan, since v0.31.0). '' without a tag, so for everyone without the private file.
  const examText = x => t(x.est ? 'lv.examEst' : 'lv.exam', { level: x.level });
  const examBadge = level => level && level.exam && level.exam.level ? `<span class="lomb-exam">${esc(examText(level.exam))}</span>` : '';

  // A word without a level, where a level is expected (the dashboard's Level column): "–", with the reason on hover.
  const noneText = why => t(why === 'name' ? 'lv.noneName' : 'lv.noneUnlisted');
  const noBadge = (why, you) => `<span class="lomb-lv-none" aria-label="${esc(t('lv.none') + ': ' + noneText(why))}" data-lv="${esc(JSON.stringify({ none: why, you }))}">–</span>`;

  // The hover card: the tier's label, the exam tag if there is one, where it sits from very common to uncommon, and the numbers behind it.
  // exam (core/exam.js, private data, usually not there) = { level: 'A1', est: true }
  const BANDS = ['1', '2', '3', '4', '5'];
  const examHtml = x => x && x.level ? `<span class="lomb-lvtip-exam">${esc(examText(x))}</span>` : '';
  // zipf = log10(uses per billion words) -> "once every 60,000 words", two digits are enough.
  const every = zipf => num(Number(Math.pow(10, 9 - zipf).toPrecision(2)));
  const rowsHtml = rows => rows.map(([k, v]) => `<div class="lomb-lvtip-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  function cardHtml(l) {
    if (l.none) {
      return `<div class="lomb-lvtip-head"><span class="lomb-lvtip-big">–</span><span><span class="lomb-lvtip-name">${esc(t('lv.none'))}</span><span class="lomb-lvtip-sub">${esc(noneText(l.none))}</span></span></div>` +
        (l.you ? `<div class="lomb-lvtip-gap"></div>${rowsHtml([[t('lv.heard'), l.you]])}` : '');
    }
    const rows = [], { base } = l, rare = l.group === 'Rare';
    let why = rare ? esc(t('lv.rareWhy')) : '';
    if (l.source === 'compound') {
      why += (why && '<br>') + t('html.lv.whyCompound', { base: esc(base) });
      rows.push([t('lv.rankOf', { base }), t('lv.rankShort', { n: num(l.rank) })]);
    } else if (l.source === 'dictionary_only') {
      why += (why && '<br>') + esc(t('lv.whyDictionary'));
    } else {
      rows.push([t('lv.rank'), t('lv.rankValue', { n: num(l.rank) })]);
      if (l.zipf) rows.push([t('lv.often'), t('lv.oftenValue', { n: every(l.zipf) })]);
      if (l.form) rows.push([t('lv.base'), t('lv.baseValue', { base })]);
      if (l.from) rows.push([t('lv.group'), l.to == null ? t('lv.above', { n: num(l.from - 1), next: num(l.from) }) : l.rank > l.to ? t('lv.always', { tier: tierName(l.group) })
        : t('lv.range', { from: num(l.from), to: num(l.to) })]);
    }
    if (l.you) rows.push([t('lv.heard'), l.you]);
    return `<div class="lomb-lvtip-head"><span><span class="lomb-lvtip-name">${esc(tierName(l.group))}</span>${examHtml(l.exam)}</span>` +
      `${l.source === 'rank' ? '' : `<span class="lomb-lvtip-est">${esc(t('lv.estimate'))}</span>`}</div>` +
      (rare ? '<div class="lomb-lvtip-gap"></div>' : `<div class="lomb-lvtip-scale" aria-hidden="true">${BANDS.map(b => `<span${b === l.band ? ' class="on"' : ''}></span>`).join('')}</div>`) +
      (why ? `<p class="lomb-lvtip-why">${why}</p>` : '') +
      rowsHtml(rows) +
      (l.hunt ? `<p class="lomb-lvtip-hunt">${esc(t('lv.hunt'))}</p>` : '') +
      `<p class="lomb-lvtip-foot">${esc(t('lv.foot', { lang: langName(l.lang || 'de') }))}</p>`;
  }
  // Show the card for any badge on the page, now or added later. Call once per page. Styles: levels.css.
  // isDark() -> use the dark card. examOf(level) -> promise of its exam tag or null (My Words asks the extension for it).
  function hoverCards(doc, isDark, examOf) {
    let el = null, tip = null, wait = 0, watch = 0, lv = null, off = false;
    const hide = () => { clearTimeout(wait); clearInterval(watch); if (tip) tip.remove(); el = tip = lv = null; };
    function place() {
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, W = doc.documentElement.clientWidth, H = doc.defaultView.innerHeight;
      const mid = r.left + r.width / 2, left = Math.max(8, Math.min(mid - w / 2, W - w - 8)), above = r.bottom + 12 + h > H - 8 && r.top - 12 - h > 8;
      tip.classList.toggle('above', above);
      tip.style.left = left + 'px';
      tip.style.top = (above ? r.top - 12 - h : r.bottom + 12) + 'px';
      tip.style.setProperty('--arrow', Math.max(26, Math.min(mid - left, w - 26)) + 'px');
    }
    function show() {
      if (!el || !el.isConnected) { hide(); return; }
      tip = doc.createElement('div');
      tip.className = 'lomb-lvtip' + (isDark && isDark() ? ' dark' : '');
      tip.innerHTML = cardHtml(lv);
      (doc.fullscreenElement || doc.body).appendChild(tip);          // full screen shows only what is inside it
      place();
      watch = setInterval(() => { if (!el || !el.isConnected) hide(); }, 200);     // its bubble or row is gone
    }
    doc.addEventListener('mouseover', e => {
      if (off) return;
      const b = e.target.closest ? e.target.closest('[data-lv]') : null;
      if (b === el) return;
      hide();
      if (!b) return;
      el = b; lv = JSON.parse(b.dataset.lv);
      const mine = lv;
      if (examOf && !lv.none) Promise.resolve(examOf(lv)).then(x => { if (x && lv === mine) { lv.exam = x; if (tip) { tip.innerHTML = cardHtml(lv); place(); } } }).catch(() => {});
      wait = setTimeout(show, 120);
    }, true);
    doc.addEventListener('mouseleave', hide);
    doc.addEventListener('scroll', hide, true);
    doc.addEventListener('mousedown', hide, true);
    return () => { hide(); off = true; };        // stop showing cards
  }

  // ---------- "My level" in the lists of My Words (since v0.27.0 for Hunt mode too; that has its own levels since v0.63.0: core/hunters.js) ----------
  // The steps whose words are highlighted while watching: those of the learner's tier. Tier 1: only its second step, since 1.1
  // (the 300 most frequent words) would light up almost every word. A step narrows it from there up ("3.1" -> 3.1, 3.2), so a
  // future estimate can use it as it is. Rare, names, numbers and words without a tier never.
  const GROUPS = ['1.1', '1.2', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '5.1', '5.2', '5.3'];
  const stepsOf = tier => GROUPS.filter(x => bandOf(x) === String(tier));
  function huntGroups(level) {
    if (level === '1') return ['1.2'];
    const start = GROUPS.includes(level) ? GROUPS.indexOf(level) : GROUPS.indexOf(stepsOf(level)[0]);
    if (start < 0) return [];
    const tier = bandOf(GROUPS[start]);
    return GROUPS.filter((x, i) => i >= start && bandOf(x) === tier);
  }
  // Words the learner already knows are not hunted: the "I know it" answers of Suggested words (storage key `known`, see
  // core/suggest.js), by base word. setKnown(map) is called by the page that has them.
  let knownWords = {};
  const setKnown = map => { knownWords = map && typeof map === 'object' ? map : {}; };
  const isKnownForHunt = (base, lang) => !!base && Object.hasOwn(knownWords, lang + '|' + String(base).toLowerCase());

  g.LombLevels = { create, tierName, examBadge, fromOld, stepsOf, title, badge, noBadge, cardHtml, hoverCards, GROUPS, huntGroups, setKnown, isKnownForHunt };
})(typeof globalThis !== 'undefined' ? globalThis : self);
