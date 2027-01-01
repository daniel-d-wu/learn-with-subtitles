import { sleep } from "./chrome.js";
export default async function modes(
  {
    c,
    pop,
    check,
    tab,
    until,
    store,
    setSettings,
    exposures,
    heardTotal,
    playToEnd,
    focus,
    popupFor,
  },
) {
  // The released extension has no core/google_id.js: the worker runs, and signing in is not offered.
  check(
    "No Google ID: no line about other computers",
    await pop.ev("chrome.runtime.sendMessage({type:'syncReady'}).then(r=>r===false&&document.getElementById('syncAgain').hidden)"),
  );
  let st = await store(pop, "settings");
  check(
    "a new install: Vocabulary Hunter, Verb Hunter and ★ on: " + JSON.stringify(st.hunts),
    st.mode === "hunt" && !("hunt" in st) &&
      JSON.stringify(st.hunts) === '{"de":["word","verb","saved"],"es":["word","verb","saved"]}',
  );
  const level = await pop.ev("LombMyLevel.LEVELS[2]");
  await setSettings(pop, { myLevel: { de: level, es: level } });
  for (const lang of ["de", "es"]) {
    const id = lang + "chill";
    focus(pop);
    console.log(lang + " playback");
    await setSettings(pop, { mode: "chill" });
    await sleep(400);
    st = await store(pop, "settings");
    check(
      "Chill stored, switches unchanged: mode=" + st.mode + " overlay=" +
        st.overlay + " sidebar=" + st.sidebar,
      st.mode === "chill" && st.overlay !== false && st.sidebar !== false &&
        !("hunt" in st),
    );
    check(
      "Chill in the popup, without the switches of Hunt",
      await until(pop, "document.querySelector('[data-mode=chill]').getAttribute('aria-pressed')==='true'&&!optOverlay.offsetParent&&!optSidebar.offsetParent"),
    );

    const y = await tab("https://www.youtube.com/watch?v=" + id);
    await sleep(2500);
    const ui = await y.ev(
      "JSON.stringify({overlay:!!document.querySelector('.lomb-ov'),sidebar:!!document.querySelector('.lomb-panel'),hideYt:document.documentElement.classList.contains('lomb-hide-yt'),asked:[...new Set(window.__req)]})",
    );
    check(
      "no overlay, no sidebar; captions read (select=true) and hidden: " + ui,
      ui ===
        JSON.stringify({
          overlay: false,
          sidebar: false,
          hideYt: true,
          asked: ["enable:select=true"],
        }),
    );
    check(
      lang + " hides player captions",
      await y.ev(
        "getComputedStyle(document.querySelector('.ytp-caption-window-container')).display==='none'",
      ),
    );
    const before = await heardTotal(pop);
    await playToEnd(y);
    await y.ev("window.dispatchEvent(new Event('pagehide'))");
    await sleep(400);
    const after = await heardTotal(pop);
    check(
      "Chill: heard lines go up (" + before + " -> " + after + ")",
      after - before === (lang === "de" ? 5 : 4),
    );
    const summary = await tab(
      "https://daniel-d-wu.github.io/learn-with-subtitles/#words",
    );
    await summary.ev(
      "document.querySelector('#nav [data-view=stats]').click()",
    );
    await until(summary, "!document.querySelector('#pageStats').hidden");
    await summary.ev(
      "document.querySelector('#lang').value='" + lang +
        "';document.querySelector('#lang').dispatchEvent(new Event('change'))",
    );
    check(
      lang + " dashboard has heard words after Chill",
      await until(
        summary,
        "!document.querySelector('#pageStats').hidden && Number(document.getElementById('t-total')?.textContent)>0",
      ),
    );
    await c.send("Target.closeTarget", { targetId: summary.targetId });
    focus(y);
    const ex = await exposures(pop);
    check(
      "viewing stored with mode chill: " + JSON.stringify(ex),
      ex.some((x) => x.vid === id && x.mode === "chill"),
    );
    check(
      "Chill: no end-of-video note",
      !(await y.ev("!!document.querySelector('.lomb-endnote')")),
    );
    check(
      "Chill: nothing of Lomb on the page",
      await y.ev("![...document.querySelectorAll('body [class*=lomb-]')].some(x=>x.getClientRects().length)"),
    );
    await pop.ev("document.querySelector('[data-mode=hunt]').click()");
    await sleep(500);
    const back = await pop.ev(
      "JSON.stringify([optOverlay.checked,!!optOverlay.offsetParent,optSidebar.checked,!!optSidebar.offsetParent])",
    );
    check(
      "back to Hunt restores the switches: " + back,
      back === "[true,true,true,true]",
    );
    const ui2 = await until(
      y,
      "document.querySelector('.lomb-ov') && document.querySelector('.lomb-panel') && !document.documentElement.classList.contains('lomb-hide-yt')",
      4000,
    );
    check("on the page: overlay and sidebar back", !!ui2);
    const go = async (mode) => {
      await y.go("https://www.youtube.com/watch?v=" + lang + mode);
      await until(y, "document.querySelectorAll('.lomb-sw').length>0");
    };
    // Vocabulary Hunter off: the video gives suggestions, as Standard mode did. The other hunters don't matter.
    await setSettings(pop, { hunts: { de: ["verb", "saved"], es: ["verb", "saved"] } });
    await go("standard");
    await playToEnd(y);
    check(
      lang + " Vocabulary Hunter off: end note",
      await until(
        y,
        "document.querySelector('.lomb-endnote')?.href.endsWith('#suggested:" +
          lang + "')",
      ),
    );
    check(
      lang + " Vocabulary Hunter off: stored as before",
      (await exposures(pop)).some((x) => x.vid === lang + "standard" && x.mode === "standard"),
    );
    await popupFor(y);
    await pop.ev("document.querySelector('[data-hunt=word]').click()");
    await sleep(500);
    await go("hunt");
    const word = lang === "de" ? "überraschend" : "sorprendente";
    check(
      lang + " Hunt tints " + word,
      await until(
        y,
        "[...document.querySelectorAll('.lomb-sw.lomb-hunt')].some(e=>e.textContent==='" +
          word + "')",
      ),
    );
    await playToEnd(y);
    await sleep(800);
    check(
      lang + " Hunt suppresses note",
      await y.ev("!document.querySelector('.lomb-endnote')"),
    );
    check(
      lang + " Hunt stored",
      (await exposures(pop)).some((x) =>
        x.vid === lang + "hunt" && x.mode === "hunt"
      ),
    );
    const d = await tab(
      "https://daniel-d-wu.github.io/learn-with-subtitles/#suggested:" + lang,
    );
    await until(d, "document.querySelectorAll('.sug-card').length>0");
    const vids = await d.ev(
      "[...document.querySelectorAll('.sug-video')].map(v=>v.dataset.vid)",
    );
    check(
      lang + " suggestions exclude Hunt: " + vids,
      vids.join() === lang + "standard",
    );
    const card = ".sug-card[data-word=" + word + "]:not(.gone)";
    check(lang + " suggestion layout", await d.ev(`(()=>{
      const el = document.querySelector('${card}');
      const details = el.querySelector('details');
      if (!details || details.open || el.querySelector('.sug-line a') ||
          [...el.querySelectorAll('[data-ans]')].map(b=>b.dataset.ans).join() !== 'save,known') return false;
      details.querySelector('summary').click();
      return details.open && !!details.querySelector('.sug-mean');
    })()`));
    for (const answer of ["known", "save"]) {
      await d.ev(
        "document.querySelector('" + card + " [data-ans=" + answer +
          "]').click()",
      );
      check(
        answer + " removes cards",
        await until(d, "!document.querySelector('" + card + "')"),
      );
      await sleep(500);
      await d.ev("document.querySelector('#toast-undo').click()");
      check(
        answer + " Undo",
        await until(d, "document.querySelectorAll('" + card + "').length===1"),
      );
      await sleep(500);
    }
    for (const p of [d, y]) {
      await c.send("Target.closeTarget", { targetId: p.targetId });
    }
  }
}
