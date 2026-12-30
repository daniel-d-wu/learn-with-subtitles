// The sidebar on YouTube's light and dark page (since v0.66.1): Lomb brings its own colors and picks them by <html dark>, not by YouTube's
// color names, which can go away. Every text has to stay readable: 4.5 to 1, as in the web's accessibility rules. German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
export default async function dark({ c, tab, check, until, setSettings, pop }) {
  const LINES = {
    de: ["Die Katze schläft auf dem Sofa.", "Wir rufen morgen den Arzt an.", "Das Fenster ist offen."],
    es: ["La mesa está en la cocina.", "Me acuerdo del jardín.", "El vaso está vacío."],
  };
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  // Every text under sel with less than 4.5 to 1 against what is painted behind it. The page behind Lomb is black or white, like YouTube's.
  const faint = (sel) => `(()=>{
    const rgba=s=>{const m=s.match(/[\\d.]+/g).map(Number);return [m[0],m[1],m[2],m[3]===undefined?1:m[3]]};
    const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3]));
    const lum=c=>{const [r,g,b]=c.map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
    const page=document.documentElement.hasAttribute('dark')?[15,15,15]:[255,255,255], out=[];
    let n=0;
    for(const root of document.querySelectorAll(${JSON.stringify(sel)}))for(const e of [root,...root.querySelectorAll('*')]){
      if(!e.getClientRects().length||![...e.childNodes].some(x=>x.nodeType===3&&x.textContent.trim()))continue;
      if(getComputedStyle(e).opacity==='0')continue;
      const up=[];for(let x=e;x;x=x.parentElement)up.unshift(rgba(getComputedStyle(x).backgroundColor));
      const bg=up.reduce((b,a)=>over(a,b),page), ink=over(rgba(getComputedStyle(e).color),bg), a=lum(ink), b=lum(bg);
      const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);n++;
      if(ratio<4.5)out.push(e.className+' '+e.textContent.trim().slice(0,20)+' '+ratio.toFixed(1));
    }
    return n?out.join(' | '):'nothing to look at';
  })()`;
  const css = (sel, prop) => `getComputedStyle(document.querySelector('${sel}')).${prop}`;
  const go = (p, on) => p.ev(`document.documentElement.toggleAttribute('dark',${on})`);
  // Dark has to pass everywhere. Light is as before this change; only its page and text color are checked.
  const readable = async (p, what, sel) => {
    await go(p, true);
    await sleep(80);
    const bad = await p.ev(faint(sel));
    check(`${what}, dark, hard to read: ${bad || "nothing"}`, bad === "");
  };
  for (const lang of ["de", "es"]) {
    await setSettings(pop, { overlay: true, sidebar: true, nativeLang: "en", askLang: false, askLevel: false, mode: "hunt", myLevel: { de: "2.1", es: "2.1" }, hunters: 2, hunts: { de: ["word", "verb"], es: ["word", "verb"] }, looks: null, panelFloat: false });
    const vid = lang + "darkAAA1", p = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
    await p.ev(`document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`);
    check(lang + ": the sidebar is there", await until(p, "document.querySelectorAll('.lomb-row').length===3&&!!document.querySelector('.lomb-ov-main .lomb-w')"));

    const colors = `${css(".lomb-panel", "backgroundColor")}+' '+${css(".lomb-panel", "color")}`;
    check(lang + ": light page, light sidebar", (await p.ev(colors)) === "rgb(255, 255, 255) rgb(15, 15, 15)");
    // Switched while watching, and whatever YouTube's own names say.
    await p.ev("document.documentElement.style.cssText='--yt-spec-base-background:#fff;--yt-spec-text-primary:#0f0f0f;--yt-spec-text-secondary:#606060'");
    await go(p, true);
    check(lang + ": dark page, dark sidebar", (await p.ev(colors)) === "rgb(15, 15, 15) rgb(241, 241, 241)");
    await readable(p, lang + ": transcript", ".lomb-panel");

    // A word opened in the sidebar, with everything under More.
    await p.ev("[...document.querySelectorAll('.lomb-row[data-i=\"0\"] .lomb-sw')][1].click()");
    check(lang + ": the word opens", await until(p, "!!document.querySelector('.lomb-selbox .lomb-save')"));
    await p.ev("document.querySelector('.lomb-selbox .lomb-more-btn')?.click()");
    await readable(p, lang + ": opened word", ".lomb-panel");
    await shot(p, `dark-word-${lang}`);
    await sleep(900);     // a click right after the box opens doesn't count
    await p.ev("document.querySelector('.lomb-selbox .lomb-save').click()");
    check(lang + ": Save", await until(p, "!!document.querySelector('.lomb-selbox .lomb-save.done')"));
    await readable(p, lang + ": after saving", ".lomb-tabs, .lomb-head, .lomb-list");
    await p.ev("document.querySelector('[data-tab=saved]').click()");
    check(lang + ": saved", await until(p, "!!document.querySelector('.lomb-saved-item')"));
    await readable(p, lang + ": Saved", ".lomb-savedlist, .lomb-tabs, .lomb-head");
    await shot(p, `dark-saved-${lang}`);
    await p.ev("document.querySelector('[data-tab=transcript]').click()");

    // The box over the video is white on both pages.
    const at = JSON.parse(await p.ev("(()=>{const r=document.querySelectorAll('.lomb-ov-main .lomb-w')[1].getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()"));
    await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0], y: at[1] }, p.sessionId);
    check(lang + ": hover box", await until(p, "!!document.querySelector('.lomb-tip')?.getClientRects().length"));
    check(lang + ": hover box is white", (await p.ev(css(".lomb-tip", "backgroundColor"))) === "rgb(255, 255, 255)");
    check(lang + ": its small text stays gray", (await p.ev("getComputedStyle(document.querySelector('.lomb-tip')).getPropertyValue('--lomb-soft').trim()")) === "#606060");
    await shot(p, `dark-hover-${lang}`);
    await go(p, false);
    check(lang + ": light again", (await p.ev(colors)) === "rgb(255, 255, 255) rgb(15, 15, 15)");
    await shot(p, `light-${lang}`);
  }
  // The question which language is spoken.
  const q = await tab("https://www.youtube.com/watch?v=upenAAAAA09");
  check("the language question", await until(q, "!!document.querySelector('.lomb-spoken.lomb-asks')"));
  await readable(q, "language question", ".lomb-spoken");
  await shot(q, "dark-question");
}
