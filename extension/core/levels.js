// Word levels (A1 … C1+): how common a word is, from levels_de.json (made by tools/build_levels_de.js).
// Shared by the background worker (word box), the YouTube script (badge) and the dashboard.
//
// create(data).find(word, opts) -> null (no level) or
//   { group: "B1.1", band: "B1", base: "Brücke", rank: 1394 | null, source, sort }
//   form = true when the word is not written like its base word (ging: gehen).
//   source = "rank" (from the frequency list), or estimated: "compound" (from the word's last part) or
//   "dictionary_only" (in the dictionary, not in the list). Estimated levels get a dashed badge.
//   sort = number to sort by (the rank; an estimated word comes at the start of its group at the earliest).
// Order: the form's base word; the word itself; opts.base (the base word the dictionary found); a compound by the
// longest known word it ends with, one group higher; opts.known = the word is in the dictionary but not in the
// frequency list -> the last group; otherwise no level. Names and numbers have no level.
(function (g) {
  'use strict';

  const MIN_TAIL = 4, MIN_HEAD = 3;            // compound: "Krämer" + "brücke"
  const clean = w => String(w == null ? '' : w).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/’/g, "'").toLowerCase();
  const bandOf = group => group.split('.')[0];

  function create(data) {
    const groups = data.cutoffs.map(([name]) => name);
    const starts = data.cutoffs.map((_, i) => i ? data.cutoffs[i - 1][1] + 1 : 1);     // first rank of each group
    const bases = new Map(Object.entries(data.bases).map(([base, b]) => [base.toLowerCase(), Object.assign({ base }, b)]));
    const none = new Set(data.none || []);

    const known = w => bases.get(Object.hasOwn(data.forms, w) ? data.forms[w].toLowerCase() : w) || null;
    // The ranks a group covers (to: null = no end).
    const range = group => { const i = groups.indexOf(group); return { from: starts[i], to: data.cutoffs[i][1] }; };
    const exact = (b, w) => Object.assign({ group: b.group, band: bandOf(b.group), base: b.base, form: b.base.toLowerCase() !== w, rank: b.rank,
      zipf: b.zipf, source: 'rank', sort: b.rank }, range(b.group));

    function find(word, opts = {}) {
      const w = clean(word);
      if (!w || /\s/.test(w)) return null;      // phrases and idioms have no level
      let b = known(w);
      if (b) return exact(b, w);
      if (none.has(w)) return null;
      b = opts.base ? known(clean(opts.base)) : null;
      if (b) return exact(b, w);
      for (let i = MIN_HEAD; i <= w.length - MIN_TAIL; i++) {
        b = known(w.slice(i));
        if (!b) continue;
        const at = Math.min(groups.indexOf(b.group) + 1, groups.length - 1);
        return { group: groups[at], band: bandOf(groups[at]), base: b.base, rank: b.rank, source: 'compound', sort: Math.max(b.rank, starts[at]) };
      }
      const last = groups[groups.length - 1];
      return opts.known ? { group: last, band: bandOf(last), base: null, rank: null, source: 'dictionary_only', sort: 1e9 } : null;
    }
    // The frequency rank of a word's base word, or null.
    const rankOf = word => { const b = known(clean(word)); return b ? b.rank : null; };
    // The known words among `list`, most common base word first: [{ word, base, rank }]. Capitalized like the base word.
    const rankedOf = list => list.map(w => ({ w, b: known(w) })).filter(x => x.b)
      .map(({ w, b }) => ({ word: b.base[0] === b.base[0].toLowerCase() ? w : w[0].toUpperCase() + w.slice(1), base: b.base, rank: b.rank }))
      .sort((a, b) => a.rank - b.rank || a.word.length - b.word.length);
    // Why a word has no level: names and numbers never get one, other words are not in the list.
    const whyNone = word => none.has(clean(word)) ? 'name' : 'unlisted';
    return { find, whyNone, rankOf, rankedOf, bands: [...new Set(groups.map(bandOf))] };
  }

  // The level in one line, for screen readers (what people see on hover is the card below).
  // "B1.2 · rank 3,140"; "B1.1 · estimated from Brücke. This word isn't in our frequency list";
  // "C1+ · estimated: not in our frequency list".
  function title(level) {
    if (!level) return '';
    if (level.source === 'compound') return `${level.group} · estimated from ${level.base}. This word isn't in our frequency list`;
    if (level.source === 'dictionary_only') return `${level.group} · estimated: not in our frequency list`;
    return `${level.group} · rank ${level.rank.toLocaleString('en-US')}`;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The small badge: the main band, details in a card on hover (hoverCards). Dashed outline = estimated.
  // you (optional): the user's own history with the word, shown in the card ("5 times in 2 videos").
  const badge = (level, you) => {
    if (!level) return '';
    const { group, band, base, form, rank, zipf, source, from, to } = level;
    return `<span class="lomb-lv${source === 'rank' ? '' : ' lomb-lv-est'}" aria-label="${esc(title(level))}" data-lv="${
      esc(JSON.stringify({ group, band, base, form, rank, zipf, source, from, to, you }))}">${esc(band)}</span>`;
  };

  // A word without a level, where a level is expected (the dashboard's Level column): "–", with the reason on hover.
  const NONE = { unlisted: 'not in our frequency list', name: 'Names and numbers have no level' };
  const noBadge = (why, you) => `<span class="lomb-lv-none" aria-label="No level: ${NONE[why]}" data-lv="${esc(JSON.stringify({ none: why, you }))}">–</span>`;

  // The hover card: level, what it means, where it sits from A1 to C1+, and the numbers behind it.
  const MEANS = { A1: ['Very common', 'Beginner'], A2: ['Common', 'Elementary'], B1: ['Fairly common', 'Intermediate'],
    B2: ['Less common', 'Upper intermediate'], 'C1+': ['Rare', 'Advanced'] };
  const num = n => n.toLocaleString('en-US');
  // zipf = log10(uses per billion words) -> "once every 60,000 words", two digits are enough.
  const every = zipf => num(Number(Math.pow(10, 9 - zipf).toPrecision(2)));
  const rowsHtml = rows => rows.map(([k, v]) => `<div class="lomb-lvtip-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  function cardHtml(l) {
    if (l.none) {
      return `<div class="lomb-lvtip-head"><span class="lomb-lvtip-big">–</span><span><span class="lomb-lvtip-name">No level</span><span class="lomb-lvtip-sub">${NONE[l.none]}</span></span></div>` +
        (l.you ? `<div class="lomb-lvtip-gap"></div>${rowsHtml([['You heard it', l.you]])}` : '');
    }
    const [name, stage] = MEANS[l.band] || ['', ''], rows = [];
    let why = '';
    if (l.source === 'compound') {
      why = `This word isn't in our frequency list. We estimate its level from its last part, <b>${esc(l.base)}</b>, plus one step.`;
      rows.push([`Rank of ${l.base}`, '#' + num(l.rank)]);
    } else if (l.source === 'dictionary_only') {
      why = "This word is in the dictionary but not in our frequency list, so it is probably rare.";
    } else {
      rows.push(['Rank', `#${num(l.rank)} most common`]);
      if (l.zipf) rows.push(['How often', `once every ${every(l.zipf)} words`]);
      if (l.form) rows.push(['Base word', `${l.base}, all forms together`]);
      if (l.from) rows.push([`Level ${l.group}`, l.to == null ? `words above ${num(l.from - 1)}` : l.rank > l.to ? 'basic word, always A1' : `words ${num(l.from)} to ${num(l.to)}`]);
    }
    if (l.you) rows.push(['You heard it', l.you]);
    return `<div class="lomb-lvtip-head"><span class="lomb-lvtip-big">${esc(l.group)}</span><span><span class="lomb-lvtip-name">${name}</span><span class="lomb-lvtip-sub">typically learned at: ${stage}</span></span>` +
      `${l.source === 'rank' ? '' : '<span class="lomb-lvtip-est">Estimate</span>'}</div>` +
      `<div class="lomb-lvtip-scale">${Object.keys(MEANS).map(b => `<span${b === l.band ? ' class="on"' : ''}>${b}</span>`).join('')}</div>` +
      (why ? `<p class="lomb-lvtip-why">${why}</p>` : '') +
      rowsHtml(rows) +
      '<p class="lomb-lvtip-foot">Based on how common the word is in German. Not an official exam level.</p>';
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

  g.LombLevels = { create, title, badge, noBadge, cardHtml, hoverCards };
})(typeof globalThis !== 'undefined' ? globalThis : self);
