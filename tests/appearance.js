// Settings on My Words: Appearance (since v0.69.0). Like the computer, light or dark, for every page, at once and without a white start.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/", DARK = "rgb(22, 22, 21)", LIGHT = "rgb(247, 247, 245)";
export default async function appearance({ c, tab, check, until, setSettings, pop, focus }) {
  const T = "2026-12-01T10:00:00.000Z";
  const saved = (lang, text, line, more) => ({ rec: "saved", schema: 4, key: text.toLowerCase(), text, words: [text], lang, phrase: false, short_gloss: "x", first_saved: T, last_saved: T, save_count: 1, saved_on: "2026-12-01", cue_text: line, ...more, occurrences: [{ t: T, vid: "x", cue_text: line }] });
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({
    "s:de:hund": saved("de", "Hund", "Der Hund schläft.", { gender: "m" }), "s:de:katze": saved("de", "Katze", "Die Katze trinkt Milch.", { gender: "f" }),
    "s:de:auto": saved("de", "Auto", "Das Auto ist neu.", { gender: "n" }), "s:es:mesa": saved("es", "mesa", "La mesa es blanca.", { gender: "f" }),
    "s:es:vaso": saved("es", "vaso", "El vaso está vacío.", { gender: "m" }),
  })})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "2.1", es: "2.1" }, colorTheme: "gender", askLevel: false });
  const before = await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(x))");

  const computer = (p, dark) => c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, p.sessionId);
  const width = (p, w) => c.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 }, p.sessionId);
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const BG = "getComputedStyle(document.body).backgroundColor", ON = "document.querySelector('#look [aria-pressed=true]')?.dataset.lookIs";
  const is = async (p, what, js, want) => check(`${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(await p.ev(js))}`, await until(p, `(${js})===${JSON.stringify(want)}`));
  const pick = (p, look) => p.ev(`document.querySelector('[data-look-is=${look}]').click()`);
  const ready = (p) => until(p, "!!window.LombAppearance&&document.readyState==='complete'&&!!document.querySelector('#look [aria-pressed]')");
  // Every visible text with less than 4.5 to 1 against what is painted behind it. Not the star: a sign, yellow as on the video, with its words beside it.
  const FAINT = `(()=>{
    const rgba=s=>{const m=s.match(/[\\d.]+/g).map(Number);return [m[0],m[1],m[2],m[3]===undefined?1:m[3]]}, over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3]));
    const lum=c=>{const [r,g,b]=c.map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
    const out=[];let n=0;
    for(const e of document.querySelectorAll('body *')){
      if(!e.getClientRects().length||e.closest('svg,select,[disabled],.lomb-hstar')||![...e.childNodes].some(x=>x.nodeType===3&&x.textContent.trim()))continue;
      const up=[];for(let x=e;x;x=x.parentElement)up.unshift(rgba(getComputedStyle(x).backgroundColor));
      const bg=up.reduce((b,a)=>over(a,b),[255,255,255]), a=lum(over(rgba(getComputedStyle(e).color),bg)), b=lum(bg), ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);n++;
      if(ratio<4.5)out.push(e.tagName+'.'+e.className+' '+e.textContent.trim().slice(0,20)+' '+ratio.toFixed(1));
    }
    return n?out.join(' | '):'nothing to look at';
  })()`;

  const d = await tab(HOME + "#settings");
  focus(d);
  await c.send("Page.enable", {}, d.sessionId);
  await computer(d, false);
  await ready(d);
  await until(d, "!document.getElementById('pageSettings').hidden");
  await is(d, "chosen at the start", ON, "auto");
  await is(d, "a light computer", BG, LIGHT);
  check("the first row on Settings", await d.ev("!!document.querySelector('#pageSettings > :first-child #look')"));
  await computer(d, true);
  await is(d, "the computer turns dark", BG, DARK);
  await computer(d, false);
  await is(d, "and light again", BG, LIGHT);

  // Every choice, on a light and on a dark computer; also after a reload.
  for (const dark of [false, true]) {
    await computer(d, dark);
    for (const [look, want] of [["dark", DARK], ["light", LIGHT], ["auto", dark ? DARK : LIGHT]]) {
      const what = `${look} on a ${dark ? "dark" : "light"} computer`;
      await pick(d, look);
      await is(d, what, BG, want);
      await is(d, what + ", button", ON, look);
      await d.ev("window.old=1;location.reload()");
      await until(d, "!window.old");
      await ready(d);
      await is(d, what + ", reloaded", BG, want);
      await is(d, what + ", reloaded, button", ON, look);
    }
  }
  check("like the computer: nothing kept", (await d.ev("localStorage.getItem('lomb-appearance')")) === null);

  // No white start: every frame that is painted while the page loads is dark. Only the tab in front paints.
  await c.send("Target.activateTarget", { targetId: d.targetId });
  await pick(d, "dark");
  await computer(d, false);
  const { identifier } = (await c.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.frames_=new Set();requestAnimationFrame(function f(){if(document.body)frames_.add(document.documentElement.hasAttribute('data-dark')+' '+getComputedStyle(document.body).backgroundColor);if(performance.now()<3000)requestAnimationFrame(f)})" }, d.sessionId)).result;
  await d.ev("window.old=1;location.reload()");
  await until(d, "!window.old");
  await ready(d);
  await sleep(300);
  await is(d, "every frame is dark", "[...frames_].join()", "true " + DARK);
  await c.send("Page.removeScriptToEvaluateOnNewDocument", { identifier }, d.sessionId);

  // Another open tab follows, and so does the example page, where it can be chosen too.
  const x = await tab(HOME + "?example#settings");
  await computer(x, false);
  await ready(x);
  await is(x, "the example page", BG, DARK);
  await pick(x, "light");
  await is(x, "chosen on the example page", BG, LIGHT);
  await is(d, "the other tab follows", BG, LIGHT);
  await is(d, "the other tab, button", ON, "light");
  await c.send("Target.closeTarget", { targetId: x.targetId });

  // Keyboard, and what a screen reader hears.
  await c.send("Target.activateTarget", { targetId: d.targetId });
  await d.ev("document.querySelector('[data-look-is=dark]').focus()");
  for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, key: " ", code: "Space", windowsVirtualKeyCode: 32, ...(type === "keyDown" ? { text: " " } : {}) }, d.sessionId);
  await is(d, "with the space bar", BG, DARK);
  await is(d, "the focus stays", "document.activeElement.dataset.lookIs", "dark");
  const heard = JSON.stringify((await c.send("Accessibility.getFullAXTree", {}, d.sessionId)).result.nodes.filter((n) => ["group", "button"].includes(n.role?.value)).map((n) => [n.role.value, n.name?.value, n.properties?.find((p) => p.name === "pressed")?.value.value]));
  check("a screen reader: the group has its name " + heard.slice(0, 200), heard.includes('["group","Appearance"'));
  check("a screen reader: Dark is pressed", heard.includes('["button","Dark","true"]') && heard.includes('["button","Light","false"]'));

  // Three languages, also on a phone: nothing sticks out.
  for (const [lang, title, buttons, note] of [
    ["de", "Darstellung", "Wie mein Computer|Hell|Dunkel", "Darstellung."],
    ["es", "Apariencia", "Como mi equipo|Claro|Oscuro", "Aspecto."],
    ["en", "Appearance", "Like my computer|Light|Dark", "Appearance."],
  ]) {
    await setSettings(pop, { nativeLang: lang });
    await is(d, lang + ": title", "document.getElementById('lookTitle').textContent", title);
    await is(d, lang + ": buttons", "[...document.querySelectorAll('#look button')].map(b=>b.textContent).join('|')", buttons);
    check(lang + ": the note names YouTube's own menu", (await d.ev("document.getElementById('lookNote').textContent")).endsWith(note));
    for (const w of [1100, 375, 320]) {
      await width(d, w);
      await sleep(80);
      check(`${lang}, ${w} wide: fits`, await d.ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#look button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth+1})"));
      if (w !== 320) await shot(d, `look-${lang}-${w}`);
    }
    await width(d, 1100);
  }

  // Every page readable in both, chosen against what the computer says: noun colors and level marks too.
  const faint = [];
  for (const dark of [true, false]) {
    await computer(d, !dark);
    await d.ev("location.hash='settings'");
    await until(d, "!document.getElementById('pageSettings').hidden");
    await pick(d, dark ? "dark" : "light");
    for (const lang of ["de", "es"]) {
      await d.ev(`{const s=document.getElementById('lang');s.value='${lang}';s.dispatchEvent(new Event('change',{bubbles:true}))}`);
      for (const page of ["words", "saved", "suggested", "phrases", "stats", "levels", "modes", "settings"]) {
        await d.ev(`location.hash='${page}'`);
        await sleep(200);
        const bad = await d.ev(FAINT);
        if (bad) faint.push(`${lang}, ${page}, ${dark ? "dark" : "light"}: ${bad}`);
        if (["saved", "levels"].includes(page)) await shot(d, `look-${lang}-${page}-${dark ? "dark" : "light"}`);
      }
    }
  }
  check("hard to read: " + faint.join("\n"), !faint.length);
  const after = await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(x))");
  const plain = (s) => { const x = JSON.parse(s); delete x.settings; return Object.keys(x).filter((k) => /^s:/.test(k)).map((k) => k + JSON.stringify(x[k].text)).sort().join() + /appearance/.test(s); };
  check("nothing of it in the extension's data", plain(before) === plain(after));
}
