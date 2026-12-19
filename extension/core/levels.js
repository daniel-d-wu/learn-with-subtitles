// Word levels (A1 … C1+): how common a word is, from levels_de.json (made by tools/build_levels_de.js).
// Shared by the background worker (word box), the YouTube script (badge) and the dashboard.
//
// create(data).find(word, opts) -> null (no level) or
//   { group: "B1.1", band: "B1", base: "Brücke", rank: 1394 | null, source, sort }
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
    const exact = b => ({ group: b.group, band: bandOf(b.group), base: b.base, rank: b.rank, source: 'rank', sort: b.rank });

    function find(word, opts = {}) {
      const w = clean(word);
      if (!w || /\s/.test(w)) return null;      // phrases and idioms have no level
      let b = known(w);
      if (b) return exact(b);
      if (none.has(w)) return null;
      b = opts.base ? known(clean(opts.base)) : null;
      if (b) return exact(b);
      for (let i = MIN_HEAD; i <= w.length - MIN_TAIL; i++) {
        b = known(w.slice(i));
        if (!b) continue;
        const at = Math.min(groups.indexOf(b.group) + 1, groups.length - 1);
        return { group: groups[at], band: bandOf(groups[at]), base: b.base, rank: b.rank, source: 'compound', sort: Math.max(b.rank, starts[at]) };
      }
      const last = groups[groups.length - 1];
      return opts.known ? { group: last, band: bandOf(last), base: null, rank: null, source: 'dictionary_only', sort: 1e9 } : null;
    }
    return { find, bands: [...new Set(groups.map(bandOf))] };
  }

  // "B1.2 · rank 3,140"; "B1.1 · estimated from Brücke. This word isn't in our frequency list";
  // "C1+ · estimated: not in our frequency list".
  function title(level) {
    if (!level) return '';
    if (level.source === 'compound') return `${level.group} · estimated from ${level.base}. This word isn't in our frequency list`;
    if (level.source === 'dictionary_only') return `${level.group} · estimated: not in our frequency list`;
    return `${level.group} · rank ${level.rank.toLocaleString('en-US')}`;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The small badge: the main band, details on hover. Dashed outline = estimated.
  const badge = level => level ? `<span class="lomb-lv${level.source === 'rank' ? '' : ' lomb-lv-est'}" title="${esc(title(level))}">${esc(level.band)}</span>` : '';

  g.LombLevels = { create, title, badge };
})(typeof globalThis !== 'undefined' ? globalThis : self);
