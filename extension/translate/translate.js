// A hidden page of the extension (chrome.offscreen) that runs Chrome's built-in translator: the Translator API does not exist
// in service workers. Everything stays on this computer; nothing is sent to a server.
// The language pack is downloaded in the popup (it needs a click there). background.js opens this page when it needs a
// translation, and closes it again when this page reports that it has been idle.
//
//   { type: 'mt', text, to } -> { text } | { gone: true, state } (no translator for this language) | { error }
(() => {
  'use strict';
  const IDLE_MS = 60000;
  const made = new Map();                       // language -> Promise(Translator); always from English, the language of our meanings
  const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);   // availability() can hang
  let idle = 0;

  async function run({ text, to }) {
    if (!('Translator' in self)) return { gone: true, state: 'no Translator API' };
    try {
      if (!made.has(to)) {
        const pair = { sourceLanguage: 'en', targetLanguage: to };
        const state = await within(Translator.availability(pair), 5000);
        if (state !== 'available') return { gone: true, state };
        if (!made.has(to)) made.set(to, Translator.create(pair));
      }
      const tr = await within(made.get(to), 20000);
      return { text: await within(tr.translate(text), 20000) };
    } catch (e) {
      made.delete(to);
      return { error: String((e && e.message) || e) };
    }
  }
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || msg.type !== 'mt' || sender.tab) return;
    clearTimeout(idle);
    run(msg).then(reply).finally(() => {
      clearTimeout(idle);
      idle = setTimeout(() => chrome.runtime.sendMessage({ type: 'mtIdle' }, () => void chrome.runtime.lastError), IDLE_MS);
    });
    return true;
  });
})();
