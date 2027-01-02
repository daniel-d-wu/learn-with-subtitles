// A film-length video with many saved words (since v0.94.2): Lomb must not freeze the page, neither while it loads nor when saved words
// change meanwhile (the background fills in genders and meanings, the sync brings words). Made-up lines and words.
import { sleep } from "./chrome.js";
const WHO = ["Der Koch", "Die Lehrerin", "Mein Nachbar", "Unsere Tante", "Der alte Kapitän", "Das Kind", "Ein Gärtner", "Die Ärztin", "Der Postbote", "Meine Schwester"];
const DOES = ["holt den Korb ab", "ruft die Werkstatt an", "macht das Fenster zu", "freut sich auf den Sommer", "wartet auf den Zug", "würde gern Suppe kochen", "stellt die Lampe auf den Tisch", "hat den Schlüssel gefunden", "denkt an die Reise", "nimmt den Mantel mit", "wird morgen abgeholt", "erinnert sich an das Lied"];
const WHEN = ["heute", "am Abend", "nach dem Essen", "im Winter", "vor der Arbeit", "jeden Montag", "noch einmal", "ganz allein", "mit dem Hund", "ohne Eile", "in der Küche", "am See", "zum ersten Mal", "trotz Regen", "wie immer", "bei Nebel"];
const ROWS = 1800, LIMIT = Number(Deno.env.get("LOMB_FREEZE")) || 500;
const lines = Array.from({ length: ROWS }, (_, i) => `${WHO[i % 10]} ${DOES[(i * 7 + (i / 10 | 0)) % 12]}, ${WHEN[(i * 3 + (i / 120 | 0)) % 16]} und ${WHEN[(i * 5 + 1 + (i / 90 | 0)) % 16]}.`);
const T = "2026-11-02T10:00:00.000Z";
const rec = (text, more = {}) => ({ rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang: "de", phrase: / /.test(text), short_gloss: "meaning", gloss: "meaning", save_count: 1, first_saved: T, last_saved: T, cue_text: text, occurrences: [{ t: T, vid: "old", cue_text: text }], ...more });
const WORDS = [...new Set((WHO.join(" ") + " " + DOES.join(" ") + " " + WHEN.join(" ")).split(" "))].filter((w) => /^\p{Lu}\p{L}{3,}$/u.test(w));
const PHRASES = [...WHEN.filter((w) => / /.test(w)), ...DOES.map((d) => d.split(" ").slice(1, 3).join(" ")), ...WHO].slice(0, 32);
export default async function longVideo({ c, tab, check, until, setSettings, pop }) {
  await setSettings(pop, { mode: "hunt", hunters: 2, hunts: { de: ["word", "gender", "verb", "saved"], es: [] }, overlay: true, sidebar: true, nativeLang: "en", askLang: false, askLevel: false, askHunt: false, myLevel: { de: "2", es: "2" } });
  const saved = Object.fromEntries([...WORDS.map((w) => rec(w)), ...PHRASES.map((p) => rec(p)), ...Array.from({ length: 120 }, (_, i) => rec("Muster" + String.fromCharCode(97 + i % 26, 97 + (i / 26 | 0), 97 + i % 7) + "wort"))].map((r) => [`s:de:${r.key}`, r]));
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(saved)})`);
  const y = await tab("https://www.youtube.com/watch?v=delong1");
  await y.ev(`document.querySelector("video").muted=true;document.querySelector("video").pause();document.querySelector("video").currentTime=${(1500 * 7 + 3) / 1000};window.__long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push(Math.round(e.duration))}).observe({type:'longtask'})`);
  const body = JSON.stringify({ events: lines.map((utf8, i) => ({ tStartMs: i * 7, dDurationMs: 6, segs: [{ utf8 }] })) });
  // All lines fit into the 14 seconds of the test video. It is opened at line 1500, as YouTube does when one goes on watching a film.
  const started = Date.now();
  await y.ev(`window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=delong1&lang=de&fmt=json3",body:${JSON.stringify(body)}},"*")`);
  const LAST = "[...document.querySelectorAll('.lomb-row')].at(-1)", END = lines.at(-1).split(" ").slice(-3).join(" ");
  check("all lines are there", await until(y, `${LAST}?.textContent.endsWith(${JSON.stringify(END)})&&document.querySelectorAll('.lomb-row').length>${ROWS - 100}`, 60000));
  check("in order, each once", await y.ev("[...document.querySelectorAll('.lomb-row')].every((r,i)=>Number(r.dataset.i)===i)"));
  // 20 saved words change, one by one, while the lines are still being marked.
  const some = Object.keys(saved).slice(0, 20);
  for (const k of some) await pop.ev(`chrome.storage.local.get(${JSON.stringify(k)}).then(x=>{const r=Object.values(x)[0];r.short_gloss='changed';return chrome.storage.local.set({${JSON.stringify(k)}:r})})`);
  const stars = `document.querySelectorAll('.lomb-row .lomb-hs').length`, marks = `document.querySelectorAll('.lomb-row .lomb-hv').length`;
  // Done: nothing has changed for a second.
  let last = "", same = 0;
  for (const end = Date.now() + 90000; same < 5 && Date.now() < end; await sleep(250)) { const now = await y.ev(`${stars}+' '+${marks}`); same = now === last && !/^0| 0$/.test(now) ? same + 1 : 0; last = now; }
  const long = await y.ev("window.__long"), worst = Math.max(0, ...long);
  console.log(`long video: longest freeze ${worst} ms, all over 50 ms: ${long.reduce((a, b) => a + b, 0)} ms in ${long.length}; ${last} marks after ${Math.round((Date.now() - started) / 100) / 10} s`);
  // Every row has the marks that its words call for, also the last one.
  check("the last line is marked", await y.ev(`!!${LAST}.querySelector('.lomb-hs')`));
  check("the same line has the same marks at the start and far down " + last, await y.ev(`(()=>{const by=new Map();for(const r of document.querySelectorAll('.lomb-row')){const k=r.querySelector('.lomb-x').textContent,m=[...r.querySelectorAll('.lomb-sw')].map(w=>[...w.classList].sort().join(' ')).join('|');if(by.has(k)&&by.get(k)!==m)return false;by.set(k,m)}return by.size>100})()`));
  check("the line being watched is marked in the list and in view", await until(y, `(()=>{const r=document.querySelector('.lomb-row.cur'),l=r&&r.parentElement.getBoundingClientRect(),b=r&&r.getBoundingClientRect();return r&&r.dataset.i>1400&&r.dataset.i===document.querySelector('.lomb-ov-main').dataset.cue&&b.top>=l.top&&b.bottom<=l.bottom})()`, 15000));
  // Jumps of most of the film, there and back: the list goes along.
  const VIEW = "(()=>{const r=document.querySelector('.lomb-row.cur'),l=r&&r.parentElement.getBoundingClientRect(),b=r&&r.getBoundingClientRect();return !!r&&r.dataset.i===document.querySelector('.lomb-ov-main')?.dataset.cue&&b.top>=l.top&&b.bottom<=l.bottom?Number(r.dataset.i):-1})()";
  for (const at of [100, 1700, 800, 3]) {
    await y.ev(`document.querySelector("video").currentTime=${(at * 7 + 3) / 1000}`);
    check(`jump to line ${at}: in view`, await until(y, `Math.abs(${VIEW}-${at})<15`, 8000));
    await sleep(700);
    check(`jump to line ${at}: still in view`, await y.ev(`Math.abs(${VIEW}-${at})<15`));
  }
  // Ten skips, one after another, as on the way to a scene: the list jumps, it does not glide past a thousand lines (since 2027-01-01).
  // Counted in page layouts, which depend less on the computer than the time does: about 6 for a skip, about 40 when it glides.
  await c.send("Performance.enable", {}, y.sessionId);
  const used = async () => { const m = Object.fromEntries((await c.send("Performance.getMetrics", {}, y.sessionId)).result.metrics.map((x) => [x.name, x.value])); return [m.LayoutCount, m.TaskDuration * 1000]; };
  const before = await used(), missed = [];
  for (const at of [150, 1300, 300, 1450, 450, 1600, 600, 1750, 900, 50]) {
    await y.ev(`document.querySelector("video").currentTime=${(at * 7 + 3) / 1000}`);
    await sleep(900);
    if (!await y.ev(`Math.abs(${VIEW}-${at})<15`)) missed.push(at);
  }
  const [layouts, busy] = (await used()).map((x, i) => Math.round(x - before[i]));
  console.log(`long video: ten skips, ${layouts} page layouts, busy for ${busy} ms`);
  check("ten skips: the line is in view within a second each time " + missed, !missed.length);
  check(`ten skips without gliding past every line: ${layouts} layouts`, layouts < 200);
  // Somebody scrolls the list while the video is paused, then a saved word changes: the list stays where it is.
  const LIST = "document.querySelector('.lomb-list')";
  await y.ev(`${LIST}.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:900}));${LIST}.scrollTop=20000`);
  await sleep(600);
  const where = await y.ev(`document.elementFromPoint(${LIST}.getBoundingClientRect().x+60,${LIST}.getBoundingClientRect().y+150)?.closest('.lomb-row')?.dataset.i`);
  await pop.ev(`chrome.storage.local.get(${JSON.stringify(some[3])}).then(x=>{const r=Object.values(x)[0];r.short_gloss='changed again';return chrome.storage.local.set({${JSON.stringify(some[3])}:r})})`);
  await sleep(2500);
  const after = await y.ev(`document.elementFromPoint(${LIST}.getBoundingClientRect().x+60,${LIST}.getBoundingClientRect().y+150)?.closest('.lomb-row')?.dataset.i`);
  check(`the list stays where somebody scrolled it: ${where}, ${after}`, Number(where) > 100 && Math.abs(where - after) < 3);
  // YouTube moves its page all the time, and each time the browser lays everything out again: rows out of sight must cost nothing (since v0.94.4).
  const layout = await y.ev(`(()=>{const t=[];for(let i=0;i<9;i++){document.body.style.paddingLeft=i%2+'px';document.querySelector('.lomb-list').style.width=(390-i%2)+'px';const a=performance.now();document.body.offsetHeight;document.querySelector('.lomb-list').scrollHeight;t.push(performance.now()-a)}document.body.style.paddingLeft=document.querySelector('.lomb-list').style.width='';return Math.round(t.sort((a,b)=>a-b)[4])})()`);
  console.log(`long video: one page layout ${layout} ms`);
  check(`one page layout under 50 ms: ${layout}`, layout < 50);
  check(`the page never stands still for ${LIMIT} ms: ${worst}`, worst < LIMIT);
}
