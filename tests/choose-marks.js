// Choosing on My Words (since v0.64.0): levels and looks on the page Modes, and on Settings the box on hover, flags, export and "Clear
// viewings". German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
// Three parts, so that they can run at the same time.
export const german = (ctx) => chooseMarks(ctx, "de");
export const spanish = (ctx) => chooseMarks(ctx, "es");
export const onSettings = (ctx) => chooseMarks(ctx, "");
async function chooseMarks({ c, tab, pop, check, until, store, setSettings, focus, DL, playToEnd, popupFor }, part) {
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
    if (!dir) return;
    const [width, height] = await p.ev("[innerWidth,document.documentElement.scrollHeight]");      // the whole page
    await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", { captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } }, p.sessionId)).result.data));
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
  const worn = (h) => `[...new Set([...document.querySelectorAll('[data-hunter=${h}] .hunt-row i')].map(x=>x.className))].join()`;

  // ---------- Modes, next to an open video ----------
  for (const lang of part ? [part] : []) {
    const sep = lang === "de";
    await setSettings(pop, base);
    const y = await tab("https://www.youtube.com/watch?v=" + lang + "choose01");
    await until(y, "!!document.querySelector('.lomb-row')");
    await y.ev("document.querySelector('video').pause()");
    await popupFor(y);
    const inPopup = (what, want) => is(pop, `${lang}, popup: ${what}`, "document.querySelector('[data-hunt=word]').closest('label').querySelector('.sample').textContent", want);
    const p = await open(HOME + "#modes:" + lang);
    const has = (what, js, want) => is(p, `${lang}: ${what}`, js, want);
    await has("two modes, then a card for each hunter", "[...document.querySelectorAll('.mode-name,#marks h2,#marks h3')].filter(x=>x.offsetParent).map(x=>x.textContent).join('|')+'|'+document.querySelectorAll('#marks .panel').length", "Hunt mode|Chill mode|Your hunters|Vocabulary Hunter|Verb Hunter|Article Hunter|Saved words|4");
    await has("what Hunt mode is for", "document.querySelector('[data-shows=hunt] .mode-says').textContent", "Notice the grammar and vocabulary you’d otherwise miss. Lomb highlights them right in the subtitles.");
    await has("mode names are bigger than hunter names", "[...document.querySelectorAll('.mode-name,.hunt-part h3')].map(x=>parseFloat(getComputedStyle(x).fontSize)).join()", "21,21,18,18,18,18");
    await has("nothing to open", "document.querySelectorAll('#marks details').length", 0);
    await has("one line about the modes, no switch", "document.getElementById('sub').textContent.startsWith('Two ways to watch. Click a mode to see how it works.')+'|'+document.querySelectorAll('#pageModes [role=switch]').length", "true|0");
    // A click on a mode shows its part and switches nothing.
    await has("the old cards and title are gone", "[...document.querySelectorAll('#modeCards,#marksTitle')].some(x=>x.offsetParent)", false);
    await p.ev("document.querySelector('[data-shows=chill]').focus()");
    await key(p, " ", 32);
    await has("Chill: its part, no hunters", "document.querySelector('.chill-part h2')?.textContent+'|'+document.querySelectorAll('.chill-part li').length+'|'+document.querySelectorAll('.hunt-part').length+'|'+document.activeElement.dataset.shows", "Chill mode|3|0|chill");
    await shot(p, `modes-chill-${lang}`);
    await sleep(300);
    await kept(lang + ": the mode is not switched", (s) => s.mode, "hunt");
    await click(p, "[data-shows=hunt]");
    await has("back to Hunt", "document.querySelectorAll('.hunt-part').length", 4);
    await has("the sample has words of both levels", "[...document.querySelectorAll('.sub .lomb-hl-highlight')].map(x=>x.textContent).join()", sep ? "Mühe,einverstanden" : "lágrima,corregir");
    await has("levels at first", LEVELS, "3.1,3.2");
    await has("ring", "document.querySelector('#marks .own').dataset.pick+'|'+document.querySelector('#marks .own').getAttribute('aria-label')", "3.1|Level 3.1, your level");
    await has("ten levels", "document.querySelectorAll('#marks [data-pick]').length", 10);
    const verbs = (l) => (sep ? ["sep", "refl", "prep"] : ["refl", "prep"]).map((x) => x + ":" + l).join() + `,would:${l},passive:${l}`;
    await has("looks at first", LOOKS, "level:highlight," + verbs("underline").replace(/passive:.*/, "passive:"));      // level 3: the passive is still off (since v0.76.0)
    await has("nothing to choose for saved words", "document.querySelectorAll('[data-hunter=saved] button').length", 0);

    await click(p, "#marks [data-pick='5.1']");
    await has("one level more", LEVELS, "3.1,3.2,5.1");
    const WORDS = "[...document.querySelectorAll('.hunt-words p')].map(x=>x.innerText.replace(/\\s+/g,' ').trim()).join('|')";
    await has("the words come along", WORDS, sep ? "3.1 Mühe stehlen lächerlich|3.2 einverstanden aushalten Brunnen|5.1 überwältigend Täuschung skurril" : "3.1 lágrima brillante incendio|3.2 corregir atento saludable|5.1 anticuado reprochar prudencia");
    await has("the buttons have names", "document.querySelector(\"#marks [data-pick='5.1']\").getAttribute('aria-label')", "Level 5.1");
    await kept(lang + ": the levels are kept", (s) => s.huntLevels[lang], ["3.1", "3.2", "5.1"]);
    await inPopup("one level more", "3.1, 3.2, and 5.1");
    await has("the button keeps the focus", "document.activeElement.dataset.pick", "5.1");
    await setSettings(pop, { myLevel: { de: "4.1", es: "4.1" } });
    await has("the ring follows the level", "document.querySelector('#marks .own').dataset.pick", "4.1");
    await click(p, "#marks [data-mine]");
    await has("back to my level", LEVELS + "+'|'+!!document.querySelector('#marks [data-mine]')", "4.1,4.2|false");
    await kept(lang + ": no levels are kept", (s) => s.huntLevels[lang] ?? null, null);
    await inPopup("back to my level", "4.1 and 4.2");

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
    for (const id of ["would", "passive"]) await click(p, `#marks [data-look='${id}:']`);
    await kept(lang + ": the last one off switches the hunter off", (s) => s.hunts[lang], ["word", "saved"]);
    await has("the card says so", "document.querySelector('[data-hunter=verb] .hunt-off')?.textContent", "Off right now. Choose something here and it switches on.");
    await has("all are off", LOOKS, "level:underline," + verbs(""));
    await click(p, "#marks [data-look='refl:color']");
    await kept(lang + ": a choice switches it on", (s) => [s.hunts[lang], s.looks[lang].refl], [["word", "verb", "saved"], "color"]);
    await has("the card doesn't say it anymore", "!!document.querySelector('.hunt-off')", false);
    const beside = "(([a,b])=>Math.abs(a.top-b.top)<a.height&&b.left>=a.right)([...document.querySelector('[data-hunter=word] .hunt-row').children].map(x=>x.getBoundingClientRect()))";
    await has("the looks beside their name", beside, true);
    await click(p, "#marks [data-pick='4.1']");
    await has("one level: its five words", WORDS, sep ? "4.2 schimpfen versehentlich Vorort Leichtigkeit vielversprechend" : "4.2 dulzura desmentir implacable arraigado complicidad");
    await has("the focus stays on the level", "document.activeElement.dataset.pick", "4.1");
    const all = ["1", "2.1", "2.2", "3.1", "3.2", "4.1", "5.1", "5.2", "5.3"];
    for (const x of all.slice(0, 3)) await click(p, `#marks [data-pick='${x}']`);
    await has("four levels: a row each", beside + "+'|'+document.querySelectorAll('.hunt-words').length", "true|4");
    for (const x of all.slice(3)) await click(p, `#marks [data-pick='${x}']`);
    await has("all ten: each row stays small", "document.querySelectorAll('.hunt-words').length+'|'+[...document.querySelectorAll('.hunt-words')].every(x=>x.offsetHeight<80)", "10|true");
    for (const x of all.filter((x) => x !== "4.1")) await click(p, `#marks [data-pick='${x}']`);
    // The last level out: off, and the user's own when it comes back.
    for (const x of ["4.1", "4.2"]) await click(p, `#marks [data-pick='${x}']`);
    await kept(lang + ": the last level out", (s) => [s.hunts[lang].includes("word"), s.huntLevels[lang] ?? null], [false, null]);
    await has("no level looks picked", LEVELS, "");
    await has("off: the words without a look", WORDS + "+'|'+document.querySelectorAll('.hunt-words [class^=lomb]').length", sep ? "4.1 schleppen Bemerkung flüssig|4.2 schimpfen versehentlich Vorort|0" : "4.1 rastrear cortesía hervir|4.2 dulzura desmentir implacable|0");
    // Another language keeps its own.
    await kept(lang + ": the other language is as before", (s) => [s.hunts[sep ? "es" : "de"], s.looks[sep ? "es" : "de"] ?? null], [["word", "verb", "saved"], null]);
    // Many fast clicks: what is stored is what the page shows.
    await setSettings(pop, base);
    await has("fresh again", LEVELS, "3.1,3.2");
    await p.ev("for(const x of ['1','2.1','5.3','3.1','2.1'])document.querySelector(`#marks [data-pick='${x}']`).click()");
    await kept(lang + ": five fast clicks", (s) => s.huntLevels[lang], ["1", "3.2", "5.3"]);
    await has("five fast clicks", LEVELS, "1,3.2,5.3");

    // An old "No colors" and Chill: neither changes by choosing, and the page still shows the genders.
    await setSettings(pop, { ...base, mode: "chill", overlay: false, sidebar: false, colorTheme: "none", hoverDict: false });
    await has("the genders", "document.querySelectorAll('#marks [class^=lomb-hn-]').length>3", true);
    await click(p, "#marks [data-look='prep:color']");
    await kept(lang + ": the other settings stay", (s) => [s.looks[lang].prep, s.mode, s.overlay, s.sidebar, s.colorTheme, s.hoverDict], ["color", "chill", false, false, "none", false]);
    await setSettings(pop, base);

    // No level yet: a line with the way to it, for this language.
    await setSettings(pop, { myLevel: {} });
    await has("asks for the level", "(a=>a&&a.textContent+'|'+a.hash)(document.querySelector('.hunt-need a'))", "Pick your level|#settings:" + lang);
    await has("no level: says what comes here", "document.querySelector('.hunt-words').textContent", "Pick a level and you’ll see words from it here.");
    await click(p, ".hunt-need a");
    await has("Settings asks for this language", "document.getElementById('levelTitle').offsetParent&&document.getElementById('levelTitle').textContent", sep ? "Your level in German" : "Your level in Spanish");
    await p.ev("document.querySelector('#myLevel [value=\"2\"]').click()");
    await kept(lang + ": only this level", (s) => s.myLevel, { [lang]: "2.1" });
    await p.ev("location.hash='modes:" + lang + "'");
    await has("the ring is there", "document.querySelector('#marks .own')?.dataset.pick", "2.1");

    // An older extension: the page explains, as before, and there is nothing to choose.
    await p.ev(`window.postMessage({__lomb:'settings',settings:{nativeLang:'en',colorTheme:'gender',myLevel:{${lang}:'3.1'},looks:{}}},location.origin)`);
    await has("older extension", "[...document.querySelectorAll('#marks button')].length+'|'+!!document.getElementById('marksTitle').offsetParent+'|'+document.querySelectorAll('#marks li').length", `0|true|${sep ? 10 : 9}`);

    // Languages, widths, dark, a wide font.
    await setSettings(pop, { ...base, colors: {}, looks: { [lang]: { sep: "color", refl: "color", would: "color" } }, hunts: { [lang]: ["word", "verb", "gender", "saved"] } });
    for (const native of ["de", "es", "en"]) {
      await setSettings(pop, { nativeLang: native });
      await has("in " + native, "document.documentElement.lang", native);
      await p.ev("document.body.style.fontFamily='\"DejaVu Sans\",Verdana,sans-serif'");
      for (const [width, dark] of [[375, true], [760, false], [1100, false]]) {
        await size(p, width, dark);
        await sleep(150);
        check(`${lang} ${native} ${width}: nothing sticks out`, await p.ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#pageHead *,#pageModes *')].filter(x=>x.offsetParent&&!x.matches('.hill')).every(x=>x.getBoundingClientRect().right<=innerWidth)&&[...document.querySelectorAll('#marks button')].every(x=>x.scrollWidth<=x.clientWidth+1)"));
        check(`${lang} ${native} ${width}: the sample stays in its picture`, await p.ev("((a,b)=>a.top>=b.top&&a.left>=b.left&&a.right<=b.right)(document.querySelector('.sub').getBoundingClientRect(),document.querySelector('.tv').getBoundingClientRect())"));
        await shot(p, `choose-${lang}-${native}-${width}`);
      }
    }
    await setSettings(pop, { nativeLang: "en" });
    // On a phone the open part is far below the cards: a click goes there. On a wide window nothing moves.
    for (const [width, moves] of [[375, true], [1100, false]]) {
      await size(p, width, false);
      for (const [mode, box] of [["chill", ".chill-part"], ["hunt", ".hunt-mode"]]) {
        await p.ev("scrollTo({top:0,behavior:'instant'})");
        await sleep(150);
        await click(p, `[data-shows=${mode}]`);
        await sleep(900);
        const at = await p.ev(`Math.round(document.querySelector('${box}').getBoundingClientRect().top)+'|'+innerHeight+'|'+Math.round(scrollY)`), [top, height, y] = at.split("|").map(Number);
        check(`${lang} ${width}: a click on ${mode} ${moves ? "goes to its part" : "moves nothing"}: ${at}`, moves ? y > 0 && top >= 0 && top < height / 2 : y === 0);
        await shot(p, `mode-${mode}-${lang}-${width}`);
      }
    }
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

  // The export (only here since v0.65.0).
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
  check("its name: " + here[0], /^lomb_input_\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d\.jsonl$/.test(here[0]));
  check("its lines", here[1].includes('"rec":"exposure"') && here[1].includes("Garten"));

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
  await is(e, "example: it can be tried", LEVELS + "+'|'+" + LOOKS, "2.1,2.2,4.1|level:underline,sep:color,refl:color,prep:color,would:,passive:");
  await e.ev("location.hash='settings'");
  await is(e, "example: no such settings", row, "false,false,false,false");
  await sleep(300);
  check("example: nothing is stored", (await all()) === was && !(await e.ev("Object.keys(localStorage).some(k=>/hunt|look/.test(k))")));
}
