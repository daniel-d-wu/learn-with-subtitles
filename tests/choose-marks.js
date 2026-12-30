// Choosing on My Words (since v0.64.0): levels and looks on the page Modes, and on Settings the box on hover, flags, export and "Clear
// viewings". German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
// Three parts, so that they can run at the same time.
export const german = (ctx) => chooseMarks(ctx, "de");
export const spanish = (ctx) => chooseMarks(ctx, "es");
export const onSettings = (ctx) => chooseMarks(ctx, "");
async function chooseMarks({ c, tab, pop, check, until, store, setSettings, focus, DL, playToEnd }, part) {
  const base = { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", hunters: 2, hunts: { de: ["word", "verb", "saved"], es: ["word", "verb", "saved"] }, looks: null, huntLevels: null, hoverDict: null, colorTheme: null, myLevel: { de: "3.1", es: "3.1" }, panelFloat: false, askLevel: false };
  const settings = () => store(pop, "settings");
  const open = async (url) => {
    const p = await tab(url);
    await c.send("Page.enable", {}, p.sessionId);
    focus(p);
    return p;
  };
  const size = async (p, width, dark) => {
    await c.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false }, p.sessionId);
    await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, p.sessionId);
  };
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const is = async (p, what, js, want) => check(`${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(await p.ev(js))}`, await until(p, `(${js})===${JSON.stringify(want)}`));
  const kept = async (what, f, want) => {
    let got;
    for (let i = 0; i < 40; i++) {
      try {
        got = f(await settings());
      } catch { /* Nothing chosen was stored yet. */ }
      if (JSON.stringify(got) === JSON.stringify(want)) return check(what, true);
      await sleep(100);
    }
    check(`${what}: wanted ${JSON.stringify(want)}, stored ${JSON.stringify(got)}`, false);
  };
  // A real click. answer: true or false for the browser's own question -> its text comes back only as "there was one".
  const click = async (p, sel, answer) => {
    const at = await until(p, `(()=>{const x=document.querySelector(${JSON.stringify(sel)});if(!x||x.disabled||!x.offsetParent)return null;x.scrollIntoView({block:'center'});const r=x.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    if (!at) throw Error("nothing to click: " + sel);
    const mouse = (type) => c.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 }, p.sessionId);
    await mouse("mousePressed");
    const up = mouse("mouseReleased");
    let asked = false;
    for (let i = 0; answer !== undefined && i < 50 && !asked; i++) {
      await sleep(100);
      asked = !(await c.send("Page.handleJavaScriptDialog", { accept: answer }, p.sessionId)).error;
    }
    await up;
    return asked;
  };
  const key = async (p, k, code) => {
    for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: code, text: type === "keyDown" && k === " " ? " " : undefined }, p.sessionId);
  };
  const LEVELS = "[...document.querySelectorAll('#marks [data-pick][aria-pressed=true]')].map(x=>x.dataset.pick).join()";
  const LOOKS = "[...document.querySelectorAll('#marks [data-look][aria-pressed=true]')].map(x=>x.dataset.look).join()";
  const worn = (h) => `[...new Set([...document.querySelectorAll('[data-hunter=${h}] .hunt-row .about-ex i')].map(x=>x.className))].join()`;

  // ---------- Modes, next to an open video ----------
  for (const lang of part ? [part] : []) {
    const sep = lang === "de";
    await setSettings(pop, base);
    const y = await tab("https://www.youtube.com/watch?v=" + lang + "choose01");
    await until(y, "!!document.querySelector('.lomb-row')");
    await y.ev("document.querySelector('video').pause();document.querySelector('.lomb-modes [data-mode=hunt]').click()");
    await until(y, "!!document.querySelector('[data-open=word]')");
    await y.ev("document.querySelector('[data-open=word]').click()");
    const inMenu = (what, want) => is(y, `${lang}, open video: ${what}`, LEVELS.replace("#marks ", ""), want);
    const p = await open(HOME + "#modes:" + lang);
    const has = (what, js, want) => is(p, `${lang}: ${what}`, js, want);
    await has("the cards", "[...document.querySelectorAll('#marks .hunt-card h2')].map(x=>x.textContent).join('|')", "Level Hunter|Verb Hunter|Noun Hunter|★ Saved words");
    await has("one line about the switches, no switch", "document.getElementById('sub').textContent.startsWith('Choose what each hunter marks')+'|'+document.querySelectorAll('#pageModes [role=switch]').length", "true|0");
    await has("Chill stays below, the old card and title are gone", "[...document.querySelectorAll('#pageModes h2')].filter(x=>x.offsetParent).at(-1).textContent+'|'+[...document.querySelectorAll('#huntCard,#marksTitle')].some(x=>x.offsetParent)", "Chill mode|false");
    await has("levels at first", LEVELS, "3.1,3.2");
    await has("ring", "document.querySelector('#marks .own').dataset.pick+'|'+document.querySelector('#marks .own').getAttribute('aria-label')", "3.1|Level 3.1, your level");
    await has("ten levels", "document.querySelectorAll('#marks [data-pick]').length", 10);
    const verbs = (l) => (sep ? ["sep", "refl", "prep"] : ["refl", "prep"]).map((x) => x + ":" + l).join();
    await has("looks at first", LOOKS, "level:highlight," + verbs("underline"));
    await has("nothing to choose for nouns and saved words", "document.querySelectorAll('.hunt-two button').length", 0);

    await click(p, "#marks [data-pick='5.1']");
    await has("one level more", LEVELS, "3.1,3.2,5.1");
    await kept(lang + ": the levels are kept", (s) => s.huntLevels[lang], ["3.1", "3.2", "5.1"]);
    await inMenu("one level more", "3.1,3.2,5.1");
    await has("the button keeps the focus", "document.activeElement.dataset.pick", "5.1");
    await setSettings(pop, { myLevel: { de: "4.1", es: "4.1" } });
    await has("the ring follows the level", "document.querySelector('#marks .own').dataset.pick", "4.1");
    await click(p, "#marks [data-mine]");
    await has("back to my level", LEVELS + "+'|'+!!document.querySelector('#marks [data-mine]')", "4.1,4.2|false");
    await kept(lang + ": no levels are kept", (s) => s.huntLevels[lang] ?? null, null);
    await inMenu("back to my level", "4.1,4.2");

    // Two hunters never share a look: the other one moves, and a line says so.
    await click(p, "#marks [data-look='level:underline']");
    await has("the verbs moved", LOOKS, "level:underline," + verbs("color"));
    await has("the examples wear it", worn("word") + "+'|'+" + worn("verb"), "lomb-hl-underline|lomb-hc-verb");
    await has("the line", "document.getElementById('toast').hidden?'':document.getElementById('toast-msg').textContent", "Verb Hunter moved to Color, so each look means one thing.");
    await kept(lang + ": both are kept", (s) => [s.looks[lang].level, s.looks[lang].refl, s.looks[lang].prep], ["underline", "color", "color"]);
    // The chosen one again changes nothing: there is "Off".
    await click(p, "#marks [data-look='refl:color']");
    await sleep(300);
    await has("chosen again: stays", LOOKS, "level:underline," + verbs("color"));
    // Off, with the keyboard.
    await p.ev("document.querySelector('#marks [data-look=\"refl:\"]').focus()");
    await key(p, " ", 32);
    await has("one is off", "document.querySelector('#marks [data-look=\"refl:\"]').getAttribute('aria-pressed')+'|'+document.activeElement.dataset.look", "true|refl:");
    await kept(lang + ": off is kept", (s) => s.looks[lang].refl, null);
    if (sep) await click(p, "#marks [data-look='sep:']");
    await click(p, "#marks [data-look='prep:']");
    await kept(lang + ": the last one off switches the hunter off", (s) => s.hunts[lang], ["word", "saved"]);
    await has("the card says so", "document.querySelector('[data-hunter=verb] .hunt-off')?.textContent", "Off right now. Choose something here and it switches on.");
    await has("all are off", LOOKS, "level:underline," + verbs(""));
    await click(p, "#marks [data-look='refl:color']");
    await kept(lang + ": a choice switches it on", (s) => [s.hunts[lang], s.looks[lang].refl], [["word", "verb", "saved"], "color"]);
    await has("the card doesn't say it anymore", "!!document.querySelector('.hunt-off')", false);
    // The last level out: off, and the user's own when it comes back.
    for (const x of ["4.1", "4.2"]) await click(p, `#marks [data-pick='${x}']`);
    await kept(lang + ": the last level out", (s) => [s.hunts[lang].includes("word"), s.huntLevels[lang] ?? null], [false, null]);
    await has("no level looks picked", LEVELS, "");
    // Another language keeps its own.
    await kept(lang + ": the other language is as before", (s) => [s.hunts[sep ? "es" : "de"], s.looks[sep ? "es" : "de"] ?? null], [["word", "verb", "saved"], null]);
    // Many fast clicks: what is stored is what the page shows.
    await setSettings(pop, base);
    await has("fresh again", LEVELS, "3.1,3.2");
    await p.ev("for(const x of ['1','2.1','5.3','3.1','2.1'])document.querySelector(`#marks [data-pick='${x}']`).click()");
    await kept(lang + ": five fast clicks", (s) => s.huntLevels[lang], ["1", "3.2", "5.3"]);
    await has("five fast clicks", LEVELS, "1,3.2,5.3");

    // No colors, Chill: neither changes by choosing.
    await setSettings(pop, { ...base, mode: "chill", overlay: false, sidebar: false, colorTheme: "none", hoverDict: false });
    await has("No colors", "document.querySelectorAll('#marks [class^=lomb-hn-]').length", 0);
    await click(p, "#marks [data-look='prep:color']");
    await kept(lang + ": the other settings stay", (s) => [s.looks[lang].prep, s.mode, s.overlay, s.sidebar, s.colorTheme, s.hoverDict], ["color", "chill", false, false, "none", false]);
    await setSettings(pop, base);

    // No level yet: a line with the way to it, for this language.
    await setSettings(pop, { myLevel: {} });
    await has("asks for the level", "document.querySelector('.hunt-need a').textContent+'|'+document.querySelector('.hunt-need a').hash", "Pick your level|#settings:" + lang);
    await click(p, ".hunt-need a");
    await has("Settings asks for this language", "document.getElementById('levelTitle').offsetParent&&document.getElementById('levelTitle').textContent", sep ? "Your level in German" : "Your level in Spanish");
    await p.ev("document.querySelector('#myLevel [value=\"2\"]').click()");
    await kept(lang + ": only this level", (s) => s.myLevel, { [lang]: "2.1" });
    await p.ev("location.hash='modes:" + lang + "'");
    await has("the ring is there", "document.querySelector('#marks .own')?.dataset.pick", "2.1");

    // An older extension: the page explains, as before, and there is nothing to choose.
    await p.ev(`window.postMessage({__lomb:'settings',settings:{nativeLang:'en',colorTheme:'gender',myLevel:{${lang}:'3.1'},looks:{}}},location.origin)`);
    await has("older extension", "[...document.querySelectorAll('#marks button')].length+'|'+!!document.getElementById('marksTitle').offsetParent+'|'+document.querySelectorAll('#marks li').length", `0|true|${sep ? 9 : 7}`);

    // Languages, widths, dark, a wide font.
    await setSettings(pop, base);
    for (const native of ["de", "es", "en"]) {
      await setSettings(pop, { nativeLang: native });
      await has("in " + native, "document.documentElement.lang", native);
      await p.ev("document.body.style.fontFamily='\"DejaVu Sans\",Verdana,sans-serif'");
      for (const [width, dark] of [[375, true], [760, false], [1100, false]]) {
        await size(p, width, dark);
        await sleep(150);
        check(`${lang} ${native} ${width}: nothing sticks out`, await p.ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#pageHead *,#pageModes *')].filter(x=>x.offsetParent).every(x=>x.getBoundingClientRect().right<=innerWidth)&&[...document.querySelectorAll('#marks button')].every(x=>x.scrollWidth<=x.clientWidth+1)"));
        await shot(p, `choose-${lang}-${native}-${width}`);
      }
    }
    await setSettings(pop, { nativeLang: "en" });
  }

  if (part) return;

  // ---------- Settings ----------
  const y = await tab("https://www.youtube.com/watch?v=devid1");
  await until(y, "!!document.querySelector('.lomb-row')");
  await playToEnd(y);
  await y.go("about:blank");
  await pop.ev(`chrome.storage.local.set({'l:1':{rec:'lookup',word:'Suppe'},'s:de:garten':{rec:'saved',text:'Garten',words:['Garten'],lang:'de',phrase:false,saved_on:'2026-01-02',occurrences:[]}})`);
  const s = await open(HOME + "#settings");
  const row = "['hoverRow','flagsRow','exportRow','clearRow'].map(x=>!!document.getElementById(x).offsetParent).join()";
  await is(s, "the four rows", row, "true,true,true,true");
  await is(s, "hover is on", "document.getElementById('hover').checked", true);
  await click(s, "#hover");
  await kept("hover off", (x) => x.hoverDict, false);
  await until(pop, "!document.getElementById('optHover').checked");
  await setSettings(pop, { hoverDict: true });
  await is(s, "hover on again, from elsewhere", "document.getElementById('hover').checked", true);
  await is(s, "flags are off", "document.getElementById('sendFlags').checked", false);
  await s.ev("document.getElementById('sendFlags').focus()");
  await key(s, " ", 32);
  for (let i = 0; i < 30 && !(await store(pop, "flagInbox")).on; i++) await sleep(100);
  check("flags on, with the keyboard", (await store(pop, "flagInbox")).on === true);
  await click(s, "#sendFlags");
  for (let i = 0; i < 30 && (await store(pop, "flagInbox")).on; i++) await sleep(100);
  check("flags off", (await store(pop, "flagInbox")).on === false);
  await is(s, "named for screen readers", "['hover','sendFlags'].map(x=>document.getElementById(x).labels[0].textContent+'/'+document.getElementById(x).getAttribute('role')).join('|')", "Open the box when the mouse is on a word/switch|Send my flags to the Lomb team/switch");

  // The export: the same file from both places.
  const files = async (dir, p, press) => {
    await Deno.mkdir(DL + "/" + dir);
    await c.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: Deno.realPathSync(DL + "/" + dir) });
    await press();
    for (let i = 0; i < 80; i++) {
      await sleep(100);
      for (const f of Deno.readDirSync(DL + "/" + dir)) if (f.name.endsWith(".jsonl")) return [f.name, await Deno.readTextFile(`${DL}/${dir}/${f.name}`)];
    }
    throw Error("no file from " + dir);
  };
  await s.ev("document.getElementById('exportData').click()"); // not a real click: nothing happens
  await sleep(500);
  check("a script can't start the export", await s.ev("document.getElementById('toast').hidden||!document.getElementById('toast-msg').textContent.startsWith('Exported')"));
  const here = await files("page", s, () => click(s, "#exportData"));
  await is(s, "the page says what is in it", "document.getElementById('toast-msg').textContent.startsWith('Exported 1 viewings')", true);
  const there = await files("popup", pop, () => pop.ev("document.getElementById('export').click()"));
  check("the same name: " + here[0] + " " + there[0], here[0] === there[0] && /^lomb_input_\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d\.jsonl$/.test(here[0]));
  check("the same lines", here[1] === there[1] && here[1].includes('"rec":"exposure"') && here[1].includes("Garten"));

  // Clear viewings: asks first; no leaves everything.
  const left = () => pop.ev("(async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>/^[xlst]:/.test(k)).map(k=>k[0]).filter((x,i,a)=>a.indexOf(x)===i).sort().join(''))()");
  const before = await settings();
  check("it asks", await click(s, "#clearViews", false));
  await sleep(300);
  check("no: nothing is gone", (await left()) === "lstx");
  check("it asks again", await click(s, "#clearViews", true));
  await is(s, "it says so", "document.getElementById('toast-msg').textContent", "Viewings cleared");
  check("yes: viewings and lookups are gone, words and subtitles stay: " + await left(), (await left()) === "st");
  check("the settings stay", JSON.stringify(await settings()) === JSON.stringify(before));
  for (const native of ["de", "es", "en"]) {
    await setSettings(pop, { nativeLang: native });
    await is(s, "Settings in " + native, "document.documentElement.lang", native);
    for (const [width, dark] of [[375, true], [1100, false]]) {
      await size(s, width, dark);
      await sleep(150);
      check(`Settings ${native} ${width}: nothing sticks out`, await s.ev("document.documentElement.scrollWidth<=innerWidth"));
      await s.ev("document.getElementById('hoverRow').scrollIntoView()");
      await shot(s, `settings-${native}-${width}`);
    }
  }

  // ---------- example words: to try, nothing is stored ----------
  const all = () => pop.ev("(async()=>JSON.stringify(await chrome.storage.local.get(['settings','flagInbox'])))()"), was = await all();
  const e = await open(HOME + "?example#modes");
  await is(e, "example: the usual levels", LEVELS, "2.1,2.2");
  await click(e, "#marks [data-pick='4.1']");
  await click(e, "#marks [data-look='level:underline']");
  await is(e, "example: it can be tried", LEVELS + "+'|'+" + LOOKS, "2.1,2.2,4.1|level:underline,sep:color,refl:color,prep:color");
  await e.ev("location.hash='settings'");
  await is(e, "example: no such settings", row, "false,false,false,false");
  await sleep(300);
  check("example: nothing is stored", (await all()) === was && !(await e.ev("Object.keys(localStorage).some(k=>/hunt|look/.test(k))")));
}
