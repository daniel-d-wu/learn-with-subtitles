// The popup (the Lomb icon) and the sidebar since v0.65.0: Hunt and Chill, the four hunters, subtitles and sidebar, each at once on the open
// video. Article Hunter and the colors in the word box. What Chill leaves on the page. German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
export const popupDe = (ctx) => popup(ctx, "de");
export const popupEs = (ctx) => popup(ctx, "es");
async function popup({ c, tab, pop, check, until, store, setSettings, focus, popupFor, iconHidden }, lang) {
  const de = lang === "de", other = de ? "es" : "de", HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
  const LINES = de ? ["Ich ziehe mich in der Küche um.", "Sie ruft ihre Mutter an."] : ["Me acuerdo del puente.", "La casa es sorprendente."];
  const MARKS = de ? { verb: "ziehe mich um", gender: "der Küche", saved: "Küche" } : { verb: "Me acuerdo del", gender: "puente", saved: "puente" };
  const NOUN = de ? ["Küche", "die Küche", "rgb(220, 38, 38)"] : ["puente", "el puente", "rgb(37, 99, 235)"];
  const ALL = ["word", "verb", "gender", "saved"], NEW = ["word", "verb", "saved"];
  const base = { enabled: true, overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", hunters: 2, hunts: { de: NEW, es: NEW }, looks: null, huntLevels: null, hoverDict: true, colorTheme: null, myLevel: { de: "3.1", es: "3.1" }, panelFloat: false, askLang: false, askLevel: false };
  const is = async (p, what, js, want) => check(`${lang}: ${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(await p.ev(js))}`, await until(p, `(${js})===${JSON.stringify(want)}`));
  const shot = async (p, name) => { const dir = Deno.env.get("LOMB_SHOTS"); if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data)); };
  const press = (sel) => pop.ev(`(()=>{const x=document.querySelector(${JSON.stringify(sel)});x.focus();x.click()})()`);
  const kept = async (what, f, want) => { let got; for (let i = 0; i < 40; i++) { got = f(await store(pop, "settings")); if (JSON.stringify(got) === JSON.stringify(want)) break; await sleep(100); } check(`${lang}: ${what}: wanted ${JSON.stringify(want)}, stored ${JSON.stringify(got)}`, JSON.stringify(got) === JSON.stringify(want)); };
  const show = async (p, vid, spoken = lang, lines = LINES) => {
    const body = JSON.stringify({ events: lines.map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await p.ev(`document.querySelector("video").pause();document.querySelector("video").currentTime=1;window.postMessage({__lomb:true,type:"tracks",vid:"${vid}",status:"ok",spoken:"${spoken}",chosen:{lang:"${spoken}",kind:"asr"}},"*");
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${spoken}&kind=asr&fmt=json3",body:${JSON.stringify(body)}},"*")`);
  };
  const VIDEO = ".lomb-ov-main .lomb-w", ROW = '.lomb-row[data-i="0"] .lomb-sw', LOOK = { word: ".lomb-hunt", verb: ".lomb-hv", gender: ".lomb-hg-m,.lomb-hg-f,.lomb-hg-n", saved: ".lomb-hs" };
  const marked = (sel, h) => `[...document.querySelectorAll('${sel}')].filter(w=>w.matches('${LOOK[h]}')).map(w=>w.textContent).join(' ')`;
  // What a user can click: only what is really there.
  const CLICKS = "[...document.querySelectorAll('button,a,input,select')].filter(x=>x.offsetParent).length";
  const ON = "[...document.querySelectorAll('[data-hunt]')].filter(x=>x.checked).map(x=>x.dataset.hunt).join()";
  const SAMPLE = (h) => `(x=>x.textContent+'|'+[...x.querySelectorAll('i')].map(i=>i.className).join())(document.querySelector('[data-hunt=${h}]').closest('label').querySelector('.sample'))`;

  await setSettings(pop, base);
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ ["s:" + lang + ":noun"]: { rec: "saved", schema: 4, key: NOUN[0], text: NOUN[0], words: [NOUN[0]], lang, phrase: false, base: NOUN[0], gender: de ? "f" : "m", short_gloss: "x", occurrences: [{ t: "2026-12-01T10:00:00.000Z", vid: "x", cue_text: LINES[0] }], save_count: 1 } })})`);
  const y = await tab(`https://www.youtube.com/watch?v=${lang}popup001`);
  await until(y, "document.querySelectorAll('.lomb-row').length>0");
  await show(y, lang + "popup001");
  await until(y, "document.querySelectorAll('.lomb-row').length===2&&!!document.querySelector('.lomb-ov-main .lomb-w')");
  await popupFor(y);
  focus(pop);

  // ---------- what is there ----------
  await is(pop, "the video's language next to the name", "document.querySelector('h1').innerText", de ? "Lomb German" : "Lomb Spanish");
  await is(pop, "Hunt: at most 11 things to click", CLICKS, 11);
  await is(pop, "the four hunters", "[...document.querySelectorAll('#switches label')].map(x=>x.firstChild.textContent).join('|')", "Vocabulary Hunter|Verb Hunter|Article Hunter|Saved words");
  await is(pop, "Hunt says what it does", "document.getElementById('modeLine').textContent", "Words stand out while you watch.");
  await is(pop, "on at first", ON, NEW.join());
  await is(pop, "the sample of Vocabulary Hunter", SAMPLE("word"), "3.1 and 3.2|lomb-hl-highlight");
  await is(pop, "the sample of Verb Hunter", SAMPLE("verb"), (de ? "rufe … an" : "me acuerdo") + "|lomb-hl-underline");
  await is(pop, "Article Hunter is off: a gray sample", SAMPLE("gender"), (de ? "der die das" : "el la") + "|");
  await is(pop, "the star", SAMPLE("saved"), "★|lomb-hstar");
  await is(pop, "the way to levels and looks, in this language", "document.getElementById('change').href+'|'+document.getElementById('change').target", HOME + "#marks:" + lang + "|_blank");
  await is(pop, "gone: language, level, hover, colors, flags, export, clear", "document.querySelectorAll('#optLang,#optLevel,#optHover,#colors,#optFlags,#export,#clear').length", 0);
  await shot(pop, `popup-hunt-${lang}`);
  await is(y, "sidebar: four things to click above the lines", "[...document.querySelectorAll('.lomb-head button,.lomb-head a')].length", 4);
  await is(y, "sidebar: only the language", "document.querySelector('.lomb-sub').textContent+'|'+!!document.querySelector('.lomb-stats,.lomb-modes,.lomb-hunts,[data-toggle=overlay]')", (de ? "German" : "Spanish") + "|false");
  await is(y, "✕ says how it comes back", "document.querySelector('[data-act=hide]').title", "Hide the sidebar. The Lomb icon brings it back.");
  await shot(y, `sidebar-${lang}`);

  // ---------- every switch, both ways, without a reload ----------
  for (const h of ["verb", "gender", "saved"]) {
    const was = (await store(pop, "settings")).hunts[lang].includes(h);
    for (const on of [!was, was, true]) {
      if ((await pop.ev(`document.querySelector('[data-hunt=${h}]').checked`)) !== on) await press(`[data-hunt=${h}]`);
      for (const [where, sel] of [["video", VIDEO], ["sidebar", ROW]]) await is(y, `${h} ${on ? "on" : "off"}, ${where}`, marked(sel, h), on ? MARKS[h] : "");
    }
    await is(pop, h + ": the switch keeps the focus", "document.activeElement.dataset.hunt", h);
  }
  await is(pop, "all on", ON, ALL.join());
  await kept("the other language keeps its own", (s) => s.hunts[other], NEW);
  const LEVEL = `document.querySelectorAll('.lomb-row .lomb-hunt').length>0`;
  await setSettings(pop, { huntLevels: { [lang]: ["1", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2", "5.3"] } });
  await is(pop, "many levels: a short sample", SAMPLE("word"), "1, 2.1 +8|lomb-hl-highlight");
  await is(y, "Vocabulary Hunter on", LEVEL, true);
  await press("[data-hunt=word]");
  await is(y, "Vocabulary Hunter off", LEVEL, false);
  await press("[data-hunt=word]");
  await is(y, "Vocabulary Hunter on again", LEVEL, true);
  // Verbs and nouns can both wear a color (since v0.86.0); otherwise two hunters never share a look, and the popup says what moved.
  await setSettings(pop, { hunts: { [lang]: ["verb"] }, looks: { [lang]: { level: "underline", sep: "underline", refl: "underline", prep: "underline" } } });
  await is(pop, "verbs underlined", SAMPLE("verb"), (de ? "rufe … an" : "me acuerdo") + "|lomb-hl-underline");
  await press("[data-hunt=word]");
  await is(pop, "the line", "document.getElementById('moved').textContent", "Verb Hunter moved to Color, so each look means one thing.");
  await is(pop, "its sample moved too", SAMPLE("verb"), (de ? "rufe … an" : "me acuerdo") + "|lomb-hc-verb");
  await press("[data-hunt=gender]");
  await is(pop, "nouns next to it: nothing moves", "document.getElementById('moved').textContent+'|'+" + SAMPLE("verb"), "|" + (de ? "rufe … an" : "me acuerdo") + "|lomb-hc-verb");
  // Fast clicks: what is stored is what the popup shows.
  await setSettings(pop, base);
  await is(pop, "as at first", ON, NEW.join());
  await pop.ev("for(const h of ['word','gender','saved','verb','gender'])document.querySelector(`[data-hunt=${h}]`).click()");
  await sleep(600);
  await kept("five fast clicks", (s) => s.hunts[lang].join(), await pop.ev(ON));

  // ---------- Article Hunter decides the colors in the boxes and under Saved ----------
  const at = `[...document.querySelectorAll('.lomb-row[data-i="0"] .lomb-sw')].find(x=>x.textContent==='${NOUN[0]}')`;
  const sideBox = `[...document.querySelectorAll('.lomb-tip-side .lomb-g')].find(x=>x.textContent==='${NOUN[1]}')`, videoBox = `[...document.querySelectorAll('.lomb-ov .lomb-tip .lomb-g')].find(x=>x.textContent==='${NOUN[1]}')`, savedTab = `[...document.querySelectorAll('.lomb-savedlist .lomb-g')].find(x=>x.textContent==='${NOUN[1]}')`;
  // The mouse moves on, every 0.7 s, until the box is there: the new setting can redraw the line just after the mouse came, and the same spot twice is no movement.
  const MOVE = {
    "sidebar box": `(w=>w&&w.dispatchEvent(new MouseEvent('mouseover',{bubbles:true})))(${at})`,
    "video box": `document.querySelectorAll('${VIDEO}').forEach(w=>w.textContent==='${NOUN[0]}'&&w.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,screenX:window.__x=(window.__x||0)+1})))`,
    Saved: "0",
  };
  for (const [what, hunts, theme, colored] of [["on", ["gender"], null, true], ["off", ["verb"], null, false], ["on, with an old No colors", ["gender"], "none", true], ["off, with an old Gender colors", [], "gender", false]]) {
    await setSettings(pop, { ...base, hunts: { [lang]: hunts, [other]: colored ? [] : ["gender"] }, colorTheme: theme });
    await y.ev(MOVE["sidebar box"]);
    await y.ev(MOVE["video box"]);
    await y.ev("document.querySelector('[data-tab=saved]').click()");
    for (const [where, el] of [["sidebar box", sideBox], ["video box", videoBox], ["Saved", savedTab]]) {
      const plain = `(x=>x&&getComputedStyle(x.parentElement).color)(${el})`;
      const there = `(!!${el}||(Date.now()-(window.__m||0)>700&&(window.__m=Date.now(),${MOVE[where]}),false))`;
      check(`${lang}: Article Hunter ${what}, ${where}: it is there`, await until(y, there));
      check(`${lang}: Article Hunter ${what}, ${where}: ${await y.ev(`(x=>x&&getComputedStyle(x).color)(${el})`)}`, await until(y, `${there}&&(x=>!!x&&getComputedStyle(x).color)(${el})===${colored ? `'${NOUN[2]}'` : plain}`));
    }
    await y.ev(`document.querySelector('[data-tab=transcript]').click();for(const w of document.querySelectorAll('.lomb-w,.lomb-sw'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`);
    await sleep(500);
  }

  // ---------- Hunt, Chill, Hunt ----------
  await setSettings(pop, base);
  const THERE = "[...document.querySelectorAll('body [class*=lomb-]')].filter(x=>x.getClientRects().length).length";
  for (const [what, off] of [["both on", {}], ["subtitles off before", { overlay: false }], ["sidebar off before", { sidebar: false }], ["both off before", { overlay: false, sidebar: false }]]) {
    await setSettings(pop, { ...base, ...off });
    await is(pop, what + ": the switches show it", "optOverlay.checked+'|'+optSidebar.checked", `${off.overlay !== false}|${off.sidebar !== false}`);
    await press("[data-mode=chill]");
    await is(y, what + ", Chill: nothing of Lomb on the page", THERE, 0);
    await kept(what + ", Chill: the switches are kept", (s) => [s.mode, s.overlay, s.sidebar], ["chill", off.overlay !== false, off.sidebar !== false]);
    await press("[data-mode=hunt]");
    await is(y, what + ", back in Hunt: subtitles, sidebar and marks", `!!document.querySelector('.lomb-ov')&&getComputedStyle(document.querySelector('.lomb-ov')).display!=='none'&&document.querySelectorAll('.lomb-row').length+'|'+${marked(ROW, "verb")}`, "2|" + MARKS.verb);
  }
  await press("[data-mode=chill]");
  await is(pop, "Chill: only what it needs", CLICKS + "+'|'+document.getElementById('modeLine').textContent", "4|Just watch. Lomb shows nothing on the page. New words wait for you on Suggested words.");
  await shot(pop, `popup-chill-${lang}`);
  await shot(y, `page-chill-${lang}`);
  await press("[data-mode=hunt]");
  // Hunt again while it is on: a plain click, nothing changes.
  await press("#optSidebar");
  await is(y, "sidebar off", "!!document.querySelector('.lomb-panel')", false);
  await press("[data-mode=hunt]");
  await sleep(400);
  await kept("Hunt clicked in Hunt", (s) => [s.mode, s.sidebar], ["hunt", false]);
  await press("#optSidebar");
  await is(y, "sidebar on", "!!document.querySelector('.lomb-panel')", true);
  await press("#optOverlay");
  await is(y, "subtitles off", "getComputedStyle(document.querySelector('.lomb-ov')).display", "none");
  await press("#optOverlay");
  await is(y, "subtitles on", "getComputedStyle(document.querySelector('.lomb-ov')).display!=='none'", true);
  // The two buttons of the sidebar.
  await y.ev("document.querySelector('[data-toggle=autopause]').click()");
  await is(y, "pause after each line", "document.querySelector('[data-toggle=autopause]').getAttribute('aria-pressed')", "true");
  await kept("it is never stored", (s) => "autopause" in s, false);
  await y.ev("document.querySelector('[data-toggle=autopause]').click();document.querySelector('[data-act=hide]').click()");
  await is(pop, "✕: the switch in the popup is off", "optSidebar.checked", false);
  await press("#optSidebar");
  await is(y, "and brings it back", "!!document.querySelector('.lomb-panel')", true);
  await setSettings(pop, { panelFloat: { x: 60, y: 60, w: 300, h: 400 } });
  await is(y, "floating: Dock is there too", "[...document.querySelectorAll('.lomb-head button')].map(x=>x.dataset.act||x.dataset.toggle||x.dataset.tab).join()", "dock,autopause,hide,transcript,saved");
  await setSettings(pop, { panelFloat: false });

  // ---------- on and off ----------
  await press("#power");
  await is(pop, "off: the pause and My Words", CLICKS + "+'|'+document.getElementById('paused').checkVisibility()", "2|true");
  await is(y, "off: nothing on the page", THERE, 0);
  await press("#power");
  await is(pop, "on again", CLICKS, 11);
  await until(y, "document.querySelectorAll('.lomb-row').length>0");

  // ---------- no level, no levels, no video ----------
  await setSettings(pop, { myLevel: {} });
  await is(pop, "no level: the way to it", "(a=>a&&a.textContent+'|'+a.href+'|'+a.target)(document.querySelector('.sample a'))", `Pick your level|${HOME}#settings:${lang}|_blank`);
  await setSettings(pop, base);
  await y.ev(`history.pushState({},"","/watch?v=${lang}french01")`);
  await sleep(1300);
  await show(y, lang + "french01", "fr", ["Bonjour."]);
  await until(y, "document.querySelector('.lomb-sub')?.textContent==='French'");
  await popupFor(y, false);
  await is(pop, "French: Hunt and Chill without hunters", "document.querySelector('h1').innerText+'|'+document.querySelectorAll('[data-mode]').length+'|'+document.getElementById('hunters').hidden+'|'+" + CLICKS, "Lomb French|2|true|6");
  await pop.ev(`chrome.storage.local.set({"x:seen":{rec:"exposure",exp_id:"seen",content_id:"seen",vid:"seen",audio_lang:"${lang}",watched_on:"2026-12-01",minutes:900,plays:[]}})`);
  const elsewhere = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  await popupFor(elsewhere);
  await is(pop, "no video: the language watched most", "document.querySelector('h1').innerText+'|'+" + ON, (de ? "Lomb German|" : "Lomb Spanish|") + NEW.join());

  // ---------- the three languages, a wide font, the keyboard ----------
  for (const [native, hunt, first] of [["de", "Jagd", "Wortschatzjagd"], ["es", "Caza", "Caza de vocabulario"], ["en", "Hunt", "Vocabulary Hunter"]]) {
    await setSettings(pop, { nativeLang: native });
    await is(pop, "in " + native, "document.querySelector('[data-mode=hunt]').textContent+'|'+document.querySelector('#switches span').textContent", `${hunt}|${first}`);
    await pop.ev("document.head.insertAdjacentHTML('beforeend','<style>*{font-family:\"DejaVu Sans\",Verdana,sans-serif!important}</style>')");
    check(`${lang}, ${native}: nothing sticks out`, await pop.ev("[...document.querySelectorAll('body *')].filter(x=>x.offsetParent).every(x=>{const r=x.getBoundingClientRect(),b=document.body.getBoundingClientRect();return r.left>=b.left&&r.right<=b.right-13})"));
    check(`${lang}, ${native}: every control has a name`, await pop.ev("[...document.querySelectorAll('input,button,a')].filter(x=>x.offsetParent).every(x=>(x.getAttribute('aria-label')||x.labels?.[0]?.textContent||x.textContent).trim())"));
    await shot(pop, `popup-${lang}-${native}`);
  }
  await c.send("Page.bringToFront", {}, pop.sessionId);
  await pop.ev("document.querySelector('[data-hunt=gender]').focus()");
  for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: " ", code: "Space", windowsVirtualKeyCode: 32, text: type === "keyDown" ? " " : undefined }, pop.sessionId);
  await kept("Space presses a switch", (s) => s.hunts[lang], ALL);

  // ---------- people find the icon ----------
  const LINE = "document.querySelector('.lomb-chillline')", NOTE = "document.querySelector('.lomb-new span')?.textContent||''";
  const news = (x) => pop.ev(`chrome.storage.local.set({news:${JSON.stringify(x)}})`);
  await setSettings(pop, { ...base, mode: "chill" });
  await news({ queue: ["icon-menu"], seen: {}, done: ["pin-icon"] });
  const go = async (id) => { await y.go(`https://www.youtube.com/watch?v=${lang}${id}`); await c.send("Page.bringToFront", {}, y.sessionId); };
  focus(y);
  await go("line0001");
  await is(y, "Chill after the update: one line", `(x=>!!x&&x.querySelector('span').textContent.startsWith('Hunt and Chill are in the Lomb icon at the top of Chrome now.')&&x.getBoundingClientRect().height>20)(${LINE})`, true);
  await shot(y, `chill-line-${lang}`);
  await sleep(700);
  await is(y, "only one", "document.querySelectorAll('.lomb-chillline').length", 1);
  await y.ev(LINE + ".querySelector('button').click()");
  await sleep(700);
  await is(y, "closed", "!!" + LINE, false);
  await go("line0002");
  await sleep(1200);
  await is(y, "it came once", "!!" + LINE, false);
  // The icon is hidden: the line in Chill says how to pin it too.
  await news({ queue: ["icon-menu"], seen: {}, done: [] });
  await iconHidden(true);
  await go("line0005");
  await is(y, "Chill, hidden icon", `/Chrome now\\. Pin Lomb: click the puzzle piece/.test(${LINE}?.textContent)`, true);
  // In Hunt the sidebar says it, and an icon behind the puzzle piece gets a line of its own, without "New:".
  await y.go("about:blank"); // the last video would ask for a line of its own
  await setSettings(pop, base);
  await news({ queue: ["icon-menu"], seen: {}, done: [] });
  await iconHidden(true);
  await go("line0003");
  await is(y, "hidden icon: how to pin it", NOTE, "Pin Lomb: click the puzzle piece at the top of Chrome, then the pin. Hunt and Chill are in there.");
  await y.ev("document.querySelector('[data-act=closenews]').click()");
  await go("line0004");
  await is(y, "then where Hunt and Chill are", NOTE, "New: Hunt and Chill are in the Lomb icon at the top of Chrome now.");
  // Whoever uses the two buttons has found them.
  await popupFor(y);
  await press("[data-mode=hunt]");
  await is(y, "used: the line is gone", "!!document.querySelector('.lomb-new')", false);
}
