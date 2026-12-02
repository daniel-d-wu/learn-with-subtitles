// Runs only on the dashboard page (GitHub Pages; its source is dashboard/ at the repo root). Hands the page the records kept in
// chrome.storage so it can show them. Nothing is sent anywhere else: the page runs in
// this browser and has no server.
(() => {
  const KEEP = ['x:', 't:', 'l:', 's:'];
  async function send() {
    const all = await chrome.storage.local.get(null);
    const records = Object.entries(all).filter(([k]) => KEEP.some(p => k.startsWith(p))).map(([, v]) => v);
    window.postMessage({ __lomb: 'data', records }, location.origin);
  }
  window.addEventListener('message', e => {
    if (e.source === window && e.data && e.data.__lomb === 'request') send();
  });
  send();
})();
