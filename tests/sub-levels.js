// Sub-levels, and at most 10 suggested words per video (since v0.59.0), German and Spanish.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function subLevels({ c, tab, check, until, setSettings, pop, focus }) {
  const T = "2026-12-01T10:00:00.000Z", store = {}, words = {};
  for (const lang of ["de", "es"]) {
    // Words of the real lists that are written like their base word: 11 of 3.1, two of 3.2, one of 4.1.
    words[lang] = await pop.ev(`fetch('../dict/levels_${lang}.json').then(r=>r.json()).then(d=>{
      const of=(g,n)=>Object.entries(d.bases).filter(([w,b])=>b.group===g&&/^[a-z]{5,}$/.test(w)&&!d.forms[w]).sort((a,b)=>a[1].rank-b[1].rank).slice(0,n).map(x=>x[0]);
      return {a:of('3.1',11),b:of('3.2',2),c:of('4.1',1)}})`);
    const { a, b, c: up } = words[lang];
    const video = (id, day, list, mode) => {
      const content_id = "youtube:" + id;
      store["x:" + id] = {
        rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard", mode,
        watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, list.length * 3, 1]],
      };
      store[`t:${content_id}:${lang}:standard`] = { rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", fetched_at: T, cues: list.map((x, i) => [i * 3, i * 3 + 3, x]) };
    };
    // One: 11 words of 3.1 twice, one of 3.2 three times, one once, one of 4.1 twice. Two: only a word heard once. Three: Vocabulary Hunter was on.
    video(lang + "SubLev001", "2026-12-01", [...a, ...a, b[0], b[0], b[0], b[1], up[0], up[0]], "standard");
    video(lang + "SubLev002", "2026-12-02", [up[0]], "chill");
    video(lang + "SubLev003", "2026-12-03", [a[10]], "hunt");
  }
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "3", es: "3" }, askLevel: false });
  // A selector can still match the old page while Chrome starts navigating.
  async function reload(page) {
    await page.ev("window.__sublevelsOldPage = true");
    const response = await c.send("Page.reload", {}, page.sessionId);
    if (response.error) throw Error(response.error.message);
    const end = Date.now() + 6000;
    while (Date.now() < end) {
      try {
        if (await page.ev("!window.__sublevelsOldPage && document.readyState === 'complete'")) return;
      } catch (error) {
        if (!/Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id/.test(error.message)) throw error;
      }
      await sleep(60);
    }
    throw Error("sublevels: new document did not finish loading");
  }
  const d = await tab(HOME + "#suggested");
  focus(d);
  await c.send("Page.enable", {}, d.sessionId);
  const is = async (what, js, want) => check(`${what}: ${JSON.stringify(want)}, but: ${JSON.stringify(await d.ev(js))}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const change = (id, v) => d.ev(`{const x=document.getElementById('${id}');x.value='${v}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  const text = (sel) => `(document.querySelector(${JSON.stringify(sel)})?.textContent||'').trim()`;
  const CARDS = "[...document.querySelectorAll('.sug-card:not(.gone)')].map(x=>x.dataset.word).join()";
  const PRESSED = "[...document.querySelectorAll('#myLevel [data-level]')].filter(x=>x.dataset.level!=='estimate').map(x=>x.dataset.level+(x.getAttribute('aria-pressed')==='true'?'*':'')).join()";
  const go = (v) => d.ev(`location.hash='${v}'`);
  const shot = async (name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, d.sessionId)).result.data));
  };
  const size = (width, dark) => Promise.all([
    c.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false }, d.sessionId),
    c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, d.sessionId),
  ]);
  await size(1100);
  await until(d, "document.querySelector('#lang').options.length>=2");
  for (const lang of ["de", "es"]) {
    const { a, b, c: up } = words[lang], name = lang === "de" ? "German" : "Spanish";
    await go("suggested");
    await change("lang", lang);
    // The 11th word was heard a third time, with Vocabulary Hunter on. Heard most often first, then the own step, then the more common word.
    const ten = [a[10], b[0], ...a.slice(0, 8)];
    await is(lang + ": level 3 is now 3.1: ten words, those heard most often first", CARDS, ten.join());
    await is(lang + ": the number next to the video", text(".sug-video h3 small"), "10 words");
    await is(lang + ": the number in the menu", text("#tab-suggested small"), "10");
    check(lang + ": the number in the note after a video", await pop.ev(`chrome.runtime.sendMessage({type:'suggestCount',content_id:'youtube:${lang}SubLev001',lang:'${lang}'}).then(r=>r.n)`) === 10);
    check(lang + ": no number for a video that isn't listed", await pop.ev(`chrome.runtime.sendMessage({type:'suggestCount',content_id:'youtube:${lang}SubLev002',lang:'${lang}'}).then(r=>r.n)`) === 0);
    await is(lang + ": the card's sub-level", "[...document.querySelectorAll('.sug-card .lomb-lv')].slice(0,3).map(x=>x.textContent).join()", "3.1,3.2,3.1");
    await is(lang + ": how often it was heard", "[...document.querySelectorAll('.sug-heard')].slice(0,3).map(x=>x.textContent).join()", "Heard 3 times,Heard 3 times,Heard 2 times");
    await is(lang + ": your level", text("#yourLevel"), "Your level 3.1 Conversational Change");
    await shot("suggested-" + lang);
    const HEAD = "(()=>{const r=document.querySelector('#yourLevel').getBoundingClientRect(),h=document.querySelector('#pageTitle').getBoundingClientRect();return r.left>h.left+200&&Math.abs(r.top-h.top)<20})()";
    await is(lang + ": … at the top right", HEAD, true);
    await d.ev("document.querySelector('[data-sug-words]').click()");
    await is(lang + ": Show more: the rest, a word heard once last", CARDS, [...ten, a[8], a[9], b[1]].join());
    await is(lang + ": … and no button after that", "!document.querySelector('[data-sug-words]')", true);
    const NUMBERS = `${text(".sug-video h3 small")}+${text("#tab-suggested small")}+${text("#count")}`;
    await is(lang + ": … the numbers count the opened words too", NUMBERS, "13 words1313 words");
    // Answers: no new word moves up.
    await d.ev(`document.querySelector('.sug-card[data-word=${a[10]}] [data-ans=known]').click()`);
    await is(lang + ": answered: 12 left", NUMBERS, "12 words1212 words");
    // Everything but the opened words answered: they stay in front of the user until they are answered or the page is opened again.
    const know = async (w) => { await until(d, `!!document.querySelector('.sug-card[data-word=${w}] [data-ans]')`); await d.ev(`document.querySelector('.sug-card[data-word=${w}] [data-ans=known]').click()`); await until(d, `!document.querySelector('.sug-card[data-word=${w}]:not(.gone)')`); await sleep(120); };
    const before = await pop.ev("chrome.storage.local.get('known').then(x=>JSON.stringify(x))");
    for (const w of ten.slice(1)) await know(w);
    await is(lang + ": the first ten answered: the opened words stay", CARDS, [a[8], a[9], b[1]].join());
    await is(lang + ": … and count", NUMBERS, "3 words33 words");
    await know(a[9]);
    await is(lang + ": … each until it is answered", CARDS, [a[8], b[1]].join());
    await reload(d);
    await is(lang + ": … opened again: the video is finished", "document.querySelectorAll('.sug-video').length+'|'+!!document.querySelector('#sug .empty')", "0|true");
    await pop.ev(`chrome.storage.local.set(${before})`);
    await reload(d);
    await until(d, "document.querySelectorAll('.sug-card').length>0");
    await is(lang + ": … no new one moves up", CARDS, ten.slice(1).join());
    await is(lang + ": … opened again: only the first words count", NUMBERS, "9 words99 words");
    for (const [i, w] of ten.slice(1).entries()) {
      await until(d, `!!document.querySelector('.sug-card[data-word=${w}] [data-ans]')`);
      await d.ev(`document.querySelector('.sug-card[data-word=${w}] [data-ans=${["save", "known"][i % 2]}]').click()`);
      await until(d, `!document.querySelector('.sug-card[data-word=${w}]:not(.gone)')`);
      await sleep(120);
    }
    await is(lang + ": all answered: the page is finished", "document.querySelectorAll('.sug-video').length+'|'+!!document.querySelector('#sug .empty')", "0|true");
    // Settings
    await d.ev("document.querySelector('#yourLevel a').click()");
    await is(lang + ": Change opens Settings", "location.hash+!document.getElementById('levelRow').hidden+document.getElementById('levelTitle').textContent", "#settingstrueYour level in " + name);
    await is(lang + ": only the chosen level is open", PRESSED, "3.1*,3.2");
    await is(lang + ": the sentence below", text(".lvl-in p"), "Suggested words come from 3.1 and 3.2. Vocabulary Hunter marks these too, until you pick other levels.");
    await shot("settings-" + lang);
    await d.ev("{const b=document.querySelector('[data-level=\"3.2\"]');b.focus();b.click()}");
    await is(lang + ": 3.2", `${PRESSED}+${text(".lvl-in p")}`, "3.1,3.2*Suggested words come from 3.2 and 4.1. Vocabulary Hunter marks these too, until you pick other levels.");
    await is(lang + ": the keyboard stays on the button", "document.activeElement.dataset.level", "3.2");
    check(lang + ": 3.2 goes to the extension", await until(pop, `chrome.storage.local.get('settings').then(x=>x.settings.myLevel.${lang}==='3.2')`));
    await reload(pop);
    check(lang + ": the popup has it too", await until(pop, "!!document.querySelector('#switches label')&&"+`LombMyLevel.myLevelFor('${lang}')==='3.2'`));
    await go("suggested");
    await is(lang + ": 3.2 suggests from 4.1 too", CARDS, up[0]);
    await is(lang + ": … under the newest video it was heard in", "[...document.querySelectorAll('.sug-video h3')].map(x=>x.firstChild.textContent).join()", `Video ${lang}SubLev002`);
    // How word levels work
    await go("levels");
    await is(lang + ": the row of 3.2 is yours", "[...document.querySelectorAll('.ladder .mine')].map(x=>x.querySelector('.lad-sub').textContent+x.querySelector('.lad-you').textContent).join()", "3.2Your level");
    await is(lang + ": your level on this page", text(".lead .your-level"), "Your level 3.2 Conversational Change");
    await shot("levels-" + lang);
    await go("settings");
    await d.ev("document.querySelector('#myLevel input[value=\"1\"]').click()");
    await is(lang + ": Level 1 has no sub-levels", `${PRESSED}+${text(".lvl-in p")}`, "Suggested words come from 1 and 2.1. Vocabulary Hunter marks these too, until you pick other levels.");
    await d.ev("document.querySelector('#myLevel input[value=\"5\"]').click()");
    await is(lang + ": Level 5 has three", PRESSED, "5.1*,5.2,5.3");
    await d.ev("document.querySelector('[data-level=\"5.3\"]').click()");
    await is(lang + ": 5.3 is the last one", text(".lvl-in p"), "Suggested words come from 5.3. Vocabulary Hunter marks these too, until you pick other levels.");
    await d.ev("document.querySelector('[data-level=estimate]').click()");
    await is(lang + ": the estimate", `${text(".lvl-est b")}+document.querySelectorAll('#myLevel input:checked').length`, "Estimating…0");
    await d.ev("document.querySelector('#myLevel input[value=\"4\"]').click()");
    await is(lang + ": back to a level", PRESSED, "4.1*,4.2");
  }
  // An extension from before v0.59.0 knows only whole levels: the page keeps the sub-level and sends it the level.
  await setSettings(pop, { myLevel: { de: "4.2", es: "4.2" } });
  await is("4.2 from the popup", PRESSED, "4.1,4.2*");
  await d.ev("window.sent=[];addEventListener('message',e=>{if(e.data&&e.data.__lomb==='setLevel')sent.push(e.data.level)});postMessage({__lomb:'data',records:[],settings:{nativeLang:'en',myLevel:{de:'4',es:'4'}}},location.origin)");
  await sleep(300);
  await is("an older extension: the sub-level stays", PRESSED, "4.1,4.2*");
  await d.ev("document.querySelector('[data-level=\"4.1\"]').click()");
  await is("… and it gets the whole level", "sent.join()", "4");
  await reload(d);
  await until(d, "document.querySelector('#lang')?.options.length>=2");
  // Every language of the interface, narrow and wide, light and dark: nothing sticks out. In a wide font, as on Linux.
  await d.ev("document.head.appendChild(document.createElement('style')).textContent='body{font-family:\"DejaVu Sans\",Verdana,sans-serif!important}'");
  for (const [native, dark] of [["en", false], ["de", true], ["es", false]]) {
    await setSettings(pop, { nativeLang: native, myLevel: { de: "5.2", es: "4.2" } });
    await until(d, `document.documentElement.lang==='${native}'`);
    for (const width of [375, 760, 1100]) {
      await size(width, dark);
      for (const v of ["settings", "levels", "suggested"]) {
        await go(v);
        await sleep(250);
        const out = await d.ev("[document.documentElement.scrollWidth>innerWidth?'the page':'',...[...document.querySelectorAll('.lvl-steps button,.ladder td,.ladder th,.your-level')].filter(x=>x.offsetParent&&(x.scrollWidth>x.clientWidth+1||x.getBoundingClientRect().right>innerWidth)).map(x=>x.textContent.trim()+' '+x.scrollWidth+'>'+x.clientWidth)].filter(Boolean).join(' | ')");
        check(`${native} ${width} ${v}: nothing sticks out, but: ${out}`, !out);
        await shot(`${v}-${native}-${width}`);
      }
    }
  }
}
