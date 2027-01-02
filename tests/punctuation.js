// Punctuation for automatic subtitles that have none (since v0.96.0), with a stand-in for our server on this computer. Made-up sentences.
import { sleep } from "./chrome.js";
import { withTranslator } from "./translate.js";
const NAMES = ["Anna", "Jonas", "Mira", "Paul", "Lena", "Oskar", "Frida", "Emil"], THINGS = ["Lampe", "Gitarre", "Suppe", "Leiter", "Decke"];
const FILM = Array.from({ length: 1600 }, (_, i) => [`${NAMES[i % 8]} trägt die alte ${THINGS[i % 5]} langsam in den Garten hinter dem Haus.`, `Hast du schon gesehen, wo ${NAMES[(i + 3) % 8]} heute die ${THINGS[(i + 2) % 5]} gelassen hat?`, `Nein, aber ich suche nachher noch einmal im Keller.`][i % 3]).join(" ").split(" ");
const bare = (w) => w.toLowerCase().replace(/[.,?!¿¡]/g, "");
// The same in Spanish, shorter.
const SPANISH = Array.from({ length: 150 }, (_, i) => [`${NAMES[i % 8]} lleva la ${["lámpara", "guitarra", "sopa", "escalera", "manta"][i % 5]} vieja al jardín de atrás.`, `¿Has visto dónde dejó ${NAMES[(i + 3) % 8]} la llave del sótano?`, `¡Qué lástima, mañana la busco otra vez!`][i % 3]).join(" ").split(" ");
const PLAINFILM = FILM.map((w) => bare(w)), PER = 9;
const LONG = Array.from({ length: Math.ceil(FILM.length / PER) }, (_, i) => ({ t: PLAINFILM.slice(i * PER, i * PER + PER).join(" "), s: i * 7, d: 6 }));
// Most checks use its first 1,300 words.
const SCRIPT = FILM.slice(0, 1305), PLAIN = PLAINFILM.slice(0, 1305);
// The first twelve lines take a second each, the rest of the "film" the last two seconds.
const LINES = Array.from({ length: Math.ceil(PLAIN.length / PER) }, (_, i) => ({ t: PLAIN.slice(i * PER, i * PER + PER).join(" "), s: i < 12 ? i * 1000 : 12000 + Math.floor((i - 12) * 1900 / (PLAIN.length / PER - 12)), d: i < 12 ? 990 : 9 }));

// The server answers with the script's words at that place; mode: how it behaves.
export async function withPunctuation(temp) {
  const server = await withTranslator(temp, (q) => {
    const words = q.text.split(" "), n = words.length, [plain, film] = q.lang === "es" ? [SPANISH.map(bare), SPANISH] : [PLAINFILM, FILM], at = plain.findIndex((_, k) => words.every((w, i) => plain[k + i] === w));
    return film.slice(at, at + n).join(" ");
  });
  const file = server.folder + "/core/punctuate.js", text = await Deno.readTextFile(file);
  const next = text.replace(/const URL = '[^']*';/, `const URL = '${server.url}/v1/punctuate';`);
  if (next === text) throw Error("punctuate.js: address not found");
  await Deno.writeTextFile(file, next);
  return server;
}

