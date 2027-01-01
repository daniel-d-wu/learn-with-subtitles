// A saved phrase shows its translation (since v0.81.0), with a stand-in for our server on this computer (tests/translate.js).
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
const MT = { en: "machine-translated", de: "maschinell übersetzt", es: "traducción automática" };
const NOTE = {
  en: "Lomb translates the phrases you save. Only the phrase is sent, and nothing is stored there.",
  de: "Lomb übersetzt die Wendungen, die du speicherst. Nur die Wendung wird gesendet, und dort wird nichts gespeichert.",
  es: "Lomb traduce las frases que guardas. Solo se envía la frase guardada, y allí no se guarda nada.",
};
const T = "2026-12-01T10:02:00.000Z";
const old = (lang, text, more = {}) => ({
  rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang, phrase: true, short_gloss: "", gloss: null, save_count: 1, first_saved: T, last_saved: T, saved_on: "2026-12-01",
  cue_text: `Secret line with ${text}.`, title: "Secret title", vid: "secretVid01", occurrences: [{ t: T, vid: "secretVid01", vt: 1, title: "Secret title", cue_text: `Secret line with ${text}.` }], ...more,
});
export default async function phrases({ c, pop, tab, until, store, setSettings, check, focus, inbox }) {
  const put = (x) => pop.ev(`chrome.storage.local.set(${JSON.stringify(x)})`);
  const rec = (lang, text) => store(pop, `s:${lang}:${text.toLowerCase()}`);
  const wait = async (what, ms = 12000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await what()) return true;
    return false;
  };
  const only = (from, to, text) => (x) => JSON.stringify(Object.entries(x).sort()) === JSON.stringify([["from", from], ["text", text], ["to", to]]);
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const click = async (p, sel, modifiers = 0) => {
    const where = () => p.ev(`(()=>{const x=${sel};if(!x)return null;x.scrollIntoView({block:'nearest'});const r=x.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    // The word box above the lines grows when its meaning arrives: wait until the word stays where it is, like a person does.
    // The mouse waits beside the lines: resting on a word it would open that word's box over the others.
    await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5, button: "none" }, p.sessionId);
    let at = await where();
    for (let i = 0, same = 0; at && same < 3 && i < 60; i++) { await sleep(60); const now = await where(); same = String(now) === String(at) ? same + 1 : 0; at = now; }
    if (!at) throw Error("nothing to click: " + sel);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await c.send("Input.dispatchMouseEvent", { type, modifiers, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }, p.sessionId);
    }
    await sleep(200);
  };
  // Picks words in the sidebar with Shift and saves them.
  const save = async (y, text) => {
    for (const w of text.split(" ")) await click(y, `[...document.querySelectorAll('.lomb-row .lomb-sw')].find(x=>x.textContent==='${w}')`, 8);
    // The box is drawn again when the dictionary has answered , and a click right after it opened doesn't count (boxJustOpened).
    const BTN = "document.querySelector('[data-spick=save]')";
    if (!await until(y, `document.querySelector('.lomb-selbox')?.innerText.includes(${JSON.stringify(text)})&&!!${BTN}&&!${BTN}.disabled`)) throw Error("no Save for " + text);
    await sleep(800);
    await click(y, BTN);
    if (!await wait(() => rec(y.lang, text))) throw Error("not saved: " + text);
  };
  const video = async (lang, name) => {
    const y = await tab("https://www.youtube.com/watch?v=" + lang + name);
    await until(y, "document.querySelectorAll('.lomb-row').length>3");
    await y.ev("document.querySelector('video').muted=true;document.querySelector('video').pause()");
    y.lang = lang;
    return y;
  };
  // An open My Words page asks too when the language changes: closed after each step.
  const close = (d) => c.send("Target.closeTarget", { targetId: d.targetId });
  const row = (text) => `[...document.querySelectorAll('#tbl tbody tr')].find(r=>r.querySelector('.w')?.textContent.includes('${text}'))?.querySelector('.mean')`;
  const my = async (lang, hash = "phrases") => {
    const d = await tab(HOME + "#" + hash);
    await until(d, "!document.getElementById('app').hidden");
    await d.ev(`{const x=document.getElementById('lang');if(x.value!=='${lang}'){x.value='${lang}';x.dispatchEvent(new Event('change',{bubbles:true}))}}`);
    return d;
  };
  const user = (native) => setSettings(pop, { nativeLang: native, mode: "standard", askLang: false, askLevel: false, askHunt: false, myLevel: { de: "3", es: "3" } });

  // ---------- saving while watching ----------
  for (const [native, lang, text, second] of [["en", "de", "überraschend lang", "essen wir"], ["es", "de", "Rezensionen im", "lesen Rezensionen"], ["en", "es", "cruza el río", "coche cruza"], ["de", "es", "es sorprendente", "parece precioso"]]) {
    const name = `${lang} video, user speaks ${native}: `;
    await user(native);
    inbox.asked.length = 0; inbox.mode = "ok"; inbox.wait = 0;
    const y = await video(lang, "phr" + native);
    await save(y, text);
    check(name + "translated", await wait(async () => (await rec(lang, text)).meanings?.[native]?.src === "mt"));
    check(name + "only the phrase and the languages are sent, once " + JSON.stringify(inbox.asked), inbox.asked.length === 1 && only(lang, native, text)(inbox.asked[0]));
    check(name + "nothing new while watching", !(await y.ev("/Answer/.test(document.body.innerText)")));
    // Deleted before the answer comes.
    inbox.wait = 1500;
    await save(y, second);
    await wait(() => inbox.asked.length === 2);
    await pop.ev(`chrome.storage.local.remove(${JSON.stringify(`s:${lang}:${second.toLowerCase()}`)})`);
    await sleep(2200);
    check(name + "deleted before the answer: it stays deleted", inbox.asked.length === 2 && !(await rec(lang, second)));
    inbox.wait = 0;
    const d = await my(lang);
    const shown = `Answer 1 <b>& more</b> ${MT[native]}`;
    check(name + "My Words: in one line, as text, with the small sign", await until(d, `${row(text)}?.textContent===${JSON.stringify(shown)}&&!${row(text)}.querySelector('li,b')`));
    check(name + "opened again: not asked again", inbox.asked.length === 2);
    check(name + "the line at the top", await d.ev(`!document.getElementById('phraseNote').hidden&&document.querySelector('#phraseNote span').textContent===${JSON.stringify(NOTE[native])}`));
    await d.ev("window.__csv='';{const B=window.Blob;window.Blob=function(p,o){window.__csv+=p.join('');return new B(p,o)}}HTMLAnchorElement.prototype.click=function(){}");
    await d.ev("document.getElementById('csv').click()");
    const csv = await d.ev("window.__csv");
    check(name + "in the CSV, with its source " + csv.slice(0, 400), csv.split("\n").some((l) => l.includes(text) && l.includes("Answer 1") && new RegExp(`"?${native}"?,"?mt"?`).test(l)));
    await shot(d, `phrases-${lang}-${native}`);
    await close(d);
  }

  // ---------- nothing is sent ----------
  await user("de");
  inbox.asked.length = 0;
  const own = await video("de", "phrown");
  await save(own, "Flug buchen");
  await sleep(1500);
  const ownPage = await my("de");
  await until(ownPage, `!!${row("Flug buchen")}`);
  await sleep(1000);
  check("the user's language is the video's: nothing is sent, no line", !inbox.asked.length && await ownPage.ev("document.getElementById('phraseNote').hidden"));
  await close(ownPage);

  // ---------- offline, today's limit ----------
  await user("en");
  for (const [mode, text] of [["503", "im Garten"], ["429", "Hotel finden"]]) {
    inbox.asked.length = 0; inbox.mode = mode;
    const y = await video("de", "phroff" + mode);
    await save(y, text);
    await wait(() => inbox.asked.length === 1);
    await sleep(500);
    const r = await rec("de", text);
    check(mode + ": asked once, the phrase stays without a meaning " + JSON.stringify([inbox.asked, r, await store(pop, "phraseTr")]), inbox.asked.length === 1 && r && !r.meanings);
  }
  const count = await store(pop, "translateCount");
  await put({ translateCount: { day: count.day, n: 100 } });
  inbox.asked.length = 0; inbox.mode = "ok";
  const full = await video("de", "phrfull");
  await save(full, "ist lang");
  await sleep(1200);
  check("today's 100 are used up: nothing is sent, nothing is said", !inbox.asked.length && !(await rec("de", "ist lang")).meanings);
  const quiet = await my("de");
  check("the cells are empty, without an error message", await until(quiet, `['im Garten','Hotel finden','ist lang'].every(t=>[...document.querySelectorAll('#tbl tbody tr')].some(r=>r.querySelector('.w').textContent.includes(t)&&r.querySelector('.mean').textContent===''))`));
  await sleep(1500);
  // Flug buchen was saved with another language chosen, so it is an old one now.
  check("the ones tried are not tried again the same day " + JSON.stringify(inbox.asked), inbox.asked.every((x) => !/Garten|Hotel|ist lang/.test(x.text)));
  await close(quiet);

  // ---------- another day: old phrases ----------
  await put({
    translateCount: { day: "2026-12-23", n: 100 }, phraseTr: { day: "2026-12-23", old: 20, tried: [] },
    "s:de:ab und wann": old("de", "ab und wann"), "s:de:auf der hut": old("de", "auf der Hut", { short_gloss: "careful; on guard" }), "s:es:de vez en nada": old("es", "de vez en nada"),
  });
  inbox.asked.length = 0;
  const words = await my("de", "words");
  await sleep(1500);
  check("another page asks for nothing", !inbox.asked.length);
  await words.ev("location.hash='phrases'");
  check("the old ones and the ones without an answer get theirs", await until(words, `['ab und wann','im Garten','Hotel finden','ist lang'].every(t=>[...document.querySelectorAll('#tbl tbody tr')].some(r=>r.querySelector('.w').textContent.includes(t)&&/Answer/.test(r.querySelector('.mean').textContent)))`, 30000));
  check("each once, only the phrase " + JSON.stringify(inbox.asked), new Set(inbox.asked.map((x) => x.text)).size === inbox.asked.length && inbox.asked.every((x) => only("de", "en", x.text)(x)) && !/Secret/.test(JSON.stringify(inbox.asked)));
  check("the dictionary's meaning wins", await words.ev(`${row("auf der Hut")}.textContent==='careful; on guard'`));
  check("the count holds no text", !/wann|Garten|Hotel/.test(JSON.stringify(await store(pop, "phraseTr"))));

  // ---------- the line is closed ----------
  await click(words, "document.getElementById('phraseNoteX')");
  check("closed", await words.ev("document.getElementById('phraseNote').hidden"));
  const again = await my("es");
  check("Spanish: its old one too", await until(again, `/Answer/.test(${row("de vez en nada")}?.textContent)`, 15000));
  check("it stays closed", await again.ev("document.getElementById('phraseNote').hidden"));
}
