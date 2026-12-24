// Only the video's own language is shown (since v0.41.0): no translated line, and nothing translated in the background.
import { sleep } from "./chrome.js";
export default async function subtitles(
  { pop, tab, until, store, setSettings, playToEnd, check, focus },
) {
  // As an older version left it: the line switched on, its translator downloaded, one saved word.
  const saved = {
    rec: "saved",
    schema: 4,
    lang: "de",
    text: "Garten",
    gender: "m",
    short_gloss: "garden",
    occurrences: [{ t: "2026-01-03T12:00:00Z" }],
    last_saved: "2026-01-03T12:00:00Z",
    saved_on: "2026-01-03",
  };
  await pop.ev(
    "chrome.storage.local.set(" +
      JSON.stringify({
        "s:de:garten": saved,
        lineReady: 1,
        mt: { de: true, es: true },
      }) + ")",
  );
  // Counts what the hidden translator page is asked for.
  await pop.ev(
    "window.__mt=0;chrome.runtime.onMessage.addListener(m=>{if(m&&(m.type==='mtLine'||(m.type==='mt'&&/[.!?]$/.test(m.text))))window.__mt++})",
  );
  for (
    const [native, lang, line] of [
      ["en", "de", "Heute essen wir Suppe."],
      ["en", "es", "Mi coche cruza el río."],
      ["es", "de", "Heute essen wir Suppe."],
      ["de", "es", "Mi coche cruza el río."],
    ]
  ) {
    const name = lang + " video, user speaks " + native + ": ";
    await setSettings(pop, {
      nativeLang: native,
      second: true,
      askLang: false,
      askLevel: false,
      askHunt: false,
      myLevel: { de: "3", es: "3" },
    });
    const y = await tab(
      "https://www.youtube.com/watch?v=" + lang + "one" + native,
    );
    await until(y, "document.querySelectorAll('.lomb-sw').length>0");
    // The user's own choice in YouTube's menu: a translated track. It is not shown either.
    await y.ev(
      "window.postMessage({__lomb:true,type:'timedtext',url:location.origin+'/api/timedtext?v=" +
        lang + "one" + native + "&lang=" + lang + "&kind=asr&fmt=json3&tlang=" +
        native +
        "',body:JSON.stringify({events:[{tStartMs:0,dDurationMs:14000,segs:[{utf8:'TRANSLATED'}]}]})},'*')",
    );
    await y.ev("document.querySelector('video').currentTime=3.5");
    check(
      name + "the subtitle is there",
      await until(
        y,
        "document.querySelector('.lomb-ov-main')?.textContent===" +
          JSON.stringify(line),
      ),
    );
    const ui = await y.ev(
      "JSON.stringify({parts:[...document.querySelector('.lomb-ov').children].filter(x=>!x.classList.contains('lomb-tip')).map(x=>x.className),toggles:[...document.querySelectorAll('.lomb-panel [data-toggle]')].map(x=>x.dataset.toggle),warn:document.querySelectorAll('.lomb-warn').length,said:/TRANSLATED/.test(document.body.innerText)})",
    );
    check(
      name + "one line, no switch, no warning " + ui,
      ui ===
        '{"parts":["lomb-ov-main"],"toggles":["overlay","autopause"],"warn":0,"said":false}',
    );
    await playToEnd(y);
    check(
      name + "YouTube is asked for no translation",
      !(await y.ev("window.__req.some(x=>x.startsWith('fetch'))")),
    );
    focus(pop);
  }
  await sleep(300);
  check("no line went to Chrome's translator", (await pop.ev("__mt")) === 0);
  await pop.ev("location.reload()");
  await until(pop, "!!document.getElementById('optSidebar')");
  check(
    "popup: no switch and no download for the line",
    await pop.ev(
      "!document.querySelector('#optSecond,#lineMt,#sameLang')&&document.querySelectorAll('.sw #optOverlay,.sw #optSidebar').length===2",
    ),
  );
  // Everything the word had is still there. Lomb adds `meanings` (the meaning in each language the user chose) on its own.
  const { meanings, ...now } = await store(pop, "s:de:garten");
  const flat = (o) =>
    JSON.stringify(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
  check(
    "the saved word keeps everything it had, only meanings in " +
      Object.keys(meanings || {}) + " added",
    flat(now) === flat(saved),
  );
}
