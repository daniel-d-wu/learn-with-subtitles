// The filter Pattern on My Words (since v0.48.0): saved first, then heard, each with a sentence and how often it was heard.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function patternFilter(
  { tab, check, until, setSettings, pop, focus, c },
) {
  const T = "2026-12-01T10:00:00.000Z", store = {};
  // sound: how many of the lines played with the sound on.
  const video = (id, lang, day, lines, sound = lines.length) => {
    const content_id = "youtube:" + id;
    store["x:" + id + day] = {
      rec: "exposure", exp_id: id + day, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard",
      watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, sound * 3, 1], [sound * 3, lines.length * 3, 0]],
    };
    store[`t:${content_id}:${lang}:standard`] = {
      rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", fetched_at: T, cues: lines.map((t, i) => [i * 3, i * 3 + 3, t]),
    };
  };
  const A = ["Er zieht sich schnell um.", "Er ruft dich an.", "Sie ruft ihre Mutter an.", "Er legt das Buch auf den Tisch.", "Sie wartet im Garten.", "Wir gehen in den Garten.", "Er steht auf."];
  video("dePatAAA01", "de", "2026-12-01", A, 6);
  video("dePatAAA01", "de", "2026-12-03", A, 2);
  video("esPatAAA01", "es", "2026-12-02", ["Me acuerdo de ti.", "Ayer soñé contigo."]);
  const saved = (key, text, more, line) => {
    store[key] = {
      rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang: "de", phrase: false, first_saved: T, last_saved: T, saved_on: "2026-12-01", save_count: 1,
      short_gloss: "x", ...more, cue_text: line, occurrences: [{ t: T, vid: "dePatAAA01", content_id: "youtube:dePatAAA01", vt: 3, cue_text: line, ...(more.at ? { at: more.at } : {}) }],
    };
  };
  saved("s:de:zieht sich um|verb", "zieht sich um", { verb: "umziehen", base: "sich umziehen", at: [1, 2, 4] }, "Er zieht sich schnell um.");
  saved("s:de:freue mich|verb", "freue mich", { verb: "freuen", base: "sich freuen", at: [1, 2] }, "Ich freue mich.");
  saved("s:de:garten", "Garten", { gender: "m" }, "Wir gehen in den Garten.");
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "1", es: "1" }, askLevel: false });
  const kept = "chrome.storage.local.get(null).then(x=>JSON.stringify(Object.entries(x).filter(([k])=>/^[stx]:/.test(k)).sort()))", before = await pop.ev(kept);

  const d = await tab(HOME);
  focus(d);
  await until(d, "!document.getElementById('app').hidden");
  const pick = (page, id, value) => page.ev(`{const x=document.getElementById('${id}');x.value='${value}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  const is = async (what, js, want) => check(`${what}: "${want}", but: "${await d.ev(js)}"`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const ROWS = "[...document.querySelectorAll('#tbl tbody tr:not(.fam)')].map(r=>r.matches('.part')?r.textContent.trim()+':':r.querySelector('td.n')?r.querySelector('td.w').firstChild.textContent+' '+(r.querySelector('td.n').textContent.trim()||'-'):r.textContent.trim()).join(' | ')";
  await pick(d, "lang", "de");
  const all = await d.ev("document.querySelectorAll('#tbl tr.opens').length");
  await is("the choices", "[...document.querySelectorAll('#pattern option')].map(o=>o.textContent).join('|')", "All patterns|Reflexive verbs|Split verbs|Verbs with a preposition|Accusative after a preposition|Dative after a preposition");

  await pick(d, "pattern", "r");
  await is("reflexive verbs, heard on two days", ROWS, "Saved: | sich umziehen 2 | sich freuen -");
  await is("the pattern is marked", "[...document.querySelectorAll('#tbl td.ex')][0].querySelectorAll('mark').length", 3);
  check("the sentence goes to its moment", (await d.ev("document.querySelector('#tbl td.ex a').href")) === "https://www.youtube.com/watch?v=dePatAAA01&t=0s");
  await pick(d, "pattern", "s");
  await is("split verbs: saved, then heard; the muted line does not count", ROWS, "Saved: | sich umziehen 2 | Heard, not saved: | anrufen 3");
  await d.ev("[...document.querySelectorAll('#tbl tr.opens')].at(-1).querySelector('td.n').click()");
  await is("the open word has the same count", "document.querySelector('.fam li b')?.textContent+' '+parseInt(document.querySelector('.fam-n')?.textContent)", "ruft an 3");
  await pick(d, "pattern", "a");
  await is("accusative", ROWS, "Saved: | in den Garten 1 | Heard, not saved: | auf den Tisch 1");
  await pick(d, "pattern", "d");
  await is("dative", ROWS, "Saved: | im Garten 1");
  check("no CSV of a pattern", await d.ev("document.getElementById('csv').hidden"));
  await d.ev("document.getElementById('tab-saved').click()");
  await pick(d, "pattern", "s");
  await is("Saved words: only the saved ones", ROWS, "sich umziehen 2");
  await d.ev("document.getElementById('tab-phrases').click()");
  check("phrases have no patterns", await d.ev("document.getElementById('pattern').hidden&&!document.getElementById('csv').hidden"));
  await d.ev("document.getElementById('tab-words').click()");
  await pick(d, "pattern", "");
  await is("all words again", "document.querySelectorAll('#tbl tr.opens').length", all);

  await pick(d, "lang", "es");
  await is("Spanish: two patterns", "[...document.querySelectorAll('#pattern option')].map(o=>o.value).join('|')", "|r|p");
  await pick(d, "pattern", "p");
  await is("verbs with their preposition", ROWS, "Heard, not saved: | acordarse de 1 | soñar con 1");
  await d.ev("[...document.querySelectorAll('#tbl tr.opens')].at(-1).querySelector('td.n').click()");
  await is("the open word is the verb, with what it needs", "(document.querySelector('.fam-gram')?.textContent||'').trim()+' | '+document.querySelector('.fam li b')?.textContent", "Needs: con | soñé");
  await d.ev("[...document.querySelectorAll('#tbl tr.opens')].at(-1).querySelector('td.n').click()");
  await pick(d, "pattern", "r");
  await is("acordarse", ROWS, "Heard, not saved: | acordarse 1");

  // Kept per video, and only worked out again when the subtitles change.
  const stored = "chrome.storage.local.get(null).then(x=>Object.keys(x).filter(k=>k.startsWith('p:')).sort().join())";
  await is("(page still shows it)", ROWS, "Heard, not saved: | acordarse 1");
  check("one record per video", (await pop.ev(stored)) === "p:youtube:dePatAAA01:de:standard,p:youtube:esPatAAA01:es:standard");
  await pop.ev("chrome.storage.local.get('p:youtube:esPatAAA01:es:standard').then(x=>{const r=x['p:youtube:esPatAAA01:es:standard'];r.hits=[[1,'r','testarse',[0,1]]];return chrome.storage.local.set({'p:youtube:esPatAAA01:es:standard':r})})");
  await d.ev("location.reload()");
  await sleep(1200);
  await until(d, "!document.getElementById('app').hidden");
  await pick(d, "lang", "es");
  await pick(d, "pattern", "r");
  await is("the kept result is used", ROWS, "Heard, not saved: | testarse 1");
  await pop.ev("chrome.storage.local.get('t:youtube:esPatAAA01:es:standard').then(x=>{const r=x['t:youtube:esPatAAA01:es:standard'];r.fetched_at='2026-12-05T10:00:00.000Z';return chrome.storage.local.set({'t:youtube:esPatAAA01:es:standard':r})})");
  await d.ev("location.reload()");
  await sleep(1200);
  await until(d, "!document.getElementById('app').hidden");
  await pick(d, "lang", "es");
  await pick(d, "pattern", "r");
  await is("other subtitles: worked out again", ROWS, "Heard, not saved: | acordarse 1");
  await d.ev("{const q=document.getElementById('q');q.value='zzz';q.dispatchEvent(new Event('input',{bubbles:true}))}");
  await is("nothing found", ROWS, "No words match.");
  await d.ev("{const q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input',{bubbles:true}))}");

  for (const [lang, text] of [["de", "Alle Muster|Reflexive Verben|Verben mit Präposition"], ["es", "Todos los patrones|Verbos reflexivos|Verbos con preposición"]]) {
    await setSettings(pop, { nativeLang: lang });
    await is("in " + lang, "[...document.querySelectorAll('#pattern option')].map(o=>o.textContent).join('|')", text);
  }
  await c.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true }, d.sessionId);
  await sleep(300);
  check("phone: the menu fits the screen", await d.ev("(()=>{const r=document.getElementById('pattern').getBoundingClientRect();return r.left>=0&&r.right<=375&&r.width>50})()"));
  const now = JSON.parse(await pop.ev(kept)), was = JSON.parse(before), strip = (x) => JSON.stringify(x.map(([k, v]) => [k, { ...v, fetched_at: 0 }]));
  check("saved words, viewings and subtitles are untouched", strip(now) === strip(was));

  const x = await tab(HOME + "?example");
  focus(x);
  await until(x, "!!document.querySelector('#tbl tr.opens')");
  await x.ev("document.getElementById('tab-words').click()");
  for (const p of ["r", "s", "a", "d"]) {
    await pick(x, "pattern", p);
    check("example: " + p, await until(x, "document.querySelectorAll('#tbl tr.opens td.ex mark').length>2"));
  }
}
