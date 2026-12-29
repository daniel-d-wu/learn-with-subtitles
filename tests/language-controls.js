import { sleep } from "./chrome.js";
import { tick } from "./filter.js";
import assert from "node:assert/strict";
export default async function languages(
  { pop, tab, c, until, playToEnd, check, focus },
) {
  const seed = {
    settings: {
      enabled: true,
      nativeLang: "en",
      askLang: false,
      myLevel: { de: "3", es: "2" },
    },
    known: { "ar|a": { lang: "ar" }, "de|c": { lang: "de" } },
    later: { "ar|d": {} },
    suggestStats: { seen: { de: {}, ar: {} } },
  };
  for (
    const [lang, line] of Object.entries({
      de: "Heute gehen wir in den Garten.",
      ar: "مرحبا بالعالم",
      bn: "আমি বাংলা শিখি",
    })
  ) {
    seed["t:" + lang] = {
      rec: "track",
      lang,
      kind: "asr",
      content_id: lang,
      cues: [[0, 2, line]],
    };
    seed["x:" + lang] = {
      rec: "exposure",
      exp_id: lang,
      content_id: lang,
      watched_on: "2026-10-03",
      audio_lang: lang,
      plays: [[0, 2, 1]],
      minutes: 1,
      title: "A short walk",
      vid: lang,
    };
  }
  await pop.ev("chrome.storage.local.set(" + JSON.stringify(seed) + ")");
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  const ev = d.ev, send = (m, p) => c.send(m, p, d.sessionId);
  await send("Page.enable", {});
  const choose = async (lang) => {
    await ev(
      "document.querySelector('#lang').value='" + lang +
        "';document.querySelector('#lang').dispatchEvent(new Event('change'))",
    );
  };
  await until(d, "document.querySelector('#lang').options.length===3");
  await choose("de");
  await until(d, "!!document.querySelector('#tbl .lomb-lv')");
  console.log(
    await ev("document.querySelector('#pageHead').innerText.slice(0,350)"),
    await ev("document.querySelector('#tbl .lomb-lv')?.innerText"),
  );
  assert.match(
    await ev("document.querySelector('#myLevel .on').textContent"),
    /^Follow everyday conversations3 Conversational3\.1More common words3\.2Less common words/,
  );
  assert.match(
    await ev("document.querySelector('#tbl .lomb-lv').innerText"),
    /^[1-5] ·/,
  );
  const shot = async (name) => {
    const dir = Deno.env.get("LOMB_SHOTS");
    if (dir) {
      await Deno.writeFile(
        dir + "/" + name + ".png",
        Uint8Array.fromBase64(
          (await send("Page.captureScreenshot", {})).result.data,
        ),
      );
    }
  };
  await shot("levels");
  await pop.ev("location.reload()");
  await sleep(800);
  assert.match(
    await pop.ev(
      "(o=>o.parentNode.label+'|'+o.textContent)(document.querySelector('#optLevel option[value=\"3.1\"]'))",
    ),
    /^3 Conversational · Follow everyday conversations\|3\.1 more common words$/,
  );
  const resize = (width) =>
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
  await resize(390);
  for (const lang of ["es", "de", "en"]) {
    await ev(
      "document.querySelector('#native').value='" + lang +
        "';document.querySelector('#native').dispatchEvent(new Event('change'))",
    );
    await sleep(400);
    const geometry = await ev(
      "({lang:document.documentElement.lang,viewport:document.documentElement.clientWidth,width:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(x=>x.getBoundingClientRect().right>390&&!x.closest('#tblWrap')).map(x=>x.id||x.className).slice(0,8)})",
    );
    console.log(geometry);
    assert.equal(geometry.lang, lang);
    assert.equal(geometry.width, geometry.viewport);
    await tick(d, "level");
    assert.equal(
      await ev(
        "document.querySelector('#filterMenu label:has([data-value=none]) span').textContent",
      ),
      { es: "Sin clasificación", de: "Ohne Rang", en: "Unranked" }[lang],
    );
    await ev("document.querySelector('#filterBtn').click()");
  }
  await resize(1180);
  await ev("location.hash='settings'");
  await until(d, "!document.querySelector('#pageSettings').hidden");
  const read = () => pop.ev("chrome.storage.local.get(null)");
  await choose("ar");
  await shot("remove");
  const original = await read();
  await ev(
    "document.querySelector('#removeLang').click();window.postMessage({__lomb:'removeLanguage',lang:'ar'},location.origin)",
  );
  await sleep(300);
  assert.deepEqual(await read(), original);
  async function click(accept, during) {
    const pos = await ev(
      "(()=>{const b=document.querySelector('#removeLang');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:r.left+10,y:r.top+10}})()",
    );
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...pos,
      button: "left",
      clickCount: 1,
    });
    const pending = send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      ...pos,
      button: "left",
      clickCount: 1,
    });
    if (during) {
      await sleep(400);
      await during();
    }
    let r;
    for (let i = 0; i < 25; i++) {
      await sleep(100);
      r = await send("Page.handleJavaScriptDialog", { accept });
      if (!r.error) break;
    }
    assert.ok(!r.error, JSON.stringify(r));
    await pending;
    await sleep(500);
  }
  await click(false);
  assert.deepEqual(await read(), original);
  const extra = { "x:second": { ...seed["x:ar"], exp_id: "second" } };
  await click(
    true,
    () => pop.ev("chrome.storage.local.set(" + JSON.stringify(extra) + ")"),
  );
  assert.deepEqual(await read(), { ...original, ...extra });
  assert.match(
    await ev("document.querySelector('#toast-msg').textContent"),
    /Nothing was deleted/,
  );
  console.log("Confirmed no deletion after concurrent write");
  const player = await tab("https://www.youtube.com/watch?v=live");
  await sleep(1500);
  await player.ev("document.querySelector('video').currentTime=1");
  await until(player, "!!document.querySelector('.lomb-ov-main .lomb-w')");
  const point = await player.ev(
    "(()=>{const r=[...document.querySelectorAll('.lomb-ov-main .lomb-w')].find(x=>x.textContent==='buchen').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()",
  );
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await c.send("Input.dispatchMouseEvent", {
      type,
      ...point,
      button: "left",
      clickCount: 1,
    }, player.sessionId);
  }
  assert.ok(
    await until(
      player,
      "/^[1-5] ·/.test(document.querySelector('.lomb-tip .lomb-lv')?.textContent)",
    ),
  );
  await player.ev("document.body.click()");
  await playToEnd(player);
  await player.ev("window.dispatchEvent(new Event('pagehide'))");
  await sleep(500);
  assert.ok(
    Object.values(await read()).some((r) =>
      r?.rec === "exposure" && r.vid === "live"
    ),
  );
  focus(d);
  await send("Page.bringToFront", {});
  for (const lang of ["ar", "bn", "de"]) {
    await choose(lang);
    await click(true);
    const after = await read();
    assert.ok(!after["x:" + lang] && !after["t:" + lang]);
    assert.ok(
      await ev(
        "![...document.querySelector('#lang').options].some(o=>o.value==='" +
          lang + "')",
      ),
    );
    if (lang === "ar") {
      assert.deepEqual(after["x:bn"], original["x:bn"]);
      assert.deepEqual(after["t:de"], original["t:de"]);
      assert.deepEqual(after.known, { "de|c": { lang: "de" } });
    }
    if (lang === "de") assert.deepEqual(after.settings.myLevel, { es: "2" });
  }
  assert.ok(
    await ev(
      "document.querySelector('#removeLang').hidden && document.querySelector('#lang').disabled && document.querySelector('#lang').value===''",
    ),
  );
  await player.ev("window.dispatchEvent(new Event('pagehide'))");
  await sleep(600);
  assert.ok(!Object.values(await read()).some((r) => r?.rec === "exposure"));
  assert.deepEqual(c.logs.filter((x) => x.startsWith("EXC")), []);
  check("language isolation, confirmation and active player", true);
}
