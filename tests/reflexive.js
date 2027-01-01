// Reflexive verbs (since v0.44.0): pointing at any piece lights up all of them, on the video and in the sidebar, and Save
// keeps them as one word with the verb below it, also on My Words.
import { sleep } from "./chrome.js";
export default async function reflexive(
  { tab, check, until, setSettings, store, pop },
) {
  await setSettings(pop, {
    mode: "standard",
    overlay: true,
    sidebar: true,
    hoverDict: true,
    nativeLang: "en",
    myLevel: { de: "3", es: "3" },
  });
  const LINES = {
    de: [
      "Ich ziehe mich schnell um.",
      "Er ruft mich an.",
      "Ich will mich wehren.",
      "Ich ziehe nächste Woche um.",
    ],
    es: ["Me acuerdo de ti.", "Se lo dije ayer.", "Me quiero duchar."],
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
  const VIDEO = [".lomb-ov .lomb-w", "mousemove", ".lomb-ov .lomb-tip"];
  const SIDE = [".lomb-row .lomb-sw", "mouseover", ".lomb-tip-side"];
  const text = (sel) => `(document.querySelector('${sel}')?.textContent||'')`;
  let moved = 10; // each move has its own place on the screen: the page ignores a mouse that has not moved
  // Points at one word; the mouse leaves the last one, and the video is moved to its line first (an open box holds the subtitle).
  async function point(page, [sel, event, tip], line, wi, word) {
    await page.ev(
      `for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`,
    );
    await until(page, "!document.querySelector('.lomb-ov .lomb-tip')", 2000);
    await page.ev(`document.querySelector("video").currentTime=${line * 3 + 1}`);
    const at = sel === VIDEO[0]
      ? `document.querySelector('.lomb-ov-main[data-cue="${line}"] .lomb-w[data-wi="${wi}"]')`
      : `document.querySelector('.lomb-row[data-i="${line}"] .lomb-sw[data-wi="${wi}"]')`;
    check(
      `${sel}: "${word}" is there`,
      await until(page, `${at}?.textContent==='${word}'`),
    );
    await sleep(150);
    await page.ev(
      `${at}.dispatchEvent(new MouseEvent('${event}',{bubbles:true,screenX:${++moved}}))`,
    );
    return { at, tip };
  }
  const marks = (sel) =>
    `[...document.querySelectorAll('${sel}.lomb-verb-pair')].map(w=>w.textContent).join(' ')`;
  async function lights(page, where, lang, line, pieces, verb, meaning, prep = "") {
    const words = LINES[lang][line].replace(/[.!?]/g, "").split(" ");
    for (const piece of pieces.split(" ")) {
      const { at, tip } = await point(
        page,
        where,
        line,
        words.indexOf(piece),
        piece,
      );
      check(
        `${where[0]} "${piece}": ${pieces} light up, ${verb} = ${meaning}`,
        await until(
          page,
          `${marks(where[0])}==='${pieces + prep}'&&${
            text(tip + " .lomb-tip-word")
          }.includes('${verb}')&&${
            text(tip + " .lomb-use")
          }.includes('${meaning}')`,
        ),
      );
      await page.ev(
        `${at}.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))`,
      );
      check(
        `${where[0]} "${piece}": the light goes away`,
        await until(page, `${marks(where[0])}===''`),
      );
    }
  }
  const saveOnVideo = async (page, line, wi, word) => {
    const { tip } = await point(page, VIDEO, line, wi, word);
    check(
      `Save is offered for "${word}"`,
      await until(page, `${text(tip + " [data-save]")}.includes('☆')`),
    );
    await page.ev(`document.querySelector('${tip} [data-save]').click()`);
    check(
      `★ after saving "${word}"`,
      await until(page, `${text(tip + " [data-save]")}.includes('★')`),
    );
  };

  const y = await open("de", "derefl1");
  for (const where of [VIDEO, SIDE]) {
    await lights(y, where, "de", 0, "ziehe mich um", "sich umziehen", "change clothes");
    await lights(y, where, "de", 2, "mich wehren", "sich wehren", "defend");
    await lights(y, where, "de", 3, "ziehe um", "umziehen", "move");
    // Er ruft mich an: mich is not a piece of anrufen.
    const { tip } = await point(y, where, 1, 2, "mich");
    check(
      where[0] + " mich in Er ruft mich an: nothing lights up",
      await until(y, `${text(tip + " .lomb-use")}!==''`) &&
        await y.ev(`${marks(where[0])}===''`),
    );
  }

  // Save from the video: all the pieces, one word. The same words are already there as a phrase, from before: it stays as it is.
  const phrase = {
    rec: "saved",
    schema: 4,
    key: "ziehe mich um",
    text: "ziehe mich um",
    words: ["ziehe", "mich", "um"],
    lang: "de",
    phrase: true,
    short_gloss: "an old phrase",
    save_count: 1,
    first_saved: "2025-11-02T10:00:00.000Z",
    last_saved: "2025-11-02T10:00:00.000Z",
    cue_text: "Ich ziehe mich um.",
    occurrences: [{ t: "2025-11-02T10:00:00.000Z", vid: "old", cue_text: "Ich ziehe mich um." }],
  };
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ "s:de:ziehe mich um": phrase })})`);
  await saveOnVideo(y, 0, 2, "mich");
  const row = await store(pop, "s:de:ziehe mich um|verb");
  check(
    "saved as one word with its verb",
    row && row.text === "ziehe mich um" && row.phrase === false &&
      row.base === "sich umziehen" && row.verb === "umziehen" &&
      row.occurrences[0].at.join() === "1,2,4" &&
      row.occurrences[0].meant.short_gloss.includes("change clothes"),
  );
  const kept = await store(pop, "s:de:ziehe mich um");
  check(
    "the old phrase keeps its line and its meaning",
    kept && kept.phrase === true && kept.save_count === 1 && kept.short_gloss === "an old phrase" && !kept.verb,
  );
  check("nothing is saved for mich alone", !(await store(pop, "s:de:mich")));
  await point(y, VIDEO, 0, 1, "ziehe");
  check(
    "★ from another piece too",
    await until(y, `${text(".lomb-ov .lomb-tip [data-save]")}.includes('★')`),
  );
  check(
    "the flag stays: it is about one word",
    await y.ev(
      "getComputedStyle(document.querySelector('.lomb-ov .lomb-tip .lomb-flag')).display!=='none'",
    ),
  );
  check(
    "and it says word, not phrase",
    await y.ev(
      "document.querySelector('.lomb-ov .lomb-tip .lomb-flag').title===LombI18n.t('box.report')",
    ).catch(() => false) || await y.ev("!/phrase/i.test(document.querySelector('.lomb-ov .lomb-tip .lomb-flag').title)"),
  );
  // Save from the sidebar.
  await y.ev(
    `document.querySelector('.lomb-row[data-i="3"] .lomb-sw[data-wi="4"]').click()`,
  );
  check(
    "the sidebar box offers the split verb",
    await until(y, `${text('[data-sel="save"]')}.includes('☆')`),
  );
  await sleep(900);
  await y.ev(`document.querySelector('[data-sel="save"]').click()`);
  let split = null;
  for (let i = 0; i < 60 && !split; i++) {
    split = await store(pop, "s:de:ziehe um|verb");
    if (!split) await sleep(100);
  }
  check(
    "a split verb is saved with both halves",
    split && split.base === "umziehen" && !split.phrase,
  );
  await saveOnVideo(y, 2, 3, "wehren");

  const e = await open("es", "esrefl1");
  for (const where of [VIDEO, SIDE]) {
    await lights(e, where, "es", 0, "Me acuerdo", "acordarse", "remember", " de");
    await lights(e, where, "es", 2, "Me duchar", "ducharse", "shower");
    const { tip } = await point(e, where, 1, 0, "Se");
    check(
      where[0] + " Se lo dije: nothing lights up",
      await until(e, `${text(tip + " .lomb-use")}!==''`) &&
        await e.ev(`${marks(where[0])}===''`),
    );
  }
  await saveOnVideo(e, 0, 0, "Me");

  // My Words: under Saved words, under its base word (since v0.61.0), with a level and the pieces marked in the line. Opened: the form, with its name in the user's language.
  const rows =
    `[...document.querySelectorAll('tbody tr:not(.fam)')].map(r=>({word:r.querySelector('.w')?.firstChild?.textContent,note:r.querySelector('.lomb-form-note')?.textContent,level:!!r.querySelector('.lomb-lv')}))`;
  const NOTES = {
    en: ["form of sich umziehen", "form of umziehen", "sich wehren", "present of acordarse"],
    de: ["Form von sich umziehen", "Form von umziehen", "sich wehren", "Präsens von acordarse"],
    es: ["forma de sich umziehen", "forma de umziehen", "sich wehren", "presente de acordarse"],
  };
  for (const [native, notes] of Object.entries(NOTES)) {
    await setSettings(pop, { nativeLang: native });
    for (
      const [lang, want] of [
        ["de", [["ziehe mich um", notes[0]], ["ziehe um", notes[1]], ["mich wehren", notes[2]]]],
        ["es", [["Me acuerdo", notes[3]]]],
      ]
    ) {
      const d = await tab(
        "https://daniel-d-wu.github.io/learn-with-subtitles/",
      );
      await until(d, "document.querySelector('#lang')?.options.length>1");
      await d.ev(
        `{const l=document.querySelector('#lang');l.value='${lang}';l.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#tab-saved').click()}`,
      );
      for (const [word, note] of want) {
        const base = note.replace(/^.+ (de|von|of) /, "");
        check(
          `My Words in ${native}: ${word}, ${note}`,
          await until(
            d,
            `${rows}.some(r=>r.word==='${base}'&&r.note?.replaceAll(" … "," ").toLowerCase().includes('${word.toLowerCase()}')&&r.level)`,
          ),
        );
        // Its sentence stands in the opened word (since v0.88.0), the pieces marked in it.
        await d.ev(`{const r=[...document.querySelectorAll('tbody tr.opens')].find(r=>r.querySelector('.w').firstChild.textContent==='${base}');if(!r.matches('.open'))r.querySelector('[data-open]').click()}`);
        check(
          `My Words in ${native}: ${word}, marked in its sentence`,
          await until(d, `[...document.querySelectorAll('.fam-ex')].some(x=>[...x.querySelectorAll('mark,b')].map(m=>m.textContent).join(' ')==='${word}')`),
        );
      }
      if (native === "en" && lang === "de") {
        await d.ev(
          "URL.createObjectURL=b=>{b.text().then(t=>window.__csv=t);return ''};HTMLAnchorElement.prototype.click=()=>{};document.querySelector('#csv').click()",
        );
        check(
          "the CSV has the verb as its base",
          await until(
            d,
            "/ziehe mich um,.*,sich umziehen,/.test(window.__csv||'')&&/mich wehren,.*,sich wehren,/.test(window.__csv)",
          ),
        );
      }
      check(
        `My Words in ${native}: exactly these ${want.length}`,
        await d.ev(`${rows}.length===${want.length}`),
      );
    }
  }

  // On My Words the phrase is under Saved phrases. Deleting the verb leaves it there.
  await setSettings(pop, { nativeLang: "en" });
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  await until(d, "document.querySelector('#lang')?.options.length>1");
  await d.ev(
    "{const l=document.querySelector('#lang');l.value='de';l.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#tab-phrases').click()}",
  );
  check("the old phrase is under Saved phrases", await until(d, `${rows}.some(r=>r.word==='ziehe mich um')`));
  await d.ev("document.querySelector('#tab-saved').click()");
  await d.ev(
    "[...document.querySelectorAll('#tbl tbody tr')].find(r=>r.querySelector('.w').firstChild.textContent==='sich umziehen').querySelector('[data-del]').click()",
  );
  check("deleting the verb removes its row", await until(d, `!${rows}.some(r=>r.word==='sich umziehen')`));
  check(
    "and only that one",
    !(await store(pop, "s:de:ziehe mich um|verb")) && !!(await store(pop, "s:de:ziehe mich um")),
  );
}
