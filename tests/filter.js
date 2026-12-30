// The Filter button on My Words (since v0.51.0): one field at a time, several values in it.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
// Opens the menu at a field and ticks a value (or lets go of it). Without a value the field just stays open.
export async function tick(page, field, value) {
  await page.ev(`(()=>{
    const menu=document.getElementById('filterMenu'),f=()=>menu.querySelector('[data-field="${field}"]');
    if(menu.hidden)document.getElementById('filterBtn').click();
    if(f().getAttribute('aria-expanded')!=='true')f().click();
    ${value === undefined ? "" : `menu.querySelector('[data-value="${value}"]').click()`}})()`);
}
export const fieldValues = "[...document.querySelectorAll('#filterMenu .f-values label span')].map(x=>x.textContent).join('|')";

export default async function filter(
  { tab, check, until, setSettings, pop, focus, c },
) {
  const T = "2026-12-01T10:00:00.000Z", store = {};
  const video = (id, lang, lines) => {
    const content_id = "youtube:" + id, day = "2026-12-01";
    store["x:" + id] = {
      rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard",
      watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, lines.length * 3, 1]],
    };
    store[`t:${content_id}:${lang}:standard`] = { rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", fetched_at: T, cues: lines.map((x, i) => [i * 3, i * 3 + 3, x]) };
  };
  video("deFilter001", "de", [
    "Der Hund schläft.", "Der Hund bellt laut.", "Der Hund frisst.", "Der Hund wartet im Garten.", "Der Hund rennt weg.",
    "Die Katze zieht sich zurück.", "Die Katze wartet.", "Das Geländer wackelt bedenklich.", "Ein Flimmerdings leuchtet.",
  ]);
  video("esFilter001", "es", ["El perro duerme en la casa.", "El perro ladra.", "Me acuerdo de la casa."]);
  const saved = (lang, text, more) => ({
    rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang, phrase: text.includes(" "), first_saved: T, last_saved: T, saved_on: "2026-12-01", save_count: 1,
    short_gloss: "x", ...more, cue_text: text, occurrences: [{ t: T, vid: "deFilter001", cue_text: text }],
  });
  store["s:de:hund"] = saved("de", "Hund", { gender: "m" });
  store["s:de:geländer"] = saved("de", "Geländer", { gender: "n" });
  store["s:de:im garten"] = saved("de", "im Garten");
  store["l:1"] = { rec: "lookup", schema: 2, t: T, word: "Hund", audio_lang: "de", content_id: "youtube:deFilter001", vt: 1 };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "2", es: "2" }, askLevel: false });

  const d = await tab(HOME);
  focus(d);
  await until(d, "!document.getElementById('app').hidden");
  const lang = (l) => d.ev(`{const x=document.getElementById('lang');x.value='${l}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  const search = (q) => d.ev(`{const x=document.getElementById('q');x.value='${q}';x.dispatchEvent(new Event('input',{bubbles:true}))}`);
  const click = (id) => d.ev(`document.getElementById('${id}').click()`);
  const is = async (what, js, want) => check(`${what}: ${JSON.stringify(want)}, but: ${JSON.stringify(await d.ev(js))}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const ROWS = "document.querySelectorAll('#tbl tbody tr:not(:has(.empty))').length", BUTTON = "document.getElementById('filterBtn').textContent";
  const FIELDS = "[...document.querySelectorAll('#filterMenu .f-field span')].map(x=>x.textContent).join('|')";
  const LEVELS = "[...new Set([...document.querySelectorAll('#tbl tbody tr:not(:has(.empty)) td:nth-child(2)')].map(x=>x.textContent.trim()))].sort().join('|')";
  const FOCUS = "document.activeElement.id||document.activeElement.dataset.field||document.activeElement.dataset.value||''";
  const key = async (k, more = {}) => { for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: { Tab: 9, Escape: 27, " ": 32, Enter: 13 }[k], ...(type === "keyDown" && k === "Enter" ? { text: "\r" } : {}), ...more }, d.sessionId); await sleep(60); };
  await lang("de");
  await until(d, "!!document.querySelector('#tbl .lomb-lv')");
  const all = await d.ev(ROWS);
  check("the old dropdowns and checkboxes are gone", await d.ev("!document.querySelector('#level,#pattern,#f-looked,#f-saved')"));
  await is("nothing ticked", BUTTON, "Filter");
  await click("filterBtn");
  await is("the fields, without exam words", FIELDS, "Word level|Times heard|Looked up|Grammar");

  // Every number is the number of rows you get; together they are all words.
  for (const field of ["level", "heard", "looked"]) {
    await tick(d, field);
    const values = await d.ev("[...document.querySelectorAll('#filterMenu .f-values label')].map(x=>[x.querySelector('input').dataset.value,x.querySelector('small').textContent])");
    check(field + ": the numbers add up", values.reduce((n, v) => n + Number(v[1]), 0) === all);
    for (const [v, n] of values) {
      await tick(d, field, v);
      await is(`${field} ${v}: the number is the rows`, ROWS, Number(n));
      await tick(d, field, v);
    }
    await is("all ticks gone", BUTTON, "Filter");
    await is("all words again", ROWS, all);
  }
  // Several values in one field: either of them.
  const rowsOf = async (...v) => { for (const x of v) await tick(d, "level", x); const n = await d.ev(ROWS); for (const x of v) await tick(d, "level", x); return n; };
  const one = await rowsOf("1"), two = await rowsOf("2");
  check("the test has words of levels 1 and 2", one > 0 && two > 0);
  await tick(d, "level", "2");
  await tick(d, "level", "1");
  await is("levels 1 and 2 together", ROWS, one + two);
  await is("only these levels", LEVELS, "1 · Essential|2 · Everyday");
  await is("the button says it, in order", BUTTON, "Word level: 1, 2");
  await tick(d, "heard");
  await is("another field opened: nothing changes", BUTTON, "Word level: 1, 2");
  await is("one field open at a time", "document.querySelectorAll('#filterMenu [aria-expanded=true]').length", 1);
  await is("the closed one shows its ticks", "document.querySelector('#filterMenu [data-field=level] small')?.textContent", "1, 2");
  await tick(d, "heard", "5");
  await is("a tick there lets go of the first", BUTTON, "Times heard: 5 or more");
  await is("heard five times or more", "[...document.querySelectorAll('#tbl tbody tr:not(:has(.empty)) td.w')].map(x=>x.textContent.replace('das ','').replace('der ','').match(/^[A-Za-zäöü]+/)[0]).sort().join()", "Der,Hund");
  await search("hun");
  await is("search and filter together", ROWS, 1);
  await search("katze");
  await is("heard twice only", "document.querySelector('#tbl td.empty')?.textContent", "No words match.");
  await search("");
  await click("filterOff");
  await is("✕ clears it", BUTTON, "Filter");
  check("✕ is gone, the menu closed, the focus on the button", await d.ev("document.getElementById('filterOff').hidden&&document.getElementById('filterMenu').hidden&&document.activeElement.id==='filterBtn'"));
  await is("all words", ROWS, all);

  // Lists: stays where the field is there, goes where it is not.
  await tick(d, "level", "2");
  await click("tab-saved");
  await is("stays in Saved words", BUTTON, "Word level: 2");
  check("the menu closed", await d.ev("document.getElementById('filterMenu').hidden"));
  await click("filterBtn");
  await is("the fields of Saved words", FIELDS, "Word level|Grammar");
  await is("the numbers are of this list", "[...document.querySelectorAll('#filterMenu .f-values small')].reduce((n,x)=>n+Number(x.textContent),0)", 2);
  await lang("es");
  await is("stays in Spanish", BUTTON, "Word level: 2");
  await click("tab-words");
  check("Spanish: no other level", await until(d, `["","2 · Everyday"].includes(${LEVELS})`));
  await click("tab-phrases");
  check("Saved phrases: no button", await d.ev("document.getElementById('filter').hidden"));
  await click("tab-suggested");
  check("Suggested words: no button", await d.ev("document.getElementById('filter').hidden"));
  await click("tab-words");
  await is("let go of in between", BUTTON, "Filter");
  await lang("de");
  await tick(d, "looked", "yes");
  await is("looked up", ROWS, 1);
  await click("tab-saved");
  await is("Saved words has no such field", BUTTON, "Filter");
  await tick(d, "grammar", "a");
  await lang("es");
  await is("Spanish has no accusative", BUTTON, "Filter");
  await lang("de");
  await click("tab-words");

  // Exam words: only when the extension has them (invented ones here). An estimated one counts with its level.
  await d.ev("postMessage({__lomb:'examTags',lang:'de',has:true,words:['Hund','Katze','warten'],tags:[['Hund',{level:'Q1'}],['Katze',{level:'Q2',est:true}],['warten',{level:'Q2'}]]},'*')");
  await tick(d, "level", "1");
  await is("now there is one more field", FIELDS, "Word level|Exam word|Times heard|Looked up|Grammar");
  await tick(d, "exam");
  await is("the values come from the data", fieldValues, "Only words on the official list|Q1|Q2|No exam label");
  await is("opened only: the level stays", BUTTON, "Word level: 1");
  await tick(d, "exam", "Q2");
  await is("the level is gone", BUTTON, "Exam word: Q2");
  await is("listed and estimated", "[...document.querySelectorAll('#tbl tbody tr:not(:has(.empty)) .tag.exam')].map(x=>x.textContent).join()", "Q2,Q2 est.");
  await tick(d, "exam", "none");
  await tick(d, "exam", "Q1");
  await is("all three: all words", ROWS, all);
  await lang("es");
  await is("no exam words in Spanish", BUTTON, "Filter");
  await is("the fields in Spanish", FIELDS, "Word level|Times heard|Looked up|Grammar");
  await click("filterBtn");
  await lang("de");

  // By keyboard.
  await d.ev("document.getElementById('filterBtn').focus()");
  await key("Enter");
  await is("opens at the first field", FOCUS, "level");
  await key("Enter");
  await key("Tab");
  await is("on to the values", FOCUS, "1");
  await key(" ");
  await is("ticked", BUTTON, "Word level: 1");
  await is("the focus stays", FOCUS, "1");
  await key("Escape");
  await is("Escape: closed, back at the button", `document.getElementById('filterMenu').hidden+' '+(${FOCUS})`, "true filterBtn");
  await key("Enter");
  await is("opens at the field in use", FOCUS, "level");
  await key("Tab", { modifiers: 8 });
  await key("Tab", { modifiers: 8 });
  await key("Tab", { modifiers: 8 });
  check("Tab out of it closes it", await until(d, "document.getElementById('filterMenu').hidden"));
  await click("filterBtn");
  const at = await d.ev("(()=>{const r=document.querySelector('h1').getBoundingClientRect();return [r.left+5,r.top+5]})()");
  for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 }, d.sessionId);
  await is("a click elsewhere: closed, back at the button", `document.getElementById('filterMenu').hidden+' '+(${FOCUS})`, "true filterBtn");
  check("read out", await d.ev("document.getElementById('filterBtn').getAttribute('aria-label')==='Filter, Word level: 1'&&document.getElementById('filterOff').getAttribute('aria-label')==='Clear the filter'"));

  // New data while the menu is open: it stays open, with its focus.
  await click("filterBtn");
  await d.ev("document.querySelector('#filterMenu [data-value=\"3\"]').focus()");
  store["s:de:katze"] = saved("de", "Katze", { gender: "f" });
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ "s:de:katze": store["s:de:katze"] })})`);
  await sleep(1500);
  await is("open, with the focus", FOCUS, "3");

  // Languages and sizes: long texts are cut, the menu stays on the screen.
  for (const [l, name, first] of [["de", "Grammatik: Akkusativ nach Präposition", "Wortstufe"], ["es", "Gramática: Acusativo tras preposición", "Nivel de la palabra"], ["en", "Grammar: Accusative after a preposition", "Word level"]]) {
    await setSettings(pop, { nativeLang: l });
    await until(d, `document.documentElement.lang==='${l}'`);
    for (const width of [390, 1180]) {
      await c.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 }, d.sessionId);
      await click("filterOff");
      await tick(d, "grammar", "a");
      await is(`${l}, ${width}: the button`, "document.getElementById('filterBtn').title", name);
      await is(`${l}, ${width}: the first field`, "document.querySelector('#filterMenu .f-field span').textContent", first);
      check(`${l}, ${width}: fits`, await d.ev("[...document.querySelectorAll('#filterBtn,#filterOff,#filterMenu')].every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})&&document.documentElement.scrollWidth<=innerWidth"));
      if (width < 700) check(l + ": as wide as the page, big enough for a finger", await d.ev("document.getElementById('filterMenu').offsetWidth>340&&[...document.querySelectorAll('#filterBtn,#filterOff,.f-field,.f-values label')].every(x=>x.offsetHeight>=44)"));
    }
  }

  const x = await tab(HOME + "?example");
  focus(x);
  await until(x, "!!document.querySelector('#tbl tbody tr:not(:has(.empty)) .lomb-lv')");
  const before = await x.ev(ROWS);
  await tick(x, "level", "3");
  check("example: fewer words", await until(x, `${ROWS}>0&&${ROWS}<${before}&&document.getElementById('filterBtn').textContent==='Word level: 3'`));
}
