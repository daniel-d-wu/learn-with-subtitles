// An opened word on My Words never waits forever (since v0.57.3): Lomb restarted before the answer, no answer at all, and very long "words".
// German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function openAgain({ tab, check, until, setSettings, pop, focus, c }) {
  const LONG = "ha".repeat(60), store = {}; // 120 letters, as automatic captions write laughing
  const LINES = {
    de: ["Du rufst mich.", "Der Tisch ist alt.", "Die Tische sind neu.", "Er sieht mich.", "Ich rufe dich an.", "Du rufst laut.", LONG + "."],
    es: ["Te acuerdas de Ana.", "La mesa es vieja.", "Las mesas son nuevas.", "Ana come.", "Me acuerdo de ti.", "Te acuerdas bien.", LONG + "."],
  };
  for (const [lang, lines] of Object.entries(LINES)) {
    const id = lang + "AgainAA01", content_id = "youtube:" + id;
    store["x:" + id] = { rec: "exposure", exp_id: id, content_id, vid: id, title: "Video", audio_lang: lang, track_lang: lang, track_kind: "standard", watched_on: "2026-12-01", t_start: "2026-12-01T10:00:00.000Z", t_end: "2026-12-01T10:05:00.000Z", minutes: 1, plays: [[0, lines.length * 3, 1]] };
    store["t:" + id] = { rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", cues: lines.map((t, i) => [i * 3, i * 3 + 3, t]) };
  }
  // Saved a day before; the base words come from the extension.
  const save = (lang, text, more) => {
    const t = "2026-11-30T10:00:00.000Z", line = "Alt.";
    store[`s:${lang}:${text.toLowerCase()}`] = { rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang, phrase: false, first_saved: t, last_saved: t, saved_on: "2026-11-30", save_count: 1, short_gloss: "x", ...more, occurrences: [{ t, vid: null, content_id: null, cue_text: line }], cue_text: line, title: "Video" };
  };
  save("de", "Tisch", { gender: "m" }); save("de", "rufst", { base: "rufen" }); save("de", LONG);
  save("es", "mesa", { gender: "f" }); save("es", "acuerdo", { base: "acordarse" }); save("es", LONG);
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "1", es: "1" }, askLevel: false });
  const row = (word) => `[...document.querySelectorAll('#tbl tr.opens')].find(r=>r.querySelector('td.w').firstChild.textContent.replace(/^(der|die|das|el|la) /,'')==='${word}')`;
  const click = (d, word) => d.ev(`(${row(word)}).querySelector('td.date').click()`);
  const FORMS = "[...new Set([...document.querySelectorAll('.fam li b')].map(b=>b.textContent.replace('★ ','').trim()))].sort().join()";
  const FAM = "document.querySelector('.fam')?.textContent||''";
  const is = async (d, what, js, want, ms) => check(`${what}: wanted "${want}", got "${await d.ev(js)}"`, await until(d, `(${js})===${JSON.stringify(want)}`, ms));
  // The page's questions of a kind in `lost` never arrive. The wait for an answer is shortened from 20 seconds to 0.7.
  const page = async (lang, lost) => {
    const d = await tab("about:blank");
    focus(d);
    await c.send("Page.enable", {}, d.sessionId);
    await c.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.lost=${JSON.stringify(lost)};window.asked=[];window.answers=0;addEventListener('message',e=>{if(e.data&&e.data.__lomb==='bases'&&e.data.bases)answers++});try{localStorage.setItem('lomb-learning','${lang}')}catch{}
        const post=window.postMessage.bind(window),later=window.setTimeout.bind(window);
        window.postMessage=(m,o)=>{const k=m&&(m.verbs?'verbs':m.__lomb);if(['bases','verbs'].includes(k)){asked.push(k);if(lost.includes(k))return}post(m,o)};
        window.setTimeout=(f,ms,...a)=>later(f,ms===20000?700:ms,...a);`,
    }, d.sessionId);
    await d.go(HOME);
    await until(d, "!document.getElementById('app').hidden");
    await d.ev(`{const x=document.getElementById('lang');x.value='${lang}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
    await d.ev("document.getElementById('tab-saved').click()");
    await until(d, `!!(${row(lang === "de" ? "Tisch" : "mesa")})`);
    return d;
  };
  const close = (d) => c.send("Target.closeTarget", { targetId: d.targetId });
  // The save has no article. Its own row stays alongside the two article groups heard later.
  const W = {
    de: { noun: "Tisch", nouns: "Tisch,der Tisch,die Tische", row: "rufen", verbs: "rufst" },
    es: { noun: "mesa", nouns: "mesa,mesas", row: "acordarse", verbs: "acuerdo,me acuerdo,te acuerdas" },
  };
  for (const lang of ["de", "es"]) {
    const w = W[lang];
    // Everything answers: prepared when the page opens, also with the overlong word.
    let d = await page(lang, []);
    check(lang + ": asked before a word is opened", await until(d, "asked.includes('bases')"));
    await click(d, w.noun);
    await is(d, lang + ": the noun, in a list with an overlong word", FORMS, w.nouns);
    await click(d, w.row);
    await is(d, lang + ": the verb", FORMS, w.verbs);
    await click(d, LONG);
    await is(d, lang + ": the overlong word itself opens", FORMS, LONG);
    await sleep(600);
    const n1 = await d.ev("answers");
    await sleep(600);
    check(lang + ": base words asked once, and the answer isn't answered again: " + n1, await d.ev("asked.filter(x=>x==='bases').length+' '+answers") === "1 " + n1 && n1 <= 4);
    await close(d);

    // No answer: one more try by itself, then a line with a button.
    for (const [kind, word, want] of [["bases", w.noun, w.nouns], ["verbs", w.row, w.verbs]]) {
      d = await page(lang, [kind]);
      await click(d, word);
      await is(d, `${lang}, ${kind} lost: says so`, FAM, "Lomb got no answer for this word. Try again", 6000);
      check(`${lang}, ${kind} lost: asked at least twice`, await d.ev(`asked.filter(x=>x==='${kind}').length`) >= 2);
      const n = await d.ev("asked.length");
      await sleep(1600);
      check(`${lang}, ${kind} lost: then it rests`, await d.ev("asked.length") === n);
      await d.ev("lost.length=0;document.querySelector('[data-fam-again]').click()");
      await is(d, `${lang}, ${kind}: Try again works`, FORMS, want);
      await close(d);
    }

    // Lomb restarts while the page waits: the new copy answers, without a reload of the page.
    d = await page(lang, ["bases", "verbs"]);
    await click(d, w.row);
    await d.ev("lost.length=0");
    await c.send("Extensions.loadUnpacked", { path: Deno.realPathSync("extension") });
    await is(d, lang + ": after a restart in the middle", FORMS, w.verbs, 9000);
    await click(d, w.noun);
    await is(d, lang + ": and the other words", FORMS, w.nouns);
    await close(d);
  }
}
