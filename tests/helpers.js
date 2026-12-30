// werden, würde, haría …: the box says what they do in this line, their verb lights up, and Save keeps only the word (since v0.49.0).
import { sleep } from "./chrome.js";
export default async function helpers({ tab, check, until, setSettings, store, pop }) {
  const set = (nativeLang) => setSettings(pop, { mode: "standard", overlay: true, sidebar: true, hoverDict: true, nativeLang, myLevel: { de: "3", es: "3" } });
  await set("en");
  const LINES = {
    de: ["Sie wird es machen.", "Ich würde es kaufen.", "Er wird müde.", "Er wird es vergessen."],
    es: ["Yo lo haría.", "Podría llover."],
  };
  const open = async (lang, vid) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await page.ev(`document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`);
    return page;
  };
  const VIDEO = [".lomb-ov .lomb-w", "mousemove", ".lomb-ov .lomb-tip"], SIDE = [".lomb-row .lomb-sw", "mouseover", ".lomb-tip-side"];
  let moved = 10;
  async function point(page, [sel, event, tip], line, wi) {
    await page.ev(`for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`);
    await until(page, "!document.querySelector('.lomb-ov .lomb-tip')", 2000);
    await page.ev(`document.querySelector("video").currentTime=${line * 3 + 1}`);
    const at = sel === VIDEO[0] ? `document.querySelector('.lomb-ov-main[data-cue="${line}"] .lomb-w[data-wi="${wi}"]')` : `document.querySelector('.lomb-row[data-i="${line}"] .lomb-sw[data-wi="${wi}"]')`;
    check(`${sel} ${line}/${wi} is there`, await until(page, `!!${at}`));
    await sleep(150);
    await page.ev(`${at}.dispatchEvent(new MouseEvent('${event}',{bubbles:true,screenX:${++moved}}))`);
    return tip;
  }
  async function shows(page, where, line, wi, first, lit) {
    const tip = await point(page, where, line, wi);
    const js = `(document.querySelector('${tip} .lomb-use')?(document.querySelector('${tip} .lomb-here')?.textContent||'-')+' | '+[...document.querySelectorAll('${where[0]}.lomb-verb-pair')].map(w=>w.textContent).join(' '):'')`;
    check(`${where[0]}: "${first} | ${lit}", but: "${await page.ev(js)}"`, await until(page, `${js}===${JSON.stringify(first + " | " + lit)}`));
    return tip;
  }
  const y = await open("de", "dehelp1");
  for (const where of [VIDEO, SIDE]) {
    await shows(y, where, 0, 1, "will do", "wird machen");
    await shows(y, where, 1, 1, "would buy (not real)", "würde kaufen");
    await shows(y, where, 2, 1, "becomes", "");
    await shows(y, where, 3, 1, "-", "");                  // will forget or is forgotten: not clear
    await shows(y, where, 0, 3, "-", "");                  // the verb itself: as before
  }
  const tip = await shows(y, VIDEO, 1, 1, "would buy (not real)", "würde kaufen");
  check("the dictionary's meaning is still there", await y.ev(`document.querySelector('${tip} .lomb-use').textContent.length>3`));
  await y.ev(`document.querySelector('${tip} [data-save]').click()`);
  await until(y, `document.querySelector('${tip} [data-save]').textContent.includes('★')`);
  const saved = JSON.parse(await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.values(x)))")).filter((r) => r && r.rec === "saved");
  check("Save keeps the word alone", saved.length === 1 && saved[0].text === "würde" && !saved[0].verb && !JSON.stringify(saved).includes("would buy"));
  const e = await open("es", "eshelp1");
  await shows(e, VIDEO, 0, 2, "would do; would make", "haría");      // a chain since v0.76.0: tests/verb-chains.js
  await shows(e, VIDEO, 1, 0, "could …", "Podría llover");
  await set("es");
  const y2 = await open("de", "dehelp2");
  await shows(y2, VIDEO, 1, 1, "compraría (no es real)", "würde kaufen");
  await set("en");
}
