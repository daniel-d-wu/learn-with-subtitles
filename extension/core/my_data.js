// The export file and "Clear viewings" (their own file since v0.64.0): Settings on My Words (dashboard_bridge.js); until v0.65.0 the popup too.
// all: everything in chrome.storage.local.
(function (g) {
  'use strict';
  // { name, text, counts, reports: [ids that are in the file now] }, or null: nothing to export.
  function file(all) {
    const exps = [], tracks = {}, lookups = [], saved = [];
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith('x:')) exps.push(v);
      else if (k.startsWith('l:')) lookups.push(v);
      else if (k.startsWith('s:')) saved.push(v);
      else if (k.startsWith('t:')) (tracks[v.content_id] = tracks[v.content_id] || []).push(v);
    }
    const reports = g.LombReports.lines(all.reports);           // flagged words, for tools/read_reports.js
    if (!exps.length && !saved.length && !reports.length) return null;
    const ids = new Set(exps.map(x => x.content_id));
    const trackRecs = Object.entries(tracks).filter(([id]) => ids.has(id)).flatMap(([, v]) => v);
    // Suggested words (since v0.28.0): one line per "I know it" and "Not now" word, and one with the counts per level group.
    const stats = g.LombSuggest.withOthers(all.suggestStats, all.suggestOthers);
    const answers = [...Object.values(all.known || {}).map(k => Object.assign({ rec: 'known' }, k)),
      ...Object.entries(all.later || {}).map(([key, v]) => Object.assign({ rec: 'later', lang: key.split('|')[0], word: key.slice(key.indexOf('|') + 1) }, v)),
      ...(stats ? [{ rec: 'suggest_stats', counts: g.LombSuggest.counts(stats) }] : [])];
    const text = [...exps, ...trackRecs, ...lookups, ...saved, ...answers, ...reports].map(r => JSON.stringify(r)).join('\n') + '\n';
    const dates = [...exps.map(x => x.watched_on), ...saved.map(x => x.saved_on), ...(exps.length || saved.length ? [] : reports.map(r => r.at.slice(0, 10)))].sort();
    return { name: `lomb_input_${dates[0]}_${dates[dates.length - 1]}.jsonl`, text, reports: reports.map(r => r.id),
      counts: { views: exps.length, tracks: trackRecs.length, lookups: lookups.length, saved: saved.length } };
  }
  function download({ name, text }) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/x-ndjson' }));
    a.download = name;
    a.click();
  }
  // What "Clear viewings" deletes: the viewings and the lookups.
  const viewings = all => Object.keys(all).filter(k => k.startsWith('x:') || k.startsWith('l:'));
  // Its question. Signed in, it signs out first, or the other computers would lose everything too.
  const clearAsk = sync => g.LombI18n.t('pop.clearAsk') + (sync && sync.on ? '\n\n' + g.LombI18n.t('sync.clearToo') : '');
  g.LombMyData = { file, download, viewings, clearAsk };
})(typeof globalThis !== 'undefined' ? globalThis : self);
