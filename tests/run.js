import wholeSentences from "./whole-sentences.js";
import wholeLine from "./whole-line.js";
import punctuation, { withPunctuation } from "./punctuation.js";
import longVideo from "./long-video.js";
import verbPairs from "./verb-pairs.js";
import reflexive from "./reflexive.js";
import hunt from "./hunt.js";
import hunters from "./hunters.js";
import soundLabels from "./sound-labels.js";
import showRow from "./show-row.js";
import wordOpens from "./word-opens.js";
import openAgain from "./open-again.js";
import patternFilter from "./pattern-filter.js";
import filter from "./filter.js";
import subLevels from "./sub-levels.js";
import sidebar from "./sidebar.js";
import dark from "./dark.js";
import appearance from "./appearance.js";
import examWords from "./exam-words.js";
import helpers from "./helpers.js";
import preps from "./preps.js";
import bullets from "./bullets.js";
import bulletsWords from "./bullets-words.js";
import { setup } from "./fixture.js";
import { sleep } from "./chrome.js";
import reports from "./reports.js";
import modes from "./modes.js";
import dashboard from "./dashboard.js";
import languages from "./language-controls.js";
import legacy from "./legacy-example.js";
import subtitles from "./subtitles.js";
import translate, { withTranslator } from "./translate.js";
import phrases from "./phrases.js";
import news, { withOldVersion } from "./news.js";
import { both, ending } from "./sync.js";
import { withGoogle } from "./google.js";
import clearSuggestions from "./clear-suggestions.js";
import flagFirstClick from "./flag-first-click.js";
import marksMeaning from "./marks-meaning.js";
import spokenLanguage from "./spoken-language.js";
import pickLevels from "./pick-levels.js";
import { german, onSettings, spanish } from "./choose-marks.js";
import { german as colorsDe, spanish as colorsEs } from "./own-colors.js";
import verbChains from "./verb-chains.js";
import { popupDe, popupEs } from "./popup.js";
import flags, { withInbox } from "./flag-inbox.js";
const areas = { reports, modes, dashboard, languages };
try {
  await Deno.stat("server/flag-inbox/local.js");
  areas.flags = flags;
} catch { /* A checkout from before the flag inbox. */ }
if (
  (await Deno.readTextFile("dashboard/index.html")).includes('id="exampleBar"')
) {
  areas.example = dashboard;
  areas.visitor = dashboard;
  areas.legacy = legacy;
}
areas.verbs = verbPairs;
areas.reflexive = reflexive;
areas.hunt = hunt;
areas.hunters = hunters;
areas.sounds = soundLabels;
areas.show = showRow;
areas.opens = wordOpens;
areas.sentences = wholeSentences;
areas.openagain = openAgain;
areas.pattern = patternFilter;
areas.filter = filter;
areas.sublevels = subLevels;
areas.sidebar = sidebar;
areas.dark = dark;
areas.appearance = appearance;
areas.examwords = examWords;
areas.helpers = helpers;
areas.preps = preps;
areas.bullets = bullets;
areas.bulletswords = bulletsWords;
areas.subtitles = subtitles;
areas.translate = translate;
areas.phrases = phrases;
areas.news = news;
areas.sync = both;
areas.syncend = ending;
areas.clear = clearSuggestions;
areas.firstclick = flagFirstClick;
areas.marks = marksMeaning;
areas.spoken = spokenLanguage;
areas.levels = pickLevels;
areas.choosede = german;
areas.choosees = spanish;
areas.settings = onSettings;
areas.chainsde = verbChains("de");
areas.chainses = verbChains("es");
areas.colorsde = colorsDe;
areas.colorses = colorsEs;
areas.popupde = popupDe;
areas.popupes = popupEs;
areas.wholeline = wholeLine;
areas.longvideo = longVideo;
areas.punctuation = punctuation;
const failures = [];
// "--part=2/4": the second of four parts, every fourth area. The parts together are always all areas, also a new one.
const split = /^--part=(\d+)\/(\d+)$/.exec(Deno.args[0] || "");
const [part, parts] = split ? [Number(split[1]), Number(split[2])] : [1, 1];
if (part < 1 || part > parts) throw Error("No such part: " + Deno.args[0]);
if (Deno.args.length && !split && !Object.hasOwn(areas, Deno.args[0])) {
  throw Error("Choose " + Object.keys(areas).join(", "));
}
// Without a name: all areas (or those of one part), three at a time, each in a process and a Chrome of its own. One after the other they no longer
// fit into the 15 minutes on GitHub. An area's output is printed when it is done; one that fails makes the whole run fail.
if (!Deno.args.length || split) {
  const waiting = Object.keys(areas).filter((_, i) => i % parts === part - 1), failed = [];
  console.log(`part ${part} of ${parts}: ${waiting.join(", ")}`);
  const next = async () => {
    for (let name; (name = waiting.shift());) {
      const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), {
        args: ["run", "-A", Deno.mainModule, name],
        stdout: "piped",
        stderr: "piped",
      }).output();
      const text = new TextDecoder();
      console.log(text.decode(stdout).trim());
      if (code) {
        failed.push(name);
        console.error(text.decode(stderr).trim());
      }
    }
  };
  await Promise.all([next(), next(), next()]);
  console.log(failed.length ? "FAILED: " + failed.join(", ") : "all areas passed" + (split ? ` in part ${part} of ${parts}` : ""));
  Deno.exit(failed.length ? 1 : 0);
}
for (const [name, test] of Object.entries(areas)) {
  if (Deno.args.length && Deno.args[0] !== name) continue;
  const temp = await Deno.makeTempDir({ prefix: "lomb-" });
  let ctx, page, inbox, passed = 0;
  const focus = (p) => page = p;
  const check = (label, value) => {
    if (!value) throw Error(label);
    passed++;
  };
  try {
    const visitor = name === "visitor";
    if (name === "flags") inbox = await withInbox(temp);
    // Named inbox for both: a stand-in for one of our servers, on this computer.
    if (name === "translate" || name === "phrases") inbox = await withTranslator(temp);
    if (name === "punctuation") inbox = await withPunctuation(temp);
    if (name.startsWith("sync")) inbox = await withGoogle(temp);
    if (name === "news") inbox = await withOldVersion(temp);
    ctx = await setup(temp + "/profile", focus, !visitor, inbox?.folder);
    const { c, until } = ctx;
    const pop = visitor ? null : await c.open(
      "chrome-extension://" + c.xid + "/popup/popup.html",
    );
    if (!visitor) {
      focus(pop);
      await until(pop, '!document.getElementById("ask").hidden');
      await pop.ev('document.querySelector("#askBtns [data-lang=en]").click()');
      await until(pop, '!document.getElementById("askLevel").hidden');
      const index = name === "reports" ? 1 : 2;
      await pop.ev(
        `document.querySelector('#askLevelBtns [data-level="' + LombMyLevel.LEVELS[${index}] + '"]').click()`,
      );
      await sleep(600);
    }
    // Only the flags area is asked whether flags may be sent; elsewhere the answer was no.
    if (pop && name !== "flags") {
      await pop.ev("chrome.storage.local.set({flagInbox:{on:false}})");
    }
    await test({
      ...ctx,
      popupFor: (page, hunters) => ctx.popupFor(pop, page, hunters),
      pop,
      check,
      focus,
      inbox,
      DL: temp,
      visitor,
      example: visitor || name === "example",
    });
    console.log(name, passed, "passed, 0 failed");
  } catch (e) {
    let path = "no page";
    if (page) {
      try {
        const shot = await ctx.c.send(
          "Page.captureScreenshot",
          {},
          page.sessionId,
        );
        path = await Deno.makeTempFile({
          dir: Deno.env.get("LOMB_FAILURE_DIR"),
          prefix: "lomb-" + name,
          suffix: ".png",
        });
        await Deno.writeFile(path, Uint8Array.fromBase64(shot.result.data));
      } catch (err) {
        path = String(err);
      }
    }
    failures.push([name, e.stack, path].join("\n"));
    console.log(name, passed, "passed, 1 failed (area stopped)");
  } finally {
    await ctx?.c.stop();
    await inbox?.stop();
    await Deno.remove(temp, { recursive: true });
  }
}
for (const failure of failures) console.error(failure);
if (failures.length) Deno.exit(1);
