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
  saved("de", "bewirbt sich", "apply", { base: "sich bewerben", verb: "bewerben" });
  saved("de", "bewerben", "apply; try to win favour/favor");
  saved("de", "Wandern", "gerund of wandern", { gender: "n" });
  saved("de", "laut", "a meaning from long ago");
  saved("de", "Rindfleischetikettierungsgesetz", "a law", { gender: "n" });
  saved("de", "Bewerbungsunterlagen", "application documents", { gender: "pl" });
  saved("de", "Käsebrücke", "cheese + bridge", { gender: "f", parts: [{ word: "Käse", gloss: "cheese" }, { word: "Brücke", gloss: "bridge" }] });
  saved("de", "Ohr", "ear", { gender: "n", gloss: "ear" });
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
  // Saved words (since v0.88.0): the meanings are in the opened word. Both sections are left open here; the page remembers it.
  await d.ev("localStorage.setItem('lomb-sections','[\"forms\",\"meaning\"]');location.reload()");
  await sleep(800);
  await until(d, "!document.getElementById('app').hidden");
  const rowWith = (w) => `[...document.querySelectorAll('#tbl tbody tr.opens')].find(r=>r.querySelector('.w').textContent.includes('${w}'))`;
  const MEAN = "document.querySelector('.fam #sec-meaning')", ITEMS = `[...(${MEAN}?.querySelectorAll('.lomb-means li')||[])].map(x=>x.firstChild.textContent.trim()).join('|')`;
  const openWord = async (w) => {
    await until(d, `!!(${rowWith(w)})`);
    await d.ev(`{const r=${rowWith(w)};if(!r.matches('.open'))r.querySelector('[data-open]').click()}`);
    check(w + " opens", await until(d, `(${rowWith(w)}).matches('.open')&&!!document.querySelector('.fam .word-sec')`));
  };
  // Saved phrases keep their column.
  const cell = (w) => `[...document.querySelectorAll('#tbl tbody tr:not(.fam)')].find(r=>r.querySelector('.w')?.textContent.includes('${w}'))?.querySelector('td[title]')`;
  const VOTE = "to vote|to run something by someone|to adjust, to match|(sich) to coordinate, to agree";
  const is = async (what, js, want) => check(`${what}: wanted ${want}, got ${await d.ev(js)}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const means = async (what, w, want) => { await openWord(w); await is(what, ITEMS, want); };
  await means("four meanings", "abstimmen", VOTE);
  await means("one meaning has a dot too", "Feuerwehr", "fire department, firefighters");
  await means("das Band has its own, die Band below it", "Band", "ribbon, tape, band|ligament|conveyor belt|bond, tie|modern music band");
  await means("our own correction", "Platz", "place|seat|square");
  await openWord("leise");
  await is("saved with an older meaning: today's", `(${ITEMS}).length>0&&!(${ITEMS}).includes('older')`, true);
  await means("not clear which one it was: the old one stays", "laut", "a meaning from long ago");
  await means("a verb with sich: its own meaning", "sich bewerben", "to apply");
  await means("saved as a gerund: the meanings of the verb", "Wandern", "to hike, to go trekking|to wander, to migrate, to move spontaneously, to end up (somewhere)");
  await is("… and gerund of it is the small label", "[...document.querySelectorAll('#tbl td.w')].find(x=>x.textContent.includes('Wandern')).querySelector('.lomb-form-note')?.textContent", "gerund of wandern");
  await is("no label for the others", "document.querySelectorAll('#tbl td.w .lomb-form-note').length", 2);
  const lines = (w) => `(()=>{const td=[...document.querySelectorAll('#tbl td.w')].find(x=>x.textContent.includes('${w}')),i=document.createTreeWalker(td,4);let t;while((t=i.nextNode())&&!t.data.includes('${w}'));const at=t.data.indexOf('${w}'),r=document.createRange();r.setStart(t,at);r.setEnd(t,at+${w.length});return new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size})()`;
  for (const [width, name] of [[1180, "wide"], [900, "half a screen"], [390, "phone"]]) {
    await size(d, width, false);
    await is(`${name}: no word is broken in the middle`, `[${lines("Bewerbungsunterlagen")},${lines("Feuerwehr")},${lines("Wandern")}].join()`, "1,1,1");
  }
  await is("a very long one has its language, for the hyphen", "document.querySelector('#tbl td.w .long')?.lang+' '+document.querySelectorAll('#tbl td.w .long').length", "de 1");
  await size(d, 1180, false);
  await openWord("Käsebrücke");
  await is("a compound stays one line", `${MEAN}.querySelectorAll('li').length+' '+${MEAN}.textContent.includes('cheese + bridge')`, "1 true");
  // The explanation in brackets: behind a small sign, above it when pointed at, with the keyboard and on a tap.
  await openWord("Ohr");
  await is("an explanation has its sign", `${ITEMS}+' / '+${MEAN}.querySelector('.mean-note')?.dataset.note`, "ear / the auditory organ");
  const TIP = `getComputedStyle(${MEAN}.querySelector('.mean-note'),'::after').content`;
  await is("closed at first", TIP, "none");
  await d.ev(`${MEAN}.querySelector('.mean-note').focus()`);
  await is("the keyboard opens it", TIP, '"the auditory organ"');
  await shot(d, "words-note");
  await d.ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await is("Escape closes it", TIP, "none");
  await d.ev(`${MEAN}.querySelector('.mean-note').click()`);
  await is("a tap opens it", TIP, '"the auditory organ"');
  await openWord("Feuerwehr");
  await is("no sign without an explanation", `!!${MEAN}.querySelector('.mean-note')`, false);
  // The search finds a word by its meaning.
  const search = (q) => d.ev(`{const q=document.getElementById('q');q.value=${JSON.stringify("")}+'${q}';q.dispatchEvent(new Event('input',{bubbles:true}))}`);
  await search("conveyor");
  await is("found by a meaning", "[...document.querySelectorAll('#tbl td.w')].map(x=>x.firstChild.textContent).join()", "das Band");
  await search("");
  await shot(d, "words-light");
  await d.ev("document.querySelector('#tbl td.w .long').scrollIntoView({block:'center'})");
  await shot(d, "words-long");
  await d.ev("scrollTo(0,0)");
  await openWord("Band");
  await is("opened word: each saved meaning, its own lines", `[...document.querySelectorAll('.fam .lomb-means')].map(u=>u.children.length).join()`, "4,1");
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
  await means("Spanish", "sacar", "to take out, to remove, to pull out|to get, to obtain|to take (a photo)|to release, to put out");
  check("nothing stored has changed", await kept() === before);
  await setSettings(pop, { nativeLang: "es" });
  await pop.ev("chrome.runtime.sendMessage({type:'fillMeanings'})");      // as the popup does when the language is changed
  await pick("lang", "de");
  await openWord("abstimmen");
  check("in Spanish: that dictionary's meanings", await until(d, `(${ITEMS}).includes('votar')&&!(${ITEMS}).includes('to vote')`, 15000));

  // 1,000 saved words: the table is there first, the meanings follow.
  await setSettings(pop, { nativeLang: "en" });
  const words = await pop.ev(`fetch(chrome.runtime.getURL('dict/meanings_de.json')).then(r=>r.json()).then(j=>Object.values(j).flat().filter((x,i)=>i%4===0).slice(0,1000).map(x=>[x[0],x[3]]))`);
  const many = {};
  for (const [w, g] of words) many["s:de:" + w.toLowerCase()] = { ...store["s:de:leise"], key: w.toLowerCase(), text: w, words: [w], short_gloss: Object.keys(many).length % 4 ? g : "an older meaning", gloss: g };      // every fourth: looked up again
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(many)})`);
  const b = await tab(HOME + "#words");
  focus(b);
  await until(b, "!document.getElementById('app').hidden");
  await b.ev("{const x=document.getElementById('lang');x.value='de';x.dispatchEvent(new Event('change',{bubbles:true}))}");
  // Drawn in the page's own clock: from the click on the tab until the rows are there.
  await b.ev("window.__t=performance.now();new MutationObserver((x,o)=>{if(document.querySelectorAll('#tbl tbody tr').length>999){window.__took=Math.round(performance.now()-window.__t);o.disconnect()}}).observe(document.getElementById('tbl'),{childList:true,subtree:true});location.hash='saved'");
  check("1,000 words: the rows are there", await until(b, "window.__took>0"));
  // Opening one: as fast as before, and with today's meaning.
  await b.ev("localStorage.setItem('lomb-sections','[\"meaning\"]')");
  await until(b, "!!document.querySelector('#tbl tr.opens')");
  await sleep(2500);
  const times = [];
  for (const n of [1, 5, 9, 13, 17]) {
    times.push(await b.ev(`(()=>{const t=performance.now();document.querySelectorAll('#tbl tr.opens')[${n}].querySelector('[data-open]').click();return Math.round(performance.now()-t)})()`));
    await sleep(300);
  }
  check("1,000 words: one opens with its meaning", await until(b, "!!document.querySelector('.fam .lomb-means li')&&!document.querySelector('.fam').textContent.includes('an older meaning')"));
  console.log(`1,000 rows: drawn in ${await b.ev("window.__took")} ms, a word opens in ${times.join(", ")} ms`);
  await sleep(50);
}
