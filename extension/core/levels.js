// Word levels (A1 … C1.3, then "Rare", which is no level): how common a word is, from levels_<lang>.json (made by tools/build_levels_de.js and _es.js).
// Shared by the background worker (word box), the YouTube script (badge) and the dashboard.
//
// create(data, lang).find(word, opts) -> null (no level) or
//   { group: "B1.1", band: "B1",  (rare words: both "Rare", also in the CSV; name() is the text to show)
//      base: "Brücke", rank: 1394 | null, source, sort }
//   form = true when the word is not written like its base word (ging: gehen).
//   source = "rank" (from the frequency list), or estimated: "compound" (from the word's last part, German only) or
//   "dictionary_only" (in the dictionary, not in the list). Estimated levels get a dashed badge.
//   sort = number to sort by (the rank; an estimated word comes at the start of its group at the earliest).
// Order: the form's base word; the word itself; opts.base (the base word the dictionary found); a compound by the
// longest known word it ends with, one group higher; opts.known = the word is in the dictionary but not in the
// frequency list -> the last group, Rare; otherwise no level. Names, numbers and foreign words ("German") have no level.
// Everyday words (polnisch, Suppe, Strand) are A1 or at most A2 whatever their rank: see tools/level_guards.js.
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

    const known = w => bases.get(Object.hasOwn(data.forms, w) ? data.forms[w].toLowerCase() : w) || null;
    // The ranks a group covers (to: null = no end).
    const range = group => { const i = groups.indexOf(group); return { from: starts[i], to: data.cutoffs[i][1] }; };
    const exact = (b, w) => Object.assign({ group: b.group, band: bandOf(b.group), base: b.base, form: b.base.toLowerCase() !== w, rank: b.rank,
      zipf: b.zipf, source: 'rank', sort: Math.min(b.rank, range(b.group).to || Infinity), lang }, range(b.group));   // an everyday word sorts with its level

    function find(word, opts = {}) {
      const w = clean(word);
      if (!w || /\s/.test(w)) return null;      // phrases and idioms have no level
      let b = known(w);
      if (b) return exact(b, w);
      if (none.has(w)) return null;
      b = opts.base ? known(clean(opts.base)) : null;
      if (b) return exact(b, w);
      for (let i = MIN_HEAD; lang === 'de' && i <= w.length - MIN_TAIL; i++) {      // only German builds words this way
        b = known(w.slice(i));
        if (!b) continue;
        const at = Math.min(groups.indexOf(b.group) + 1, groups.length - 1);
        return { group: groups[at], band: bandOf(groups[at]), base: b.base, rank: b.rank, source: 'compound', sort: Math.max(b.rank, starts[at]), lang };
      }
      const last = groups[groups.length - 1];
      return opts.known ? { group: last, band: bandOf(last), base: null, rank: null, source: 'dictionary_only', sort: 1e9, lang } : null;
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
  // "B1.2 · rank 3,140"; "B1.1 · estimated from Brücke. This word isn't in our frequency list";
  // "Rare · estimated: not in our frequency list".
  const name = group => group === 'Rare' ? t('lv.rare') : group;
  function title(level) {
    if (!level) return '';
    const { base, source } = level, group = name(level.group);
    return source === 'compound' ? t('lv.titleCompound', { group, base }) : source === 'dictionary_only' ? t('lv.titleDictionary', { group })
      : t('lv.titleRank', { group, n: num(level.rank) });
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The small badge: the main band, details in a card on hover (hoverCards). Dashed outline = estimated.
  // you (optional): the user's own history with the word, shown in the card ("5 times in 2 videos").
  const badge = (level, you) => {
    if (!level) return '';
    const { group, band, base, form, rank, zipf, source, from, to, lang, hunt } = level;
    return `<span class="lomb-lv${source === 'rank' ? '' : ' lomb-lv-est'}${band === 'Rare' ? ' lomb-lv-rare' : ''}" aria-label="${esc(title(level))}" data-lv="${
      esc(JSON.stringify({ group, band, base, form, rank, zipf, source, from, to, lang, you, hunt }))}">${esc(name(band))}</span>`;
  };

  // A word without a level, where a level is expected (the dashboard's Level column): "–", with the reason on hover.
  const noneText = why => t(why === 'name' ? 'lv.noneName' : 'lv.noneUnlisted');
  const noBadge = (why, you) => `<span class="lomb-lv-none" aria-label="${esc(t('lv.none') + ': ' + noneText(why))}" data-lv="${esc(JSON.stringify({ none: why, you }))}">–</span>`;

  // The hover card: level, what it means, where it sits from A1 to C1, and the numbers behind it.
  const BANDS = ['A1', 'A2', 'B1', 'B2', 'C1'];
  // zipf = log10(uses per billion words) -> "once every 60,000 words", two digits are enough.
  const every = zipf => num(Number(Math.pow(10, 9 - zipf).toPrecision(2)));
  const rowsHtml = rows => rows.map(([k, v]) => `<div class="lomb-lvtip-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  function cardHtml(l) {
    if (l.none) {
      return `<div class="lomb-lvtip-head"><span class="lomb-lvtip-big">–</span><span><span class="lomb-lvtip-name">${esc(t('lv.none'))}</span><span class="lomb-lvtip-sub">${esc(noneText(l.none))}</span></span></div>` +
        (l.you ? `<div class="lomb-lvtip-gap"></div>${rowsHtml([[t('lv.heard'), l.you]])}` : '');
    }
    const rows = [], { base } = l, group = name(l.group), rare = l.group === 'Rare';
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
      if (l.from) rows.push([rare ? group : t('lv.level', { group }), l.to == null ? t('lv.above', { n: num(l.from - 1), next: num(l.from) }) : l.rank > l.to ? t('lv.always', { group })
        : t('lv.range', { from: num(l.from), to: num(l.to) })]);
    }
    if (l.you) rows.push([t('lv.heard'), l.you]);
    return `<div class="lomb-lvtip-head"><span class="lomb-lvtip-big">${esc(group)}</span><span><span class="lomb-lvtip-name">${esc(rare ? t('lv.none') : t('lv.' + l.band))}</span>${rare ? '' : `<span class="lomb-lvtip-sub">${esc(t('lv.learnedAt', { stage: t('stage.' + l.band) }))}</span>`}</span>` +
      `${l.source === 'rank' ? '' : `<span class="lomb-lvtip-est">${esc(t('lv.estimate'))}</span>`}</div>` +
      (rare ? '<div class="lomb-lvtip-gap"></div>' : `<div class="lomb-lvtip-scale">${BANDS.map(b => `<span${b === l.band ? ' class="on"' : ''}>${b}</span>`).join('')}</div>`) +
      (why ? `<p class="lomb-lvtip-why">${why}</p>` : '') +
      rowsHtml(rows) +
      (l.hunt ? `<p class="lomb-lvtip-hunt">${esc(t('lv.hunt', { group }))}</p>` : '') +
      `<p class="lomb-lvtip-foot">${esc(t('lv.foot', { lang: langName(l.lang || 'de') }))}</p>`;
  }
  // Show the card for any badge on the page, now or added later. Call once per page. Styles: levels.css.
  // isDark() -> use the dark card.
  function hoverCards(doc, isDark) {
    let el = null, tip = null, wait = 0, watch = 0;
    const hide = () => { clearTimeout(wait); clearInterval(watch); if (tip) tip.remove(); el = tip = null; };
    function show() {
      if (!el || !el.isConnected) { hide(); return; }
      tip = doc.createElement('div');
      tip.className = 'lomb-lvtip' + (isDark && isDark() ? ' dark' : '');
      tip.innerHTML = cardHtml(JSON.parse(el.dataset.lv));
      (doc.fullscreenElement || doc.body).appendChild(tip);          // full screen shows only what is inside it
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, W = doc.documentElement.clientWidth, H = doc.defaultView.innerHeight;
      const mid = r.left + r.width / 2, left = Math.max(8, Math.min(mid - w / 2, W - w - 8)), above = r.bottom + 12 + h > H - 8 && r.top - 12 - h > 8;
      tip.classList.toggle('above', above);
      tip.style.left = left + 'px';
      tip.style.top = (above ? r.top - 12 - h : r.bottom + 12) + 'px';
      tip.style.setProperty('--arrow', Math.max(26, Math.min(mid - left, w - 26)) + 'px');
      watch = setInterval(() => { if (!el || !el.isConnected) hide(); }, 200);     // its bubble or row is gone
    }
    doc.addEventListener('mouseover', e => {
      const b = e.target.closest ? e.target.closest('[data-lv]') : null;
      if (b === el) return;
      hide();
      if (b) { el = b; wait = setTimeout(show, 120); }
    }, true);
    doc.addEventListener('mouseleave', hide);
    doc.addEventListener('scroll', hide, true);
    doc.addEventListener('mousedown', hide, true);
  }

  // ---------- Hunt mode (ops/pm/specs/hunt-mode.md, since v0.27.0) ----------
  // The level groups whose words are highlighted while watching: the learner's level and the first sub-band of the next main
  // level (A1: only A2, since A1 alone would light up almost every word). A sub-band narrows it from there up
  // ("B1.2" -> B1.2, B2.1), so a future level estimate can use it as it is. Rare, names, numbers and words without a level never.
  const GROUPS = ['A1', 'A2', 'B1.1', 'B1.2', 'B2.1', 'B2.2', 'C1.1', 'C1.2', 'C1.3'];
  function huntGroups(level) {
    if (level === 'A1') return ['A2'];
    const own = GROUPS.filter(x => bandOf(x) === level);
    let start = own.length ? GROUPS.indexOf(own[0]) : GROUPS.indexOf(level);
    if (start < 0) return [];
    let end = start;
    while (end + 1 < GROUPS.length && bandOf(GROUPS[end + 1]) === bandOf(GROUPS[start])) end++;       // the rest of the main level
    if (end + 1 < GROUPS.length) end++;                                                                // + the first sub-band of the next
    return GROUPS.slice(start, end + 1);
  }
  // Words the learner already knows are not hunted: the "I know it" answers of Suggested words (storage key `known`, see
  // core/suggest.js), by base word. setKnown(map) is called by the page that has them.
  let knownWords = {};
  const setKnown = map => { knownWords = map && typeof map === 'object' ? map : {}; };
  const isKnownForHunt = (base, lang) => !!base && Object.hasOwn(knownWords, lang + '|' + String(base).toLowerCase());

  g.LombLevels = { create, name, title, badge, noBadge, cardHtml, hoverCards, GROUPS, huntGroups, setKnown, isKnownForHunt };
})(typeof globalThis !== 'undefined' ? globalThis : self);
