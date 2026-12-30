// The first click on a flag on My Words opens its box (since v0.55.1): at once, however long the extension takes, and also when
// Lomb was updated or reloaded while the page was open. No refresh. German and Spanish.
import { sleep } from "./chrome.js";
export default async function flagFirstClick(
  { c, pop, tab, check, until, store },
) {
  const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
  const row = (lang, text, line) => ({
    rec: "saved",
    schema: 4,
    lang,
    text,
    words: [text],
    phrase: false,
    gender: lang === "de" ? "f" : "m",
    short_gloss: "bridge",
    meaning_lang: "en",
    occurrences: [{ t: "2026-01-03T12:00:00Z", cue_text: line }],
    last_saved: "2026-01-03T12:00:00Z",
    saved_on: "2026-01-03",
  });
  const words = {
    "s:de:brücke": row("de", "Brücke", "Die Brücke ist lang."),
    "s:es:puente": row("es", "puente", "El puente es largo."),
  };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(words)})`);
  const flags = async (p) => Object.values((await store(p, "reports")) || {});
  const BOX = "!document.getElementById('repAsk').hidden";
  const FLAG = "document.querySelector('#tbl tbody .flag')";
  const pick = async (d, lang) => {
    await until(d, `!!document.querySelector('#lang option[value=${lang}]')`);
    await d.ev(
      `(()=>{const l=document.querySelector('#lang');l.value='${lang}';l.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
    await until(d, `document.querySelectorAll('#tbl tbody .flag').length===1`);
  };
  const click = async (d, sel) => {
    const [x, y] = await d.ev(
      `(()=>{const r=${sel}.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`,
    );
    for (const type of ["mousePressed", "mouseReleased"]) {
      await c.send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        clickCount: 1,
      }, d.sessionId);
    }
  };
  const stored = async (p, f) => {
    for (let i = 0; i < 60; i++) {
      if (f(await flags(p))) return true;
      await sleep(100);
    }
    return false;
  };

  for (const [lang, word] of [["de", "Brücke"], ["es", "puente"]]) {
    // ---------- a slow extension: the flag reaches it a second later ----------
    const d = await tab(HOME + "#saved");
    await pick(d, lang);
    await d.ev(
      "window.real=window.postMessage;window.postMessage=function(m,o){if(m&&m.__lomb==='report'){setTimeout(()=>real.call(window,m,o),1000);return}return real.call(window,m,o)};" +
        "document.addEventListener('click',e=>{if(e.target.closest('.flag'))setTimeout(()=>window.atOnce=" + BOX + ")})",
    );
    await click(d, FLAG);
    check(lang + ": the box is there right after the click", await until(d, "window.atOnce===true", 900));
    check(lang + ": nothing is stored yet", !(await flags(pop)).length);
    await click(d, "document.querySelector('#repWhy [data-why]')");
    const why = await d.ev("document.querySelector('#repWhy [data-why]').dataset.why");
    await click(d, "document.getElementById('repNote')");
    await c.send("Input.insertText", { text: "not this meaning" }, d.sessionId);
    await click(d, "document.getElementById('repDone')");
    check(lang + ": still nothing stored when the box is closed", !(await flags(pop)).length);
    check(
      lang + ": then the flag, its reason and its note are all there",
      await stored(pop, (f) => f.length === 1 && f[0].word === word && f[0].reason === why && f[0].note === "not this meaning"),
    );
    await sleep(500);
    check(lang + ": the box stays closed", !(await d.ev(BOX)));
    await click(d, FLAG);
    check(lang + ": a second click takes the flag back", await stored(pop, (f) => !f.length));
    await d.go("about:blank");
  }

  // ---------- the lists of a language arrive while the mouse is pressed (since v0.77.0) ----------
  const late = await tab(HOME + "#saved");
  await late.ev("window.go=null;window.gate=new Promise(r=>window.go=r);window.realFetch=window.fetch;window.fetch=(...a)=>/_de/.test(String(a[0]))?gate.then(()=>realFetch.apply(window,a)):realFetch.apply(window,a)");
  await pick(late, "de");
  await sleep(400);
  const [fx, fy] = await late.ev(`(()=>{window.pressed=${FLAG};const r=pressed.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  const mouse = (type) => c.send("Input.dispatchMouseEvent", { type, x: fx, y: fy, button: "left", clickCount: 1 }, late.sessionId);
  await mouse("mousePressed");
  await late.ev("window.go()");
  await sleep(700);
  check("de: nothing is drawn anew while the mouse is pressed", await late.ev("pressed.isConnected"));
  await mouse("mouseReleased");
  check("de: the click counts", await until(late, BOX, 900));
  check("de: the lists are drawn afterwards", await until(late, "!pressed.isConnected", 3000));
  await click(late, FLAG);
  check("de: and it is taken back", await stored(pop, (f) => !f.length));
  await late.go("about:blank");

  // ---------- Lomb updated or reloaded while My Words is open ----------
  const tabs = [];
  for (const [lang, word] of [["de", "Brücke"], ["es", "puente"]]) {
    const d = await tab(HOME + "#saved");
    await pick(d, lang);
    tabs.push([d, lang, word]);
  }
  const path = (await c.send("Extensions.loadUnpacked", {
    path: Deno.realPathSync("extension"),
  })).result?.id;
  check("Lomb was loaded anew", path === c.xid);
  await sleep(2500);
  const p2 = await c.open("chrome-extension://" + c.xid + "/popup/popup.html");
  if (!Object.keys(await p2.ev("chrome.storage.local.get(null)")).some((k) => k.startsWith("s:"))) {
    await p2.ev(`chrome.storage.local.set(${JSON.stringify(words)})`);
    await sleep(500);
  }
  await p2.ev("chrome.storage.local.set({flagInbox:{on:false}})");
  for (const [n, [d, lang, word]] of tabs.entries()) {
    await c.send("Target.activateTarget", { targetId: d.targetId });
    await click(d, FLAG);
    check(lang + ": the open page still flags, without a refresh", await until(d, BOX) && await stored(p2, (f) => f.length === n + 1 && f.some((r) => r.word === word)));
    check(lang + ": once, not twice", (await flags(p2)).length === n + 1);
    await click(d, "document.getElementById('repDone')");
    await d.ev("document.querySelector('#tbl tbody [data-del]').click()");
    let gone = false;
    for (let i = 0; i < 40 && !gone; i++) {
      await sleep(100);
      gone = !(await p2.ev(`chrome.storage.local.get('s:${lang}:${word.toLowerCase()}')`))[`s:${lang}:${word.toLowerCase()}`];
    }
    check(lang + ": deleting a word works there too", gone);
  }
  check("no errors", !c.logs.some((l) => /^EXC/.test(l)));
}
