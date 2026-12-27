// A word opens on My Words (since v0.47.0): all its forms, each with an own sentence and how often it was heard.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function wordOpens(
  { tab, check, until, setSettings, pop, focus, c },
) {
  const T = "2026-12-01T10:00:00.000Z", store = {};
  // Two videos, each watched with sound from start to end.
  const video = (id, lang, day, lines) => {
    const content_id = "youtube:" + id, end = lines.length * 3;
    store["x:" + id] = {
      rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard",
      watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, end, 1]],
    };
    store["t:" + id] = {
      rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", cues: lines.map((t, i) => [i * 3, i * 3 + 3, t]),
    };
  };
  video("deTestAAA01", "de", "2026-12-01", [
    "Wir ziehen morgen um.", "Er zieht sich schnell um.", "Sie ist gestern umgezogen.", "Ich ziehe die Jacke an.", "Er zieht den Wagen.",
    "Ich warte auf den Bus.", "Er ruft dich an.", "In der Küche ist es warm.", "Die Küchen sind klein.",
    "Ich bleibe hier, weil es regnet.", "Er schläft, weil er müde ist.", "Wir lesen, weil es Spaß macht.", "Sie geht, weil sie muss.",
    "Er kommt, weil er will.", "Wir essen, weil es schmeckt.", "Sie ruft ihre Mutter an.",
  ]);
  video("esTestAAA01", "es", "2026-12-02", ["Me acuerdo de ti.", "Ayer soñé contigo.", "Dame la mano.", "Tiene las manos frías."]);
  const occ = (cue_text, more = {}) => ({ t: T, vid: "deTestAAA01", content_id: "youtube:deTestAAA01", vt: 3, title: "Video", cue_text, ...more });
  const saved = (key, text, more, occs) => {
    store[key] = {
      rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang: "de", phrase: false, first_saved: T, last_saved: T,
      saved_on: "2026-12-01", save_count: occs.length, ...more, occurrences: occs, cue_text: occs.at(-1).cue_text, title: "Video",
    };
  };
  saved("s:de:zieht sich um|verb", "zieht sich um", { verb: "umziehen", base: "sich umziehen", short_gloss: "change clothes" }, [
    occ("Er zieht sich schnell um.", { at: [1, 2, 4], meant: { base: "sich umziehen", short_gloss: "change clothes" } }),
  ]);
  saved("s:de:bank", "Bank", { gender: "f", short_gloss: "bench" }, [
    occ("Wir sitzen auf der Bank.", { meant: { short_gloss: "bench" } }),
    occ("Das Geld ist auf der Bank.", { meant: { short_gloss: "bank" }, vid: null, content_id: null }),
  ]);
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "1", es: "1" }, askLevel: false });
  // Not meanings: when the user switches the language, the background adds the meaning in it to the saved words.
  const before = await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.entries(x).filter(([k])=>/^[stx]:/.test(k)).map(([k,{meanings,...v}])=>[k,v]).sort()))");

  const d = await tab(HOME);
  focus(d);
  await until(d, "!document.getElementById('app').hidden");
  const pick = (id, value) => d.ev(`{const x=document.getElementById('${id}');x.value='${value}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  await pick("lang", "de");
  const row = (word) => `[...document.querySelectorAll('#tbl tr.opens')].find(r=>r.querySelector('td.w').firstChild.textContent.replace(/^(der|die|das|el|la) /,'')==='${word}')`;
  const more = "document.getElementById('more-btn').click()";
  // What the open row says: "form n | sentence", and the lines around it.
  const FORMS = "[...document.querySelectorAll('.fam li')].filter(l=>l.querySelector('b')).map(l=>(l.querySelector('b')?.textContent.trim()||'')+' '+(parseInt(l.querySelector('.fam-n')?.textContent)||0)).join(', ')";
  const GRAM = "document.querySelector('.fam-gram')?.textContent.trim()||''";
  const ALSO = "[...document.querySelectorAll('[data-fam-base]')].map(b=>b.textContent).sort().join()";
  const is = async (what, js, want) => check(`${what}: "${want}", but: "${await d.ev(js)}"`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const open = async (word) => {
    await d.ev(`document.querySelector('tr.open [data-open]')?.click()`);
    if (!(await until(d, `!!(${row(word)})`))) { await d.ev(more); await sleep(200); }
    await d.ev(`(${row(word)}).querySelector('td.date').click()`);
    check(word + " opens", await until(d, "!!document.querySelector('.fam li, .fam p')&&!document.querySelector('.fam').textContent.includes('Looking through')"));
  };

  // The row's sentence marks the whole verb (since v0.53.4), also with no colors on; the pieces' own rows only themselves.
  const marked = async (word, want, line) => {
    if (!(await until(d, `!!(${row(word)})`, 1500))) { await d.ev(more); await sleep(200); }
    await is(`marked for ${word}`, `[...(${row(word)}).querySelectorAll('td.ex mark')].map(m=>m.textContent).join(' ')`, want);
    if (line) await is("in its sentence", `(${row(word)}).querySelector('td.ex').textContent.trim()`, line);
  };
  await d.ev("localStorage.setItem('lomb-show','[]');location.reload()");
  await sleep(1200);
  await until(d, "!document.getElementById('app').hidden");
  await pick("lang", "de");
  await marked("ziehen", "ziehen um", "Wir ziehen morgen um.");
  await d.ev("localStorage.removeItem('lomb-show');location.reload()");
  await sleep(1200);
  await until(d, "!document.getElementById('app').hidden");
  await pick("lang", "de");
  await marked("ziehen", "ziehen um");
  await marked("um", "um");
  await marked("sich", "sich");
  await marked("Wagen", "Wagen");
  await pick("lang", "es");
  await marked("acuerdo", "Me acuerdo");
  await marked("soñé", "soñé");
  await pick("lang", "de");

  await open("Wagen");
  await open("umgezogen");
  await is("umziehen, all forms", `${FORMS}.split(', ').sort().join(', ')`, "umgezogen 1, ziehen um 1");
  await is("umziehen, grammar", GRAM, "Separable: ziehen … um");
  await is("umziehen, link", ALSO, "sich umziehen");
  await d.ev("document.querySelector('[data-fam-base]').click()");
  await is("the link opens sich umziehen, saved with a star", FORMS, "★ zieht sich um 1");
  await is("its grammar", GRAM, "sich umziehen Separable: zieht … um · Reflexive: sich umziehen");
  await is("and back", ALSO, "umziehen");
  check("the pieces are marked", (await d.ev("[...document.querySelectorAll('.fam-ex mark')].map(m=>m.textContent).join(' ')")) === "zieht sich um");
  await is("the sentence goes to its moment", "document.querySelector('.fam-ex a').href", "https://www.youtube.com/watch?v=deTestAAA01&t=3s");
  await open("warte");
  await is("warten", FORMS, "warte 1");
  await open("ruft");
  await is("ruft, only heard as ruft … an", FORMS, "ruft an 2");
  await is("anrufen, grammar", GRAM, "anrufen Separable: ruft … an");
  await open("Küche");
  await is("Küche", `${FORMS}.split(', ').sort().join(', ')`, "Küche 1, Küchen 1");
  await is("Küche, plural", GRAM, "Plural: die Küchen");
  await open("auf");
  await is("auf: nothing to say", GRAM, "");
  await open("weil");
  await is("weil", GRAM, "The verb goes to the end");
  await is("five sentences", "document.querySelectorAll('.fam li').length", 5);
  await d.ev("document.querySelector('[data-fam-more]').click()");
  await is("then all", "document.querySelectorAll('.fam li').length", 6);
  await d.ev(`(${row("weil")}).querySelector('td.date').click()`);
  check("a second click closes it", await until(d, "!document.querySelector('.fam')"));

  // Keyboard: the arrow is a button, and keeps the focus.
  await d.ev(`(${row("warte")}).querySelector('[data-open]').focus()`);
  await d.ev("document.activeElement.click()");
  check("keyboard: open, the focus stays", await until(d, "!!document.querySelector('.fam li')&&document.activeElement.matches('tr.open [data-open][aria-expanded=true]')"));
  // The flag and the level card are not the row.
  await d.ev(`(${row("auf")}).querySelector('.flag').click()`);
  check("a click on the flag opens nothing", await d.ev("document.querySelectorAll('.fam').length===1&&document.querySelector('tr.open td.w').textContent.startsWith('warte')"));

  await d.ev("document.getElementById('tab-saved').click()");
  await open("Bank");
  await is("two meanings, each with its line", "[...document.querySelectorAll('.fam ul')][0].innerText.replace(/\\s+/g,' ').trim()", "bench Wir sitzen auf der Bank. bank Das Geld ist auf der Bank.");
  await open("zieht sich um");
  await is("a saved verb opens as itself", FORMS, "★ zieht sich um 1");
  await d.ev("document.getElementById('tab-phrases').click()");
  check("phrases don't open", await d.ev("!document.querySelector('tr.opens, .opener')"));
  await d.ev("document.getElementById('tab-words').click()");

  await pick("lang", "es");
  await open("acuerdo");
  await is("acordarse", FORMS, "me acuerdo 1");
  await is("acordarse, grammar", GRAM, "acordarse Needs: de · Reflexive: acordarse");
  await open("soñé");
  await is("soñar", FORMS, "soñé 1");
  await open("mano");
  await is("mano", `${FORMS}.split(', ').sort().join(', ')`, "mano 1, manos 1");
  await is("mano, plural", GRAM, "Plural: las manos");

  for (const [lang, text] of [["de", "Plural: las manos|Was du davon gesehen hast"], ["es", "Plural: las manos|Lo que has visto"]]) {
    await setSettings(pop, { nativeLang: lang });
    await is("in " + lang, `(${GRAM})+'|'+document.querySelector('.fam h3').textContent`, text);
  }
  await c.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true }, d.sessionId);
  await sleep(300);
  check("phone: the open word fits the screen", await d.ev("(()=>{const r=document.querySelector('.fam > td > div').getBoundingClientRect();return r.left>=0&&r.right<=376})()"));
  const after = await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.entries(x).filter(([k])=>/^[stx]:/.test(k)).map(([k,{meanings,...v}])=>[k,v]).sort()))");
  check("saved words, viewings and subtitles are untouched", before === after);

  const x = await tab(HOME + "?example");
  focus(x);
  await until(x, "!!document.querySelector('#tbl tr.opens')");
  await x.ev("document.querySelector('#tbl tr.opens td.date').click()");
  check("example: a saved word opens", await until(x, "!!document.querySelector('.fam .fam-star')&&document.querySelector('.fam-ex').textContent.length>10"));
  await x.ev("document.getElementById('tab-words').click()");
  await x.ev("[...document.querySelectorAll('#tbl tr.opens')].find(r=>/[a-z]en$/.test(r.querySelector('td.w').firstChild.textContent)).querySelector('td.date').click()");
  check("example: a heard word opens", await until(x, "!!document.querySelector('.fam li b')"));
  await sleep(300);
}
