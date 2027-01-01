// Vocabulary Hunter's levels on the video page (core/hunters.js levelsOf, since v0.63.0): before a pick the user's own level and the next one,
// after it exactly the picked ones. They are picked on My Words (tests/choose-marks.js). One made-up sentence with a word of each level.
import { sleep } from "./chrome.js";
export default async function pickLevels({ c, tab, check, until, setSettings, pop, focus, exposures, popupFor }) {
  const ALL = ["1", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2", "5.3"];
  const WORDS = {
    de: ["Zwiebel", "Brücke", "Wolke", "Hafen", "Geduld", "Mühle", "Anker", "Laterne", "Kompass", "Pfütze"],
    es: ["cocina", "lluvia", "nube", "tesoro", "paciencia", "valla", "tijeras", "charco", "cojín", "regadera"],
  };
  const base = { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", hunters: 2, hunts: { de: ["word"], es: ["word"] }, looks: null, huntLevels: null, hunt: null, panelFloat: false, askLevel: false };
  const set = (more) => setSettings(pop, { ...base, myLevel: { de: "3.1", es: "3.1" }, ...more });
  const shot = async (p, name) => { const dir = Deno.env.get("LOMB_SHOTS"); if (!dir) return; await c.send("Page.bringToFront", {}, p.sessionId); await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data)); };
  for (const lang of ["de", "es"]) {
    await set({});
    const vid = lang + "pick0001", p = await tab("https://www.youtube.com/watch?v=" + vid);
    focus(p);
    const say = async (id) => {
      const lines = WORDS[lang].map((w) => (lang === "de" ? "Schau mal, " : "Mira, ") + w + ".");
      const body = JSON.stringify({ events: lines.map((utf8, i) => ({ tStartMs: i * 1000, dDurationMs: 1000, segs: [{ utf8 }] })) });
      await p.ev(`document.querySelector("video").pause();window.postMessage({__lomb:true,type:"tracks",vid:"${id}",status:"ok",spoken:"${lang}",chosen:{lang:"${lang}",kind:"asr"}},"*");
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${id}&lang=${lang}&kind=asr&fmt=json3",body:${JSON.stringify(body)}},"*")`);
      await until(p, `document.querySelectorAll('.lomb-row').length===10&&document.querySelector('.lomb-row').textContent.includes(${JSON.stringify(WORDS[lang][0])})`);
    };
    await say(vid);
    const has = async (what, expr, want) => check(`${lang}: ${what}: wanted ${want}, got ${await p.ev(expr)}`, await until(p, `(${expr})===${JSON.stringify(want)}`));
    // Which of the ten words are marked, as their levels.
    const MARKED = `(w=>[...document.querySelectorAll('.lomb-row .lomb-sw')].filter(x=>w.includes(x.textContent)&&x.matches('.lomb-hunt,.lomb-hc-word,.lomb-hv')).map(x=>${JSON.stringify(ALL)}[w.indexOf(x.textContent)]).join())(${JSON.stringify(WORDS[lang])})`;
    const pick = (levels, more) => set({ huntLevels: levels && { [lang]: levels }, ...more });
    await has("before a pick", MARKED, "3.1,3.2");
    for (const [level, want] of [["3.2", "3.2,4.1"], ["5.3", "5.3"], ["1", "1,2.1"], ["3.1", "3.1,3.2"]]) {
      await set({ myLevel: { de: level, es: level } });
      await has("follows a new level, " + level, MARKED, want);
    }
    await pick(["3.1", "3.2", "5.1"]);
    await has("one more", MARKED, "3.1,3.2,5.1");
    await shot(p, "pick-" + lang);
    await setSettings(pop, { myLevel: { de: "4.1", es: "4.1" } });
    await sleep(400);
    await has("after a pick a new level changes nothing", MARKED, "3.1,3.2,5.1");
    await pick(null, { myLevel: { de: "4.1", es: "4.1" } });
    await has("back to my level", MARKED, "4.1,4.2");
    for (const x of ALL) { await pick([x]); await has("only " + x, MARKED, x); }
    await pick(["1", "4.1", "4.2"], { hunts: { [lang]: [] } });
    await has("off", MARKED, "");
    await popupFor(p);
    await pop.ev("document.querySelector('[data-hunt=word]').click()");
    await has("on, the picks are back", MARKED, "1,4.1,4.2");
    await pick(["1", "4.1", "4.2"], { looks: { [lang]: { level: "underline" } } });
    await has("one look for all of them", `(w=>[...document.querySelectorAll('.lomb-row .lomb-sw')].filter(x=>w.includes(x.textContent)&&x.matches('.lomb-hv:not(.lomb-hunt)')).length)(${JSON.stringify(WORDS[lang])})`, 3);
    // No level in Settings: nothing, and the first pick is enough.
    await pick(null, { myLevel: {} });
    await has("no level: nothing marked", MARKED, "");
    await pick(["2.2"], { myLevel: {} });
    await has("no level: the first pick", MARKED, "2.2");
    // What a viewing counts as: "hunt" only when the own level was among the marked ones.
    for (const [levels, mode] of [[["5.1"], "standard"], [["3.1", "5.1"], "hunt"], [null, "hunt"]]) {
      await set({ huntLevels: levels && { [lang]: levels } });
      const id = lang + "count" + (levels ? levels.length : 0);
      await p.ev(`history.pushState({}, "", "/watch?v=${id}")`);
      await sleep(900);
      await say(id);
      await p.ev("(v=>{v.currentTime=0;return v.play()})(document.querySelector('video'))");
      await sleep(2500);
      await p.ev("document.querySelector('video').pause()");
      await sleep(700);
      await p.ev("window.dispatchEvent(new Event('pagehide'))");
      await sleep(400);
      const got = (await exposures(pop)).find((x) => x.vid === id);
      check(`${lang}: marking ${levels || "the usual"} at 3.1 counts as ${mode}, got ${got && got.mode}`, !!got && got.mode === mode);
    }

  }
}
