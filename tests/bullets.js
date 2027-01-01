// Meanings one per line, most common first (since v0.68.0): the boxes on the video and in the sidebar, the clicked word and the tab Saved.
import { sleep } from "./chrome.js";
export default async function bullets({ c, tab, check, until, setSettings, pop, focus }) {
  await setSettings(pop, { mode: "standard", overlay: true, sidebar: true, hoverDict: true, nativeLang: "en", myLevel: { de: "3", es: "3" } });
  const LINES = {
    de: ["Morgen wollen alle abstimmen.", "Das Band liegt dort.", "Die Feuerwehr kommt.", "Der Platz ist leer.", "Die Käsebrücke wackelt."],
    es: ["Hoy llega el piloto.", "Quiero sacar algo.", "La capital es grande."],
  };
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const open = async (lang, vid) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 2500, dDurationMs: 2500, segs: [{ utf8 }] })) });
    await page.ev(`document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`);
    return page;
  };
  let moved = 10;
  const VIDEO = ".lomb-ov .lomb-tip", SIDE = ".lomb-tip-side", BOX = ".lomb-selbox";
  const out = (p) => p.ev(`for(const w of document.querySelectorAll('.lomb-w,.lomb-sw'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`);
  async function point(p, tip, line, word) {
    await out(p);
    await until(p, `!document.querySelector('${tip}')`, 2000);
    await p.ev(`document.querySelector("video").currentTime=${line * 2.5 + 1}`);
    const at = `[...document.querySelectorAll('${tip === VIDEO ? `.lomb-ov-main[data-cue="${line}"] .lomb-w` : `.lomb-row[data-i="${line}"] .lomb-sw`}')].find(w=>w.textContent==='${word}')`;
    check(`${tip}: "${word}" is there`, await until(p, `!!${at}`));
    await sleep(150);
    await p.ev(`${at}.dispatchEvent(new MouseEvent('${tip === VIDEO ? "mousemove" : "mouseover"}',{bubbles:true,screenX:${++moved}}))`);
    return at;
  }
  // Every reading's meanings: a list of bullets, or the one meaning.
  const seen = (tip) => `JSON.stringify([...document.querySelectorAll('${tip} .lomb-use')].map(u=>[...u.querySelectorAll('.lomb-means li')].map(x=>x.textContent)))`;
  const shows = async (p, tip, what, want) => check(`${tip}: ${what}, got ${await p.ev(seen(tip))}`, await until(p, `(${seen(tip)})===${JSON.stringify(JSON.stringify(want))}`));
  const VOTE = ["to vote", "to run something by someone", "to adjust, to match", "(sich) to coordinate, to agree"];
  const inside = `(()=>{const t=document.querySelector('${VIDEO}').getBoundingClientRect(),v=document.querySelector('#movie_player').getBoundingClientRect(),l=document.querySelector('.lomb-ov-main').getBoundingClientRect();return t.top>=v.top-1&&t.bottom<=l.top+1&&t.height>60})()`;
  // 4 px, gray, half way down the first line; the text starts 12 px in.
  const DOTS = (li) => `[...document.querySelectorAll('${li}')].every(x=>{const c=getComputedStyle(x),d=getComputedStyle(x,'::before');return c.paddingLeft==='12px'&&c.listStyleType==='none'&&d.borderTopWidth==='2px'&&d.borderTopColor!==c.color&&Math.abs(parseFloat(d.top)+2-parseFloat(c.lineHeight)/2)<1})`;
  const fits = (tip) => `(()=>{const t=document.querySelector('${tip}');return t.scrollWidth<=t.clientWidth+1})()`;

  const y = await open("de", "debul1");
  focus?.(y);
  for (const tip of [VIDEO, SIDE]) {
    await point(y, tip, 0, "abstimmen");
    await shows(y, tip, "four meanings, four lines", [VOTE]);
    check(`${tip}: nothing is cut off at the side`, await y.ev(fits(tip)));
    check(`${tip}: small dots, level with the first line`, await y.ev(DOTS(`${tip} .lomb-means li`)));
    if (tip === VIDEO) check("the box is in the video and above the line", await y.ev(inside));
    if (tip === VIDEO) check("the four meanings are there without scrolling", await y.ev(`(()=>{const t=document.querySelector('${VIDEO}'),l=[...t.querySelectorAll('li')].at(-1).getBoundingClientRect();return l.bottom<=t.getBoundingClientRect().bottom})()`));
    await shot(y, `de-four-${tip === VIDEO ? "video" : "side"}`);
    await point(y, tip, 2, "Feuerwehr");
    await shows(y, tip, "one meaning has no bullet", [[]]);
    check(`${tip}: the one meaning is there`, await y.ev(`document.querySelector('${tip} .lomb-use').textContent.includes('fire department, firefighters')`));
    await point(y, tip, 1, "Band");
    check(`${tip}: two readings or more, at most two meanings each`, await until(y, `(()=>{const l=JSON.parse(${seen(tip)});return l.length>1&&l.every(x=>x.length<3)&&l.some(x=>x.length===2)})()`));
    await shot(y, `de-readings-${tip === VIDEO ? "video" : "side"}`);
    await point(y, tip, 3, "Platz");
    check(`${tip}: our own correction, one by one`, await until(y, `(JSON.parse(${seen(tip)})[0]||[]).join()==='place,seat'`));
    await point(y, tip, 4, "Käsebrücke");
    check(`${tip}: a compound stays one line`, await until(y, `document.querySelector('${tip} .lomb-use')?.textContent.includes(' + ')&&!document.querySelector('${tip} .lomb-means')`));
  }
  await out(y);
  // The clicked word: everything.
  const band = await point(y, SIDE, 1, "Band");
  await out(y);
  await y.ev(`${band}.click()`);
  check("the clicked word has up to four of each reading", await until(y, `(()=>{const l=JSON.parse(${seen(BOX)});return l.length>1&&l.some(x=>x.length===4)})()`));
  await shot(y, "de-clicked");

  // A small player and wide letters: the box stays in the video, and scrolls.
  await y.ev(`(()=>{const p=document.querySelector('#movie_player'),v=document.querySelector('video');p.style.width=v.style.width='400px';p.style.height=v.style.height='225px';const s=document.createElement('style');s.textContent='.lomb-tip,.lomb-tip *{font-family:Verdana,"Courier New",monospace!important}';document.head.append(s);dispatchEvent(new Event('resize'))})()`);
  await sleep(300);
  await point(y, VIDEO, 0, "abstimmen");
  await shows(y, VIDEO, "small player: the same four lines", [VOTE]);
  check("small player: the box is in the video and above the line", await y.ev(inside));
  check("small player: nothing is cut off at the side", await y.ev(fits(VIDEO)));
  await shot(y, "de-small");
  await out(y);

  // Saved: one line with the first two. A word saved with an older meaning has today's (since v0.75.0), and nothing stored changes.
  const rec = (text, short_gloss) => ({ rec: "saved", schema: 4, key: text.toLowerCase(), text, words: [text], lang: "de", phrase: false, entry: text, short_gloss, gloss: short_gloss, save_count: 1,
    first_saved: "2025-11-02T10:00:00.000Z", last_saved: "2025-11-02T10:00:00.000Z", cue_text: text, occurrences: [{ t: "2025-11-02T10:00:00.000Z", vid: "old", cue_text: text }] });
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ "s:de:abstimmen": rec("abstimmen", "vote; run something by someone"), "s:de:leise": rec("leise", "an older meaning") })})`);
  await y.ev(`[...document.querySelectorAll('.lomb-tabs button')].at(-1).click()`);
  const saved = (k) => `document.querySelector('.lomb-saved-item[data-key*="${k}"] .lomb-saved-gloss')?.textContent`;
  check("Saved: the first two meanings in one line", await until(y, `${saved("abstimmen")}==='to vote; to run something by someone'`));
  check("Saved: today's instead of an older one", await until(y, `${saved("leise")}==='quiet, soft, low; slight, faint'`));
  check("the stored word is as it was", (await pop.ev(`chrome.storage.local.get(['s:de:abstimmen','s:de:leise']).then(x=>x['s:de:abstimmen'].short_gloss+'|'+x['s:de:leise'].short_gloss)`)) === "vote; run something by someone|an older meaning");
  await shot(y, "de-saved");

  const e = await open("es", "esbul1");
  for (const tip of [VIDEO, SIDE]) {
    await point(e, tip, 1, "sacar");
    await shows(e, tip, "Spanish, four meanings", [["to take out, to remove, to pull out", "to get, to obtain", "to take (a photo)", "to release, to put out"]]);
    await point(e, tip, 0, "piloto");
    check(`${tip}: Spanish, two readings`, await until(e, `(JSON.parse(${seen(tip)})[0]||[]).join('|')==='pilot|race car driver'`));
  }
  await shot(e, "es-side");
  await out(e);

  // The meanings in the user's language, from that dictionary.
  for (const [native, lang, line, word] of [["es", "de", 0, "abstimmen"], ["de", "es", 1, "sacar"]]) {
    await setSettings(pop, { nativeLang: native });
    const p = await open(lang, lang + "bul" + native);
    await point(p, VIDEO, line, word);
    check(`${word} in ${native}: own lines, not the English ones`, await until(p, `(()=>{const l=JSON.parse(${seen(VIDEO)})[0]||[];return l.length>1&&!l.some(x=>/^to /.test(x))})()`));
    await shot(p, `${lang}-in-${native}`);
  }
}
