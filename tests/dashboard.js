import { sleep } from "./chrome.js";
import assert from "node:assert/strict";
const home = "https://daniel-d-wu.github.io/learn-with-subtitles/";
// A level on the page Settings: the row, then the sub-level.
async function pickLevel(d, step) {
  await d.ev(`document.querySelector('#myLevel input[value="${step[0]}"]').click();document.querySelector('#myLevel [data-level="${step}"]')?.click()`);
}
async function select(d, id, value) {
  await d.ev(
    "(()=>{const x=document.getElementById('" + id + "');x.value='" + value +
      "';x.dispatchEvent(new Event('change',{bubbles:true}));})()",
  );
}
export default async function dashboard(
  { c, pop, tab, check, until, setSettings, visitor = false, example = false },
) {
  const read = () => pop.ev("chrome.storage.local.get(null)");
  if (!visitor) {
    await setSettings(pop, {
      nativeLang: "en",
      myLevel: { de: "1" },
      colorTheme: "none",
      askLevel: false,
      askHunt: false,
    });
    const saved = {
      rec: "saved",
      schema: 4,
      lang: "de",
      text: "Garten",
      gender: "m",
      short_gloss: "garden",
      occurrences: [{ t: "2026-01-03T12:00:00Z" }],
      last_saved: "2026-01-03T12:00:00Z",
      saved_on: "2026-01-03",
    };
    await pop.ev(
      "chrome.storage.local.set(" + JSON.stringify({ "s:de:garten": saved }) +
        ")",
    );
    await sleep(400);
  }
  const before = visitor ? null : await read();
  const d = await tab(home + (example && !visitor ? "?example" : ""));
  const ev = d.ev;
  const show = async (view) => {
    await ev("document.querySelector('#nav [data-view=" + view + "]').click()");
    const panel =
      { words: "app", stats: "pageStats", levels: "pageLevels" }[view];
    check(
      view + " active page",
      await until(
        d,
        "document.querySelector('#nav [aria-current=page]')?.dataset.view==='" +
          view + "'&&!document.getElementById('" + panel + "').hidden",
      ),
    );
    if (example) {
      check(
        "example banner on " + view,
        await ev("!document.getElementById('exampleBar').hidden"),
      );
    }
  };
  if (visitor) {
    check(
      "visitor entry and file picker",
      await ev(
        "!!document.querySelector('#empty a.example')&&!!document.querySelector('#file')&&!document.getElementById('empty').hidden",
      ),
    );
    check(
      "no eager example download",
      await ev(
        "!performance.getEntriesByType('resource').some(x=>x.name.includes('example_de.json'))",
      ),
    );
    await ev("document.querySelector('a.example').click()");
    await sleep(1200);
  }
  await until(d, "!!document.querySelector('#myLevel input[value=\"3\"]')");
  const prefs = () => ev("JSON.stringify({...localStorage})");
  const local = await prefs();
  if (example) {
    check(
      "opens Saved words, German 2, level and genders on",
      await until(
        d,
        "document.querySelector('#tab-saved[aria-current]')!==null&&document.querySelector('#myLevel [data-level][aria-pressed=true]').dataset.level==='2.1'&&[...document.querySelectorAll('#show [aria-pressed=true]')].map(x=>x.dataset.show).join()==='level,gender'&&document.querySelector('#lang').value==='de'&&document.querySelectorAll('#tbl tbody tr').length===56",
      ),
    );
    check(
      "read only",
      await ev(
        "!document.querySelector('#tbl [data-del],#tbl .flag')&&document.querySelector('#removeLang').hidden",
      ),
    );
    await ev("document.querySelector('#show [data-show=gender]').click()");
  }
  await show("stats");
  check(
    "view count",
    await ev("Number(document.getElementById('t-vids').textContent)") ===
      (example ? 12 : 0),
  );
  await show("levels");
  check(
    "level guide populated",
    await ev("document.querySelector('#pageLevels').innerText.length>150"),
  );
  await show("words");
  check(
    "interface language in Settings",
    await ev("!!document.querySelector('#pageSettings #native')"),
  );
  check(
    "current labels",
    await ev(
      "['Fluent','Proficient'].every(s=>document.querySelector('#myLevel').textContent.includes(s))",
    ),
  );
  if (!example) return;
  await ev("document.querySelector('#tab-suggested').click()");
  for (const width of [1180, 390]) {
    await c.send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 850,
      mobile: false,
      deviceScaleFactor: 1,
    }, d.sessionId);
    for (const lang of ["en", "es", "de"]) {
      await select(d, "native", lang);
      for (const n of ["1", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2", "5.3"]) {
        await pickLevel(d, n);
        check(
          lang + " level " + n + " meanings",
          await until(
            d,
            "(()=>{const cards=[...document.querySelectorAll('.sug-card')];return cards.length>0&&cards.every(x=>!['','–','…'].includes(x.querySelector('.sug-mean').textContent.trim()))})()",
          ),
        );
        check(
          "no answer or video link",
          await ev(
            "!document.querySelector('.sug-card [data-ans],.sug-card .flag,.sug-line a')",
          ),
        );
      }
      await ev("document.querySelector('#tab-saved').click()");
      check(
        lang + " fits " + width,
        await ev(
          "document.documentElement.scrollWidth<=document.documentElement.clientWidth",
        ),
      );
      await ev("document.querySelector('#tab-suggested').click()");
    }
  }
  assert.equal(await prefs(), local);
  if (!visitor) assert.deepEqual(await read(), before);
  await ev("document.querySelector('#exampleClose').click()");
  await sleep(1500);
  check(
    "close leaves example",
    await ev("!location.search&&document.getElementById('exampleBar').hidden"),
  );
  if (!visitor) {
    await ev("document.querySelector('#tab-saved').click()");
    check(
      "original word, level and color restored",
      await until(
        d,
        "document.querySelectorAll('#tbl tbody tr').length===1&&document.querySelector('#tbl').innerText.includes('Garten')&&document.querySelector('#myLevel input:checked')?.value==='1'&&[...document.querySelectorAll('#show [aria-pressed=true]')].map(x=>x.dataset.show).join()==='gender'",
      ),
    );
    assert.deepEqual(await read(), before);
  }
}
