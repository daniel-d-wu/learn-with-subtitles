// "What the marks mean" (since v0.60.0): the link in the popup, the page Modes of My Words in the language of the
// video and the user's looks, and the hover box of a noun that is only a plural. German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function marksMeaning({ c, tab, check, until, setSettings, pop, focus, popupFor }) {
  const LINES = { de: ["Die Leute und die Kinder warten.", "Die Eltern haben Ferien."], es: ["La casa es vieja."] };
  const base = { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", hunters: 2, hunts: { de: ["verb"], es: ["verb"] }, looks: null, myLevel: { de: "3", es: "2" }, panelFloat: false, askLevel: false };
  const open = async (lang, vid) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await page.ev(
      `document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`,
    );
    await until(page, `document.querySelectorAll('.lomb-row').length===${LINES[lang].length}`);
    return page;
  };
  await setSettings(pop, base);
  const links = {};
  for (const lang of ["de", "es"]) {
    const p = await open(lang, lang + "marks001");
    focus(p);
    await popupFor(p);
    check(lang + ": the link in the popup", await until(pop, "document.getElementById('change').textContent==='Change levels and looks in Settings'"));
    links[lang] = await pop.ev("document.getElementById('change').href");
    check(lang + ": it opens a new tab: " + links[lang], links[lang] === HOME + "#marks:" + lang && await pop.ev("document.getElementById('change').target==='_blank'"));
    if (lang === "es") continue;
    // The box: only at nouns without a singular.
    for (const [row, word, want] of [[0, "Leute", true], [0, "Kinder", false], [1, "Eltern", true], [1, "Ferien", true]]) {
      await p.ev(`(()=>{const w=[...document.querySelectorAll('.lomb-row[data-i="${row}"] .lomb-sw')].find(x=>x.textContent==='${word}');const r=w.getBoundingClientRect();
        for(const t of ['pointerover','mouseover','pointermove','mousemove'])w.dispatchEvent(new PointerEvent(t,{bubbles:true,clientX:r.left+3,clientY:r.top+3}))})()`);
      const seen = await until(p, `[...document.querySelectorAll('.lomb-tip-word')].some(x=>x.textContent.startsWith('die ${word}'))`);
      const text = await p.ev(`[...document.querySelectorAll('.lomb-tip-word')].map(x=>x.textContent).find(x=>x.includes('${word}'))||''`);
      check(`${word}: ${text}`, seen && text.includes("only plural, no der/die/das") === want && !/\bpl\.$/.test(text));
    }
  }

  // The page, opened by each link: the right language, also for someone who has no words in it yet.
  for (const lang of ["de", "es"]) {
    await setSettings(pop, { ...base, nativeLang: "en" });
    const d = await tab(links[lang]);
    focus(d);
    const is = async (what, js, want) => check(`${lang} ${what}: ${JSON.stringify(want)}, but: ${JSON.stringify(await d.ev(js))}`, await until(d, `(${js})===${JSON.stringify(want)}`));
    const names = "[...document.querySelectorAll('#marks h3,#marks .hunt-row > div > b,#marks .tints b')].map(x=>x.textContent).join('|')";
    const cls = (x) => `[...document.querySelectorAll('#marks .${x}')].map(x=>x.textContent).join('|')`;
    const size = async (width, dark) => {
      await c.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false }, d.sessionId);
      await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, d.sessionId);
    };
    await size(1100);
    await is("Modes", "[...document.querySelectorAll('#nav [aria-current=page]')].map(x=>x.dataset.view).join()", "modes");
    await is("guide outside Settings", "!!document.querySelector('#pageModes #marks') && document.getElementById('pageSettings').hidden", true);
    await is("video language", "document.querySelector('#modeLangs [aria-pressed=true]').dataset.study", lang);
    await is("the lines", names, lang === "de" ? "Vocabulary Hunter|Verb Hunter|Separable verbs|Reflexive verbs|Verb + preposition|hätte, wäre, könnte|Passive|Article Hunter|der Kurs|die Küche|das Haus|★ Saved words"
      : "Vocabulary Hunter|Verb Hunter|Reflexive verbs|Verb + preposition|sería, podría|Passive|Article Hunter|el viaje|la noticia|★ Saved words");
    await is("my level", "document.querySelector('#marks .own').dataset.pick", lang === "de" ? "3.1" : "2.1");
    check(lang + ": it is in view", await until(d, "(()=>{const r=document.getElementById('marks').getBoundingClientRect();return r.top<innerHeight*.75&&r.bottom>0})()"));
    await is("usual look of verbs", cls("lomb-hl-underline"), lang === "de" ? "ruft|an|freue mich|warten auf|hätte" : "Me levanto|Sueño con");
    await is("genders", cls("lomb-hn-f"), lang === "de" ? "die Küche|der Küche|die Küchen" : "la noticia|las noticias|el agua");
    // The user's looks: at once. An old "No colors" changes nothing (since v0.65.0).
    await setSettings(pop, { ...base, hunts: { [lang]: ["word", "verb"] }, looks: { [lang]: { refl: "color", level: "color" } } });
    await is("reflexive in color", cls("lomb-hc-verb"), lang === "de" ? "freue mich" : "Me levanto");
    await is("level in color", cls("lomb-hc-word"), lang === "de" ? "Mühe|stehlen|lächerlich|einverstanden|aushalten|Brunnen" : "aprovechar|herramienta|confianza|vergüenza|avisar|ventaja");
    check(lang + ": the color is there", await d.ev("getComputedStyle(document.querySelector('#marks .lomb-hc-verb')).color!==getComputedStyle(document.querySelector('#marks')).color"));
    await setSettings(pop, { ...base, colorTheme: "none" });
    await sleep(400);
    await is("an old No colors does no harm", "document.querySelectorAll('#marks [class^=lomb-hn-]').length>3", true);
    for (const [native, title] of [["de", "Wortschatzjagd"], ["es", "Caza de vocabulario"], ["en", "Vocabulary Hunter"]]) {
      await setSettings(pop, { ...base, nativeLang: native });
      await is("the title in " + native, "document.querySelector('#marks .hunt-mode h3').textContent", title);
      // A wide font, as on Linux.
      await d.ev("document.body.style.fontFamily='\"DejaVu Sans\",Verdana,sans-serif'");
      for (const [width, dark] of [[375, true], [760, false], [1100, false]]) {
        await size(width, dark);
        await is("selected language has contrasting colors", "(()=>{const s=getComputedStyle(document.querySelector('#modeLangs [aria-pressed=true]'));return s.color!==s.backgroundColor})()", true);
        await is("both mode titles and descriptions", "[...document.querySelectorAll('.mode-cards h2,.mode-cards p')].filter(e=>e.textContent.trim() && e.textContent!==e.dataset.i18n).length", 4);
        await sleep(150);
        check(`${lang} ${native} ${width}: nothing sticks out`, await d.ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#marks *')].every(x=>x.getBoundingClientRect().right<=innerWidth)"));
        const dir = Deno.env.get("LOMB_SHOTS");
        if (dir) await Deno.writeFile(`${dir}/marks-${lang}-${native}-${width}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, d.sessionId)).result.data));
      }
    }
    // Any other page of My Words is as before.
    await d.ev("location.hash='saved'");
    await is("on to Saved words", "document.getElementById('pageModes').hidden", true);
  }
}
