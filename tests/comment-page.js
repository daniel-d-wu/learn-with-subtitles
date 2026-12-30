// The comment page (dashboard/review/): the example words in a frame, with marking and comments on top. The comments go to the flag
// inbox, here the pretend one on this computer. A visitor without the extension, as whoever gets the link.
import { sleep } from "./chrome.js";
export default async function commentPage({ c, tab, check, until, inbox }) {
  const HOME =
    "https://daniel-d-wu.github.io/learn-with-subtitles/review/?inbox=";
  // The pretend inbox is on this computer, and Chrome asks before a website may reach that. The real one is on the internet.
  // An older Chrome doesn't know the names and doesn't ask.
  for (const name of ["localNetworkAccess", "loopbackNetwork"]) {
    await c.send("Browser.grantPermissions", {
      origin: "https://daniel-d-wu.github.io",
      permissions: [name],
    });
  }
  const d = await tab(HOME + inbox.url);
  await c.send("Page.enable", {}, d.sessionId);
  const F = "document.getElementById('page').contentDocument",
    W = "document.getElementById('page').contentWindow";
  const NOTES = "JSON.parse(localStorage.getItem('lomb-review')||'[]')",
    MARKS = `(${W}.CSS.highlights.get('lomb-review')||new Set()).size`;
  const is = async (what, js, want, ms) =>
    check(
      `${what}: ${JSON.stringify(want)}, but: ${
        JSON.stringify(await d.ev(js))
      }`,
      await until(d, `(${js})===${JSON.stringify(want)}`, ms),
    );
  const click = (sel) =>
    d.ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const rows = () =>
    inbox.env.rows("SELECT * FROM flags").map((r) => JSON.parse(r.data));
  const arrived = async (n) => {
    for (let i = 0; i < 80 && rows().length !== n; i++) await sleep(100);
    return rows().length === n;
  };
  const ROW =
    `[...${F}.querySelectorAll('#tbl tbody tr:not(.fam)')].find(x=>x.querySelector('td.w'))`;
  const select = (js) =>
    d.ev(
      `(()=>{const s=${W}.getSelection(),r=${F}.createRange();${js};s.removeAllRanges();s.addRange(r);return s.toString()})()`,
    );
  const shot = async (name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) {
      await Deno.writeFile(
        `${dir}/${name}.png`,
        Uint8Array.fromBase64(
          (await c.send("Page.captureScreenshot", {}, d.sessionId)).result.data,
        ),
      );
    }
  };
  const ready = () =>
    until(
      d,
      `!!${F}&&${F}.documentElement.dataset.review==='1'&&!!${F}.querySelector('#tbl td.w')`,
      10000,
    );
  check("the example words are there", await ready());
  await is(
    "not for search engines",
    "document.querySelector('meta[name=robots]').content",
    "noindex",
  );
  await is("no comments yet", "document.getElementById('none').hidden", false);

  // With the real mouse: over the meaning of the first word.
  const at = await d.ev(
    `(()=>{const f=document.getElementById('page').getBoundingClientRect(),tds=[...${ROW}.children],td=tds.find(x=>x!==tds[0]&&!x.querySelector('.lomb-lv')&&x.textContent.trim().length>5),r=${F}.createRange();r.selectNodeContents(td);const b=r.getClientRects()[0];return{x:f.left+b.left+1,y:f.top+b.top+b.height/2,to:f.left+b.right-1}})()`,
  );
  const mouse = (type, x, buttons) =>
    c.send("Input.dispatchMouseEvent", {
      type,
      x,
      y: at.y,
      button: "left",
      buttons,
      clickCount: 1,
    }, d.sessionId);
  await mouse("mousePressed", at.x, 1);
  for (const part of [0.3, 0.6, 1]) {
    await mouse("mouseMoved", at.x + (at.to - at.x) * part, 1);
  }
  await mouse("mouseReleased", at.to, 0);
  check(
    "the button is there",
    await until(d, "!document.getElementById('ask').hidden"),
  );
  const marked = await d.ev(`${W}.getSelection().toString().trim()`),
    opened = `${F}.querySelectorAll('tr.fam').length`;
  check("marking opens no row", marked.length > 3 && await d.ev(opened) === 0);
  await click("#ask");
  await is(
    "the card shows the marked text",
    "document.querySelector('#card .q').textContent",
    marked.replace(/\s+/g, " "),
  );
  await is("the comment has the focus", "document.activeElement.id", "note");
  await d.ev(
    "document.getElementById('note').value='<b>Second</b> meaning, please.'",
  );
  await shot("review-card");
  await sleep(300);
  check(
    "nothing is sent before Save",
    inbox.requests.length === 0 && await d.ev(`${NOTES}.length`) === 0,
  );
  await click("#save");
  check("it arrives", await arrived(1));
  const first = rows()[0];
  check(
    "as a comment, not as a mistake: " + JSON.stringify(first),
    first.ext === "review" && first.note === "<b>Second</b> meaning, please." &&
      first.shown.meaning === marked.replace(/\s+/g, " ") &&
      first.shown.readings[0].pos === "Saved words" && first.word.length > 1,
  );
  check(
    "no address of the page goes along",
    inbox.requests.every((r) => !r.headers.referer && !r.headers.cookie),
  );
  await is(
    "in the list, as sent",
    "document.querySelector('#list .state').textContent",
    "Sent",
  );
  check(
    "the comment is text",
    await d.ev(
      "!document.querySelector('#list p b')&&document.querySelector('#list p').textContent.startsWith('<b>')",
    ),
  );
  await is("yellow on the page", MARKS, 1);

  // A whole sentence, without a comment.
  const sentence = await select(
    `r.selectNodeContents(${ROW}.lastElementChild)`,
  );
  check(
    "a sentence is marked",
    sentence.length > 15 &&
      await until(d, "!document.getElementById('ask').hidden"),
  );
  await click("#ask");
  await click("#save");
  check(
    "without a comment it arrives too",
    await arrived(2) && rows().some((r) =>
      r.note === "(marked, no comment)" &&
      sentence.replace(/\s+/g, " ").startsWith(r.shown.meaning.slice(0, 15))
    ),
  );
  await is("two marks", MARKS, 2);

  // Cancel and Escape keep nothing. A comment on the whole page needs words.
  await click("#general");
  await is(
    "the whole page",
    "document.querySelector('#card .q').textContent",
    "Whole page: Saved words",
  );
  await click("#save");
  check(
    "empty: not saved",
    await d.ev("!document.getElementById('card').hidden") &&
      await d.ev(`${NOTES}.length`) === 2,
  );
  await d.ev("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  await is("Escape closes it", "document.getElementById('card').hidden", true);
  await click("#general");
  await d.ev("document.getElementById('note').value='Nice page.'");
  await click("#save");
  check(
    "a comment on the whole page",
    await arrived(3) &&
      rows().some((r) => r.word === "review" && r.note === "Nice page."),
  );

  // Another page and back.
  await d.ev(`${W}.location.hash='words'`);
  await is("another page: no marks there", MARKS, 0);
  await d.ev(`[...document.querySelectorAll('#list .quote')].at(-1).click()`);
  await is(
    "a click in the list goes back to it",
    `${W}.location.hash`,
    "#saved",
  );
  await is("and the marks are there again", MARKS, 2);

  // Reload: the list is this browser's own.
  await d.ev("window.old=1;location.reload()");
  check("reloaded", await until(d, "!window.old", 8000) && await ready());
  await is(
    "the comments are still there",
    "document.querySelectorAll('#list li').length",
    3,
  );
  await is("the marks too", MARKS, 2);
  await sleep(500);
  check("nothing is sent twice", rows().length === 3);

  // Edit and delete, the inbox out of reach at first.
  inbox.down = true;
  await d.ev(
    "[...document.querySelectorAll('#list li')].at(-1).querySelector('.link').click()",
  );
  await is(
    "Edit shows the comment",
    "document.getElementById('note').value",
    "<b>Second</b> meaning, please.",
  );
  await d.ev("document.getElementById('note').value='The third meaning.'");
  await click("#save");
  await is(
    "the inbox is down: it says so",
    "[...document.querySelectorAll('#list .state')].at(-1).textContent",
    "Not sent yet, trying again",
  );
  await d.ev(
    "[...document.querySelectorAll('#list li')][0].querySelectorAll('.link')[1].click()",
  );
  await is(
    "deleted: gone from the list at once",
    "document.querySelectorAll('#list li').length",
    2,
  );
  check(
    "the inbox still has the old ones",
    rows().length === 3 && !rows().some((r) => r.note === "The third meaning."),
  );
  inbox.down = false;
  await d.ev("dispatchEvent(new Event('online'))");
  check(
    "back: the deleted one goes",
    await arrived(2) && !rows().some((r) => r.note === "Nice page."),
  );
  await is(
    "back: the changed one is sent",
    "[...document.querySelectorAll('#list .state')].map(x=>x.textContent).join()",
    "Sent,Sent",
  );
  check(
    "changed there too, not twice",
    rows().some((r) => r.note === "The third meaning.") &&
      !rows().some((r) => r.note.includes("Second")),
  );

  // Three languages, wide and on a phone.
  for (
    const [l, title] of [["de-DE", "Deine Kommentare"], [
      "es-ES",
      "Tus comentarios",
    ], ["fr-FR", "Your comments"]]
  ) {
    await c.send("Emulation.setUserAgentOverride", {
      userAgent: await d.ev("navigator.userAgent"),
      acceptLanguage: l,
    }, d.sessionId);
    for (const width of [1180, 375]) {
      await c.send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 760,
        deviceScaleFactor: 1,
        mobile: width < 500,
      }, d.sessionId);
      await d.ev("window.old=1;location.reload()");
      check(
        l + ": loaded",
        await until(d, "!window.old", 8000) && await ready(),
      );
      await is(
        l + ": the list",
        "document.getElementById('title').textContent",
        title + " (2)",
      );
      check(
        `${l}, ${width}: nothing sticks out`,
        await d.ev(
          "document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('header,aside,#general')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})",
        ),
      );
      await shot(`review-${l.slice(0, 2)}-${width}`);
    }
  }

  // Only this computer is taken as another inbox.
  await d.go(HOME + encodeURIComponent("https://example.com"));
  await ready();
  const before = inbox.requests.length,
    asked = [],
    paused = c.handlers[d.sessionId];
  c.handlers[d.sessionId] = (q) => {
    asked.push(q.request.url);
    return paused(q);
  };
  await click("#general");
  await d.ev("document.getElementById('note').value='Where to?'");
  await click("#save");
  for (let i = 0; i < 30 && !asked.some((u) => u.includes("/v1/flags")); i++) {
    await sleep(100);
  }
  check(
    "another address is not accepted: " + asked.join(),
    asked.some((u) => u.includes("/v1/flags")) &&
      !asked.some((u) => u.includes("example.com")) &&
      inbox.requests.length === before,
  );
}
