// "New in Lomb" in the sidebar (since v0.43.0): a real update in Chrome, from a copy that calls itself 0.39.0.
import { sleep } from "./chrome.js";
import "../extension/core/news.js";
export async function withOldVersion(temp) {
  const folder = temp + "/ext";
  const copy = async (from, to) => {
    await Deno.mkdir(to);
    for await (const f of Deno.readDir(from)) {
      if (f.isDirectory) await copy(from + "/" + f.name, to + "/" + f.name);
      else await Deno.copyFile(from + "/" + f.name, to + "/" + f.name);
    }
  };
  await copy("extension", folder);
  const file = folder + "/manifest.json",
    now = await Deno.readTextFile(file);
  await Deno.writeTextFile(
    file,
    now.replace(/"version": "[^"]*"/, '"version": "0.39.0"'),
  );
  return {
    folder,
    update: () => Deno.writeTextFile(file, now),
    stop: () => {},
  };
}
export default async function news(
  { c, pop, tab, until, store, setSettings, check, focus, inbox },
) {
  const ready = (p) =>
    until(p, "document.querySelectorAll('.lomb-row').length>0");
  const NOTE = "document.querySelector('.lomb-new span')?.textContent||''";
  const note = async (p, wanted = true) => {
    if (wanted) return await until(p, NOTE);
    await sleep(900);
    return await p.ev(NOTE);
  };
  const video = async (id, wanted) => {
    const p = await tab("https://www.youtube.com/watch?v=" + id);
    focus(p);
    await ready(p);
    return [p, await note(p, wanted)];
  };
  const [first, fresh] = await video("deinstall", false);
  check(
    "a new install shows nothing",
    fresh === "" && !(await store(pop, "news")),
  );
  await c.send("Target.closeTarget", { targetId: first.targetId });

  // Settings as v0.55 kept them: Standard mode, with hunters chosen for Hunt earlier.
  await setSettings(pop, { mode: "standard", hunts: { de: ["word", "gender"] }, looks: null, hunters: null });
  await inbox.update();
  // Loading the changed folder again is an update for Chrome.
  await c.send("Extensions.loadUnpacked", {
    path: Deno.realPathSync(inbox.folder),
  });
  await sleep(2500);
  const p2 = await c.open(
    "chrome-extension://" + c.xid + "/popup/popup.html",
  );
  const state = await until(
    p2,
    "(async()=>JSON.stringify((await chrome.storage.local.get('news')).news||null))()",
  );
  check(
    "after the update three things wait: " + state,
    JSON.parse(state)?.queue?.join() ===
      LombNews.ENTRIES.slice(0, 3).map((e) => e.id).join(),
  );
  const st = await store(p2, "settings");
  check(
    "Standard becomes Hunt with everything off, kept by the update itself: " + JSON.stringify([st.mode, st.hunts]),
    st.mode === "hunt" && st.hunters === 2 && JSON.stringify(st.hunts) === '{"de":[],"es":[]}' && st.nativeLang === "en",
  );
  // From here on always the same three, whatever later versions add.
  await p2.ev(
    `chrome.storage.local.set({news:{queue:["translate-sentence","split-verbs","longer-lines"],seen:{},done:[]}})`,
  );

  // Chill has no sidebar: nothing shows and nothing is used up.
  await setSettings(p2, { mode: "chill" });
  const [calm] = await video("dechill", false);
  check(
    "Chill: nothing, and nothing is used up",
    await calm.ev("!document.querySelector('.lomb-new')") &&
      Object.keys((await store(p2, "news")).seen).length === 0,
  );
  await setSettings(p2, { mode: "standard" });
  const back = await note(calm);
  check(
    "back in Standard the first one shows: " + back,
    /^New: .*translate button/.test(back),
  );
  check(
    "it does not pause or cover the video",
    await calm.ev(
      "!!document.querySelector('.lomb-new').closest('.lomb-head')&&!document.querySelector('#movie_player .lomb-new')",
    ),
  );
  await calm.go("https://www.youtube.com/watch?v=dechill");
  await ready(calm);
  check(
    "the same video keeps it after a reload, counted once",
    await note(calm) === back &&
      (await store(p2, "news")).seen["translate-sentence"].length === 1,
  );
  const [second, verbs] = await video("detwo");
  check("the next video, the next one: " + verbs, /split verb/.test(verbs));

  // The close button: gone here, in a second tab, after a reload and on other videos.
  const [twin, same] = await video("detwo");
  check("a second tab with the same video shows the same", same === verbs);
  await twin.ev("document.querySelector('[data-act=closenews]').click()");
  check(
    "closed: gone in both tabs",
    await until(twin, "!document.querySelector('.lomb-new')") &&
      await until(second, "!document.querySelector('.lomb-new')"),
  );
  focus(second);
  await second.go("https://www.youtube.com/watch?v=detwo");
  await ready(second);
  check("and after a reload", await note(second, false) === "");
  const seen = [];
  for (const id of ["dethree", "defour", "defive", "desix", "deseven"]) {
    const [p, text] = await video(id);
    seen.push(text);
    await c.send("Target.closeTarget", { targetId: p.targetId });
  }
  check(
    "the other two take turns, the closed one stays away",
    seen.filter((x) => /translate button/.test(x)).length === 2 &&
      seen.filter((x) => /longer lines/.test(x)).length === 3,
  );
  const [, none] = await video("deeight", false);
  check("after three videos each, nothing", none === "");

  // The three languages, and what fits the video.
  for (
    const [native, id, want] of [
      ["de", "eslang", /^Neu: Eine Zeile nicht verstanden\?/],
      ["es", "delang", /^Nuevo: ¿No entiendes una línea\?/],
      ["de", "deown", /^Neu: Zeig auf eine Hälfte/],
    ]
  ) {
    await p2.ev(
      `chrome.storage.local.set({news:{queue:["translate-sentence","split-verbs"],seen:{},done:[]}})`,
    );
    await setSettings(p2, { nativeLang: native });
    const [p, text] = await video(id);
    check(id + ", user speaks " + native + ": " + text, want.test(text));
    await c.send("Target.closeTarget", { targetId: p.targetId });
  }
  // The language is changed while the note is on screen: it goes with its button, and comes back with it.
  await p2.ev(
    `chrome.storage.local.set({news:{queue:["translate-sentence"],seen:{},done:[]}})`,
  );
  await setSettings(p2, { nativeLang: "en" });
  const [sw, shown] = await video("esswitch");
  await setSettings(p2, { nativeLang: "es" });
  check(
    "changed to the video's language: note and button are gone",
    /translate button/.test(shown) &&
      await until(
        sw,
        "!document.querySelector('.lomb-new')&&!document.querySelector('.lomb-tr-btn')",
      ),
  );
  await sw.go("https://www.youtube.com/watch?v=esswitch");
  await ready(sw);
  check("also after a reload", await note(sw, false) === "");
  await setSettings(p2, { nativeLang: "de" });
  await sw.go("https://www.youtube.com/watch?v=esswitch");
  await ready(sw);
  check(
    "changed again: it is back, counted once",
    /^Neu: Eine Zeile/.test(await note(sw)) &&
      (await store(p2, "news")).seen["translate-sentence"].length === 1,
  );
  focus(p2);
}
