// "Show" on My Words (since v0.46.0): der die das, in the words and in the sentences.
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function showRow(
  { tab, check, until, setSettings, pop, focus, c },
) {
  const T = "2026-12-01T10:00:00.000Z";
  const saved = (lang, text, line, more = {}) => ({
    rec: "saved",
    schema: 4,
    key: text.toLowerCase(),
    text,
    words: text.split(" "),
    lang,
    phrase: false,
    short_gloss: "x",
    first_saved: T,
    last_saved: T,
    save_count: 1,
    saved_on: "2026-12-01",
    cue_text: line,
    ...more,
    occurrences: [{ t: T, vid: "x", cue_text: line, ...(more.at ? { at: more.at } : {}) }],
  });
  await pop.ev(
    `chrome.storage.local.set(${
      JSON.stringify({
        "s:de:ziehe mich um|verb": saved("de", "ziehe mich um", "Ich ziehe mich in der Küche um.", {
          verb: "umziehen",
          base: "sich umziehen",
          at: [1, 2, 6],
        }),
        "s:de:auto": saved("de", "Auto", "Ich habe das Auto gesehen.", { gender: "n" }),
        "s:es:agua": saved("es", "agua", "Me acuerdo del agua fría.", { gender: "f" }),
      })
    })`,
  );
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "1", es: "1" }, colorTheme: "gender", askLevel: false });
  const d = await tab(HOME);
  focus(d);
  await until(d, "!document.getElementById('app').hidden");
  await d.ev("document.getElementById('tab-saved').click()");
  const on = `[...document.querySelectorAll('#show [aria-pressed=true]')].map(x=>x.dataset.show).join()`;
  const rowOf = (word) => `[...document.querySelectorAll('#tbl tbody tr')].find(r=>r.querySelector('td.w')?.textContent.includes('${word}'))`;
  const is = async (what, js, want) =>
    check(`${what}: "${want}", but: "${await d.ev(js)}"`, await until(d, `${js}===${JSON.stringify(want)}`));
  const click = (id) => d.ev(`document.querySelector('#show [data-show="${id}"]').click()`);
  const color = (word, sel) => `getComputedStyle(${rowOf(word)}.querySelector('${sel}')).color`;

  // The sentences stand in the opened word (since v0.88.0).
  const open = async (word) => {
    await until(d, `!!${rowOf(word)}`);
    await d.ev(`{const r=${rowOf(word)};if(!r.matches('.open'))r.querySelector('[data-open]').click()}`);
    check(word + " opens", await until(d, "!!document.querySelector('.fam .fam-ex')"));
  };
  const inLine = (cls) => `[...document.querySelectorAll('.fam-ex ${cls}')].map(x=>x.textContent).join(' ')`;
  await is("at first only the genders", on, "gender");
  await open("Auto");
  await is("genders in the sentence", inLine(".lomb-g-n"), "das Auto");
  await open("umziehen");
  await is("genders in another one", inLine(".lomb-g-f"), "der Küche");
  await is("only gender", "[...document.querySelectorAll('#show [data-show]')].map(x=>x.dataset.show).join()", "gender");
  await is("the word is marked as before", inLine("mark"), "ziehe mich um");
  await is("my level off", inLine(".mk-lv"), "");
  await open("Auto");
  await click("gender");
  check(
    "der die das off: no colors, the article stays",
    await until(d, `${rowOf("Auto")}.querySelector('td.w').textContent.startsWith('das Auto')&&${color("Auto", "td.w")}==='rgb(28, 26, 23)'||${color("Auto", "td.w .lomb-g-n")}===${color("Auto", "td.w")}`),
  );
  await is("no gender in the sentence", inLine(".lomb-g-n"), "");

  // Remembered, and apart from the videos' switches and the popup's colors.
  // A choice from before v0.53.4, with verbs in it, still works.
  await is("what is kept", "localStorage.getItem('lomb-show')", '[]');
  await d.ev("localStorage.setItem('lomb-show','[\"level\",\"verb\"]');location.reload()");
  await sleep(1200);
  await until(d, "!document.getElementById('app').hidden");
  await d.ev("document.getElementById('tab-saved').click()");
  await is("the mix survives a reload", on, "");
  const settings = JSON.parse(await pop.ev("chrome.storage.local.get('settings').then(x=>JSON.stringify(x.settings))"));
  check("the extension's settings are untouched", settings.colorTheme === "gender" && JSON.stringify(settings.hunts.de) === '["word","verb","saved"]' && !settings.looks);

  // Suggested words: my level marks nothing there. Spanish: el la.
  await d.ev("(()=>{const x=document.getElementById('lang');x.value='es';x.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await is("el la for Spanish", "document.querySelector('#show button').textContent.trim()", "el la");
  await click("gender");
  await open("agua");
  await is("Spanish gender", inLine(".lomb-g-f"), "agua");
  await d.ev("document.getElementById('tab-suggested').click()");
  check("nothing at my level in Suggested words", await d.ev("!document.querySelector('#sug .mk-lv')"));

  // "No colors" chosen in the extension before v0.65.0: it is about nothing here any more.
  await d.ev("localStorage.clear()");
  await setSettings(pop, { colorTheme: "none" });
  await d.ev("location.reload()");
  await sleep(1200);
  await is("an old No colors: the genders are on at first", on, "gender");
  await setSettings(pop, { myLevel: {} });
  check("only gender even without a level", await d.ev("!document.querySelector('#show [data-show=level]')"));
  for (const [lang, name] of [["de", "Anzeigen"], ["es", "Mostrar"]]) {
    await setSettings(pop, { nativeLang: lang });
    await is("the row in " + lang, "document.getElementById('showLabel').textContent", name);
  }

  // On a phone the row fits, and the switches still work.
  await setSettings(pop, { nativeLang: "de", myLevel: { de: "1", es: "1" } });
  await c.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true }, d.sessionId);
  await sleep(400);
  check(
    "phone: the row is inside the screen",
    await d.ev("[...document.querySelectorAll('.myshow, #show button')].every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.right<=375})"),
  );
  // The example words bring their marks along.
  const x = await tab(HOME + "?example");
  focus(x);
  await until(x, "!!document.querySelector('#tbl tr.opens')");
  // The first saved nouns, one after the other, until a sentence has a feminine one.
  const nouns = await x.ev("document.querySelectorAll('#tbl tr.opens').length");
  let found = false;
  for (let i = 0; i < Math.min(nouns, 12) && !found; i++) {
    await x.ev(`{const r=document.querySelectorAll('#tbl tr.opens')[${i}];if(!r.matches('.open'))r.querySelector('[data-open]').click()}`);
    found = await until(x, "document.querySelectorAll('.fam-ex .lomb-g-f').length>0", 700);
  }
  check("example: genders in the sentences", found);
  check("example: no button for verbs", await x.ev("document.querySelectorAll('#show button').length===1"));
  await x.ev("document.getElementById('tab-phrases').click()");
  await sleep(300);
  await x.ev("document.getElementById('tab-words').click()");
  await sleep(300);
}
