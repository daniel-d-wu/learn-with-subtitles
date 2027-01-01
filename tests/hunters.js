// What the hunters mark on the page (core/hunters.js, since v0.58.0): each concept alone, two hunters that want the same look, the colors on the
// light and the dark page, Chill, and settings from before. The switches themselves: tests/popup.js. German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
export default async function hunters({ c, tab, check, until, setSettings, store, pop, focus, popupFor }) {
  const LINES = {
    de: ["Ich ziehe mich in der Küche um.", "Er freut sich auf den Sommer.", "Sie ruft ihre Mutter an."],
    es: ["Me acuerdo del puente.", "La casa es sorprendente.", "Sueña con el mar."],
  };
  // What each concept marks in the first line.
  const FIRST = {
    de: { sep: "ziehe um", refl: "ziehe mich um", prep: "", gender: "der Küche" },
    es: { refl: "Me acuerdo", prep: "Me acuerdo del", gender: "puente" },
  };
  const base = { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", myLevel: { de: "3", es: "3" }, looks: null, hunt: null, panelFloat: false };
  const set = (more) => setSettings(pop, { ...base, hunters: 2, hunts: { de: [], es: [] }, ...more });
  const open = async (lang, vid) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await page.ev(
      `document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`,
    );
    await until(page, `document.querySelectorAll('.lomb-row').length===${LINES[lang].length}&&!!document.querySelector('.lomb-ov-main .lomb-w')`);
    return page;
  };
  const VIDEO = ".lomb-ov-main .lomb-w", ROW = '.lomb-row[data-i="0"] .lomb-sw';
  const words = (sel, cls) => `[...document.querySelectorAll('${sel}')].filter(w=>w.matches('${cls}')).map(w=>w.textContent).join(' ')`;
  const has = async (p, what, expr, want) =>
    check(`${what}: wanted ${want}, got ${await p.ev(expr)}`, await until(p, `(${expr})===${JSON.stringify(want)}`));
  const both = async (p, what, cls, want) => { for (const sel of [VIDEO, ROW]) await has(p, what, words(sel, cls), want); };
  const press = (h) => pop.ev(`document.querySelector('[data-hunt=${h}]').click()`);
  const on = "[...document.querySelectorAll('[data-hunt]')].filter(x=>x.checked).map(x=>x.dataset.hunt).join()";
  const say = "document.getElementById('moved').textContent";
  const css = (sel, prop) => `getComputedStyle(document.querySelector('${sel}')).${prop}`;

  for (const lang of ["de", "es"]) {
    const verbs = lang === "de" ? ["sep", "refl", "prep"] : ["refl", "prep"];
    await set({});
    const p = await open(lang, lang + "looks1");
    focus(p);
    await popupFor(p);
    await has(pop, lang + ": everything off", on, "");
    await both(p, lang + ": plain subtitles", ".lomb-hunt,.lomb-hv,.lomb-hc-word,.lomb-hc-verb,.lomb-hg-m,.lomb-hg-f,.lomb-hg-n,.lomb-hs", "");
    await press("verb");
    await both(p, lang + ": whole verbs underlined", ".lomb-hv", lang === "de" ? "ziehe mich um" : "Me acuerdo del");
    // Each concept alone, in color.
    for (const v of verbs) {
      await set({ hunts: { de: ["verb"], es: ["verb"] }, looks: { [lang]: Object.fromEntries(verbs.map((x) => [x, x === v ? "color" : null])) } });
      await both(p, `${lang}: only ${v}`, ".lomb-hc-verb", FIRST[lang][v]);
      await both(p, `${lang}: only ${v}`, ".lomb-hv", "");
    }
    // Two looks in one hunter.
    await set({ hunts: { de: ["verb"], es: ["verb"] }, looks: { [lang]: { refl: "color" } } });
    await both(p, lang + ": reflexive in color", ".lomb-hc-verb", FIRST[lang].refl);
    // Nouns wear a color too: theirs are other ones, so the verbs stay (since v0.86.0).
    await press("gender");
    await has(pop, lang + ": Noun on, nothing moves", say, "");
    await both(p, lang + ": the verb stays in color", ".lomb-hc-verb", FIRST[lang].refl);
    await both(p, lang + ": genders", ".lomb-hg-m,.lomb-hg-f,.lomb-hg-n", FIRST[lang].gender);
    // Vocabulary Hunter chose underline before: Verb Hunter goes over to color, next to the nouns.
    await set({ hunts: { de: ["verb", "gender"], es: ["verb", "gender"] }, looks: { [lang]: { level: "underline" } } });
    await press("word");
    await has(pop, lang + ": Verb moves", say, "Verb Hunter moved to Color, so each look means one thing.");
    await has(pop, lang + ": switches", on, "word,verb,gender");
    const st = await store(pop, "settings");
    check(lang + ": the other language is untouched", JSON.stringify(st.hunts[lang === "de" ? "es" : "de"]) === '["verb","gender"]');
    await both(p, lang + ": no underline for verbs", ".lomb-hv", "");

    // Colors on the light and on the dark page; the video always has the light shades.
    for (const [hunter, look, cls, light, dark] of [
      ["verb", { refl: "color" }, ".lomb-hc-verb", "rgb(124, 58, 237)", "rgb(201, 173, 255)"],
      ["word", { level: "color" }, ".lomb-hc-word", "rgb(194, 65, 12)", "rgb(255, 160, 107)"],
    ]) {
      await set({ myLevel: { de: "1", es: "2" }, hunts: { de: [hunter], es: [hunter] }, looks: { de: look, es: look } });
      await until(p, `!!document.querySelector('.lomb-row ${cls}')`);
      await has(p, `${lang}: ${hunter} in color, sidebar`, css(".lomb-row " + cls, "color"), light);
      await has(p, `${lang}: ${hunter} in color, video`, css(".lomb-ov-main " + cls, "color"), dark);
      await p.ev("document.documentElement.setAttribute('dark','')");
      await has(p, `${lang}: ${hunter} in color, dark sidebar`, css(".lomb-row " + cls, "color"), dark);
      await p.ev("document.documentElement.removeAttribute('dark')");
    }

    // Chill and back: nothing of Lomb on the page, in every case, and the same marks afterwards.
    const there = "[...document.querySelectorAll('body [class*=lomb-]')].filter(x=>x.getClientRects().length).length";
    await set({ hunts: { de: ["verb"], es: ["verb"] } });
    for (const more of [{}, { sidebar: false, overlay: false }, { panelFloat: { x: 40, y: 50, w: 300, h: 300 } }]) {
      await set({ ...more, mode: "chill", hunts: { de: ["verb"], es: ["verb"] } });
      await has(p, `${lang}: Chill ${JSON.stringify(more)}: nothing on the page`, there, 0);
      await sleep(700);
      await has(p, `${lang}: Chill ${JSON.stringify(more)}: still nothing`, there, 0);
      await pop.ev("document.querySelector('[data-mode=hunt]').click()");
      await both(p, lang + ": the same marks again", ".lomb-hv", lang === "de" ? "ziehe mich um" : "Me acuerdo del");
    }

    // Settings from before v0.58.0, read by a page that is opened now.
    const old = async (what, settings, mode, hunts) => {
      await setSettings(pop, { ...base, mode: null, hunts: null, hunters: null, ...settings });
      await p.go("https://www.youtube.com/watch?v=" + lang + "old");
      if (mode === "chill") { await has(p, `${lang}: ${what}`, "!document.querySelector('.lomb-panel')&&document.documentElement.classList.contains('lomb-hide-yt')", true); return; }
      await until(p, "!!document.querySelector('.lomb-panel')");
      await popupFor(p);
      await has(pop, `${lang}: ${what}`, on, hunts);
    };
    await old("from Standard", { mode: "standard", hunts: { [lang]: ["word", "gender"] } }, "hunt", "");
    await old("never chosen", {}, "hunt", "");
    await old("from Hunt", { mode: "hunt" }, "hunt", "word");
    await old("from Hunt with a mix", { mode: "hunt", hunts: { [lang]: ["gender", "verb", "saved"] } }, "hunt", "verb,gender,saved");
    await old("from Chill", { mode: "chill" }, "chill");
  }
}
