import { sleep } from "./chrome.js";
export default async function reports(
  { pop, tab, check, c, until, store, setSettings, playToEnd, DL },
) {
  await setSettings(pop, { hunts: { de: [], es: [] } });
  const reps = async () =>
    Object.values((await store(pop, "reports")) || {}).sort((a, b) =>
      String(a.at).localeCompare(String(b.at))
    );

  console.log("1. The flag in the word box on YouTube");
  const y = await tab("https://www.youtube.com/watch?v=rep1");
  await sleep(2200);
  const VV = "document.querySelector('video')";
  await y.ev(VV + ".muted=true;" + VV + ".pause();" + VV + ".currentTime=1");
  await until(
    y,
    "/buchen/.test((document.querySelector('.lomb-ov-main')||{}).textContent||'')",
    4000,
  );
  const at = (sel) =>
    y.ev(
      "(()=>{const x=" + sel +
        ";if(!x)return null;const r=x.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()",
    );
  const move = async (x, yy) => {
    await c.send(
      "Input.dispatchMouseEvent",
      { type: "mouseMoved", x, y: yy },
      y.sessionId,
    );
  };
  const click = async (p) => {
    if (!p) throw new Error("nothing to click");
    await move(p[0], p[1]);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await c.send("Input.dispatchMouseEvent", {
        type,
        x: p[0],
        y: p[1],
        button: "left",
        clickCount: 1,
      }, y.sessionId);
    }
    await sleep(150);
  };
  const key = async (k, text, code, vk) => {
    for (const type of ["keyDown", "keyUp"]) {
      await c.send(
        "Input.dispatchKeyEvent",
        Object.assign(
          { type, key: k, code, windowsVirtualKeyCode: vk },
          type === "keyDown" && text ? { text } : {},
        ),
        y.sessionId,
      );
    }
  };
  await click(
    await at(
      "[...document.querySelectorAll('.lomb-ov-main .lomb-w')].find(x=>x.textContent==='buchen')",
    ),
  );
  await until(
    y,
    "!!document.querySelector('.lomb-ov .lomb-tip [data-flag]')",
    4000,
  );
  const tipTxt = await y.ev(
    "document.querySelector('.lomb-ov .lomb-tip').innerText.replace(/\\s+/g,' ')",
  );
  check(
    "the word box has a flag next to Save: " + tipTxt.slice(0, 80),
    /book/.test(tipTxt) &&
      await y.ev(
          "document.querySelector('.lomb-ov .lomb-tip [data-flag]').title",
        ) === "Report a problem with this word",
  );
  await y.ev(
    "window.__keys=0;document.addEventListener('keydown',()=>window.__keys++);window.addEventListener('keydown',()=>window.__keys+=100)",
  );
  await click(
    await at("document.querySelector('.lomb-ov .lomb-tip [data-flag]')"),
  );
  await until(
    pop,
    '(async()=>Object.keys((await chrome.storage.local.get("reports")).reports||{}).length===1)()',
    4000,
  );
  let r = await reps();
  const r0 = r[0] || {};
  check(
    "one click saves a report: " +
      JSON.stringify({
        n: r.length,
        word: r0.word,
        where: r0.where,
        line: r0.line,
        at_word: r0.at_word,
        vid: r0.vid,
        t: r0.t,
        ext: r0.ext,
      }),
    r.length === 1 && r0.word === "buchen" && r0.where === "box" &&
      r0.line === "Einen Flug buchen und ein Hotel finden." &&
      r0.at_word === 2 && r0.vid === "rep1" && Math.abs(r0.t - 1) < 0.1 &&
      r0.ext ===
        JSON.parse(await Deno.readTextFile("extension/manifest.json")).version,
  );
  check(
    "it keeps what the box showed: " + JSON.stringify(r0.shown),
    r0.shown && r0.shown.readings.length >= 2 &&
      r0.shown.readings[0].pos === "verb" &&
      r0.shown.readings[0].gloss === "to book" && !!r0.shown.level,
  );
  await y.ev("document.querySelector('.lomb-ov [data-rep-why=other]').click()");
  check(
    "the box stays open, the note field has the focus",
    await y.ev(
      "!!document.querySelector('.lomb-ov .lomb-tip .lomb-rep') && document.activeElement.classList.contains('lomb-rep-note')",
    ),
  );
  await y.ev("document.documentElement.setAttribute('dark','')");
  check(
    "dark page: note uses dark ink on a light bubble",
    await y.ev(
      "parseInt(getComputedStyle(document.activeElement).color.split('(')[1])<100 && parseInt(getComputedStyle(document.activeElement.closest('.lomb-tip')).backgroundColor.split('(')[1])>220",
    ),
  );
  await key("k", "k", "KeyK", 75);
  await c.send("Input.insertText", { text: " should be book" }, y.sessionId);
  await key("Enter", "\r", "Enter", 13);
  await sleep(500);
  r = await reps();
  check(
    "Enter adds the note: " + JSON.stringify(r[0].note),
    r[0].note === "k should be book",
  );
  check(
    "keys typed in the note do not reach YouTube (k = pause): " +
      await y.ev("window.__keys"),
    await y.ev("window.__keys") === 0,
  );
  check(
    '"Thanks, noted."',
    /Thanks, noted\./.test(
      await y.ev("document.querySelector('.lomb-ov .lomb-tip').innerText"),
    ),
  );

  console.log("2. The flag in the sidebar word box");
  await move(5, 650);
  await click([5, 650]);
  await sleep(300);
  await click(
    await at(
      "[...document.querySelectorAll('.lomb-list .lomb-sw')].find(x=>x.textContent==='Hotel')",
    ),
  );
  await until(
    y,
    "!!document.querySelector('.lomb-sel [data-sel=flag]') || !!document.querySelector('[data-sel=flag]')",
    4000,
  );
  await sleep(600);
  await click(await at("document.querySelector('[data-sel=flag]')"));
  await until(
    pop,
    '(async()=>Object.keys((await chrome.storage.local.get("reports")).reports||{}).length===2)()',
    4000,
  );
  r = await reps();
  check(
    "sidebar flag: " +
      JSON.stringify({
        word: r[1] && r[1].word,
        where: r[1] && r[1].where,
        at_word: r[1] && r[1].at_word,
      }),
    r.length === 2 && r[1].word === "Hotel" && r[1].where === "box" &&
      r[1].at_word === 5,
  );
  check(
    "the flag turns red and can be clicked to undo",
    await y.ev(
      "(()=>{const b=document.querySelector('[data-sel=flag]');return b.classList.contains('on')&&!b.disabled})()",
    ),
  );
  // save "Flug" in the hover box, then play the video once with the sound on (heard words, Suggested words)
  await y.ev(VV + ".pause();" + VV + ".currentTime=1");
  await sleep(400);
  await click(
    await at(
      "[...document.querySelectorAll('.lomb-ov-main .lomb-w')].find(x=>x.textContent==='Flug')",
    ),
  );
  await until(
    y,
    "!!document.querySelector('.lomb-ov .lomb-tip [data-save]')",
    4000,
  );
  await y.ev(
    "document.querySelector('.lomb-ov .lomb-tip [data-save]').click()",
  );
  await until(
    pop,
    '(async()=>!!(await chrome.storage.local.get("s:de:flug"))["s:de:flug"])()',
    4000,
  );
  await playToEnd(y);
  await sleep(800);
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  await until(
    d,
    "!!document.getElementById('tab-saved') && !document.getElementById('app').hidden",
    8000,
  );
  await d.ev("document.getElementById('tab-saved').click()");
  await sleep(400);
  for (
    const [name, id] of [["Saved words", "tab-saved"], [
      "All words",
      "tab-words",
    ]]
  ) {
    await d.ev("document.getElementById('" + id + "').click()");
    await sleep(400);
    const g = JSON.parse(
      await d.ev(
        "(()=>{const tr=document.querySelector('#tbl tbody tr'),f=tr.querySelector('.flag'),w=document.getElementById('tblWrap').getBoundingClientRect();return JSON.stringify({head:document.querySelectorAll('#tbl thead th').length,cells:tr.cells.length,inWord:f===tr.querySelector('td.w .flag'),seen:f.getBoundingClientRect().right<=w.right,atEdge:[...document.querySelectorAll('#tbl tbody td.w .flag')].every(x=>{const c=x.closest('td').getBoundingClientRect(),r=x.getBoundingClientRect(),t=document.createRange();t.selectNodeContents(x.closest('td').firstChild);const e=t.getBoundingClientRect();return c.right-r.right<=8&&r.left>=e.right})})})()",
      ),
    );
    check(
      name + ": the flag is at the right edge of the word's column: " + JSON.stringify(g),
      g.head === g.cells && g.inWord && g.seen && g.atEdge,
    );
  }
  await d.ev("document.querySelector('#tab-suggested').click()");
  check(
    "buchen card means book",
    await until(
      d,
      "document.querySelector('.sug-card[data-word=buchen] .sug-mean')?.textContent.trim()==='to book'",
    ),
  );
  check(
    "Suggested words: one flag per card, about the word",
    await d.ev(
      "(()=>{const c=[...document.querySelectorAll('.sug-card')];return c.length>0&&c.every(x=>x.querySelectorAll('[data-flag]').length===1&&x.querySelector('.sug-word .flag'))})()",
    ),
  );
  await c.send("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: DL,
  });
  // A real click: a script can't start the export.
  await d.ev("location.hash='settings'");
  await until(d, "!!document.getElementById('exportData').offsetParent");
  const spot = await d.ev("(()=>{const x=document.getElementById('exportData');x.scrollIntoView({block:'center'});const r=x.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
  for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, ...spot, button: "left", clickCount: 1 }, d.sessionId);
  let rows = [];
  for (let i = 0; i < 50 && !rows.length; i++) {
    await sleep(100);
    for await (const f of Deno.readDir(DL)) {
      if (f.name.endsWith(".jsonl")) {
        rows = (await Deno.readTextFile(DL + "/" + f.name)).trim().split("\n")
          .map((line) => JSON.parse(line));
      }
    }
  }
  const reports = rows.filter((row) => row.rec === "report");
  check(
    "two reports in the JSONL",
    reports.length === 2 &&
      reports.some((r) => r.note === "k should be book") &&
      reports.some((r) => r.word === "Hotel"),
  );
  check(
    "saved word and playback in JSONL",
    rows.some((r) => r.rec === "saved" && r.text === "Flug") &&
      rows.some((r) => r.rec === "exposure"),
  );
  const reader = await new Deno.Command(Deno.execPath(), {
    args: ["run", "--allow-read", "--allow-env", "tools/read_reports.js", DL],
  }).output();
  const output = new TextDecoder().decode(reader.stdout);
  check(
    "report reader " + output,
    reader.success && output.includes("k should be book") &&
      output.includes("Hotel"),
  );
}
