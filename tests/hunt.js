// Hunt mode's hunters (since v0.45.0; looks since v0.58.0): Level, Verb and Noun Hunter, and ★ for saved words, on the video and in the sidebar.
import { sleep } from "./chrome.js";
export default async function hunt(
  { tab, check, until, setSettings, pop, focus },
) {
  const LINES = {
    de: [
      "Ich ziehe mich in der Küche um.",
      "Sie ruft ihre Mutter an.",
      "Ich habe das Auto gesehen.",
      "Er zieht sich um.",
    ],
    es: ["Me acuerdo del agua.", "El agua está fría.", "Se acuerda de la gente."],
  };
  const base = {
    overlay: true,
    sidebar: true,
    hoverDict: true,
    nativeLang: "en",
    myLevel: { de: "1", es: "1" },
    hunts: null, // removed: the user never touched the switches
    looks: null,
    hunters: null, // settings from before v0.58.0
  };
  const open = async (lang, vid) => {
    const page = await tab("https://www.youtube.com/watch?v=" + vid);
    const body = JSON.stringify({
      events: LINES[lang].map((utf8, i) => ({
        tStartMs: i * 3000,
        dDurationMs: 3000,
        segs: [{ utf8 }],
      })),
    });
    await page.ev(
      `document.querySelector("video").pause();document.querySelector("video").currentTime=1;
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&fmt=json3",body:${
        JSON.stringify(body)
      }},"*")`,
    );
    return page;
  };
  const row = (i) => `.lomb-row[data-i="${i}"] .lomb-sw`;
  const VIDEO = ".lomb-ov-main .lomb-w";
  // The words of a line with one of the looks: "der Küche".
  const with_ = (sel, cls) =>
    `[...document.querySelectorAll('${sel}')].filter(w=>w.matches('${cls}')).map(w=>w.textContent).join(' ')`;
  const LOOKS = {
    word: ".lomb-hunt",
    gender: ".lomb-hg-m,.lomb-hg-f,.lomb-hg-n,.lomb-hg-x",
    verb: ".lomb-hv",
    saved: ".lomb-hs",
  };
  const shows = async (page, what, sel, want) => {
    for (const [id, words] of Object.entries(want)) {
      check(
        `${what}, ${id}: "${words}", but: "${await page.ev(with_(sel, LOOKS[id]))}"`,
        await until(page, `${with_(sel, LOOKS[id])}===${JSON.stringify(words)}`),
      );
    }
  };
  const chosen = async (hunts, lang = "de") => {
    await setSettings(pop, { ...base, mode: "hunt", hunts: { [lang]: hunts } });
  };
  const none = { word: "", gender: "", verb: "", saved: "" };

  // Someone who has used Hunt until now: only their words are marked.
  await setSettings(pop, { ...base, mode: "hunt" });
  const de = await open("de", "dehunt1");
  check(
    "as before: words at the level are tinted",
    await until(de, `${with_(VIDEO, ".lomb-hunt")}.includes('Küche')`),
  );
  await sleep(500);
  await shows(de, "as before", VIDEO, { gender: "", verb: "", saved: "" });

  // Each switch alone, on the video and in the sidebar.
  for (
    const [id, first, second] of [
      ["gender", "der Küche", "Mutter"],
      ["verb", "ziehe mich um", "ruft an"],
      ["saved", "", ""],
    ]
  ) {
    await chosen([id]);
    await shows(de, "alone", VIDEO, { ...none, [id]: first });
    await shows(de, "alone", row(0), { ...none, [id]: first });
    await shows(de, "alone", row(1), { ...none, [id]: second });
    if (id !== "saved") {
      await shows(de, "helpers stay plain", row(2), {
        ...none,
        ...(id === "gender" ? { gender: "das Auto" } : {}),
      });
    }
  }
  await chosen([]);
  await shows(de, "all off", VIDEO, none);

  // ★: "ziehe mich um" saved from the box; the line "Er zieht sich um" is the same verb.
  await chosen(["word", "gender", "verb", "saved"]);
  await de.ev(
    `document.querySelector('${VIDEO}[data-wi="1"]').dispatchEvent(new MouseEvent('mousemove',{bubbles:true,screenX:21}))`,
  );
  check(
    "the box opens over all marks",
    await until(
      de,
      "document.querySelector('.lomb-ov .lomb-tip [data-save]')?.textContent.includes('☆')",
    ),
  );
  check(
    "the light of the verb is on top",
    await de.ev(
      `getComputedStyle(document.querySelector('${VIDEO}[data-wi="1"]')).backgroundColor==='rgb(21, 84, 163)'`,
    ),
  );
  await de.ev("document.querySelector('.lomb-ov .lomb-tip [data-save]').click()");
  await shows(de, "after saving", VIDEO, {
    gender: "der Küche",
    verb: "ziehe mich um",
    saved: "ziehe",
  });
  await shows(de, "another form", row(3), { verb: "zieht sich um", saved: "zieht" });
  await shows(de, "another verb", row(1), { saved: "" });
  await de.ev(
    `for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`,
  );
  // All looks on the page at once: tint, letters, underline, star, none of them hides another.
  check(
    "all looks: " + await de.ev(
      `(()=>{const g=(i,p)=>getComputedStyle(document.querySelector('${VIDEO}[data-wi="'+i+'"]'),p);return JSON.stringify([g(5).color,g(5).backgroundColor,g(1).textDecorationLine,g(1,'::before').content])})()`,
    ),
    await until(
      de,
      `(()=>{const g=(i,p)=>getComputedStyle(document.querySelector('${VIDEO}[data-wi="'+i+'"]'),p);return g(5).color==='rgb(255, 138, 128)'&&g(5).backgroundColor==='rgba(255, 204, 0, 0.32)'&&g(1).textDecorationLine==='underline'&&g(1,'::before').content.includes('★')})()`,
    ),
  );
  check(
    "the text of a word stays the same",
    await de.ev(`document.querySelector('${VIDEO}[data-wi="1"]').textContent==='ziehe'`),
  );

  // The switches in the popup and in the sidebar are the same.
  const popup = () =>
    `[...document.querySelectorAll('#hunts [data-hunt]')].filter(x=>x.checked).map(x=>x.dataset.hunt).join()`;
  const side = `[...document.querySelectorAll('.lomb-hunts [aria-checked=true]')].map(x=>x.dataset.hunt).join()`;
  await pop.ev(
    `document.querySelector('#hunts [data-hunt=saved]').click()`,
  );
  await shows(de, "switched off in the popup", VIDEO, { saved: "", verb: "ziehe mich um" });
  await de.ev("document.querySelector('.lomb-modes [data-mode=hunt]').click()");
  check(
    "a click on Hunt opens its switches, the same as in the popup",
    await until(de, `${side}==='word,verb,gender'`) &&
      await pop.ev(`${popup()}==='word,verb,gender'`),
  );
  await de.ev("document.querySelector('.lomb-hunts [data-hunt=verb]').click()");
  await shows(de, "switched off in the sidebar", VIDEO, { verb: "", gender: "der Küche" });
  check("the popup follows", await until(pop, `${popup()}==='word,gender'`));
  await de.ev("document.querySelector('.lomb-modes [data-mode=hunt]').click()");
  check(
    "a second click closes them, Hunt stays on",
    await until(
      de,
      "!document.querySelector('.lomb-hunts')&&document.querySelector('.lomb-modes [data-mode=hunt]').classList.contains('on')",
    ),
  );
  await pop.ev("document.getElementById('modeChill').click()");
  check("no switches in Chill", await until(pop, "document.getElementById('hunts').hidden"));
  await pop.ev("document.getElementById('modeHunt').click()");
  await shows(de, "back in Hunt: the same mix", VIDEO, { gender: "der Küche", verb: "" });

  // Without a level only Level Hunter waits.
  await setSettings(pop, { ...base, mode: "hunt", myLevel: {}, hunts: { de: ["word", "gender"] } });
  await shows(de, "without a level", VIDEO, { word: "", gender: "der Küche" });
  check(
    "Level Hunter says what is missing",
    await until(pop, "document.getElementById('hunts').textContent.includes('Pick your level')"),
  );

  // Spanish has a mix of its own.
  await setSettings(pop, { ...base, mode: "hunt", hunts: { de: ["word"], es: ["gender", "verb", "saved"] } });
  const saved = {
    "s:es:acuerdo": {
      rec: "saved",
      schema: 4,
      key: "acuerdo",
      text: "acuerdo",
      words: ["acuerdo"],
      lang: "es",
      phrase: false,
      base: "acordarse",
      short_gloss: "remember",
      occurrences: [{ t: "2026-12-01T10:00:00.000Z", vid: "x", cue_text: "Me acuerdo." }],
      save_count: 1,
    },
  };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(saved)})`);
  await shows(de, "German keeps its own mix", VIDEO, { gender: "", verb: "" });
  const es = await open("es", "eshunt1");
  focus(es);
  await shows(es, "Spanish", VIDEO, { word: "", gender: "agua", verb: "Me acuerdo del", saved: "Me" });
  await shows(es, "Spanish", row(1), { gender: "El agua", verb: "" });
  await shows(es, "Spanish", row(2), { gender: "la gente", verb: "Se acuerda de", saved: "Se" });
  check(
    "El agua is red like la",
    await es.ev(`document.querySelector('${row(1)}').classList.contains('lomb-hg-f')`),
  );
  await es.ev("document.querySelector('.lomb-modes [data-mode=hunt]').click()");
  check(
    "Noun Hunter in Spanish",
    await until(es, "document.querySelector('.lomb-hunts [data-hunt=gender]')?.getAttribute('aria-label')==='Noun Hunter'"),
  );
  // From a German video to a Spanish one and back in the same tab, as YouTube does it: the stars follow the language.
  const word = (lang, text, base, more) => ({
    ...saved["s:es:acuerdo"],
    key: text,
    text,
    words: [text],
    lang,
    base,
    ...more,
  });
  await pop.ev(`chrome.storage.local.set(${
    JSON.stringify({
      "s:de:haus": word("de", "Haus", "Haus", { gender: "n" }),
      "s:es:casa": word("es", "casa", "casa", { gender: "f" }),
    })
  })`);
  await setSettings(pop, { ...base, mode: "hunt", hunts: { de: ["saved"], es: ["saved"] } });
  const same = await tab("https://www.youtube.com/watch?v=dehunt9");
  focus(same);
  const HOMES = ["Das Haus ist alt.", "La casa es vieja.", "Haus, casa."]; // the same lines in both, so only the language differs
  const go = async (lang, vid) => {
    const body = JSON.stringify({
      events: HOMES.map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })),
    });
    await same.ev(`history.pushState({}, "", "/watch?v=${vid}")`);
    await sleep(1200); // Lomb looks for a new video twice a second or so
    await same.ev(
      `document.querySelector("video").pause();document.querySelector("video").currentTime=7;
      window.postMessage({__lomb:true,type:"tracks",vid:"${vid}",status:"ok",spoken:"${lang}",chosen:{lang:"${lang}",kind:"asr"}},"*");
      window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${vid}&lang=${lang}&kind=asr&fmt=json3",body:${
        JSON.stringify(body)
      }},"*")`,
    );
  };
  // With the sidebar, and without it (the sidebar loads the saved words again for every video, the subtitles alone don't).
  for (const [lang, vid, stars] of [["de", "dehunt9", "Haus"], ["es", "eshunt9", "casa"], ["de", "dehunt8", "Haus"]]) {
    await go(lang, vid);
    await shows(same, "same tab, now " + vid, row(2), { saved: stars });
    await shows(same, "same tab, now " + vid, VIDEO, { saved: stars });
  }
  await setSettings(pop, { ...base, sidebar: false, mode: "hunt", hunts: { de: ["saved"], es: ["saved"] } });
  for (const [lang, vid, stars] of [["es", "eshunt8", "casa"], ["de", "dehunt7", "Haus"]]) {
    await go(lang, vid);
    await shows(same, "sidebar switched off, now " + vid, VIDEO, { saved: stars });
  }
  await same.go("https://www.youtube.com/watch?v=dehunt6");
  await go("de", "dehunt6");
  await shows(same, "no sidebar since the page opened", VIDEO, { saved: "Haus" });
  await pop.ev(`chrome.storage.local.remove("s:de:haus")`);
  await shows(same, "no sidebar, word deleted", VIDEO, { saved: "" });
  for (const [lang, name] of [["de", "Verbjagd"], ["es", "Caza de verbos"]]) {
    await setSettings(pop, { ...base, mode: "hunt", nativeLang: lang });
    check(
      "the switches in " + lang,
      await until(pop, `document.getElementById('hunts').textContent.includes('${name}')`) &&
        await until(es, `document.querySelector('.lomb-hunts')?.textContent.includes('${name}')`),
    );
  }
}
