// Level Hunter's levels (core/hunters.js levelsOf, since v0.63.0): ten buttons in the menu, as many as the user likes. Before a pick the
// user's own level and the next one. German and Spanish, one made-up sentence with a word of each level.
import { sleep } from "./chrome.js";
export default async function pickLevels({ c, tab, check, until, setSettings, store, pop, focus, exposures }) {
  const ALL = ["1", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2", "5.3"];
  const WORDS = {
    de: ["Zwiebel", "Brücke", "Wolke", "Hafen", "Geduld", "Zaun", "Lappen", "Pinsel", "Besen", "Pfütze"],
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
    const click = (sel) => p.ev(`(()=>{const x=document.querySelector(${JSON.stringify(sel)});x.focus();x.click()})()`);
    // Which of the ten words are marked, as their levels.
    const MARKED = `(w=>[...document.querySelectorAll('.lomb-row .lomb-sw')].filter(x=>w.includes(x.textContent)&&x.matches('.lomb-hunt,.lomb-hc-word,.lomb-hv')).map(x=>${JSON.stringify(ALL)}[w.indexOf(x.textContent)]).join())(${JSON.stringify(WORDS[lang])})`;
    const PICKED = "[...document.querySelectorAll('[data-pick][aria-pressed=true]')].map(x=>x.dataset.pick).join()", BACK = "!!document.querySelector('[data-mine]')", OWN = "[...document.querySelectorAll('[data-pick].own')].map(x=>x.dataset.pick).join()";
    const ON = "document.querySelector('[data-hunt=word]').getAttribute('aria-checked')";
    const both = async (what, want) => { await has(what + ", buttons", PICKED, want); await has(what + ", words", MARKED, want); };
    await has("before a pick, words", MARKED, "3.1,3.2");
    await click(".lomb-modes [data-mode=hunt]");
    await click("[data-open=word]");
    await both("before a pick", "3.1,3.2");
    await has("ten buttons in two rows", "[...document.querySelectorAll('[data-pick]')].map(x=>x.dataset.pick).join()+'|'+new Set([...document.querySelectorAll('[data-pick]')].map(x=>x.getBoundingClientRect().top)).size", ALL.join() + "|2");
    await has("a ring around the own level, no way back yet", `${OWN}+${BACK}`, "3.1false");
    for (const [level, want] of [["3.2", "3.2,4.1"], ["5.3", "5.3"], ["1", "1,2.1"], ["3.1", "3.1,3.2"]]) {
      await set({ myLevel: { de: level, es: level } });
      await both("follows a new level, " + level, want);
    }
    await click("[data-pick='5.1']");
    await both("one more", "3.1,3.2,5.1");
    check(lang + ": the button keeps the focus", await p.ev("document.activeElement.dataset.pick==='5.1'"));
    await shot(p, "pick-" + lang);
    await p.ev("document.documentElement.setAttribute('dark','')");
    await shot(p, "pick-dark-" + lang);
    await p.ev("document.documentElement.removeAttribute('dark')");
    await setSettings(pop, { myLevel: { de: "4.1", es: "4.1" } });
    await has("the ring moves", OWN, "4.1");
    await both("after a pick a new level changes nothing", "3.1,3.2,5.1");
    await click("[data-mine]");
    await both("back to my level", "4.1,4.2");
    await has("the way back is gone", BACK, false);
    // Each level alone.
    await click("[data-pick='4.2']");
    for (const [i, x] of ALL.entries()) {
      if (x === "4.1") { await both("only 4.1", "4.1"); continue; }
      const before = await p.ev(PICKED);
      await click(`[data-pick='${x}']`);
      await until(p, `${PICKED}.includes('${x}')`);
      await click(`[data-pick='${before}']`);
      await both("only " + x, x);
      if (ALL[i + 1] === "4.1") { await click("[data-pick='4.1']"); await until(p, `${PICKED}.includes('4.1')`); await click(`[data-pick='${x}']`); }
    }
    // The last one out: off. On again: my level and the next one.
    await click("[data-pick='5.3']");
    await has("the last one out", ON, "false");
    await has("nothing is marked", MARKED, "");
    await click("[data-hunt=word]");
    await both("on again", "4.1,4.2");
    await click("[data-pick='1']");
    await click("[data-hunt=word]");
    await has("off", MARKED, "");
    if (!await p.ev("!!document.querySelector('[data-pick]')")) await click("[data-open=word]");
    await has("off, nothing looks picked", PICKED, "");
    await click("[data-hunt=word]");
    await both("on, the picks are back", "1,4.1,4.2");
    await click("[data-look='level:underline']");
    await has("one look for all of them", `(w=>[...document.querySelectorAll('.lomb-row .lomb-sw')].filter(x=>w.includes(x.textContent)&&x.matches('.lomb-hv:not(.lomb-hunt)')).length)(${JSON.stringify(WORDS[lang])})`, 3);
    const other = lang === "de" ? "es" : "de", kept = (await store(pop, "settings")).huntLevels;
    check(lang + ": the other language is untouched", JSON.stringify(kept[lang]) === '["1","4.1","4.2"]' && !kept[other]);
    // No level in Settings: ten buttons, no ring; the first pick is enough.
    await set({ myLevel: {} });
    await has("no level: nothing marked", MARKED, "");
    await has("no level: asks for one, no ring", `document.querySelector('.lomb-hneed').textContent+${OWN}+${PICKED}`, "Pick your level");
    await click("[data-pick='2.2']");
    await both("no level: the first pick", "2.2");
    await has("no level: no way back", BACK, false);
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
    // A narrow sidebar and a wide font: nothing sticks out.
    await set({ huntLevels: { [lang]: ["3.1"] } });
    await p.ev("document.querySelector('#secondary').style.width='300px';document.head.insertAdjacentHTML('beforeend','<style>.lomb-panel,.lomb-panel *{font-family:Verdana!important}</style>')");
    if (!await p.ev("!!document.querySelector('[data-look^=refl]')")) await click("[data-open=verb]");
    for (const native of ["en", "de", "es"]) {
      await setSettings(pop, { nativeLang: native });
      await until(p, `document.querySelector('.lomb-hmany')?.textContent.startsWith(${JSON.stringify({ en: "Pick", de: "Wähle", es: "Elige" }[native])})`);
      check(`${lang}, ${native}: nothing sticks out`, await p.ev("(m=>m.scrollWidth<=m.clientWidth&&[...m.querySelectorAll('.lomb-hbox')].every(b=>[...b.querySelectorAll('*')].every(x=>x.getBoundingClientRect().right<=b.getBoundingClientRect().right+1)))(document.querySelector('.lomb-hunts'))"));
      if (lang === "de") await shot(p, "pick-narrow-" + native);
      if (lang === "de") { await setSettings(pop, { mode: "chill" }); await until(pop, "!document.getElementById('chillNote').hidden"); await shot(pop, "popup-chill-" + native); await shot(p, "bar-" + native); await setSettings(pop, { mode: "hunt" }); await until(p, "!!document.querySelector('.lomb-hunts')"); }
    }
  }
}
