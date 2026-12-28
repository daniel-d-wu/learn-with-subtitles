// Sound labels like [Musik] are no words that somebody said: not marked, suggested or counted as heard; what was counted before v0.60.3
// stays. And the sidebar's tab "Saved" lists only the language of the video. German and Spanish, made-up lines.
export default async function soundLabels({ tab, check, until, setSettings, pop, focus }) {
  const T = "2026-12-28T10:00:00.000Z", store = {};
  const LINES = {
    de: ["[Applaus] Ich höre den Applaus.", "[Applaus]", "[lacht und ruft laut an] Hallo.", "Das ist [Applaus"],
    es: ["[risas] Hola a todos.", "[risas]", "Las risas de Ana.", "[música] Hola"],
  };
  const LABEL = { de: "applaus", es: "risas" }, SAVED = { de: ["Brot", "Tisch"], es: ["mesa"] };
  const view = (id, lang, ext_ver) => {
    const content_id = "youtube:" + id, day = T.slice(0, 10);
    store["x:" + id] = {
      rec: "exposure", exp_id: id, content_id, vid: id, title: id, audio_lang: lang, track_lang: lang, track_kind: "asr", mode: "chill", ext_ver,
      watched_on: day, t_start: T, t_end: T, minutes: 1, plays: [[0, 12, 1]],
    };
    store[`t:${content_id}:${lang}:asr`] = { rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "asr", fetched_at: T, cues: LINES[lang].map((x, i) => [i * 3, i * 3 + 3, x]) };
  };
  for (const [lang, words] of Object.entries(SAVED)) {
    for (const text of words) {
      store[`s:${lang}:${text.toLowerCase()}`] = {
        rec: "saved", schema: 4, key: text.toLowerCase(), text, words: [text], lang, phrase: false, first_saved: T, last_saved: T, saved_on: T.slice(0, 10), save_count: 1,
        short_gloss: "x", cue_text: text, occurrences: [{ t: T, vid: "x", cue_text: text }],
      };
    }
  }
  const has = async (p, what, js, want) => check(`${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(await p.ev(js))}`, await until(p, `JSON.stringify(${js})===${JSON.stringify(JSON.stringify(want))}`));

  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  // ---------- the video ----------
  for (const lang of ["de", "es"]) {
    const other = lang === "de" ? "es" : "de";
    await setSettings(pop, { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", hunters: 2, panelFloat: false, myLevel: { de: "4.1", es: "2.2" }, hunts: { de: ["word", "gender", "verb"], es: ["word", "gender", "verb"] }, looks: null, hunt: null });
    const vid = lang + "sound001", p = await tab("https://www.youtube.com/watch?v=" + vid);
    focus(p);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await p.ev(
      `document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`,
    );
    await until(p, "!!document.querySelector('.lomb-row .lomb-sw')&&!!document.querySelector('.lomb-ov-main .lomb-w')");
    const marked = (sel) => `[...document.querySelectorAll('${sel}')].filter(w=>w.className.includes('lomb-h')).map(w=>w.textContent.toLowerCase()+(w.dataset.sound?' in a label':''))`;
    const said = (sel) => `${marked(sel)}.filter(x=>x==='${LABEL[lang]}').length`, inside = (sel) => `${marked(sel)}.filter(x=>x.endsWith('label')).length`;
    await has(p, lang + ": the word somebody says is marked", said(".lomb-row .lomb-sw"), 1);
    await has(p, lang + ": nothing in a label is marked", inside(".lomb-row .lomb-sw"), 0);
    await has(p, lang + ": nor on the video", inside(".lomb-ov-main .lomb-w"), 0);
    check(lang + ": the labels are still there, and still words to click", await p.ev(`[...document.querySelectorAll('.lomb-row .lomb-sw')].filter(w=>w.dataset.sound).length`) >= 3);

    // ---------- the tab Saved ----------
    const TAB = "document.querySelector('.lomb-tabs [data-tab=saved]').textContent", LIST = "[...document.querySelectorAll('.lomb-saved-text')].map(x=>x.textContent).sort()";
    await has(p, lang + ": the number", TAB, `Saved (${SAVED[lang].length})`);
    await p.ev("document.querySelector('.lomb-tabs [data-tab=saved]').click()");
    await has(p, lang + ": only this language", `${LIST}.map(x=>x.replace(/^(der|die|das|el|la) /,''))`, SAVED[lang]);
    // The last word of this language goes: the other language's words don't come instead.
    const keys = SAVED[lang].map((x) => `s:${lang}:${x.toLowerCase()}`);
    await pop.ev(`chrome.storage.local.remove(${JSON.stringify(keys)})`);
    await has(p, lang + ": none left", TAB, "Saved (0)");
    await has(p, lang + ": says so", "document.querySelector('.lomb-saved-empty').textContent.startsWith('Nothing saved yet in this language')", true);
    await pop.ev(`chrome.storage.local.set(${JSON.stringify(Object.fromEntries(keys.map((k) => [k, store[k]])))})`);
    await has(p, lang + ": back again", TAB, `Saved (${SAVED[lang].length})`);
    check(lang + ": the other language is still stored", await pop.ev(`chrome.storage.local.get('s:${other}:${SAVED[other][0].toLowerCase()}').then(r=>Object.keys(r).length)`) === 1);
  }

  // ---------- My Words ----------
  for (const [ver, want] of [["0.60.3", { de: "1", es: "1" }], ["0.60.2", { de: "4", es: "3" }]]) {
    await pop.ev(`chrome.storage.local.get(null).then(a=>chrome.storage.local.remove(Object.keys(a).filter(k=>/^[xt]:/.test(k))))`);
    for (const k of Object.keys(store)) if (/^[xt]:/.test(k)) delete store[k];
    view("deLabel0001", "de", ver); view("esLabel0001", "es", ver);
    await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
    for (const lang of ["de", "es"]) {
      const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
      focus(d);
      await until(d, "!document.getElementById('app').hidden");
      await d.ev(`{const x=document.getElementById('lang');x.value='${lang}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
      await d.ev("document.getElementById('tab-words').click()");
      await has(d, `${ver}, ${lang}: heard`, `[...document.querySelectorAll('#tbl tbody tr')].filter(r=>r.querySelector('td.w')?.firstChild.textContent.toLowerCase().replace(/^(der|die|das|el|la|las) /,'')==='${LABEL[lang]}').map(r=>r.querySelector('td.n').textContent)`, [want[lang]]);
    }
  }
}
