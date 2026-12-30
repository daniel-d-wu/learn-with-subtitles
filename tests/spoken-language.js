// A video without automatic subtitles (since v0.63.4): Lomb takes the language from the title, or asks, and the user can change it.
// The videos "up…" of fixture.js have only uploaded subtitles: ar, en, de-DE, es. upde: a German title, upen: an English one.
import { sleep } from "./chrome.js";
export default async function spokenLanguage({ tab, check, until, setSettings, pop, focus, c }) {
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const watch = (id) => tab("https://www.youtube.com/watch?v=" + id);
  const box = "(document.querySelector('.lomb-spoken')?.innerText||'').replace(/\\s+/g,' ').trim()";
  const words = "document.querySelectorAll('.lomb-panel .lomb-sw').length";
  const press = (p, sel) => p.ev(`document.querySelector('.lomb-spoken ${sel}').click()`);
  const records = (kind, vid) => pop.ev(`chrome.storage.local.get(null).then(a=>JSON.stringify(Object.values(a).filter(r=>r&&r.rec==='${kind}'&&r.vid==='${vid}').map(r=>[r.audio_lang,r.audio_lang_source||'',r.lang||r.track_lang])))`).then(JSON.parse);
  const has = async (p, name, js) => check(name + ': "' + await p.ev(box) + '"', await until(p, js));
  await setSettings(pop, { nativeLang: "en", askLang: false, askLevel: false, myLevel: { de: "2.1", es: "2.1" }, mode: "hunt" });

  // A German title: on at once, with the German subtitles, and it says that this is a guess.
  let y = await watch("updeAAAAA01");
  await has(y, "guessed from the title", `${box}==='Spoken: German (guessed from the title) Change'`);
  check("the sidebar is there", await until(y, `${words}>0`));
  check("the German subtitles", (await y.ev("window.__asked")) === "de-DE");
  check("the box is above the sidebar", await y.ev("document.querySelector('.lomb-spoken').nextElementSibling.classList.contains('lomb-panel')"));
  await y.ev("{const v=document.querySelector('video');v.muted=true;v.play()}");
  await sleep(1800);
  await shot(y, "spoken-guess");

  // The guess is wrong: change it. The viewing and the subtitles kept with it are put right.
  await press(y, "[data-spoken-open]");
  await has(y, "asks", `/^Which language is spoken in this video\\?.*German Spanish Another language$/.test(${box})`);
  check("the guess is marked", (await y.ev("document.querySelector('.lomb-spoken [aria-pressed=true]').textContent")) === "German");
  await press(y, "[data-spoken=es]");
  await has(y, "my choice", `${box}==='Spoken: Spanish (your choice) Change'`);
  check("the Spanish subtitles", await until(y, `${words}>0&&window.__asked==='es'&&/puente/.test(document.querySelector('.lomb-panel').innerText)`));
  await sleep(500);
  check("the German subtitles are gone: " + JSON.stringify(await records("track", "updeAAAAA01")), (await records("track", "updeAAAAA01")).every((t) => t[2] === "es"));
  await y.go("https://www.youtube.com/watch?v=updeAAAAA01");
  await has(y, "the choice is remembered", `${box}==='Spoken: Spanish (your choice) Change'`);
  const seen = await records("exposure", "updeAAAAA01");
  check("no viewing counts as German: " + JSON.stringify(seen), seen.length > 0 && seen.every((x) => x[0] !== "de"));

  // An English title: a question, nothing else.
  y = await watch("upenAAAAA01");
  await has(y, "asks when it is not sure", `/^Which language is spoken in this video\\?.*German Spanish Another language$/.test(${box})`);
  check("no sidebar yet", (await y.ev("!!document.querySelector('.lomb-panel')")) === false);
  await shot(y, "spoken-ask");
  await press(y, "[data-spoken=de]");
  check("German: the sidebar comes", await until(y, `${words}>0&&/Suppe/.test(document.querySelector('.lomb-panel').innerText)`));
  await press(y, "[data-spoken-open]");
  await press(y, '[data-spoken="-"]');
  await has(y, "another language: off", `${box}==='Lomb is off here: another language is spoken. Change'`);
  await sleep(2500);
  check("it stays off", await y.ev("!document.querySelector('.lomb-panel')&&!document.querySelector('.lomb-ov')"));
  await shot(y, "spoken-off");
  await press(y, "[data-spoken-open]");
  await press(y, "[data-spoken=de]");
  check("and on again", await until(y, `${words}>0`));

  // In Chill the small line isn't there, only a question that needs an answer; without the sidebar it is; with Lomb off there is none.
  await setSettings(pop, { mode: "chill" });
  await has(y, "Chill mode: nothing", "!document.querySelector('.lomb-panel')&&!document.querySelector('.lomb-spoken')");
  const asks = await watch("upenAAAAA09");
  await has(asks, "Chill: the question", `/^Which language is spoken in this video\\?/.test(${box})`);
  await press(asks, "[data-spoken=de]");
  await has(asks, "Chill: gone after the answer", "!document.querySelector('.lomb-spoken')&&!document.querySelector('.lomb-panel')");
  await setSettings(pop, { mode: "hunt" });
  focus(y);
  await has(y, "Hunt: the line is back", `/^Spoken: German/.test(${box})`);
  // A narrow window: YouTube doesn't show the right column, so both float.
  await y.ev("(document.querySelector('#secondary')||document.querySelector('#secondary-inner')).style.display='none'");
  await has(y, "narrow: the box floats", "!!document.querySelector('.lomb-spoken.lomb-floating')");
  await shot(y, "spoken-narrow");
  await y.ev("(document.querySelector('#secondary')||document.querySelector('#secondary-inner')).style.display=''");
  await has(y, "wide again: back in the column", "!!document.querySelector('.lomb-spoken')&&!document.querySelector('.lomb-spoken.lomb-floating')");
  await setSettings(pop, { mode: "hunt", sidebar: false });
  await has(y, "without the sidebar", `!document.querySelector('.lomb-panel')&&/^Spoken: German/.test(${box})`);
  await setSettings(pop, { sidebar: true, enabled: false });
  await has(y, "Lomb switched off", "!document.querySelector('.lomb-spoken')");
  await setSettings(pop, { enabled: true });

  // With an automatic track nothing changes.
  y = await watch("deAAAAAAA01");
  check("an ordinary video", await until(y, `${words}>0`));
  await sleep(1500);
  check("has no box", await y.ev("!document.querySelector('.lomb-spoken')"));

  // In German and Spanish.
  for (const [lang, want] of [["de", "Welche Sprache wird in diesem Video gesprochen?"], ["es", "¿Qué idioma se habla en este vídeo?"]]) {
    await setSettings(pop, { nativeLang: lang });
    y = await watch("upenAAAAA0" + (lang === "de" ? 2 : 3));
    await has(y, "the question in " + lang, `${box}.startsWith(${JSON.stringify(want)})`);
    check("not the own language", await y.ev(`!document.querySelector('.lomb-spoken [data-spoken=${lang}]')`));
    check("nothing is cut off", await y.ev("(()=>{const b=document.querySelector('.lomb-spoken');return b.scrollWidth<=b.clientWidth+1})()"));
    await shot(y, "spoken-ask-" + lang);
  }
  focus(pop);
}
