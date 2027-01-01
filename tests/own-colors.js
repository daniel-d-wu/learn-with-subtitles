// The user's own colors (extension/core/colors.js, since v0.74.0): picked on the page Modes, seen on the video, in the sidebar, in the box, in
// the popup and on every page of My Words, light and dark. German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
await import("../extension/core/colors.js");
const { COLORS, HIGHLIGHTS, GENDERS: ALL, LETTERS, colorOf } = globalThis.LombColors, HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
const LINES = { de: ["Die Küche, der Garten und das Haus, die Leute.", "Er freut sich auf den Sommer."], es: ["La casa y el puente.", "Me acuerdo del puente."] };
export const german = (ctx) => ownColors(ctx, "de");
export const spanish = (ctx) => ownColors(ctx, "es");
async function ownColors({ c, tab, check, until, setSettings, store, pop, focus, popupFor }, lang) {
  const de = lang === "de", T = "2026-12-01T10:00:00.000Z", noun = de ? "Küche" : "casa";
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ [`s:${lang}:${noun.toLowerCase()}`]: { rec: "saved", schema: 4, key: noun.toLowerCase(), text: noun, words: [noun], lang, phrase: false, gender: "f", first_saved: T, last_saved: T, saved_on: "2026-12-01", save_count: 1, short_gloss: "x", cue_text: LINES[lang][0], occurrences: [{ t: T, vid: "x", cue_text: LINES[lang][0] }] } })})`);
  const base = { overlay: true, sidebar: true, nativeLang: "en", mode: "hunt", hunters: 2, myLevel: { de: "2", es: "2" }, askLevel: false, panelFloat: false, colorTheme: null, huntLevels: { [lang]: ["1", "2.1", "2.2"] } };
  const hunt = (hunters, looks = {}) => setSettings(pop, { ...base, hunts: { [lang]: hunters }, looks: { [lang]: looks } });
  await setSettings(pop, { ...base, colors: null, hunts: { [lang]: ["word", "gender"] }, looks: {} });
  const video = async (id, lines) => {
    const page = await tab("https://www.youtube.com/watch?v=" + id);
    const body = JSON.stringify({ events: lines.map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await page.ev(`document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${id}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`);
    await until(page, "document.querySelectorAll('.lomb-row').length===2&&!!document.querySelector('.lomb-ov-main .lomb-w')");
    return page;
  };
  let y = await video(lang + "colors01", LINES[lang]);
  await popupFor(y);
  const p = await tab(HOME + "#modes:" + lang);
  await c.send("Page.enable", {}, p.sessionId);
  await until(p, "!!document.querySelector('#marks .dots')");

  const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;
  const css = (sel, prop = "color") => `(x=>x?getComputedStyle(x).${prop}:'missing')(document.querySelector(${JSON.stringify(sel)}))`;
  const is = async (page, what, js, want) => check(`${lang}, ${what}: wanted ${want}, got ${await page.ev(js)}`, await until(page, `(${js})===${JSON.stringify(want)}`));
  const click = async (sel) => { if (!await until(p, `(x=>x?(x.focus(),x.click(),true):false)(document.querySelector(${JSON.stringify(sel)}))`)) throw Error("nothing to click: " + sel); };
  const colors = async () => (await store(pop, "settings")).colors;
  const kept = async (what, want) => { let got; for (let i = 0; i < 40; i++) { const sorted = (o) => JSON.stringify(Object.entries(o || {}).sort()); got = JSON.stringify(await colors()); if (sorted(await colors()) === sorted(want)) return check(what, true); await sleep(100); } check(`${lang}, ${what}: wanted ${JSON.stringify(want)}, stored ${got}`, false); };
  const dark = async (on) => { await p.ev(`LombAppearance.set('${on ? "dark" : "light"}')`); await y.ev(`document.documentElement.toggleAttribute('dark',${on})`); };
  const shot = async (page, name) => { const dir = Deno.env.get("LOMB_SHOTS"); if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, page.sessionId)).result.data)); };
  const VIDEO = ".lomb-ov-main .lomb-w", ROW = ".lomb-row .lomb-sw", GENDERS = de ? ["m", "f", "n"] : ["m", "f"];
  const toast = "document.getElementById('toast').hidden?'':document.getElementById('toast-msg').textContent";

  // ---------- nothing picked: exactly as before, light and dark ----------
  await is(y, "no variables on YouTube", "document.documentElement.style.getPropertyValue('--lomb-m')", "");
  const usual = { m: ["#2563eb", "#7ab0ff"], f: ["#dc2626", "#ff8a80"], n: ["#15803d", "#5fd38a"] }, strong = { m: ["#1d4ed8", "#94c0ff"], f: ["#b01818", "#ffa8a0"], n: ["#166534", "#5fd38a"] };
  const shade = async (sel, g) => (await y.ev(`!!document.querySelector('${sel}.lomb-hg-${g}')?.matches('.lomb-hunt')`) ? strong : usual)[g];
  for (const on of [false, true]) {
    await dark(on);
    for (const g of GENDERS) {
      await is(y, `before: ${g} on the video, dark ${on}`, css(`${VIDEO}.lomb-hg-${g}`), rgb((await shade(VIDEO, g))[1]));
      await is(y, `before: ${g} in the sidebar, dark ${on}`, css(`${ROW}.lomb-hg-${g}`), rgb((await shade(ROW, g))[+on]));
      await is(p, `before: ${g} on Modes, dark ${on}`, css(`.tints .lomb-hn-${g}`), rgb(usual[g][+on]));
    }
  }
  await dark(false);
  await is(y, "before: the highlight", css(`${VIDEO}.lomb-hunt`, "backgroundColor"), "rgba(255, 204, 0, 0.32)");
  await is(p, "no way back yet", "!!document.querySelector('[data-usual]')", false);
  await is(p, "the articles", "[...document.querySelectorAll('[data-tint]')].map(x=>x.innerText.replace(/\\s+/g,' ')).join('|')", de ? "der Kurs den Kurs · die Kurse|die Küche der Küche · die Küchen|das Haus dem Haus · die Häuser" : "el viaje los viajes|la noticia las noticias");
  await is(p, "one thing to know", "document.querySelector('.hunt-note').textContent", de ? "die Leute has no color: it only exists as a plural, so it has no gender to learn." : "el agua is feminine. It takes el because it starts with a stressed a.");
  await is(p, "six highlights, seven colors and gray", "[...document.querySelectorAll('.dots')].map(x=>x.querySelectorAll('button').length).join()", "6,6,6,8");
  await shot(p, `colors-${lang}`);

  // ---------- the highlight, one color for all levels ----------
  const levels = ["1", "2.1", "2.2"];
  for (const [name, triple] of Object.entries(HIGHLIGHTS).reverse()) {
    for (const x of levels) await click(`[data-dot='hl:${x}:${name}']`);
    await is(y, `highlight ${name}, video`, css(`${VIDEO}.lomb-hunt`, "backgroundColor"), `rgba(${triple}, 0.32)`);
    await is(y, `highlight ${name}, sidebar`, css(`${ROW}.lomb-hunt`, "backgroundColor"), `rgba(${triple}, 0.32)`);
    await is(p, `highlight ${name}, Modes`, css(".hunt-words .lomb-hl-highlight", "backgroundColor"), `rgba(${triple}, 0.38)`);
    await is(pop, `highlight ${name}, popup`, css("#switches .lomb-hl-highlight", "backgroundColor"), `rgba(${triple}, 0.45)`);
    await is(p, `highlight ${name}: chosen, with its name`, "(x=>x.getAttribute('aria-label')+x.title)(document.querySelector('[data-dot^=hl][aria-pressed=true]'))", (name[0].toUpperCase() + name.slice(1)).repeat(2));
  }
  await kept("yellow again: nothing is stored", {});

  // ---------- der, die, das: every color, everywhere, light and dark ----------
  for (const g of GENDERS) {
    await click(`[data-tint=${g}]`);
    await is(p, `${g}: the dots are for it`, "document.querySelector('[data-tint][aria-pressed=true]').dataset.tint+document.querySelector('[data-dot^=\"" + g + ":\"][aria-pressed=true]').dataset.dot", g + g + ":" + colorOf(await store(pop, "settings"), g));
    for (const [name, [day, dayOn, night, nightOn]] of Object.entries(COLORS).filter((x) => x[0] !== "brown")) {
      await click(`[data-dot='${g}:${name}']`);
      await is(p, `${g} ${name}: chosen`, `document.querySelector("[data-dot='${g}:${name}']").getAttribute('aria-pressed')`, "true");
      await is(pop, `${g} ${name} in the popup`, css(`#switches .lomb-hn-${g}`), rgb(day));
      const on = `(x=>x&&x.matches('.lomb-hunt'))`;
      for (const at of [false, true]) {
        await dark(at);
        const [plain, marked] = at ? [night, nightOn] : [day, dayOn];
        for (const [sel, off, high] of [[VIDEO, night, nightOn], [ROW, plain, marked]]) {
          const hit = await y.ev(`${on}(document.querySelector('${sel}.lomb-hg-${g}'))`);
          await is(y, `${g} ${name} in ${sel}, dark ${at}`, css(`${sel}.lomb-hg-${g}`), rgb(hit ? high : off));
        }
        await is(p, `${g} ${name} on Modes, dark ${at}`, css(`.tints .lomb-hn-${g}`), rgb(plain));
      }
      await dark(false);
      const now = await store(pop, "settings"), seen = ALL.map((x) => colorOf(now, x)).filter((x) => x !== "gray");
      check(`${lang}, ${g} ${name}: all different`, new Set(seen).size === seen.length);
    }
  }

  // ---------- a word that only exists as a plural: as any other word ----------
  if (de) {
    const plain = (sel) => `(w=>!!w&&w.matches('.lomb-hg-x')&&getComputedStyle(w).color===getComputedStyle(w.parentElement).color)([...document.querySelectorAll('${sel}')].find(w=>w.textContent.startsWith('Leute')))`;
    for (const on of [true, false]) { await dark(on); for (const sel of [VIDEO, ROW]) await is(y, `die Leute has no color in ${sel}, dark ${on}`, plain(sel), true); }
    await is(p, "nor on Modes", "(x=>getComputedStyle(x).color===getComputedStyle(document.querySelector('.hunt-part h3')).color)(document.querySelector('.hunt-note .lomb-hn-x'))", true);
  }

  // ---------- gray, for more than one ----------
  await click("[data-usual]");
  await p.ev("document.getElementById('toast-msg').textContent=''");                 // what an earlier click said
  for (const g of ["m", "f"]) { await click(`[data-tint=${g}]`); await click(`[data-dot='${g}:gray']`); }
  await kept("two are gray, nobody moved", { m: "gray", f: "gray" });
  await is(p, "nothing to say", toast, "");
  await is(p, "what gray is for", "document.querySelector('[data-hunter=gender] .dots+p').textContent", "Pick gray for a gender you don’t need to see. More than one can be gray.");
  await is(p, "gray has a name", "document.querySelector('[data-dot$=gray]').getAttribute('aria-label')", "Gray");

  // ---------- a swap says so; back to Lomb's colors ----------
  await click("[data-usual]");
  await kept("back", {});
  await is(p, "back: the button is gone, the focus isn't", "!document.querySelector('[data-usual]')&&!!document.activeElement.dataset.tint", true);
  await is(y, "back: the video", css(`${VIDEO}.lomb-hg-m`), rgb((await shade(VIDEO, 'm'))[1]));
  await is(y, "back: no variables", "document.documentElement.style.getPropertyValue('--lomb-m')", "");
  await click("[data-tint=m]");
  await click("[data-dot='m:red']");
  await kept("they swapped", { m: "red", f: "blue" });
  await is(p, "the line", toast, `${de ? "die" : "la"} is blue now, so each color means one thing.`);
  await is(p, "the focus stays possible", "document.querySelector(\"[data-dot='m:red']\").tabIndex", 0);
  const focusOn = (sel) => p.ev(`document.querySelector("${sel}").focus()`);
  await focusOn("[data-dot='m:pink']");
  focus(p);
  await c.send("Target.activateTarget", { targetId: p.targetId });
  for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: " ", code: "Space", windowsVirtualKeyCode: 32, ...(type === "keyDown" ? { text: " " } : {}) }, p.sessionId);
  await kept("with the keyboard", { m: "pink", f: "blue" });
  await is(p, "the keyboard focus stays", "document.activeElement.dataset.dot", "m:pink");

  // The box on hover, and the nouns on My Words.
  await y.ev(`(()=>{const w=[...document.querySelectorAll('${VIDEO}')].find(w=>w.textContent.replace(/\\W+$/,'')==='${noun}');w.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,screenX:7}))})()`);
  await is(y, "the box", css(".lomb-tip .lomb-g-f"), rgb(COLORS.blue[0]));
  await p.ev("location.hash='saved'");
  await p.ev(`(x=>{x.value='${lang}';x.dispatchEvent(new Event('change',{bubbles:true}))})(document.getElementById('lang'))`);
  await is(p, "Saved words", css("#tbl .lomb-g-f"), rgb(COLORS.blue[0]));
  await is(p, "the button der die das", css("#show .lomb-c-m"), rgb(COLORS.pink[0]));
  await dark(true);
  await is(p, "Saved words, dark", css("#tbl .lomb-g-f"), rgb(COLORS.blue[2]));
  await p.ev("location.hash='levels'");
  await is(p, "How word levels work, dark", css("#pageLevels .lomb-c-m"), rgb(COLORS.pink[2]));
  await dark(false);
  await p.ev(`location.hash='modes:${lang}'`);

  // ---------- a color for each verb pattern, next to the colors of the nouns (since v0.86.0) ----------
  const DOTS = "[...new Set([...document.querySelectorAll('[data-dot]')].map(x=>x.dataset.dot.replace(/:[a-z]+$/,'')))].join()";
  await setSettings(pop, { colors: {}, hunters: 3 });
  await setSettings(pop, { hunts: { [lang]: ["verb", "gender"] }, looks: { [lang]: { refl: "color", prep: "color", sep: "color" } } });
  await is(p, "the dots now", DOTS, (de ? "verb:sep," : "") + "verb:refl,verb:prep,m");
  y = await video(lang + "colors02", [...LINES[lang]].reverse());
  const SELF = de ? "freut" : "Me", self = (sel) => `(w=>w?getComputedStyle(w).color:'missing')([...document.querySelectorAll('${sel}.lomb-hc-verb')].find(w=>w.textContent.startsWith('${SELF}')))`;
  await is(y, "verbs and nouns both wear a color", `!!document.querySelector('${ROW}.lomb-hc-verb')&&!!document.querySelector('${ROW}[class*=lomb-hg-]')`, true);
  await is(y, "at first purple for a reflexive verb", self(ROW), rgb(COLORS.purple[0]));
  for (const name of LETTERS) {
    const [day, , night] = COLORS[name];
    await click(`[data-dot='verb:refl:${name}']`);
    await is(y, `reflexive ${name}, video`, self(VIDEO), rgb(night));
    await is(y, `reflexive ${name}, sidebar`, self(ROW), rgb(day));
    await is(p, `reflexive ${name}, Modes`, `(x=>getComputedStyle(x).color)(document.querySelector("[data-look='refl:color']").closest('.hunt-row').querySelector('.lomb-hc-verb'))`, rgb(day));
    await is(p, `reflexive ${name}: verb + preposition keeps its own`, `(x=>getComputedStyle(x).color)(document.querySelector("[data-look='prep:color']").closest('.hunt-row').querySelector('.lomb-hc-verb'))`, rgb(COLORS.turquoise[0]));
    if (!de) await is(pop, `reflexive ${name}, popup`, css("#switches .lomb-hc-verb"), rgb(day));
  }
  await dark(true);
  await is(y, "the last one, dark", self(ROW), rgb(COLORS[LETTERS.at(-1)][2]));
  await dark(false);
  // Settings from before: the one color of all verbs stays.
  await setSettings(pop, { hunters: 2, colors: { verb: "blue" } });
  await is(y, "blue from before stays", self(VIDEO), rgb(COLORS.blue[2]));
  await is(p, "blue is still there to see", "document.querySelectorAll('[data-dot=\"verb:refl:blue\"][aria-pressed=true]').length+'|'+document.querySelectorAll('[data-dot^=\"verb:refl\"]').length", "1|6");
  await click("[data-dot='verb:refl:pink']");
  await is(y, "and changes with a click", self(VIDEO), rgb(COLORS.pink[2]));

  // ---------- a color for each level ----------
  for (const [look, part, cls] of [["highlight", "hl", "lomb-hunt"], ["color", "word", "lomb-hc-word"]]) {
    await setSettings(pop, { hunters: 3, colors: {} });
    await setSettings(pop, { hunts: { [lang]: ["word"] }, looks: { [lang]: { level: look } } });
    await is(p, look + ": dots for each level", DOTS, levels.map((x) => `${part}:${x}`).join() + ",m");
    const seen = (page, sel, prop) => page.ev(`JSON.stringify([...new Set([...document.querySelectorAll('${sel}')].map(x=>getComputedStyle(x).${prop}))])`).then(JSON.parse), prop = look === "highlight" ? "backgroundColor" : "color";
    check(`${lang}, ${look}: one color in the sidebar at first`, (await seen(y, `${ROW}.${cls}`, prop)).length === 1);
    await is(p, look + ": the button", "document.querySelector('[data-same]').textContent", "Give each level its own color");
    await click("[data-same]");
    await is(p, look + ": each row its color", `new Set([...document.querySelectorAll('.hunt-words')].map(x=>getComputedStyle(x.querySelector('i')).${prop})).size`, 3);
    await is(p, look + ": the level buttons wear it", "new Set([...document.querySelectorAll('[data-pick][aria-pressed=true]')].map(x=>getComputedStyle(x).backgroundColor)).size", 3);
    await is(pop, look + ": the menu too", `[...document.querySelectorAll('[data-hunt=word]')].map(x=>x.closest('label').querySelectorAll('.sample i').length).join()`, "3");
    await is(p, look + ": the focus stays", "document.activeElement.dataset.same", "1");
    const want = JSON.parse(await p.ev(`JSON.stringify([...document.querySelectorAll('.hunt-words')].map(x=>x.querySelector('.dots [aria-pressed=true]').dataset.dot.split(':').at(-1)))`));
    await until(y, `new Set([...document.querySelectorAll('${ROW}.${cls}')].map(x=>getComputedStyle(x).${prop})).size>1`);
    for (const [sel, n] of [[VIDEO, 2], [ROW, 0]]) for (const got of await seen(y, `${sel}.${cls}`, prop)) check(`${lang}, ${look}: ${got} in ${sel} is one of ${want}`, want.some((c) => got === (part === "hl" ? `rgba(${HIGHLIGHTS[c]}, 0.32)` : rgb(COLORS[c][n]))));
    await shot(p, `each-${lang}-${look}`);
    await shot(y, `each-${lang}-${look}-video`);
    await click("[data-same]");
    await is(p, look + ": one for all again", `new Set([...document.querySelectorAll('.hunt-words')].map(x=>getComputedStyle(x.querySelector('i')).${prop})).size+document.querySelector('[data-same]').textContent`, "1Give each level its own color");
  }
  await hunt(["word"], { level: "underline" });
  await is(p, "underline: no dots", "document.querySelectorAll('[data-dot^=hl],[data-dot^=word]').length", 0);

  // ---------- the rest of the page ----------
  await is(p, "the level of each pattern", "[...document.querySelectorAll('[data-hunter=verb] .hunt-row small')].map(x=>x.textContent).join()", (de ? "· Level 1," : "") + "· Level 2,· Level 2,· Level 3,· Level 4");
  await is(p, "an easy and a hard verb", "document.querySelector('.hunt-hard').textContent", de ? "easy: anfangen · hard: einschüchtern" : "easy: levantarse · hard: arrepentirse");
  await hunt(["word", "gender"]);
  await setSettings(pop, { colors: { m: "pink" } });
  for (const [l, blue, back] of [["de", "Blau", "Zurück zu Lombs Farben"], ["es", "Azul", "Volver a los colores de Lomb"], ["en", "Blue", "Back to Lomb’s colors"]]) {
    await setSettings(pop, { nativeLang: l });
    await is(p, l + ": the name of a color", "document.querySelector('[data-dot$=blue]').getAttribute('aria-label')", blue);
    await is(p, l + ": the way back", "document.querySelector('[data-usual]').textContent", back);
    for (const w of [1100, 375]) {
      await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 }, p.sessionId);
      check(`${lang}, ${l} ${w}: nothing sticks out`, await until(p, "document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#marks button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})"));
    }
  }
  await dark(true);
  await p.ev("document.querySelector('[data-hunter=gender]').scrollIntoView()");
  await shot(p, `colors-${lang}-phone-dark`);
  await shot(y, `colors-${lang}-video`);
  // An older extension knows no colors per level: no dots.
  await p.ev(`window.postMessage({__lomb:'settings',settings:{canChoose:true,colors:{},nativeLang:'en',myLevel:{${lang}:'2'},hunts:{${lang}:['word']},looks:{},huntLevels:{}}},location.origin)`);
  await is(p, "an older extension: no dots", "document.querySelectorAll('#marks [data-look]').length>0&&!document.querySelector('.dots,[data-tint],[data-usual]')&&document.querySelectorAll('.tints > div').length===" + (de ? 3 : 2) + "", true);
}
