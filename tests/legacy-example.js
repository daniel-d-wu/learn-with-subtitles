import { sleep } from "./chrome.js";
import assert from "node:assert/strict";
export default async function legacy({ pop: p, tab, check }) {
  await sleep(1200);
  const read = () => p.ev("chrome.storage.local.get(null)");
  const key = "s:de:baum";
  await p.ev(
    "chrome.storage.local.set({'s:de:baum':{schema:4,rec:'saved',lang:'de',text:'Baum',short_gloss:'tree',occurrences:[{t:'2026-01-02T10:00:00Z'}]}})",
  );
  const before = await read();
  await sleep(1000);
  assert.deepEqual(await read(), before);
  const d = await tab(
    "https://daniel-d-wu.github.io/learn-with-subtitles/?example",
  );
  await sleep(1800);
  const after = await read();
  console.log(
    "Example rows:",
    await d.ev("document.querySelectorAll('#tbl tbody tr').length"),
    "gender before and after",
    before[key]?.gender,
    after[key]?.gender,
  );
  check(
    "example displays 56 rows",
    await d.ev("document.querySelectorAll('#tbl tbody tr').length") === 56,
  );
  assert.deepEqual(after, before);
}
