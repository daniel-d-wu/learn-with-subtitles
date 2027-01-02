// A word saved from a piece of a long sentence keeps the whole sentence (since v0.95.0). The dictionary gets the whole one too, so a verb over two
// pieces is one verb. My Words shows the sentence, also when the captions are gone. Made-up sentences.
import { sleep } from "./chrome.js";
const LINES = {
  de: ["Meine Tante ruft ihre alte Freundin, die seit Jahren am Meer wohnt und dort arbeitet, heute nach dem Essen noch an.", "Danach trinkt sie einen Tee.", "Der Hund schläft."],
  es: ["Mi vecina, que vive en la casa azul de la esquina, compra pan, fruta y queso en la tienda de la plaza cada mañana.", "Luego toma un café."],
};
const AT = { de: [0.5, 2.3, 4, 7], es: [0.5, 2, 4] };                      // a moment inside each line on screen
export default async function wholeLine({ c, tab, check, until, setSettings, store, pop }) {
  await setSettings(pop, { mode: "standard", overlay: true, sidebar: true, hoverDict: true, nativeLang: "en", askLang: false, askLevel: false, askHunt: false, myLevel: { de: "3", es: "3" } });
  const open = async (lang, vid, lines = lang) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lines].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 2900, segs: [{ utf8 }] })) });
    await page.ev(`document.querySelector("video").muted=true;document.querySelector("video").pause();document.querySelector("video").currentTime=0.5;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`);
    page.lang = lang;
    return page;
  };
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const TIP = "document.querySelector('.lomb-ov .lomb-tip')", SAVE = `${TIP}?.querySelector('[data-save]')`;
  const lit = "[...document.querySelectorAll('.lomb-ov .lomb-verb-pair')].map(w=>w.textContent).join(' ')";
  let moved = 10;
  const point = async (page, line, wi, word) => {
    await page.ev("for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))");
    await until(page, `!${TIP}`, 3000);
    await page.ev(`document.querySelector("video").currentTime=${AT[page.lang][line]}`);
    const at = `document.querySelector('.lomb-ov-main[data-cue="${line}"] .lomb-w[data-wi="${wi}"]')`;
    check(`line ${line}: "${word}" is there`, await until(page, `${at}?.textContent==='${word}'`));
    await sleep(150);
    await page.ev(`${at}.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,screenX:${++moved}}))`);
    check(`"${word}": its box`, await until(page, `!!${TIP}?.querySelector('.lomb-use')?.textContent`));
  };
  const saved = async (key) => {
    for (let i = 0; i < 80; i++) { const r = await store(pop, key); if (r) return r; await sleep(100); }
    return null;
  };
  const save = async (page, key) => {
    await until(page, `${SAVE}?.textContent.includes('☆')`);
    await page.ev(`${SAVE}.click()`);
    return await saved(key);
  };
  const line = (page, i) => page.ev(`[...document.querySelectorAll('.lomb-row[data-i="${i}"] .lomb-sw')].map(x=>x.textContent)`);

  const y = await open("de", "dewhole1");
  // A verb over two pieces.
  await point(y, 0, 2, "ruft");
  check("ruft … | … an is anrufen", await until(y, `${TIP}.textContent.includes('anrufen')&&/call/.test(${TIP}.querySelector('.lomb-use').textContent)`));
  check("one piece on screen: nothing lights up " + await y.ev(lit), await y.ev(`${lit}===''`));
  await shot(y, "whole-video-de");
  const verb = await save(y, "s:de:ruft an|verb"), o = verb?.occurrences[0];
  check("saved as one verb " + JSON.stringify(o), verb?.verb === "anrufen" && o.sentence.text === LINES.de[0] && o.sentence.from === 0 && o.sentence.at.join() === "2,20" && o.at.join() === "2");
  check("the line stays the one on screen", o.cue_text === verb.cue_text && o.cue_text.endsWith("am Meer wohnt"));
  check("★ after saving", await until(y, `${SAVE}?.textContent.includes('★')`));
  await point(y, 1, 8, "an");
  check("the other piece, in the next line: anrufen, ★", await until(y, `${TIP}.textContent.includes('anrufen')&&${SAVE}?.textContent.includes('★')`));
  // A word from the second piece, and one from a sentence that fits on one line.
  await point(y, 1, 2, "arbeitet");
  const mid = (await save(y, "s:de:arbeitet"))?.occurrences[0];
  check("a word from the second piece " + JSON.stringify(mid), mid?.sentence.text === LINES.de[0] && mid.sentence.from === 12 && mid.cue_text.startsWith("und dort arbeitet"));
  await point(y, 2, 4, "Tee");
  const short = (await save(y, "s:de:tee"))?.occurrences[0];
  check("a short sentence: nothing new is stored " + JSON.stringify(short), short?.cue_text === LINES.de[1] && !("sentence" in short));
  // The video stops a moment late: it is already in the next line, the one with the word is still on screen. Only what is on screen counts.
  await y.ev("for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))");
  await until(y, `!${TIP}`, 3000);
  await y.ev(`document.querySelector("video").currentTime=${AT.de[2]}`);
  const DRINKS = `document.querySelector('.lomb-ov-main[data-cue="2"] .lomb-w[data-wi="1"]')`;
  check("the line with trinkt is there", await until(y, `${DRINKS}?.textContent==='trinkt'`));
  await sleep(900);
  await y.ev(`document.querySelector("video").currentTime=6.05;${DRINKS}.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))`);
  check("its box is open, the video is in the next line", await until(y, `${SAVE}?.textContent.includes('☆')&&document.querySelector("video").currentTime>6`));
  const late = (await save(y, "s:de:trinkt"))?.occurrences[0];
  check("saved with the line on screen, not the next one " + JSON.stringify(late), late?.cue_text === LINES.de[1] && late.vt === 3 && late.cue_idx === 2);
  await y.ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  // A phrase over two lines, in the sidebar.
  check("the lines on the side", (await line(y, 0)).at(-1) === "wohnt" && (await line(y, 1))[0] === "und");
  for (const [row, wi] of [[0, 11], [1, 0], [1, 1]]) {
    await y.ev(`document.querySelector('.lomb-row[data-i="${row}"] .lomb-sw[data-wi="${wi}"]').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:true}))`);
    await sleep(250);
  }
  const PICK = "document.querySelector('[data-spick=save]')";
  check("the phrase can be saved", await until(y, `document.querySelector('.lomb-selbox')?.innerText.includes('wohnt und dort')&&!!${PICK}&&!${PICK}.disabled`));
  await sleep(900);
  await y.ev(`${PICK}.click()`);
  const phrase = (await saved("s:de:wohnt und dort"))?.occurrences[0];
  check("a phrase over two lines " + JSON.stringify(phrase), phrase?.sentence?.text === LINES.de[0] && phrase.sentence.from === 0);

  // Another sentence that begins with the same piece: "ruft … zu sich" was not saved, so it gets no star.
  await setSettings(pop, { mode: "hunt", hunters: 2, hunts: { de: ["saved"], es: [] } });
  LINES.twice = [LINES.de[0], LINES.de[0].replace("noch an.", "zu sich."), LINES.de[2]];
  const two = await open("de", "dewhole2", "twice"), RUFT = "[...document.querySelectorAll('.lomb-row .lomb-sw')].filter(w=>w.textContent==='ruft')";
  check("both begin with the same piece", await until(two, `${RUFT}.length===2&&new Set(${RUFT}.map(w=>w.closest('.lomb-x').textContent)).size===1`));
  await point(two, 0, 2, "ruft");
  await save(two, "s:de:ruft an|verb");
  await until(two, `${SAVE}?.textContent.includes('★')`);
  check("★ on the one that was saved", await until(two, `${RUFT}[0].classList.contains('lomb-hs')`));
  await sleep(600);
  check("no ★ on the other one", await two.ev(`!${RUFT}[1].classList.contains('lomb-hs')`));
  await setSettings(pop, { mode: "standard" });

  const e = await open("es", "eswhole1");
  await point(e, 1, 4, "queso");
  const es = (await save(e, "s:es:queso"))?.occurrences[0];
  check("Spanish " + JSON.stringify(es), es?.sentence.text === LINES.es[0] && es.sentence.from === 11 && es.cue_text.startsWith("compra pan"));

  // Saved before v0.95.0 with the next line: the background puts the right one back (core/repair_lines.js, since v0.96.1).
  const wrong = structuredClone(await store(pop, "s:de:trinkt"));
  for (const o of [wrong, wrong.occurrences[0]]) Object.assign(o, { cue_text: LINES.de[2], cue_idx: 3, vt: 6 });
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ "s:de:trinkt": wrong })}).then(()=>{chrome.runtime.sendMessage({type:'fillGenders'},()=>void chrome.runtime.lastError)})`);
  let back = null;
  for (let i = 0; i < 80 && back?.cue_text !== LINES.de[1]; i++) { await sleep(100); back = await store(pop, "s:de:trinkt"); }
  check("a word saved with the next line gets its own line back " + JSON.stringify(back?.occurrences), back?.cue_text === LINES.de[1] && back.occurrences.length === 1 && back.occurrences[0].vt === 3);

  // A row from before, next to the new ones. Then the captions go: the sentence stays.
  const T = "2026-11-02T10:00:00.000Z", old = { rec: "saved", schema: 4, key: "laterne", text: "Laterne", words: ["Laterne"], lang: "de", phrase: false, short_gloss: "lantern", save_count: 1, first_saved: T, last_saved: T, cue_text: "Die Laterne brennt", occurrences: [{ t: T, vid: "old", cue_text: "Die Laterne brennt" }] };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ "s:de:laterne": old })})`);
  await pop.ev("chrome.storage.local.get(null).then(x=>chrome.storage.local.remove(Object.keys(x).filter(k=>/^[tx]:/.test(k))))");
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  await until(d, "document.querySelector('#lang')?.options.length>1");
  for (const [lang, words] of [["de", [["anrufen", LINES.de[0]], ["arbeiten", LINES.de[0]], ["Tee", LINES.de[1]], ["Laterne", "Die Laterne brennt"]]], ["es", [["queso", LINES.es[0]]]]]) {
    await d.ev(`{const l=document.querySelector('#lang');l.value='${lang}';l.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#tab-saved').click()}`);
    for (const [word, text] of words) {
      const row = `[...document.querySelectorAll('#tbl tbody tr')].find(r=>r.querySelector('.w')?.textContent.includes(${JSON.stringify(word)}))`;
      check(`My Words has ${word}`, await until(d, `!!${row}`));
      await d.ev(`if(!${row}.classList.contains('open'))${row}.querySelector('td.date').click()`);
      await sleep(500);
      await d.ev("for(const x of document.querySelectorAll('tr.fam [data-section][aria-expanded=false], .fam [data-section][aria-expanded=false]'))x.click()");
      await sleep(500);
      await shot(d, `whole-mywords-${word}`);
      check(`My Words without captions: the sentence of ${word} ` + (await d.ev("document.querySelector('#tbl').innerText")).slice(0, 700), await until(d, `document.querySelector('#tbl').innerText.replace(/\\s+/g,' ').includes(${JSON.stringify(text)})`));
      await shot(d, `whole-mywords-${word}`);
    }
  }
}
