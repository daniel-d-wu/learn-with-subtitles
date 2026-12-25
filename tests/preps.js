// Verbs with their preposition (since v0.50.0): the box says "Needs: auf + accusative", Verb Hunter underlines both, Save keeps the word,
// My Words says the same in an opened word.
import { sleep } from "./chrome.js";
export default async function preps({ tab, check, until, setSettings, store, pop, focus }) {
  const base = { overlay: true, sidebar: true, hoverDict: true, myLevel: { de: "1", es: "1" }, askLevel: false };
  const set = (nativeLang, more = {}) => setSettings(pop, { ...base, mode: "standard", nativeLang, ...more });
  await set("en");
  const LINES = {
    de: ["Ich warte auf den Bus.", "Ich warte auf dem Bahnhof.", "Du kannst dich auf mich verlassen.", "Ich ziehe mich in der Küche um.", "Das hängt vom Wetter ab."],
    es: ["Ayer soñé con el mar.", "Voy a casa."],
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
  async function shows(page, [sel, event, tip], line, wi, needs, lit) {
    await page.ev(`for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`);
    await until(page, "!document.querySelector('.lomb-ov .lomb-tip')", 2000);
    await page.ev(`document.querySelector("video").currentTime=${line * 3 + 1}`);
    const at = sel === VIDEO[0] ? `document.querySelector('.lomb-ov-main[data-cue="${line}"] .lomb-w[data-wi="${wi}"]')` : `document.querySelector('.lomb-row[data-i="${line}"] .lomb-sw[data-wi="${wi}"]')`;
    check(`${sel} ${line}/${wi} is there`, await until(page, `!!${at}`));
    await sleep(150);
    await page.ev(`${at}.dispatchEvent(new MouseEvent('${event}',{bubbles:true,screenX:${++moved}}))`);
    const js = `(document.querySelector('${tip} .lomb-use')?(document.querySelector('${tip} .lomb-needs')?.textContent||'-')+' | '+[...document.querySelectorAll('${sel}.lomb-verb-pair')].map(w=>w.textContent).join(' '):'')`;
    const good = await until(page, `${js}===${JSON.stringify(needs + " | " + lit)}`);
    check(`${sel}: "${needs} | ${lit}", but: "${await page.ev(js)}"`, good);
    return tip;
  }
  const y = await open("de", "deprep1");
  for (const where of [VIDEO, SIDE]) {
    await shows(y, where, 0, 1, "Needs: auf + accusative", "warte auf");
    await shows(y, where, 1, 1, "Needs: auf + accusative", "");                 // where, not what for: said, but nothing lights up
    await shows(y, where, 2, 5, "Needs: auf + accusative", "dich auf verlassen");
    await shows(y, where, 3, 1, "-", "ziehe mich um");
    await shows(y, where, 4, 1, "Needs: von + dative", "hängt vom ab");
    await shows(y, where, 0, 4, "-", "");                                       // a noun
  }
  const tip = await shows(y, VIDEO, 0, 1, "Needs: auf + accusative", "warte auf");
  await y.ev(`document.querySelector('${tip} [data-save]').click()`);
  await until(y, `document.querySelector('${tip} [data-save]').textContent.includes('★')`);
  const saved = JSON.parse(await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.values(x)))")).filter((r) => r && r.rec === "saved");
  check("Save keeps the word alone", saved.length === 1 && saved[0].text === "warte" && !JSON.stringify(saved).includes("Needs") && !Object.hasOwn(saved[0], "needs"));
  const e = await open("es", "esprep1");
  await shows(e, VIDEO, 0, 1, "Needs: con", "soñé con");
  await shows(e, VIDEO, 1, 0, "-", "");

  // Verb Hunter: the verb with its preposition; the other prepositions stay plain. All switches together too.
  const line = (i, cls) => `[...document.querySelectorAll('.lomb-row[data-i="${i}"] .lomb-sw')].filter(w=>w.matches('${cls}')).map(w=>w.textContent).join(' ')`;
  const cls = ".lomb-hv";
  for (const hunts of [["verb"], ["word", "gender", "verb", "saved"]]) {
    await set("en", { mode: "hunt", hunts: { de: hunts } });
    for (const [i, want] of [[0, "warte auf"], [1, ""], [2, "dich auf verlassen"], [3, "ziehe mich um"], [4, "hängt vom ab"]]) {
      const js = line(i, cls);
      const good = await until(y, `${js}===${JSON.stringify(want)}`);
      check(`${hunts}: line ${i} "${want}", but: "${await y.ev(js)}"`, good);
    }
  }
  await set("en", { mode: "hunt", hunts: { de: ["word", "gender"] } });
  check("Verb Hunter off: no underline", await until(y, `${line(0, cls)}===''`));

  // The texts in the user's language.
  for (const [lang, de, es] of [["de", "Braucht: auf + Akkusativ", "Braucht: con"], ["es", "Necesita: auf + acusativo", "Necesita: con"]]) {
    await set(lang);
    await shows(await open("de", "deprep" + lang), VIDEO, 0, 1, de, "warte auf");
    await shows(await open("es", "esprep" + lang), VIDEO, 0, 1, es, "soñé con");
  }
  await set("en");

  // No dotted line under single words with a slang meaning (removed in v0.52.1); expressions of several words are still found.
  LINES.de = ["Ich gehe durch den Park.", "Das macht Spaß im Leben.", "Sie weiß es."];
  LINES.es = ["Qué guay es la casa.", "Voy a casa."];
  for (const lang of ["de", "es"]) {
    const p = await open(lang, lang + "plain1");
    const row = "document.querySelector('.lomb-row .lomb-sw')", tip = "(document.querySelector('.lomb-stats')?.title||'')";
    check(`${lang}: the list of expressions is there`, await until(p, `!!${row}&&/Expression list: [\\d,]+ entries \\([\\d,]+ multi-word\\)$/.test(${tip})`));
    const marked = await p.ev("[...document.querySelectorAll('.lomb-sw')].filter(w=>w.title||getComputedStyle(w).textDecorationLine!=='none').map(w=>w.textContent).join()");
    check(`${lang}: no line under single words, but: "${marked}"`, marked === "");
  }

  // My Words: the opened word says it too.
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  focus(d);
  await until(d, "!document.getElementById('app').hidden");
  await d.ev("document.getElementById('tab-saved').click()");
  await until(d, "document.querySelectorAll('#tbl tr.opens').length===1");
  await d.ev("document.querySelector('#tbl tr.opens [data-open]').click()");
  const gram = "document.querySelector('.fam .fam-gram')?.textContent||''";
  check(`My Words says it, but: "${await d.ev(gram)}"`, await until(d, `(${gram}).includes('Needs: auf + accusative')`));
}
