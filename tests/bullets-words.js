// Meanings one per line on My Words (since v0.68.0): the table Saved words, an opened word, Suggested words, the CSV, old saved words.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function bulletsWords({ c, tab, check, until, setSettings, pop, focus }) {
  const T = "2026-12-01T10:02:00.000Z", store = {};
  const saved = (lang, text, short_gloss, more = {}, glosses = [short_gloss]) => {
    const occurrences = glosses.map((g, i) => ({ t: T, vid: "bulTestAA01", vt: i, title: "Video", cue_text: `${text} ${i}`, meant: { short_gloss: g } }));
    store[`s:${lang}:${text.toLowerCase()}`] = { rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang, phrase: false, short_gloss, gloss: short_gloss, save_count: glosses.length,
      first_saved: T, last_saved: T, saved_on: "2026-12-01", cue_text: text, title: "Video", ...more, occurrences };
  };
  saved("de", "abstimmen", "vote; run something by someone");
  saved("de", "Feuerwehr", "fire brigade; fire department", { gender: "f" });
  saved("de", "Band", "tape; A ligament", { gender: "n" }, ["tape; A ligament", "modern music band"]);
  saved("de", "Platz", "place; seat; square", { gender: "m" });
  saved("de", "leise", "an older meaning; and another");
  saved("de", "zieht sich um", "change clothes; get changed", { base: "sich umziehen", verb: "umziehen" });
  saved("de", "Käsebrücke", "cheese + bridge", { gender: "f", parts: [{ word: "Käse", gloss: "cheese" }, { word: "Brücke", gloss: "bridge" }] });
  saved("de", "auf der Hut", "careful; on guard", { phrase: true });
  saved("es", "sacar", "put out; take out");
  // Words of the user's level with several meanings, each heard twice: Suggested words has them.
  const near = await pop.ev(`Promise.all(['levels_de','meanings_de'].map(f=>fetch('../dict/'+f+'.json').then(r=>r.json()))).then(([l,m])=>Object.entries(l.bases).filter(([w,b])=>b.group==='3.1'&&/^[a-z]{5,}$/.test(w)&&!l.forms[w]&&m[w]&&m[w].length===1&&m[w][0][4].includes(' | ')).slice(0,6).map(x=>x[0]))`);
  store["x:bul"] = { rec: "exposure", exp_id: "bul", content_id: "youtube:bulTestAA01", vid: "bulTestAA01", title: "Video", audio_lang: "de", track_lang: "de", track_kind: "standard", mode: "standard",
    watched_on: "2026-12-01", t_start: T, t_end: "2026-12-01T10:07:00.000Z", minutes: 1, plays: [[0, near.length * 6, 1]] };
  store["t:youtube:bulTestAA01:de:standard"] = { rec: "track", content_id: "youtube:bulTestAA01", vid: "bulTestAA01", lang: "de", audio_lang: "de", kind: "standard", fetched_at: T, cues: [...near, ...near].map((x, i) => [i * 3, i * 3 + 3, x]) };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "3", es: "3" }, askLevel: false });
  const kept = () => pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.entries(x).filter(([k])=>/^s:/.test(k)).map(([k,{meanings,...v}])=>[k,v]).sort()))"), before = await kept();
  const shot = async (p, name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, p.sessionId)).result.data));
  };
  const size = (p, width, dark) => Promise.all([
    c.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false }, p.sessionId),
    c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, p.sessionId),
  ]);
  const d = await tab(HOME + "#saved");
  focus(d);
  await size(d, 1180, false);
  await until(d, "!document.getElementById('app').hidden");
  const pick = (id, value) => d.ev(`{const x=document.getElementById('${id}');x.value='${value}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  await pick("lang", "de");
  await d.ev("location.hash='saved'");
  const cell = (w) => `[...document.querySelectorAll('#tbl tbody tr:not(.fam)')].find(r=>r.querySelector('.w')?.textContent.includes('${w}'))?.querySelector('td[title]')`;
  const items = (w) => `[...(${cell(w)}?.querySelectorAll('.lomb-means li')||[])].map(x=>x.textContent).join('|')`;
  const VOTE = "to vote|to run something by someone|to adjust, to match|(sich) to coordinate, to agree";
  const is = async (what, js, want) => check(`${what}: wanted ${want}, got ${await d.ev(js)}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  await is("four meanings", items("abstimmen"), VOTE);
  await is("one meaning, no bullet", `${cell("Feuerwehr")}.innerHTML`, "fire department, firefighters");
  await is("das Band has its own", items("Band"), "ribbon, tape, band|ligament|conveyor belt|bond, tie");
  await is("our own correction", items("Platz"), "place|seat|square");
  await is("saved with an older meaning: that one", items("leise"), "an older meaning|and another");
  await is("a verb with sich stays one line", `${cell("umziehen")}.innerHTML`, "change clothes; get changed");
  check("a compound stays one line", await d.ev(`${cell("Käsebrücke")}.textContent.includes('cheese + bridge')&&!${cell("Käsebrücke")}.querySelector('li')`));
  await shot(d, "words-light");
  await d.ev(`${cell("Band")}.closest('tr').querySelector('[data-open]').click()`);
  await is("opened word: each saved meaning, its own lines", `[...document.querySelectorAll('.fam .lomb-means')].map(u=>u.children.length).join()`, "4");
  check("the bullets are lines below each other", await d.ev(`(()=>{const y=[...document.querySelectorAll('.fam .lomb-means li')].map(x=>x.getBoundingClientRect().top);return y.every((v,i)=>!i||v>y[i-1]+8)})()`));
  await shot(d, "words-open");
  await size(d, 390, true);
  await shot(d, "words-phone-dark");
  check("phone: no word is cut in two", await d.ev("[...document.querySelectorAll('#tbl .lomb-means li')].every(li=>{const r=document.createRange(),t=li.firstChild;return [...t.data.matchAll(/[a-z]+/gi)].every(m=>{r.setStart(t,m.index);r.setEnd(t,m.index+m[0].length);return r.getClientRects().length<2})})"));
  check("phone: the page is not wider than the screen", await d.ev("document.documentElement.scrollWidth<=innerWidth"));
  await size(d, 1180, false);
  // The CSV: "; " between the meanings.
  await d.ev(`window.__csv='';const B=window.Blob;window.Blob=function(p,o){window.__csv+=p.join('');return new B(p,o)};HTMLAnchorElement.prototype.click=function(){}`);
  await d.ev("document.getElementById('csv').click()");
  check("CSV", await until(d, `window.__csv.includes('"to vote; to run something by someone; to adjust, to match; (sich) to coordinate, to agree"')`));
  // Phrases stay one line.
  await d.ev("location.hash='phrases'");
  await is("a phrase stays one line", `${cell("Hut")}?.innerHTML`, "careful; on guard");
  // Suggested words.
  await d.ev("location.hash='suggested'");
  check("Suggested words: bullets", await until(d, "document.querySelectorAll('.sug-mean .lomb-means li').length>1"));
  await shot(d, "words-suggested");
  // Spanish, and meanings in the user's language.
  await pick("lang", "es");
  await d.ev("location.hash='saved'");
  await is("Spanish", items("sacar"), "to take out, to remove, to pull out|to get, to obtain|to take (a photo)|to release, to put out");
  check("nothing stored has changed", await kept() === before);
  await setSettings(pop, { nativeLang: "es" });
  await pop.ev("chrome.runtime.sendMessage({type:'fillMeanings'})");      // as the popup does when the language is changed
  await pick("lang", "de");
  check("in Spanish: that dictionary's meanings", await until(d, `(${items("abstimmen")}).includes('votar')&&!(${items("abstimmen")}).includes('to vote')`, 15000));

  // 1,000 saved words: the table is there first, the meanings follow.
  await setSettings(pop, { nativeLang: "en" });
  const words = await pop.ev(`fetch(chrome.runtime.getURL('dict/meanings_de.json')).then(r=>r.json()).then(j=>Object.values(j).flat().filter((x,i)=>i%4===0).slice(0,1000).map(x=>[x[0],x[3]]))`);
  const many = {};
  for (const [w, g] of words) many["s:de:" + w.toLowerCase()] = { ...store["s:de:leise"], key: w.toLowerCase(), text: w, words: [w], short_gloss: g, gloss: g };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(many)})`);
  const b = await tab(HOME + "#words");
  focus(b);
  await until(b, "!document.getElementById('app').hidden");
  await b.ev("{const x=document.getElementById('lang');x.value='de';x.dispatchEvent(new Event('change',{bubbles:true}))}");
  // Drawn in the page's own clock: from the click on the tab until the rows are there.
  await b.ev("window.__t=performance.now();new MutationObserver((x,o)=>{if(document.querySelectorAll('#tbl tbody tr').length>999){window.__took=Math.round(performance.now()-window.__t);o.disconnect()}}).observe(document.getElementById('tbl'),{childList:true,subtree:true});location.hash='saved'");
  check("1,000 words: the rows are there", await until(b, "window.__took>0"));
  const took = await b.ev("window.__took"), start = Date.now();
  check("1,000 words: their meanings follow", await until(b, "document.querySelectorAll('#tbl .lomb-means').length>600&&[...document.querySelectorAll('#tbl .lomb-means li')].some(x=>x.textContent.startsWith('to '))", 15000));
  console.log(`1,000 rows: drawn in ${took} ms, the lists came ${Date.now() - start} ms later`);
  await sleep(50);
}
