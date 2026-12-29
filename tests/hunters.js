// The menu of the hunters in the sidebar (core/hunters.js, since v0.58.0): switches, looks, two hunters that want the same look, the small
// bar in Chill, and settings from before. Everything in German and Spanish, on the light and the dark page, with made-up sentences.
import { sleep } from "./chrome.js";
export default async function hunters({ c, tab, check, until, setSettings, store, pop, focus }) {
  const LINES = {
    de: ["Ich ziehe mich in der Küche um.", "Er freut sich auf den Sommer.", "Sie ruft ihre Mutter an."],
    es: ["Me acuerdo del puente.", "La casa es sorprendente.", "Sueña con el mar."],
  };
  // What each concept marks in the first line.
  const FIRST = {
    de: { sep: "ziehe um", refl: "ziehe mich um", prep: "", gender: "der Küche" },
    es: { refl: "Me acuerdo", prep: "Me acuerdo del", gender: "puente" },
  };
  const base = { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", myLevel: { de: "3", es: "3" }, looks: null, hunt: null, panelFloat: false };
  const set = (more) => setSettings(pop, { ...base, hunters: 2, hunts: { de: [], es: [] }, ...more });
  const open = async (lang, vid) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await page.ev(
      `document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`,
    );
    await until(page, `document.querySelectorAll('.lomb-row').length===${LINES[lang].length}&&!!document.querySelector('.lomb-ov-main .lomb-w')`);
    return page;
  };
  const VIDEO = ".lomb-ov-main .lomb-w", ROW = '.lomb-row[data-i="0"] .lomb-sw';
  const words = (sel, cls) => `[...document.querySelectorAll('${sel}')].filter(w=>w.matches('${cls}')).map(w=>w.textContent).join(' ')`;
  const has = async (p, what, expr, want) =>
    check(`${what}: wanted ${want}, got ${await p.ev(expr)}`, await until(p, `(${expr})===${JSON.stringify(want)}`));
  const both = async (p, what, cls, want) => { for (const sel of [VIDEO, ROW]) await has(p, what, words(sel, cls), want); };
  const click = (p, sel) => p.ev(`(()=>{const x=document.querySelector(${JSON.stringify(sel)});x.focus();x.click()})()`);
  const on = `[...document.querySelectorAll('.lomb-hunts [role=switch][aria-checked=true]')].map(x=>x.dataset.hunt).join()`;
  const dots = `[...document.querySelectorAll('.lomb-hdot[aria-pressed=true]')].map(x=>x.dataset.look).join()`;
  const say = "document.querySelector('.lomb-hsay').textContent";
  const css = (sel, prop) => `getComputedStyle(document.querySelector('${sel}')).${prop}`;

  for (const lang of ["de", "es"]) {
    const verbs = lang === "de" ? ["sep", "refl", "prep"] : ["refl", "prep"], all = (look) => verbs.map((v) => v + ":" + look).join();
    await set({});
    const p = await open(lang, lang + "looks1");
    focus(p);
    check(lang + ": the menu is folded at first", await p.ev("!document.querySelector('.lomb-hunts')&&document.querySelectorAll('.lomb-modes [data-mode]').length===2"));
    await click(p, "[data-mode=hunt]");
    await has(p, lang + ": everything off", say, "Everything is off: plain subtitles.");
    await both(p, lang + ": plain subtitles", ".lomb-hunt,.lomb-hv,.lomb-hc-word,.lomb-hc-verb,.lomb-hg-m,.lomb-hg-f,.lomb-hg-n,.lomb-hs", "");

    // On opens a hunter, off closes it.
    await click(p, "[data-hunt=verb]");
    await has(p, lang + ": Verb Hunter opens", dots, all("underline"));
    await both(p, lang + ": whole verbs underlined", ".lomb-hv", lang === "de" ? "ziehe mich um" : "Me acuerdo del");
    check(lang + ": the switch keeps the focus", await p.ev("document.activeElement.dataset.hunt==='verb'"));
    check(lang + ": separable verbs only in German", await p.ev("!!document.querySelector('[data-look^=sep]')") === (lang === "de"));
    // Each concept alone, in color.
    for (const v of verbs) {
      await set({ hunts: { de: ["verb"], es: ["verb"] }, looks: { [lang]: Object.fromEntries(verbs.map((x) => [x, x === v ? "color" : null])) } });
      await both(p, `${lang}: only ${v}`, ".lomb-hc-verb", FIRST[lang][v]);
      await both(p, `${lang}: only ${v}`, ".lomb-hv", "");
    }
    // Two looks in one hunter: a word can wear both.
    await set({ hunts: { de: ["verb"], es: ["verb"] } });
    await until(p, `${dots}===${JSON.stringify(all("underline"))}`);
    await click(p, "[data-look='refl:color']");
    await both(p, lang + ": reflexive in color", ".lomb-hc-verb", FIRST[lang].refl);
    await has(p, lang + ": nothing had to move", say, "");
    // Nouns want color: the verbs move.
    await click(p, "[data-hunt=gender]");
    await has(p, lang + ": Noun on, verbs move", say, "Verb Hunter moved to Underline, so each look means one thing.");
    await both(p, lang + ": no verb in color", ".lomb-hc-verb", "");
    await both(p, lang + ": genders", ".lomb-hg-m,.lomb-hg-f,.lomb-hg-n", FIRST[lang].gender);
    // Level on underline, color is taken: Verb Hunter goes off.
    await click(p, "[data-hunt=word]");
    await click(p, "[data-look='level:underline']");
    await has(p, lang + ": Verb goes off", say, "Verb Hunter is off now, so each look means one thing.");
    await has(p, lang + ": switches", on, "word,gender");
    await has(p, lang + ": Verb is closed", "!document.querySelector('[data-look^=refl]')", true);
    // The same circle again: the only concept is out, the hunter goes off.
    await click(p, "[data-look='level:underline']");
    await has(p, lang + ": the last concept out", on, "gender");
    const st = await store(pop, "settings");
    check(lang + ": the other language is untouched", JSON.stringify(st.hunts[lang === "de" ? "es" : "de"]) === '["verb"]');
    // A circle in a hunter that is off: open it with its name, pick, it is on.
    await click(p, "[data-open=verb]");
    await click(p, "[data-look='refl:underline']");
    await has(p, lang + ": a pick switches the hunter on", on, "verb,gender");

    // Colors on the light and on the dark page; the video always has the light shades.
    for (const [hunter, look, cls, light, dark] of [
      ["verb", { refl: "color" }, ".lomb-hc-verb", "rgb(124, 58, 237)", "rgb(201, 173, 255)"],
      ["word", { level: "color" }, ".lomb-hc-word", "rgb(163, 71, 0)", "rgb(255, 183, 77)"],
    ]) {
      await set({ myLevel: { de: "1", es: "2" }, hunts: { de: [hunter], es: [hunter] }, looks: { de: look, es: look } });
      await until(p, `!!document.querySelector('.lomb-row ${cls}')`);
      await has(p, `${lang}: ${hunter} in color, sidebar`, css(".lomb-row " + cls, "color"), light);
      await has(p, `${lang}: ${hunter} in color, video`, css(".lomb-ov-main " + cls, "color"), dark);
      await p.ev("document.documentElement.setAttribute('dark','')");
      await has(p, `${lang}: ${hunter} in color, dark sidebar`, css(".lomb-row " + cls, "color"), dark);
      await p.ev("document.documentElement.removeAttribute('dark')");
    }

    // Level numbers only as headers in an opened hunter.
    const heads = "[...document.querySelectorAll('.lomb-hlevel')].map(x=>x.textContent).join()";
    const fold = async (h, wide) => { if (await p.ev(`!!document.querySelector('[data-open=${h}][aria-expanded=true]')`) !== wide) await click(p, `[data-open=${h}]`); };
    await set({ hunts: { de: ["word", "verb"], es: ["word", "verb"] } });
    for (const h of ["word", "verb"]) await fold(h, false);
    await has(p, lang + ": folded, no numbers", "/[1-5]/.test(document.querySelector('.lomb-hunts').textContent)", false);
    await fold("verb", true);
    await has(p, lang + ": the headers", heads, lang === "de" ? "Level 1,Level 2" : "Level 2");
    // Noun Hunter: one click on, one click off, no menu.
    const right = "document.querySelector('[data-hunt=gender]').closest('.lomb-hrow').querySelector('.lomb-hlook')";
    await has(p, lang + ": Noun Hunter off: its words in gray, no menu", `${right}.textContent+'|'+${right}.querySelectorAll('i').length+'|'+!!document.querySelector('[data-open=gender],[data-look^=gender]')`, (lang === "de" ? "der die das" : "el la") + "|0|false");
    await click(p, "[data-hunt=gender]");
    await has(p, lang + ": one click on", `${on}+'|'+${right}.querySelectorAll('i').length`, "word,verb,gender|" + (lang === "de" ? 3 : 2));
    await both(p, lang + ": one click on", ".lomb-hg-m,.lomb-hg-f,.lomb-hg-n", FIRST[lang].gender);
    await click(p, "[data-hunt=gender]");
    await has(p, lang + ": one click off", on, "word,verb");
    await both(p, lang + ": one click off", ".lomb-hg-m,.lomb-hg-f,.lomb-hg-n", "");
    // A hunter that is off shows no circle as chosen, and keeps its picks.
    await click(p, "[data-look='refl:color']");
    await click(p, "[data-hunt=verb]");
    await fold("verb", true);
    await has(p, lang + ": off, no circle looks chosen", dots, "");
    await click(p, "[data-hunt=verb]");
    await has(p, lang + ": on again, its picks are back", dots, (lang === "de" ? ["sep:underline"] : []).concat("refl:color", "prep:underline").join());

    // Chill and back.
    await set({ hunts: { de: ["verb"], es: ["verb"] } });
    await click(p, ".lomb-modes [data-mode=chill]");
    await has(p, lang + ": Chill shows only the bar", "!!document.querySelector('.lomb-chillbar')&&!document.querySelector('.lomb-panel')&&getComputedStyle(document.querySelector('.lomb-ov')).display==='none'", true);
    await has(p, lang + ": the bar says why", "document.querySelector('.lomb-chillbar p').textContent", "Just watch. New words for you wait on My Words.");
    await sleep(700);
    check(lang + ": one bar", await p.ev("document.querySelectorAll('.lomb-chillbar').length===1"));
    await p.ev("document.querySelector('.lomb-chillbar').dataset.same='1'");
    await sleep(700);
    check(lang + ": it isn't built again and again", await p.ev("document.querySelector('.lomb-chillbar').dataset.same==='1'"));
    // SHOT chill
    await c.send("Runtime.evaluate", { expression: "document.documentElement.requestFullscreen()", userGesture: true, awaitPromise: true }, p.sessionId).catch(() => {});
    if (await until(p, "!!document.fullscreenElement", 2000)) {
      check(lang + ": not over a full-screen video", await p.ev(css(".lomb-chillbar", "display") + "==='none'"));
      await p.ev("document.exitFullscreen()");
      await until(p, "!document.fullscreenElement");
    } else check(lang + ": full screen could be tried", false);
    await set({ mode: "chill", panelFloat: { x: 40, y: 50, w: 300, h: 300 }, hunts: { de: ["verb"], es: ["verb"] } });
    await has(p, lang + ": a floating sidebar leaves a floating bar", css(".lomb-chillbar", "position"), "fixed");
    await click(p, ".lomb-chillbar [data-mode=hunt]");
    await has(p, lang + ": back in Hunt, with the menu", "!document.querySelector('.lomb-chillbar')&&!!document.querySelector('.lomb-panel .lomb-hunts')&&!!document.querySelector('.lomb-ov')", true);
    await both(p, lang + ": the same marks again", ".lomb-hv", lang === "de" ? "ziehe mich um" : "Me acuerdo del");
    // The popup has no modes: the bar shows in every case.
    const bar = "document.querySelectorAll('.lomb-chillbar [data-mode]').length", out = async (what) => {
      await has(p, `${lang}: ${what}: the bar`, bar, 2);
      check(`${lang}: ${what}: it can be seen`, await p.ev("(r=>r.width>100&&r.height>30&&r.left>=0&&r.top>=0&&r.right<=innerWidth)(document.querySelector('.lomb-chillbar').getBoundingClientRect())"));
      await click(p, ".lomb-chillbar [data-mode=hunt]");
      await has(p, `${lang}: ${what}: back in Hunt`, bar, 0);
      const now = await store(pop, "settings");
      check(`${lang}: ${what}: stored`, now.mode === "hunt" && now.sidebar && now.overlay);
    };
    await set({ sidebar: false, overlay: false, mode: "chill" });
    await out("sidebar and subtitles switched off");
    await set({ mode: "chill" });
    await p.ev(`history.pushState({}, "", "/watch?v=${lang}nosubs1")`);
    await sleep(1200);
    await out("a video without subtitles");
    await set({ mode: "chill" });
    await p.ev(`history.pushState({}, "", "/watch?v=${lang}french1");setTimeout(()=>{window.postMessage({__lomb:true,type:"tracks",vid:"${lang}french1",status:"ok",spoken:"fr",chosen:{lang:"fr",kind:"asr"}},"*");
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${lang}french1&lang=fr&kind=asr&fmt=json3",body:JSON.stringify({events:[{tStartMs:0,dDurationMs:9000,segs:[{utf8:"Bonjour."}]}]})},"*")},700)`);
    await sleep(1500);
    await out("a language without word levels");
    await set({ mode: "chill" });
    await p.go("https://www.youtube.com/watch?v=" + lang + "again1");
    await out("after a reload");
    for (const [what, js] of [["no right column", "document.querySelector('#secondary').remove()"], ["a hidden right column", "document.querySelector('#secondary').style.display='none'"]]) {
      await p.go("https://www.youtube.com/watch?v=" + lang + "again2");
      await p.ev(js);
      await set({ mode: "chill" });
      await out(what);
    }
    // Not on other pages of YouTube, and not with Lomb switched off.
    await set({ mode: "chill" });
    await has(p, lang + ": the bar is there", bar, 2);
    await setSettings(pop, { enabled: false });
    await has(p, lang + ": Lomb off, no bar", bar, 0);
    await setSettings(pop, { enabled: true });
    await has(p, lang + ": on again", bar, 2);
    await p.ev('history.pushState({}, "", "/")');
    await has(p, lang + ": no bar on the start page", bar, 0);

    // SHOT menu
    // Settings from before v0.58.0, read by a page that is opened now.
    const old = async (what, settings, mode, hunts) => {
      await setSettings(pop, { ...base, mode: null, hunts: null, hunters: null, ...settings });
      await p.go("https://www.youtube.com/watch?v=" + lang + "old");
      if (mode === "chill") { await has(p, `${lang}: ${what}`, "!!document.querySelector('.lomb-chillbar')&&!document.querySelector('.lomb-panel')", true); return; }
      await until(p, "!!document.querySelector('.lomb-modes')");
      await click(p, "[data-mode=hunt]");
      await has(p, `${lang}: ${what}`, on, hunts);
    };
    await old("from Standard", { mode: "standard", hunts: { [lang]: ["word", "gender"] } }, "hunt", "");
    await old("never chosen", {}, "hunt", "");
    await old("from Hunt", { mode: "hunt" }, "hunt", "word");
    await old("from Hunt with a mix", { mode: "hunt", hunts: { [lang]: ["gender", "verb", "saved"] } }, "hunt", "verb,gender,saved");
    await old("from Chill", { mode: "chill" }, "chill");
  }

  // The texts, on the video page.
  const p = await open("de", "delooks2");
  focus(p);
  for (const [lang, ...want] of [["de", "Stufenjagd", "Trennbare Verben", "Unterstreichen", "Chill-Modus"], ["es", "Caza de nivel", "Verbos separables", "Subrayar", "Modo Chill"]]) {
    await set({ nativeLang: lang, hunts: { de: ["verb"], es: ["verb"] } });
    await until(p, `document.querySelector('[data-mode=chill]')?.textContent==='${want[3]}'`);
    if (!await p.ev("!!document.querySelector('.lomb-hunts')")) await click(p, "[data-mode=hunt]");
    if (!await p.ev("!!document.querySelector('.lomb-hbox')")) await click(p, "[data-open=verb]");
    check("the menu in " + lang, await until(p, `${JSON.stringify(want.slice(0, 3))}.every(x=>document.querySelector('.lomb-hunts').textContent.includes(x))`));
  }
}