export default async function punctuation({ tab, check, until, setSettings, pop, inbox, c }) {
  const base = { mode: "standard", overlay: true, sidebar: true, hoverDict: true, nativeLang: "en", askLang: false, askLevel: false, askHunt: false, myLevel: { de: "3", es: "3" } };
  await setSettings(pop, base);
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const open = async (vid, lines = LINES, lang = "de") => {
    const y = await tab("https://www.youtube.com/watch?v=" + vid);
    await y.ev(`document.querySelector("video").muted=true;document.querySelector("video").pause();document.querySelector("video").currentTime=0.05`);
    const body = JSON.stringify({ events: lines.map((l) => ({ tStartMs: l.s, dDurationMs: l.d, segs: [{ utf8: l.t }] })) });
    await y.ev(`window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&kind=asr&fmt=json3",body:${JSON.stringify(body)}},"*")`);
    if (!await until(y, `document.querySelector('.lomb-row')?.textContent.toLowerCase().includes(${JSON.stringify(lines[0].t.toLowerCase().slice(0, 20))})`)) throw Error("no lines: " + vid);
    return y;
  };
  const V = 'document.querySelector("video")', ROWS = "[...document.querySelectorAll('.lomb-row .lomb-x')].map(x=>x.textContent)";
  const rows = async (y) => JSON.parse(await y.ev(`JSON.stringify(${ROWS})`)), over = (y) => y.ev("document.querySelector('.lomb-ov-main')?.textContent||''");
  const play = async (y, ms) => { await y.ev(`${V}.play()`); await sleep(ms); await y.ev(`${V}.pause()`); };
  const go = (y, s) => y.ev(`${V}.currentTime=${s}`);
  const stored = (vid) => pop.ev(`chrome.storage.local.get(null).then(x=>JSON.stringify([x["t:youtube:${vid}:de:asr"]?.cues[0][2]||null,x["punct:youtube:${vid}:de:asr"]||null]))`).then(JSON.parse);

  // The switch is off at first: nothing is sent.
  let y = await open("delongp1");
  await play(y, 1500); await sleep(1500);
  check("off at first: nothing is sent", inbox.asked.length === 0);
  const plain = await rows(y);
  check("lines without signs", plain.length > 50 && !plain.slice(0, 5).some((t) => /[A-ZÄÖÜ?,]/.test(t)));

  await y.go("about:blank");

  // Turned on in Settings on My Words, as a user does.
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/#settings");
  check("the switch is there, off", await until(d, "!!document.querySelector('#punctRow')&&!document.querySelector('#punctRow').hidden&&!document.querySelector('#punct').checked"));
  check("it says what is sent", (await d.ev("document.querySelector('#punctWhat').innerText")).includes("sends the subtitle text to our server"));
  await d.ev("document.querySelector('#punct').scrollIntoView({block:'center'})"); await shot(d, "punct-settings");
  await d.ev("document.querySelector('#punct').click()");
  check("the setting is stored", await until(pop, "chrome.storage.local.get('settings').then(x=>x.settings.punctuation===true)"));

  // A new video: nothing before it plays, then the part being watched, then a few ahead.
  y = await open("delongp2");
  await sleep(1500);
  check("nothing is sent before the video plays", inbox.asked.length === 0);
  inbox.wait = 400;
  const first = await over(y);
  await y.ev(`window.__seen=[];new MutationObserver(()=>{const t=document.querySelector('.lomb-ov-main').textContent,v=${V}.currentTime;const l=__seen.at(-1);if(!l||l[1]!==t)__seen.push([v,t])}).observe(document.querySelector('.lomb-ov-main'),{childList:true,subtree:true,characterData:true})`);
  await play(y, 700);
  check("the first part is asked for", await until(y, "true") && await (async () => { for (let i = 0; i < 40 && !inbox.asked.length; i++) await sleep(100); return inbox.asked.length > 0; })());
  check("only the language and the words: " + JSON.stringify(inbox.asked[0]), Object.keys(inbox.asked[0]).sort().join() === "lang,text" && inbox.asked[0].lang === "de" && inbox.asked[0].text === PLAIN.slice(0, 160).join(" "));
  for (let i = 0, n = -1; i < 20 && n !== inbox.asked.length; i++) { n = inbox.asked.length; await sleep(1500); }
  check("a few parts ahead, not the whole film: " + inbox.asked.length, inbox.asked.length >= 3 && inbox.asked.length <= 5);
  check("the line on screen has not changed", await over(y) === first && first.length > 5);
  await play(y, 6000);
  check("the next lines have their signs: " + await over(y), /^[A-ZÄÖÜ]/.test(await over(y)) || /[.?,]/.test(await over(y)));
  const now = await rows(y);
  // The lines of normal length. Further down they last 9 ms each, and tiny sentences are joined.
  check("whole sentences on the side " + JSON.stringify(now.slice(0, 9)), now.slice(0, 9).every((t) => /^[A-ZÄÖÜ].*[.?]$/.test(t)));
  check("and a few parts ahead, not the end", /^[A-ZÄÖÜ]|[.?]/.test(now[40]) && !/[A-ZÄÖÜ.?,]/.test(now.at(-5)));
  check("the words are the same", now.join(" ").toLowerCase().replace(/[.,?]/g, "") === PLAIN.join(" "));
  check("the rows are numbered", await y.ev("[...document.querySelectorAll('.lomb-row')].every((r,i)=>Number(r.dataset.i)===i&&(!r.querySelector('.lomb-tr-btn')||Number(r.querySelector('.lomb-tr-btn').dataset.tr)===i))"));
  check("the line on screen is the one marked on the side", await y.ev("document.querySelector('.lomb-row.cur .lomb-x')?.textContent===document.querySelector('.lomb-ov-main').textContent"));
  const seen = JSON.parse(await y.ev("JSON.stringify(window.__seen)"));
  check("no line changed while it was on screen " + JSON.stringify(seen), seen.every(([v], i) => !i || v - seen[i - 1][0] > .15));
  await shot(y, "punct-video");
  const [cue, kept] = await stored("delongp2");
  check("the stored track stays as YouTube sent it", cue === LINES[0].t);
  check("the signs are kept apart from it", kept?.rec === "punct" && kept.parts[0][1].startsWith("Anna trägt die alte Lampe"));

  // An open word box, far ahead and back.
  const asked = inbox.asked.length;
  inbox.wait = 1200;
  await go(y, 12.9);
  await until(y, "Number(document.querySelector('.lomb-row.cur')?.dataset.i)>40");
  await sleep(1500);
  const HERE = "document.querySelector('.lomb-row.cur')";
  const PLACE = `(()=>{const r=${HERE}.getBoundingClientRect(),l=${HERE}.parentElement.getBoundingClientRect();return [Math.round(r.top-l.top),Math.round(l.height),Math.round(${HERE}.parentElement.scrollTop),${HERE}.dataset.i].join()})()`;
  await y.ev(`${HERE}.querySelectorAll('.lomb-sw')[1].click()`);
  check("a word box is open", await until(y, "!!document.querySelector('.lomb-selbox')?.innerText.trim()"));
  await sleep(800);
  const place = Number((await y.ev(PLACE)).split(",")[0]);
  const was = await y.ev(`${HERE}.querySelector('.lomb-x').textContent`);
  for (let i = 0; i < 40 && inbox.asked.length === asked; i++) await sleep(100);
  check("after a jump, the new place is next", PLAIN.join(" ").indexOf(inbox.asked[asked]?.text) > PLAIN.join(" ").length * .4);
  await sleep(3500);
  check("the line with the open box stays", await y.ev(`document.querySelector('.lomb-sw.sel')?.closest('.lomb-x')?.textContent`) === was);
  const there = await y.ev(PLACE);
  check(`the list keeps its place: ${place}, ${there}`, Math.abs(Number(there.split(",")[0]) - place) < 3);
  await y.ev("document.querySelector('.lomb-selbox [data-act=close], .lomb-selbox .lomb-x-close, .lomb-selbox button[title*=Close]')?.click()");
  check("signs further down by now", /[A-ZÄÖÜ]/.test((await rows(y)).slice(Number(await y.ev(`${HERE}.dataset.i`)) + 1).join(" ")));

  await go(y, 2.5); await sleep(1500);
  check("back at the start: the signs are still there", /[A-ZÄÖÜ]/.test(await over(y)));

  // The same video again: nothing is sent for what was there.
  for (let i = 0, n = -1; i < 20 && n !== inbox.asked.length; i++) { n = inbox.asked.length; await sleep(2000); }
  const before = inbox.asked.map((q) => q.text);
  y = await open("delongp2");
  await play(y, 2500); await sleep(1500);
  check("again: nothing is sent", inbox.asked.length === before.length);
  check("again: the signs are there", (await rows(y)).slice(1, 20).some((t) => /^[A-ZÄÖÜ].*[.?]$/.test(t)));
  // Switched off while it is open: YouTube's lines again. On again: the kept signs.
  await setSettings(pop, { punctuation: false });
  check("switched off: the lines as before", await until(y, `JSON.stringify(${ROWS})===${JSON.stringify(JSON.stringify(plain))}`, 8000));

  // A video with punctuation, and Chill: nothing.
  await setSettings(pop, { punctuation: true });
  await open("delongp3", LINES.map((l, i) => ({ ...l, t: SCRIPT.slice(i * PER, i * PER + PER).join(" ") }))).then((p) => play(p, 2000)); await sleep(1500);
  check("with punctuation: nothing is sent", inbox.asked.length === before.length);
  await setSettings(pop, { mode: "chill" });
  const chill = await tab("https://www.youtube.com/watch?v=delongp4");
  await play(chill, 2000); await sleep(1500);
  check("Chill: nothing is sent", inbox.asked.length === before.length);
  await setSettings(pop, base);

  // A word saved and flagged, and a line translated, before the signs come: the same afterwards. The raw lines are cut elsewhere than the sentences.
  inbox.wait = 2500; inbox.mode = "ok";
  const s = await open("delongpa");
  await go(s, .5);
  const WORD = "[...document.querySelectorAll('.lomb-row .lomb-sw')].find(x=>/^leiter$/i.test(x.textContent))", SAVE = "document.querySelector('.lomb-selbox [data-sel=save]')", FLAG = "document.querySelector('.lomb-selbox .lomb-flag')";
  await s.ev(`${WORD}.click()`);
  check("save: the box is open", await until(s, `!!${SAVE}&&!${SAVE}.disabled`));
  await sleep(900);      // a box that has just opened takes no click
  await s.ev(`${SAVE}.click()`);
  check("saved here", await until(s, `${SAVE}.disabled`));
  await s.ev(`${FLAG}.click()`);
  check("flagged", await until(s, `${FLAG}.classList.contains('on')`));
  const before1 = await s.ev(`${WORD}.closest('.lomb-x').textContent`);
  await s.ev("document.querySelector('.lomb-selbox [data-sel=clear]').click()");
  await play(s, 3500); await go(s, 11.5); await sleep(3500);
  const after1 = await s.ev(`${WORD}.closest('.lomb-x').textContent`);
  check(`the line changed: ${before1} / ${after1}`, before1 !== after1 && /Leiter/.test(after1));
  await s.ev(`${WORD}.click()`);
  await until(s, `/Saved/.test(${SAVE}?.textContent)`);
  const button = await s.ev(`${SAVE}.textContent+(${SAVE}.disabled?" (off)":"")`);
  check("still saved from this line: " + button, /Saved/.test(button) && / \(off\)$/.test(button) && !/line/.test(button));
  check("still flagged", await until(s, `${FLAG}.classList.contains('on')`));
  check("one sighting", await pop.ev("chrome.storage.local.get(null).then(x=>Object.values(x).filter(r=>r.rec==='saved'&&/^leiter$/i.test(r.text)).map(r=>r.occurrences.length).join()==='1')"));
  await s.go("about:blank");
  // A line that is a whole sentence and only gets its signs: its open translation stays below it.
  inbox.wait = 1500;
  const SENT = FILM.slice(0, 1305).join(" ").match(/[^.?]+[.?]/g).slice(0, 120).map((x) => x.trim().toLowerCase().replace(/[.,?]/g, ""));
  const o = await open("delongpb", SENT.map((t, i) => ({ t, s: i < 12 ? i * 1000 : 12000 + i * 15, d: i < 12 ? 990 : 14 })));
  const ROW = "document.querySelectorAll('.lomb-row')[3]", BOX = `${ROW}.nextElementSibling`;
  await o.ev(`${ROW}.querySelector('.lomb-tr-btn').click()`);
  check("translated", await until(o, `${BOX}.classList.contains('lomb-tr')&&!${BOX}.classList.contains('busy')`));
  const said = await o.ev(`${BOX}.textContent`);
  await play(o, 3000); await go(o, 11.5);
  check("the line got its signs", await until(o, `/^[A-ZÄÖÜ].*[.?]$/.test(${ROW}.querySelector('.lomb-x').textContent)`));
  check("its translation is still there", said.length > 5 && await o.ev(`${BOX}.classList.contains('lomb-tr')&&${BOX}.textContent===${JSON.stringify(said)}`));
  await o.go("about:blank");

  // Answers that are of no use: the lines stay.
  inbox.wait = 0;
  for (const [mode, vid] of [["503", "delongp5"], ["refused", "delongp6"], ["words", "delongp7"]]) {
    inbox.mode = mode;
    const from = inbox.asked.length, p = await open(vid);
    await play(p, 4000); await sleep(1500);
    check(`${mode}: asked`, inbox.asked.length > from);
    check(`${mode}: not again and again: ${inbox.asked.length - from}`, inbox.asked.length - from <= 5);
    check(`${mode}: the lines as before`, (await rows(p)).join(" ").toLowerCase().replace(/[.,?]/g, "") === PLAIN.join(" ") && (mode === "words" || JSON.stringify(await rows(p)) === JSON.stringify(plain)));
    await p.go("about:blank");      // an open page would go on asking
  }
  // A film: opened far in, as YouTube does when one goes on watching. Parts arrive, and the page never stands still.
  inbox.mode = "ok";
  const far = Math.round(LONG.length * .8), had = inbox.asked.length;
  const film = await tab("https://www.youtube.com/watch?v=delongp9");
  await film.ev(`${V}.muted=true;${V}.pause();${V}.currentTime=${(far * 7 + 3) / 1000};window.__long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push(Math.round(e.duration))}).observe({entryTypes:["longtask"]})`);
  await film.ev(`window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=delongp9&lang=de&kind=asr&fmt=json3",body:${JSON.stringify(JSON.stringify({ events: LONG.map((l) => ({ tStartMs: l.s, dDurationMs: l.d, segs: [{ utf8: l.t }] })) }))}},"*")`);
  check("the film's lines are there", await until(film, "document.querySelectorAll('.lomb-row').length>1000", 60000));
  for (const at of [null, 300, 3]) {
    if (at !== null) await go(film, at * 7 / 1000);
    await play(film, 800); await sleep(2500);
  }
  const big = (await rows(film)).filter((t) => /[A-ZÄÖÜ]/.test(t)).length;
  check(`parts arrived at three places: ${inbox.asked.length - had}, ${big} lines`, inbox.asked.length - had >= 6 && big > 60);
  const freeze = Math.max(0, ...await film.ev("window.__long"));
  const layout = await film.ev(`(()=>{const t=[],l=document.querySelector('.lomb-list');for(let i=0;i<9;i++){document.body.style.paddingLeft=i%2+'px';l.style.width=(390-i%2)+'px';const a=performance.now();document.body.offsetHeight;l.scrollHeight;t.push(performance.now()-a)}l.style.width='';return Math.round(t.sort((a,b)=>a-b)[4])})()`);
  console.log(`punctuation in a film: longest freeze ${freeze} ms, one page layout ${layout} ms`);
  check(`the page never stands still for 500 ms: ${freeze}`, freeze < 500);
  check(`one page layout under 50 ms: ${layout}`, layout < 50);
  await film.go("about:blank");

  // Spanish.
  inbox.wait = 0;
  const bareEs = SPANISH.map(bare), es = await open("esp1", Array.from({ length: Math.ceil(bareEs.length / PER) }, (_, i) => ({ t: bareEs.slice(i * PER, i * PER + PER).join(" "), s: i * 90, d: 88 })), "es"), esAt = inbox.asked.length;
  await go(es, 1); await play(es, 1200);
  check("Spanish: signs in front too", await until(es, `/ jardín de atrás\\. ¿Has visto dónde dejó [A-Z][a-z]+ la llave del sótano\\? ¡Qué lástima, mañana la busco otra vez! [A-Z]/.test(${ROWS}.join(' '))`, 12000));
  check("Spanish: the language is sent along", inbox.asked.length > esAt && inbox.asked.slice(esAt).every((q) => q.lang === "es" && Object.keys(q).sort().join() === "lang,text"));
  await es.go("about:blank");

  // While an answer is still on its way: nothing of the old place follows after a skip, with the switch off, or on another video.
  const waiting = async (vid) => { inbox.wait = 2500; const from = inbox.asked.length, p = await open(vid); await play(p, 700); for (let i = 0; i < 40 && inbox.asked.length === from; i++) await sleep(100); return [p, from]; };
  const placeOf = (q) => PLAIN.join(" ").indexOf(q.text) / PLAIN.join(" ").length;
  { const [p, from] = await waiting("delongpc");
    await go(p, 12.9); await sleep(4500);
    check("skip while waiting: the next one is from the new place", inbox.asked.length > from + 1 && inbox.asked.slice(from + 1).every((q) => placeOf(q) > .4));
    await p.go("about:blank"); }
  { const [p, from] = await waiting("delongpd");
    await setSettings(pop, { punctuation: false }); await play(p, 800); await sleep(4500);
    check("switched off while waiting: nothing more is sent", inbox.asked.length === from + 1);
    await setSettings(pop, { punctuation: true }); await p.go("about:blank"); }
  { const [p, from] = await waiting("delongpe");
    await p.ev("history.pushState({},'','/watch?v=delongpf')"); await play(p, 800); await sleep(4500);
    check("another video while waiting: nothing more of the old one is sent", inbox.asked.length === from + 1);
    await p.go("about:blank"); }
  inbox.wait = 0;

  // The day's words are used up.
  const n = inbox.asked.length;
  await pop.ev("(()=>{const d=new Date(),t=n=>String(n).padStart(2,'0');const day=d.getFullYear()+'-'+t(d.getMonth()+1)+'-'+t(d.getDate());return chrome.storage.local.set({punctCount:{day:'2026-12-24',n:24990}})})()");
  await play(await open("delongp8"), 2000); await sleep(1500);
  check("the day's words are used up: nothing is sent", inbox.asked.length === n);
}
