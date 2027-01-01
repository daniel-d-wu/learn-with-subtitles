// An opened word shows the whole sentence, put together from the captions (dashboard/lines.js, since v0.90.0): without "äh" and "[Musik]", with a capital,
// at most two lines with the word in them. And the plural of a word made of two parts.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function wholeSentences({ c, tab, check, until, setSettings, pop, focus }) {
  const T = "2026-12-01T10:00:00.000Z", store = {};
  const video = (id, lines, plays) => {
    const content_id = "youtube:" + id, day = "2026-12-01";
    store["x:" + id] = { rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: "de", track_lang: "de", track_kind: "standard", watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, ext_ver: "0.90.0", plays: plays || [[0, lines.length * 3, 1]] };
    store[`t:${content_id}:de:standard`] = { rec: "track", content_id, vid: id, lang: "de", audio_lang: "de", kind: "standard", fetched_at: T, cues: lines.map((x, i) => [i * 3, i * 3 + 2.9, x]) };
  };
  video("deWholeAA01", [
    "gestern haben wir, äh, endlich den", "alten Koffer [Musik] aus dem Keller", "geholt. Und dann", "haben wir ihn geputzt.",
    "Als die Nachbarn im letzten Sommer auf dem Balkon saßen,", "während unten auf der Straße die Kinder spielten und lachten,", "kam plötzlich ein kleiner Papagei mit bunten Federn angeflogen", "und setzte sich ganz ruhig neben die Blumen auf das Geländer.",
    "Hier gibt es viele", "Gartenstühle aus Holz.",
  ]);
  // Watched without sound: nothing of it is heard.
  video("deWholeAA02", ["Morgen kaufe ich mir", "einen Spiegel für das Bad."], [[0, 6, 0]]);
  const save = (text, line, vt, at, more, vid = "deWholeAA01") => store["s:de:" + text.toLowerCase()] = { rec: "saved", schema: 4, key: text.toLowerCase(), text, words: [text], lang: "de", phrase: false, first_saved: T, last_saved: T, saved_on: "2026-12-01", save_count: 1, short_gloss: "x", ...more, cue_text: line, title: "Video", occurrences: [{ t: T, vid, content_id: "youtube:" + vid, vt, title: "Video", cue_text: line, at: [at] }] };
  save("Koffer", "alten Koffer [Musik] aus dem Keller", 3, 1, { gender: "m" });
  save("Papagei", "kam plötzlich ein kleiner Papagei mit bunten Federn angeflogen", 18, 4, { gender: "m" });
  save("Geländer", "und setzte sich ganz ruhig neben die Blumen auf das Geländer.", 21, 10, { gender: "n" });
  save("Gartenstühle", "Gartenstühle aus Holz.", 27, 0, { gender: "m", noun_form: "plural", noun_base: "Gartenstuhl" });
  // The stored line has the end of one sentence and the start of the next.
  save("Keller", "alten Koffer [Musik] aus dem Keller geholt. Und dann", 3, 5, { gender: "m" });
  save("Umweltschutz", "Wir reden über Umweltschutz.", 3, 3, { gender: "m" });
  save("Spiegel", "einen Spiegel für das Bad.", 3, 1, { gender: "m" }, "deWholeAA02");
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "1" }, askLevel: false });

  const d = await tab(HOME);
  focus(d);
  await c.send("Page.enable", {}, d.sessionId);
  await until(d, "!document.getElementById('app').hidden");
  const is = async (what, js, want) => check(`${what}: ${JSON.stringify(want)}, but: ${JSON.stringify(await d.ev(js))}`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const size = (width) => c.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 500 }, d.sessionId);
  const shot = async (name) => { const dir = Deno.env.get("LOMB_SHOTS"); if (dir) { await sleep(200); await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, d.sessionId)).result.data)); } };
  await size(1180);
  await d.ev("document.getElementById('tab-saved').click()");
  const row = (word) => `[...document.querySelectorAll('#tbl tbody tr:not(.fam)')].find(r=>r.querySelector('td.w')?.textContent.includes('${word}'))`;
  const open = async (word) => {
    await d.ev("document.querySelector('tr.open [data-open]')?.click()");
    check(word + " is listed", await until(d, `!!(${row(word)})`));
    await d.ev(`(${row(word)}).querySelector('td.date').click()`);
    check(word + " opens", await until(d, "!!document.querySelector('.fam .sec-head')"));
    if (await d.ev("document.querySelector('.sec-head').getAttribute('aria-expanded')") !== "true") await d.ev("document.querySelector('.sec-head').click()");
  };
  const LINE = "document.querySelector('.fam-heard .fam-ex').textContent", BOLD = "[...document.querySelectorAll('.fam-heard mark')].map(x=>x.textContent).join('|')", COUNT = "[...document.querySelectorAll('.forms-bar')].map(x=>x.getAttribute('aria-label')).join(' | ')";
  await open("Koffer");
  await is("one sentence out of three captions", LINE, "Gestern haben wir, endlich den alten Koffer aus dem Keller geholt.");
  await is("the word is bold", BOLD, "Koffer");
  await is("the article from the caption before it counts", "document.querySelector('.fam-heard li').dataset.form", "den Koffer");
  await is("once, not once for each caption", "document.querySelector('.fam-heard .fam-n').textContent.includes('1 time')", true);
  await is("the link still goes to the caption with the word", "document.querySelector('.fam-heard .yt').href", "https://www.youtube.com/watch?v=deWholeAA01&t=3s");
  await shot("whole");
  await open("Gartenstuhl");
  await is("a word made of two parts has its plural", "document.querySelector('.fam-gram').textContent", "Plural: die Gartenstühle");
  await is("and its sentence fills the box", COUNT, "Singular 0 of 3 heard | Plural 1 of 3 heard");
  await open("Keller");
  await is("a line over two sentences: its sentence, once", "[...document.querySelectorAll('.fam-heard .fam-ex')].map(x=>x.textContent).join('|')", "Gestern haben wir, endlich den alten Koffer aus dem Keller geholt.");
  await open("Umweltschutz");
  check("no plural where the dictionary says there is none", await d.ev("!document.querySelector('.fam-gram')&&![...document.querySelectorAll('.bar-piece')].some(x=>x.textContent.includes('plural'))"));
  await open("Spiegel");
  await is("watched without sound: the saved form counts", COUNT, "Singular 1 of 3 heard | Plural 0 of 3 heard");
  // Each box under its own article, the genitive last and not counted; below the sentence what it counted for.
  await is("the boxes of Spiegel", "[...document.querySelectorAll('.forms-bar')].map(b=>[...b.querySelectorAll('.bar-piece')].map(p=>p.querySelector('b').textContent+(p.matches('.minor')?'*':'')+(p.matches('.filled')?'!':'')).join(' ')).join(' | ')", "der den! dem des* | die die den der*");
  await is("what the sentence counted for", "document.querySelector('.fam-heard .fam-n').textContent.split(' · ').slice(0,2).join(' · ')", "singular · accusative");
  await is("in its whole sentence", LINE, "Morgen kaufe ich mir einen Spiegel für das Bad.");
  for (const w of [1180, 390]) { await size(w); await d.ev("document.querySelector('.forms-bar').scrollIntoView({block:'center'})"); await shot('bars-' + w); check('the bars fit at ' + w, await d.ev("[...document.querySelectorAll('.bar-piece')].every(b=>b.getBoundingClientRect().right<=innerWidth-8&&b.scrollWidth<=b.clientWidth+1)&&document.documentElement.scrollWidth<=innerWidth")); }
  await size(1180);
  // Two lines at most, and the word always in them.
  const fits = "(()=>{const x=document.querySelector('.fam-heard .fam-ex'),m=x.querySelector('mark').getBoundingClientRect(),h=parseFloat(getComputedStyle(x).lineHeight)||parseFloat(getComputedStyle(x).fontSize)*1.5;const r=document.createRange();r.selectNodeContents(x);return [r.getBoundingClientRect().height<=h*2+4,m.width>0,document.documentElement.scrollWidth<=innerWidth].join()})()";
  for (const width of [1180, 768, 390, 320]) {
    await size(width);
    for (const word of ["Papagei", "Geländer"]) {
      await open(word);
      await sleep(80);
      await is(`${word} at ${width} px: two lines, with the word`, fits, "true,true,true");
      await is(`${word} at ${width} px: bold`, BOLD, word);
      if (width < 500) check("cut with dots", await d.ev(`(${LINE}).includes('…')`));
      await shot(`whole-${word}-${width}`);
    }
  }
  await size(1180);
  await sleep(100);
  check("wider again: more of the sentence", await until(d, `(${LINE}).length>150`));
}
