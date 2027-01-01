// "Clear all suggestions" on My Words (since v0.55.2), German and Spanish.
import { sleep } from "./chrome.js";
export default async function clearSuggestions(
  { c, pop, tab, check, until, store, setSettings, playToEnd },
) {
  const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
  await setSettings(pop, {
    nativeLang: "en",
    myLevel: { de: "2", es: "2" },
    askLevel: false,
    hunts: { de: [], es: [] }, // with Vocabulary Hunter on, a video gives no suggestions
  });
  const watch = async (id) => {
    const y = await tab("https://www.youtube.com/watch?v=" + id);
    await until(y, "!!document.querySelector('.lomb-panel,.lomb-ov')");
    await playToEnd(y);
    await y.go("about:blank");
  };
  await watch("devid1");
  await watch("esvid1");
  const d = await tab(HOME + "#suggested");
  await c.send("Page.enable", {}, d.sessionId);
  // has: whether this language has suggestions. The page is empty for a moment while the word levels load, so an empty page alone says nothing.
  const pick = async (lang, has = true) => {
    await until(d, `!!document.querySelector('#lang option[value=${lang}]')`);
    await d.ev(
      `(()=>{const l=document.querySelector('#lang');l.value='${lang}';l.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
    await until(
      d,
      has ? `document.querySelector('#clearSug')?.dataset.lang==='${lang}'&&!!document.querySelector('.sug-card')` : "!!document.querySelector('#sug .empty')",
    );
    await sleep(has ? 200 : 1000);
  };
  const cards = () => d.ev("document.querySelectorAll('.sug-card').length");
  // A real click; the browser's question is answered with yes or no. -> the question
  const click = async (accept) => {
    await until(d, "!!document.querySelector('#clearSug')"); // drawn a moment after the language was switched
    const [x, y] = await d.ev(
      "(()=>{const b=document.querySelector('#clearSug');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()",
    );
    const m = (type) =>
      c.send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        clickCount: 1,
      }, d.sessionId);
    await m("mousePressed");
    const up = m("mouseReleased");
    let asked = false;
    for (let i = 0; i < 40 && !asked; i++) {
      await sleep(100);
      asked = !(await c.send("Page.handleJavaScriptDialog", { accept }, d.sessionId)).error;
    }
    await up;
    await sleep(500);
    return asked;
  };
  const rest = async () => {
    const all = await pop.ev("chrome.storage.local.get(null)");
    delete all.sugCleared;
    delete all.suggestStats; // "shown" is counted when the cards are drawn
    return JSON.stringify(all);
  };
  await pick("es");
  const es = await cards();
  await pick("de");
  const de = await cards();
  check("suggestions in both languages: " + de + ", " + es, de > 0 && es > 0);
  let before = await rest();

  await d.ev(
    "document.querySelector('#clearSug').click();window.postMessage({__lomb:'clearSug',lang:'de'},location.origin)",
  );
  await sleep(500);
  check("only a real click counts", !(await store(pop, "sugCleared")));
  check("it asks first", await click(false));
  check("No: nothing changes", !(await store(pop, "sugCleared")) && await cards() === de);

  for (const [lang, n, other, m] of [["de", de, "es", es], ["es", es, "de", de]]) {
    await pick(lang);
    before = await rest();
    check(lang + ": asks", await click(true));
    check(
      lang + ": the list is empty, the button is gone",
      await until(d, "!document.querySelector('.sug-card')&&!document.querySelector('#clearSug')&&!!document.querySelector('#sug .empty')"),
    );
    check(
      lang + ": the number in the sidebar is 0",
      await until(d, "document.querySelector('#tab-suggested small').textContent==='0'"),
    );
    await d.ev("document.getElementById('toast-undo').click()");
    check(lang + ": Undo brings all of them back", await until(d, `document.querySelectorAll('.sug-card').length===${n}`));
    check(lang + ": nothing else was touched", await rest() === before);
    await click(true);
    await until(d, "!document.querySelector('.sug-card')");
    await pick(other);
    check(lang + ": the other language keeps its list", await cards() === m);
    await pick(lang, false);
    await d.ev("location.reload()");
    await sleep(800);
    await pick(lang, false);
    check(lang + ": still empty after a reload", await cards() === 0);
    await watch(lang === "de" ? "devid1" : "esvid1");
    await d.ev("location.reload()"); // My Words reads new viewings when it opens
    await sleep(800);
    await pick(lang);
    check(lang + ": the next video, or the same one again, gives suggestions again", await until(d, "document.querySelectorAll('.sug-card').length>0"));
    // Back to the start for the other language.
    await pop.ev("chrome.storage.local.remove('sugCleared')");
    await until(d, `document.querySelectorAll('.sug-card').length>=${n}`);
  }
  check("no errors", !c.logs.some((l) => /^EXC/.test(l)));
}
