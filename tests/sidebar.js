// My Words with a sidebar (since v0.52.0): lists, pages, Settings, links, folding, phone.
import { sleep } from "./chrome.js";
import { tick } from "./filter.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function sidebar(
  { tab, check, until, setSettings, pop, focus, c },
) {
  const T = "2026-12-01T10:00:00.000Z", store = {};
  const video = (id, lang, lines) => {
    const content_id = "youtube:" + id, day = "2026-12-01";
    store["x:" + id] = {
      rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard", mode: "standard",
      watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, lines.length * 3, 1]],
    };
    store[`t:${content_id}:${lang}:standard`] = { rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", fetched_at: T, cues: lines.map((x, i) => [i * 3, i * 3 + 3, x]) };
  };
  const saved = (lang, text) => ({
    rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang, phrase: text.includes(" "), first_saved: T, last_saved: T, saved_on: "2026-12-01", save_count: 1,
    short_gloss: "x", cue_text: text, occurrences: [{ t: T, vid: "x", cue_text: text }],
  });
  video("deSide0001", "de", ["Der Bäcker verkauft frisches Brot.", "Wir vermeiden den Streit.", "Die Brücke ist gesperrt."]);
  video("deSide0002", "de", ["Wir vermeiden die Brücke heute."]);
  store["s:de:brot"] = saved("de", "Brot");
  store["s:de:frisches brot"] = saved("de", "frisches Brot");
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "2", es: "2" }, askLevel: false });

  const open = async (hash = "") => {
    const x = await tab(HOME + hash);
    focus(x);
    await until(x, "[...document.querySelectorAll('#nav small')].some(x=>x.textContent)");
    return x;
  };
  let d = await open();
  const is = async (what, js, want) => check(`${what}: ${JSON.stringify(want)}, but: ${JSON.stringify(await d.ev(js))}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const click = (sel) => d.ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const key = async (k, more = {}) => { for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: { Tab: 9, Escape: 27, Enter: 13 }[k], ...(type === "keyDown" && k === "Enter" ? { text: "\r" } : {}), ...more }, d.sessionId); await sleep(60); };
  const size = async (width, height = 800) => { await c.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 }, d.sessionId); await sleep(200); };
  const NAME = "document.querySelector('h1').textContent", HERE = "[...document.querySelectorAll('#nav [aria-current=page]')].map(x=>x.dataset.view).join()";
  const COUNT = (v) => `document.querySelector('#tab-${v} small').textContent`;
  const ROWS = "document.querySelectorAll('#tbl tbody tr:not(.fam):not(:has(.empty))').length";
  await size(1180);

  // Every list: its link, its heading, its number.
  const words = await d.ev(ROWS);
  await is("All words: the number", COUNT("words"), String(words));
  await is("Saved words: the number", COUNT("saved"), "1");
  await is("Saved phrases: the number", COUNT("phrases"), "1");
  check("Suggested words: a number, each word once", await until(d, `Number(${COUNT("suggested")})>1`));
  for (const [v, name] of [["saved", "Saved words"], ["suggested", "Suggested words"], ["phrases", "Saved phrases"], ["stats", "Stats"], ["levels", "How word levels work"], ["settings", "Settings"], ["words", "All words"]]) {
    await click(`#nav [data-view=${v}]`);
    await is(v + ": marked", HERE, v);
    await is(v + ": heading", `[...document.querySelectorAll('h1')].filter(x=>x.offsetParent).map(x=>x.textContent).join()`, name);
    await is(v + ": its own link", "location.hash", "#" + v);
    await is(v + ": the title of the tab", "document.title.split(' · ')[0]", name);
    if (v !== "levels") check(v + ": one line under it", await d.ev("document.getElementById('sub').textContent.length>10"));
  }
  await d.ev("history.back()");
  await is("Back", HERE, "settings");
  await d.ev("history.back()");
  await d.ev("history.back()");
  await d.ev("history.back()");
  await is("Back to a list", NAME, "Saved phrases");
  await d.ev("history.forward()");
  await is("Forward", HERE, "stats");
  await d.ev("location.reload()");
  await sleep(1000);
  await is("the page stays after a reload", HERE, "stats");
  check("Stats: the numbers", await until(d, "document.getElementById('t-saved').textContent==='1'&&document.getElementById('t-vids').textContent==='2'"));

  // Saved phrases: how often you saved it is only in the CSV (since v0.52.1).
  await click("#nav [data-view=phrases]");
  await is("Saved phrases: the columns", "[...document.querySelectorAll('#tbl thead th')].map(x=>x.textContent.replace(/[^A-Za-z ()]/g,'').trim()).filter(Boolean).join('|')", "Phrase|Meaning|Last saved|From the line (latest)");
  check("Saved phrases: a cell for each column", await d.ev("document.querySelectorAll('#tbl tbody tr:first-child td').length===document.querySelectorAll('#tbl thead th').length"));
  await d.ev("{URL.createObjectURL=b=>{b.text().then(x=>window.__csv=x);return ''};HTMLAnchorElement.prototype.click=()=>{};document.getElementById('csv').click()}");
  check("the CSV still has it", await until(d, "/times_saved/.test(window.__csv||'')"));
  await d.ev("location.reload()");
  await sleep(1000);

  // The count next to the filter is what is shown; the one on the left stays.
  await click("#nav [data-view=words]");
  await is("all shown", "document.getElementById('count').textContent", words + " words");
  await d.ev("{const q=document.getElementById('q');q.value='brot';q.dispatchEvent(new Event('input',{bubbles:true}))}");
  await is("one shown", "document.getElementById('count').textContent", "1 word");
  await is("the list keeps its number", COUNT("words"), String(words));
  await tick(d, "heard", "1");
  await click("#nav [data-view=settings]");
  await is("Settings: which list the CSV is", "document.getElementById('csvInfo').textContent", "The list you opened last: All words · Times heard: Once · search “brot”");
  await d.ev("{URL.createObjectURL=b=>{b.text().then(x=>window.__csv=x);return ''};document.getElementById('csv').addEventListener('click',()=>{},{once:true});document.addEventListener('click',e=>{if(e.target.download)e.preventDefault()},true);document.getElementById('csv').click()}");
  await is("the CSV has that row", "(window.__csv||'').trim().split('\\n').length", 2);
  check("Settings: every control", await d.ev("['myLevel','native','csv','removeLang'].every(x=>document.getElementById(x).offsetParent)"));
  await d.ev("document.querySelector('#myLevel input[value=\"3\"]').click()");
  check("the level goes to the extension", await until(pop, "chrome.storage.local.get('settings').then(x=>x.settings.myLevel.de==='3.1')"));
  await d.ev("{const x=document.getElementById('native');x.value='de';x.dispatchEvent(new Event('change',{bubbles:true}))}");
  await is("the interface language", NAME, "Einstellungen");
  check("and the extension's", await until(pop, "chrome.storage.local.get('settings').then(x=>x.settings.nativeLang==='de')"));
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "2", es: "2" } });
  await is("English again", NAME, "Settings");

  // One language: its name. Two: a choice. Five: five.
  check("one language: no menu", await d.ev("!document.getElementById('lang').offsetParent&&document.getElementById('langCode').textContent==='German'"));
  const more = {};
  for (const l of ["es", "fr", "it", "pt"]) more["s:" + l + ":x"] = saved(l, "casa");
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(more)})`);
  await is("five languages", "document.getElementById('lang').options.length", 5);
  check("a menu now", await d.ev("!!document.getElementById('lang').offsetParent"));

  await click("#nav [data-view=stats]");
  await click("#statsLangs [data-study=es]");
  await is("Spanish saved", "document.getElementById('t-saved').textContent", "1");
  await is("no German plays in Spanish", "document.getElementById('t-vids').textContent", "0");
  await click("#statsLangs [data-study=de]");
  await is("back to German", "document.getElementById('lang').value", "de");

  // A suggestion that is saved leaves the number.
  await click("#nav [data-view=suggested]");
  await until(d, "!!document.querySelector('.sug-card [data-ans=save]')");
  const open1 = Number(await d.ev(COUNT("suggested")));
  await click(".sug-card [data-ans=save]");
  await is("one less to go", COUNT("suggested"), String(open1 - 1));
  await is("one more saved", COUNT("saved"), "2");
  await is("next to the switches too", "parseInt(document.getElementById('count').textContent)", open1 - 1);

  // Folding, remembered; names stay for the mouse and for screen readers.
  await click("#fold");
  await is("folded", "document.getElementById('side').offsetWidth", 64);
  check("names as tooltips and for screen readers", await d.ev("[...document.querySelectorAll('#nav a')].every(a=>a.title&&a.querySelector('span').textContent===a.title)&&document.getElementById('fold').getAttribute('aria-expanded')==='false'&&document.getElementById('fold').title==='Unfold the sidebar'"));
  await d.ev("location.reload()");
  await sleep(1000);
  await is("still folded after a reload", "document.getElementById('side').offsetWidth", 64);
  check("the language can still be chosen", await d.ev("document.getElementById('lang').offsetWidth>30&&document.getElementById('langCode').textContent==='DE'"));
  await click("#fold");
  await is("open again", "document.getElementById('side').offsetWidth", 236);

  // Keyboard: from the start of the page through the sidebar.
  await click("#nav [data-view=words]");
  await d.ev("document.querySelector('.brand').focus()");
  const way = [];
  for (let i = 0; i < 5; i++) { await key("Tab"); way.push(await d.ev("document.activeElement.id")); }
  check("the order by keyboard: " + way, way.join() === "fold,lang,tab-words,tab-saved,tab-suggested");
  await key("Enter");
  await is("Enter opens a list", HERE, "suggested");
  await is("the focus stays", "document.activeElement.id", "tab-suggested");

  // Every size, language and look: nothing cut, nothing too wide.
  for (const l of ["en", "de", "es"]) {
    await setSettings(pop, { nativeLang: l });
    await until(d, `document.documentElement.lang==='${l}'`);
    for (const width of [1180, 760, 390]) {
      await size(width);
      for (const fold of width > 700 ? [false, true] : [false]) {
        if (fold) await click("#fold");
        for (const v of ["words", "suggested", "settings", "levels", "stats"]) {
          await d.ev(`location.hash='${v}'`);
          await until(d, HERE + `==='${v}'`);
          check(`${l} ${width} ${fold ? "folded " : ""}${v}: fits`, await d.ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#nav a span,.tabbar span,#show .btn,.set select,.set .btn')].filter(x=>x.offsetParent&&x.offsetWidth>1).every(x=>x.scrollWidth<=x.offsetWidth+1&&x.getBoundingClientRect().right<=innerWidth)"));
        }
        if (fold) await click("#fold");
      }
    }
  }

  // Phone: the lists at the bottom, the rest behind the menu button.
  await setSettings(pop, { nativeLang: "en" });
  await d.ev("location.hash='words'");
  await is("the four lists", "[...document.querySelectorAll('#tabbar a')].filter(x=>x.offsetParent).map(x=>x.textContent).join('|')", "All|Saved|Suggested|Phrases");
  check("the sidebar is away", await d.ev("!document.getElementById('nav').offsetParent&&!document.getElementById('side').offsetWidth"));
  check("big enough for a finger", await d.ev("[...document.querySelectorAll('#tabbar a,#menuBtn,#show .btn,#filterBtn,#q')].every(x=>x.offsetHeight>=44&&x.offsetWidth>=44)"));
  await click("#tabbar [data-view=saved]");
  await is("a list from the bar", NAME, "Saved words");
  await is("marked in the bar", "document.querySelector('#tabbar [aria-current]').dataset.view", "saved");
  await click("#menuBtn");
  await is("the menu", "[...document.querySelectorAll('#side select,#nav a')].filter(x=>x.offsetWidth).map(x=>x.dataset.view||x.id).join()", "lang,stats,levels,modes,settings");
  await is("the focus is in it", "document.activeElement.id", "lang");
  check("it fits, big enough", await d.ev("(()=>{const r=document.getElementById('side').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&[...document.querySelectorAll('#nav a')].filter(x=>x.offsetWidth).every(x=>x.offsetHeight>=44)})()"));
  await key("Escape");
  await is("Escape closes it", "document.getElementById('side').offsetWidth+document.activeElement.id", "0menuBtn");
  await click("#menuBtn");
  await click("#nav [data-view=settings]");
  await is("a page from the menu closes it", `document.getElementById('side').offsetWidth+${NAME}`, "0Settings");
  await click("#menuBtn");
  await click("#pageTitle");
  await is("a click elsewhere closes it", "document.getElementById('side').offsetWidth", 0);
  await d.ev("scrollTo(0,99999)");
  await d.ev("location.hash='words'");
  await sleep(200);
  await d.ev("scrollTo(0,99999)");
  check("the bar covers nothing at the end of the page", await d.ev("document.getElementById('note').getBoundingClientRect().bottom<=document.getElementById('tabbar').getBoundingClientRect().top"));

  // Old links, and the one from the end of a video.
  for (const [hash, view, l] of [["#words", "words"], ["#suggested", "suggested"], ["#suggested:es", "suggested", "es"], ["#stats", "stats"], ["#levels", "levels"], ["#nonsense", "words"]]) {
    d = await open(hash);
    await is("link " + hash, HERE, view);
    if (l) await is("its language", "document.getElementById('lang').value", l);
  }

  // The example words, as a visitor sees them.
  d = await open("?example");
  await size(1180);
  await is("example: Saved words", HERE, "saved");
  await is("example: level and genders are on", "[...document.querySelectorAll('#show [aria-pressed=true]')].map(x=>x.dataset.show).join()", "level,gender");
  check("example: every list has words", await until(d, "[...document.querySelectorAll('#nav small')].every(x=>parseInt(x.textContent.replace(/\\D/g,''))>5)"));
  for (const v of ["words", "suggested", "phrases"]) {
    await click("#tab-" + v);
    check("example: " + v, await until(d, `${HERE}==='${v}'&&document.querySelectorAll('#tbl tbody tr td.w,.sug-card').length>5&&location.search==='?example'`));
    check("example: its line is on top", await d.ev("document.getElementById('exampleBar').getBoundingClientRect().top===0"));
  }
  await click("#nav [data-view=settings]");
  await is("example: level 2", "document.querySelector('#myLevel [aria-pressed=true]').dataset.level", "2.1");
  check("example: nothing to remove", await d.ev("!document.getElementById('removeLang').offsetParent&&!!document.getElementById('csv').offsetParent"));
}
