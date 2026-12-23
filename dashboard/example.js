// The example words' days (index.html?example): moved so that the newest video was yesterday.
//   LombExample.moved(records, newest, now): newest = the day of the newest video in the file ("2026-12-20"), now = a Date.
//   Every day and time in the records moves by the same number of days; nothing else changes.
(g => {
  'use strict';
  const DAY = 864e5, ISO = /^\d{4}-\d\d-\d\d(?:T[\d:.]+Z)?$/;
  function moved(records, newest, now) {
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());        // the visitor's own day
    const by = today - DAY - Date.parse(newest + 'T00:00:00Z');
    const move = x => typeof x === 'string' ? (ISO.test(x) ? new Date(Date.parse(x) + by).toISOString().slice(0, x.length === 10 ? 10 : 24) : x)
      : Array.isArray(x) ? x.map(move) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, move(v)])) : x;
    return move(records);
  }
  g.LombExample = { moved };
})(typeof globalThis !== 'undefined' ? globalThis : self);
