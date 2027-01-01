// Exam words on My Words (since v0.70.0): the list and our estimates kept apart, in the filter, in the column and on the page behind the
// sidebar. The labels themselves are private, so every tag here is invented (Q1, Q2) and says nothing about a real list.
import { sleep } from "./chrome.js";
import { fieldValues, tick } from "./filter.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function examWords({ c, tab, check, until, setSettings, pop, focus }) {
  const T = "2026-12-01T10:00:00.000Z", store = {};
  const video = (id, lang, lines) => {
    const content_id = "youtube:" + id, day = "2026-12-01";
    store["x:" + id] = { rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard", watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, lines.length * 3, 1]] };
    store[`t:${content_id}:${lang}:standard`] = { rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", fetched_at: T, cues: lines.map((x, i) => [i * 3, i * 3 + 3, x]) };
  };
  video("deExamAAA01", "de", ["Der Hund schläft.", "Der Hund bellt laut.", "Die Katze wartet.", "Der Tisch wackelt.", "Wir rufen morgen den Nachbarn an.", "Die Lampe leuchtet."]);
  video("esExamAAA01", "es", ["El perro duerme en la casa.", "Me acuerdo de la mesa."]);
  const saved = (text, more) => ({ rec: "saved", schema: 4, key: text.toLowerCase(), text, words: [text], lang: "de", phrase: false, first_saved: T, last_saved: T, saved_on: "2026-12-01", save_count: 1, short_gloss: "x", ...more, cue_text: text, occurrences: [{ t: T, vid: "deExamAAA01", cue_text: text }] });
  store["s:de:hund"] = saved("Hund", { gender: "m" });
  store["s:de:katze"] = saved("Katze", { gender: "f" });
  store["s:de:lampe"] = saved("Lampe", { gender: "f" });
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "2", es: "2" }, askLevel: false });

  const d = await tab(HOME);
  focus(d);
  await c.send("Page.enable", {}, d.sessionId);
  await until(d, "!document.getElementById('app').hidden&&!!document.querySelector('#tbl .lomb-lv')");
  const is = async (what, js, want) => check(`${what}: ${JSON.stringify(want)}, but: ${JSON.stringify(await d.ev(js))}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const lang = (l) => d.ev(`{const x=document.getElementById('lang');x.value='${l}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  const click = (sel) => d.ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const size = (w) => c.send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: w < 500 }, d.sessionId);
  const shot = async (name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, d.sessionId)).result.data));
  };
  const WORDS = "[...document.querySelectorAll('#tbl tbody tr:not(.fam) td.w')].map(x=>x.firstChild.textContent.trim().split(' ').pop()).sort().join()";
  const TAGS = "[...new Set([...document.querySelectorAll('#tbl .tag.exam')].map(x=>x.textContent))].sort().join()";
  const BUTTON = "document.getElementById('filterBtn').textContent", ENTRY = "!!document.querySelector('#nav [data-view=exams]').offsetParent";
  const SWITCH = "document.querySelector('.f-switch input')", ONLY = "Only words on the official list";
  const VIEW = "[...document.querySelectorAll('#nav [aria-current=page]')].map(x=>x.dataset.view).join()";
  // The words of the page Exam words, with invented labels; the word level of Einzelzimmer comes with them.
  const examples = (level = "{band:'Rare',group:'Rare',source:'rank',rank:30000,base:'Einzelzimmer'}") => d.ev(`postMessage({__lomb:'examTags',lang:'de',has:true,level:${level},words:LombLevelsPage.EXAM_WORDS,tags:[['Haus',{level:'Q1'}],['Tür',{level:'Q2'}],['Haustür',{level:'Q2',est:true}],['bestellen',{level:'Q1'}],['Bestellung',{level:'Q1',est:true}],['Arzt',{level:'Q1'}],['Ärztin',{level:'Q1',est:true}],['Schlüssel',{level:'Q1'}],['Bein',{level:'Q1'}],['Einzelzimmer',{level:'Q2'}]]},'*')`);
  const tags = () => d.ev("postMessage({__lomb:'examTags',lang:'de',has:true,words:['Hund','Katze','Tisch','Lampe','anrufen','warten','Nachbar'],tags:[['Hund',{level:'Q1'}],['Katze',{level:'Q2',est:true}],['Tisch',{level:'Q2'}],['anrufen',{level:'Q1'}],['warten',{level:'Q1',est:true}]]},'*')");
  await lang("de");

  // Without the data, as for everyone: nothing of it.
  await is("no data: no entry in the sidebar", ENTRY, false);
  await click("#filterBtn");
  check("no data: no field, no switch", await d.ev(`!document.querySelector('[data-field=exam]')&&!${SWITCH}`));
  await click("#filterBtn");
  await d.ev("location.hash='exams'");
  await is("no data: the link shows the levels page", VIEW, "levels");
  check("no data: nothing about exams there", await d.ev("!document.querySelector('.exam-info')&&scrollY===0"));
  await click("#tab-words");

  // The column says it without pointing at it.
  await tags();
  await is("the column", TAGS, "Q1,Q1 est.,Q2,Q2 est.");
  const all = await d.ev(WORDS);

  // The switch alone, and what the button says.
  await tick(d, "exam");
  await is("the values", fieldValues, ONLY + "|Q1|Q2|No exam label");
  check("off at the start", await d.ev(`${SWITCH}.getAttribute('role')==='switch'&&!${SWITCH}.checked`));
  await tick(d, "exam", "list");
  await is("only the list", TAGS, "Q1,Q2");
  const listed = await d.ev(WORDS);
  check("no estimated word, none without a label: " + listed, /Hund/.test(listed) && /Tisch/.test(listed) && !/Katze|Lampe|wartet/.test(listed));
  await is("the button says it", BUTTON, ONLY);
  await is("words in it, beside the switch", "document.querySelector('.f-switch small').textContent", String(listed.split(",").length));
  check("No exam label can't be meant with it", await d.ev("document.querySelector('[data-value=none]').disabled"));
  await is("the focus stays on it", "(document.querySelector('.f-switch input').focus(),document.activeElement.dataset.value)", "list");

  // With each level, and off again.
  await tick(d, "exam", "Q2");
  await is("with Q2: only the listed one", WORDS, "Tisch");
  await is("with Q2, the button", BUTTON, "Exam word: Q2 · " + ONLY);
  await tick(d, "exam", "Q2");
  await tick(d, "exam", "Q1");
  check("with Q1", await until(d, `/Hund/.test(${WORDS})&&!/Tisch|wartet/.test(${WORDS})`));
  await tick(d, "exam", "list");
  await is("off: the estimated ones of Q1 are back", TAGS, "Q1,Q1 est.");
  await tick(d, "exam", "Q1");
  await is("nothing ticked: all words", WORDS, all);
  await tick(d, "exam", "none");
  check("No exam label", await until(d, `/Lampe/.test(${WORDS})&&!/Hund|Katze/.test(${WORDS})`));
  await tick(d, "exam", "list");
  await is("the switch lets go of No exam label", BUTTON, ONLY);

  // Beside every other field: it stays.
  await tick(d, "heard", "2");
  await is("with a second filter", WORDS, "Hund");
  await is("with a second filter, the button", BUTTON, ONLY + " · Times heard: 2–4 times");
  await click("#filterOff");
  await is("✕ lets go of both", BUTTON, "Filter");

  // Keyboard: the space bar on the switch.
  await tick(d, "exam");
  await c.send("Target.activateTarget", { targetId: d.targetId });
  await d.ev(`${SWITCH}.focus()`);
  for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: " ", code: "Space", windowsVirtualKeyCode: 32, ...(type === "keyDown" ? { text: " " } : {}) }, d.sessionId);
  await is("with the space bar", BUTTON, ONLY);
  await is("the keyboard focus stays", "document.activeElement.dataset.value", "list");

  // Saved words, and Grammar, which has rows of its own.
  await click("#tab-saved");
  await is("Saved words: it stays on", WORDS, "Hund");
  await is("Saved words, the button", BUTTON, ONLY);
  await tick(d, "exam", "list");
  await is("Saved words, off", WORDS, "Hund,Katze,Lampe");
  await is("Saved words, the column", TAGS, "Q1,Q2 est.");
  await shot("exam-saved");
  await click("#tab-words");
  await tick(d, "grammar", "s");
  check("separable verbs", await until(d, `/anrufen/.test(${WORDS})`));
  await tick(d, "exam", "list");
  await is("separable verbs on the list", WORDS, "anrufen");
  await d.ev("postMessage({__lomb:'examTags',lang:'de',has:true,words:['anrufen'],tags:[['anrufen',{level:'Q1',est:true}]]},'*')");
  await is("only estimated: gone", WORDS, "");
  await tags();
  await click("#filterOff");

  // The sidebar entry.
  await is("in the sidebar", ENTRY, true);
  await is("right under How word levels work", "document.querySelector('#nav [data-view=levels]').nextElementSibling.dataset.view", "exams");
  await click("#nav [data-view=exams]");
  const SEEN = "(()=>{const r=document.querySelector('.exam-info h1')?.getBoundingClientRect();return !!r&&r.top>=0&&r.bottom<=innerHeight})()";
  check("it opens the exam words", await until(d, SEEN));
  check("a page of its own, not the word levels", await d.ev("!document.querySelector('#pageLevels .ladder')&&scrollY===0"));
  await is("marked in the sidebar", VIEW, "exams");
  await is("the title of the tab", "document.title.split(' · ')[0]", "Exam words");
  await is("a screen reader starts there", "document.activeElement.textContent", "Exam words");
  const text = await d.ev("document.querySelector('.exam-info').textContent");
  for (const x of ["See which German exam", "On the official list", "Our estimate", "B1 est.", "No label", "The small print", "The easiest exam counts", "not connected to the Goethe-Institut"]) check("the text: " + x, text.includes(x));
  check("no labels for the examples: none shown", await d.ev("!document.querySelector('.ex-pick,.ex-rare')"));
  await examples();
  const PRESSED = "[...document.querySelectorAll('.ex-pick button')].map(b=>b.textContent+(b.getAttribute('aria-pressed')==='true'?'*':'')).join()";
  const STAGE = "[...document.querySelectorAll('.ex-word b,.ex-op,.ex-word .tag')].map(x=>x.textContent+(x.matches('.win')?'!':'')).join(' ')+' | '+document.querySelector('.ex-stage p').textContent";
  await is("five words, Haustür is open", PRESSED, "Haus,Haustür*,Bestellung,Ärztin,Schlüsselbein");
  for (const [w, want] of [
    ["Haustür", "Haus Q1 + Tür Q2! → Haustür Q2 est. | Two words in one. The harder one decides."],
    ["Haus", "Haus Q1 | It’s on the official Q1 list. That’s all."],
    ["Bestellung", "bestellen Q1! → Bestellung Q1 est. | A noun made from a verb gets the verb’s label."],
    ["Ärztin", "Arzt Q1! → Ärztin Q1 est. | The word for a woman gets the same label as the word for a man."],
    ["Schlüsselbein", "Schlüssel Q1 + Bein Q1 ≠ Schlüsselbein No label | Key + leg? No, it means collarbone. You can’t guess that, so it gets no label."],
  ]) {
    await d.ev(`{const b=document.querySelector('[data-exam="${w}"]');b.focus();b.click()}`);
    await is("the picture of " + w, STAGE, want);
    await is(w + ": pressed, and the focus stays", `document.activeElement.dataset.exam+' '+document.activeElement.getAttribute('aria-pressed')+' '+document.querySelectorAll('.ex-pick [aria-pressed=true]').length`, w + " true 1");
  }
  check("the sentence is read out", await d.ev("document.querySelector('.ex-stage p').getAttribute('aria-live')==='polite'"));
  await is("the rare word with both labels", "[...document.querySelectorAll('.ex-rare :is(.lomb-lv,.tag)')].map(x=>x.textContent).join()", "Rare,Q2");
  await d.ev("scrollTo(0,0);document.querySelector('[data-exam=Haustür]').click()");
  await shot("exam-page");
  await click("[data-exam=Schlüsselbein]");
  await is("the small print is closed", "document.querySelector('.ex-small').open", false);
  await click(".ex-small summary");
  await tags();
  await sleep(200);
  await is("more labels arrive: the word and the small print stay open", `${PRESSED}+document.querySelector('.ex-small').open`, "Haus,Haustür,Bestellung,Ärztin,Schlüsselbein*true");
  // Headings are bigger than what stands below them.
  await is("sizes", "['h1','.panel h2','.ex-three h2','.ex-word b','.ex-stage p','.ex-three p'].map(x=>parseFloat(getComputedStyle(document.querySelector('.exam-info '+x)).fontSize)).join()", "28,20,17,17,16,15");
  await d.ev("scrollTo(0,0)");
  await click("#nav [data-view=exams]");
  check("clicked again: still there", await until(d, SEEN));
  // The button: All words, only the list, whatever was filtered before. Back returns here.
  await click("#tab-words");
  await tick(d, "heard", "2");
  await d.ev("{const q=document.getElementById('q');q.value='zzz';q.dispatchEvent(new Event('input',{bubbles:true}))}");
  await d.ev("location.hash='exams'");
  await until(d, SEEN);
  await click("[data-exam-go]");
  await is("the button opens All words", VIEW, "words");
  await is("only the list, no other filter", BUTTON, ONLY);
  await is("the search is empty", "document.getElementById('q').value", "");
  await is("only solid labels", TAGS, "Q1,Q2");
  await d.ev("history.back()");
  check("Back: this page again", await until(d, SEEN));
  await d.ev("location.hash='words'");
  await click("#filterOff");
  await d.ev("location.hash='exams'");
  await until(d, SEEN);
  await click("#nav [data-view=levels]");
  await is("How word levels work", VIEW, "levels");
  check("starts at the top, nothing about exams", await until(d, "scrollY===0&&!!document.querySelector('#pageLevels .ladder')&&!document.querySelector('.exam-info')"));
  await d.ev("history.back()");
  check("Back: the exam words again", await until(d, SEEN));

  // Spanish: no switch, no entry.
  await click("#tab-words");
  await tick(d, "exam", "list");
  await lang("es");
  await is("Spanish: the filter lets go", BUTTON, "Filter");
  await is("Spanish: no entry", ENTRY, false);
  await click("#filterBtn");
  check("Spanish: no switch", await d.ev(`!document.querySelector('[data-field=exam]')&&!${SWITCH}`));
  await click("#filterBtn");
  await lang("de");
  await is("German again: the entry is back", ENTRY, true);

  // Three languages, narrow and dark.
  await d.ev("LombAppearance.set('dark')");
  for (const [l, name, only, none, est] of [["de", "Prüfungswörter", "Nur Wörter von der offiziellen Liste", "Ohne Prüfungsangabe", "Q2 gesch."], ["es", "Palabras de examen", "Solo palabras de la lista oficial", "Sin etiqueta de examen", "Q2 est."], ["en", "Exam words", ONLY, "No exam label", "Q2 est."]]) {
    await setSettings(pop, { nativeLang: l });
    await is(l + ": the entry", "document.querySelector('#nav [data-view=exams] span').textContent", name);
    check(l + ": the column", await until(d, `${TAGS}.includes('${est}')`));
    for (const w of [1100, 390]) {
      await size(w);
      await tick(d, "exam");
      await is(`${l}, ${w}: the menu`, fieldValues, [only, "Q1", "Q2", none].join("|"));
      check(`${l}, ${w}: the menu fits`, await d.ev("(()=>{const m=document.getElementById('filterMenu');return m.scrollWidth<=m.clientWidth&&[...m.querySelectorAll('label,button')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})})()"));
      await shot(`exam-menu-${l}-${w}`);
      await click("#filterBtn");
    }
    await d.ev("location.hash='exams'");
    check(l + ", phone: the page opens at the exam words", await until(d, SEEN));
    check(l + ", phone: nothing sticks out", await d.ev("(()=>{const s=document.querySelector('.exam-info');return s.scrollWidth<=s.clientWidth+1&&s.getBoundingClientRect().right<=innerWidth})()"));
    for (const w of ["Haustür", "Schlüsselbein"]) {
      await click(`[data-exam="${w}"]`);
      check(`${l}, phone: ${w} fits`, await d.ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.ex-word')].every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})"));
      check(`${l}, phone: ${w}: the sign stays next to the word`, await d.ev("(([a,b])=>{const s=a.getBoundingClientRect(),w=b.getBoundingClientRect();return s.right<=w.left&&s.top>=w.top&&s.bottom<=w.bottom})(document.querySelector('.ex-to').children)"));
      await shot(`exam-${w === "Haustür" ? "two" : "not"}-${l}-390`);
    }
    await shot(`exam-page-${l}-390`);
    await size(1100);
    await d.ev("location.hash='words'");
  }

  // The filter is gone after a reload, like every filter, and a link to the exam words waits for the data.
  await tick(d, "exam", "list");
  await d.ev("window.old=1;location.hash='exams';location.reload()");
  await until(d, "!window.old&&!!document.querySelector('#pageLevels .panel')");
  await sleep(300);
  await is("reloaded: no filter", BUTTON, "Filter");
  await tags();
  check("the link waits for the data", await until(d, SEEN));
}
