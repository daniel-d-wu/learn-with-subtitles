// The same words on every computer: two browsers, one stand-in for Google (tests/google.js), made-up words.
// The joining itself has its own test with many more cases: tools/test_sync.js.
import { setup } from "./fixture.js";
import { sleep } from "./chrome.js";
import "../extension/core/i18n.js";
import "../extension/core/lemma_es.js";
import "../extension/core/saved.js";
const { LombSaved } = globalThis;
// Two halves, so that they can run at the same time: words go both ways; signing out, deleting, removing a language.
export const both = (ctx) => sync(ctx, false);
export const ending = (ctx) => sync(ctx, true);
async function sync(
  { c, tab, pop, check, until, store, inbox: g, DL, focus, playToEnd },
  end,
) {
  const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
  // The second computer: another browser profile. Only the language was chosen there, no level.
  const two = await setup(DL + "/profile2", focus, true, g.folder);
  try {
    const popB = await two.c.open(
      "chrome-extension://" + two.c.xid + "/popup/popup.html",
    );
    const A = { c, tab, pop }, B = { c: two.c, tab: two.tab, pop: popB };
    const all = (m, f) =>
      m.pop.ev(
        `chrome.storage.local.get(null).then(all=>JSON.stringify((${f})(all)??null))`,
      ).then(JSON.parse);
    const wait = async (m, f, ms = 15000) => {
      const end = Date.now() + ms;
      let r;
      while (!(r = await all(m, f)) && Date.now() < end) await sleep(150);
      return r;
    };
    const click = async (m, page, sel) => {
      const p = await until(
        page,
        `(()=>{const x=document.querySelector(${
          JSON.stringify(sel)
        });if(!x||x.disabled||!x.offsetParent)return null;x.scrollIntoView({block:'center'});const r=x.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`,
      );
      if (!p) throw Error("nothing to click: " + sel);
      for (const type of ["mousePressed", "mouseReleased"]) {
        await m.c.send("Input.dispatchMouseEvent", {
          type,
          x: p[0],
          y: p[1],
          button: "left",
          clickCount: 1,
        }, page.sessionId);
      }
    };
    // Answers the browser's own question ("Delete …?") with yes, and gives back its text.
    const yes = async (m, page) => {
      // (Page.enable, below: without it the browser says no by itself.)
      for (let i = 0; i < 60; i++) {
        const r = await m.c.send("Page.handleJavaScriptDialog", {
          accept: true,
        }, page.sessionId);
        if (!r.error) return true;
        await sleep(100);
      }
      return false;
    };
    const rows = (m) =>
      all(
        m,
        "a=>Object.fromEntries(Object.entries(a).filter(([k])=>k.startsWith('s:')).map(([k,r])=>[k,r.occurrences.map(o=>o.cue_text).sort()]))",
      );
    // Saved with Lomb's own code, as from a video.
    const save = async (m, lang, word, line) => {
      const k = LombSaved.savedKey(lang, word), old = await store(m.pop, k);
      const row = LombSaved.upsertSaved(old || undefined, {
        text: word,
        words: [word],
        lang,
        phrase: false,
        gloss: "g",
        short_gloss: "g",
        meaning_lang: "en",
      }, {
        t: new Date().toISOString(),
        vid: "v",
        content_id: "youtube:v",
        title: "T",
        exp_id: m === A ? "ea" : "eb",
        vt: 1,
        cue_idx: 0,
        cue_text: line,
        source: "overlay",
      });
      await m.pop.ev(`chrome.storage.local.set({[${JSON.stringify(k)}]:${JSON.stringify(row)}})`);
    };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const state = (m) => all(m, "a=>a.sync");

    // ---------- never signed in ----------
    const y = await A.tab("https://www.youtube.com/watch?v=devid1");
    await until(y, "!!document.querySelector('.lomb-panel,.lomb-ov')");
    await playToEnd(y);
    await y.go("about:blank");
    const ey = await A.tab("https://www.youtube.com/watch?v=esvid1");
    await until(ey, "!!document.querySelector('.lomb-panel,.lomb-ov')");
    await playToEnd(ey);
    await ey.go("about:blank");
    await save(A, "de", "Brücke", "Die Brücke ist lang.");
    await save(A, "es", "puente", "El puente es largo.");
    const a = await A.tab(HOME + "#settings");
    await c.send("Page.enable", {}, a.sessionId);
    check(
      "Settings offers it",
      await until(a, "!!document.querySelector('#syncRow [data-sync=signIn]')"),
    );
    const why = await a.ev("document.getElementById('syncWhy').textContent");
    check(
      "it says where the copy is, before anything opens",
      why.includes("hidden folder in your own Google Drive") &&
        why.includes("email"),
    );
    await sleep(1500);
    check("nobody signed in: not one request to Google", !g.asked.length);
    if (!end) check(
      "a message from the page can't sign in",
      await (async () => {
        await a.ev(
          "document.querySelector('[data-sync=signIn]').click();window.postMessage({__lomb:'signIn'},location.origin);window.postMessage({type:'sync',op:'signIn'},location.origin)",
        );
        await sleep(700);
        return !g.asked.length;
      })(),
    );

    // ---------- 4: signing in on both ----------
    g.tick = false;
    await click(A, a, "[data-sync=signIn]");
    check(
      "the box for the folder not ticked: says so, nothing is synced",
      await until(a, "document.getElementById('toast-msg').textContent.includes('tick the box')") &&
        !(await state(A)),
    );
    g.tick = true;
    const before = await all(A, "a=>{delete a.sync;delete a.syncDevice;return a}");
    await click(A, a, "[data-sync=signIn]");
    check("A is up to date", await wait(A, "a=>a.sync&&a.sync.state==='ok'&&a.sync.last"));
    check(
      "asked for the folder and the email address only",
      g.last.scope ===
        "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.appdata",
    );
    check(
      "signing in changed nothing on A",
      same(await all(A, "a=>{delete a.sync;delete a.syncDevice;return a}"), before),
    );
    check(
      "who is signed in",
      await until(a, "/^Signed in as learner@example.com · Up to date, now$/.test(document.getElementById('syncLine').textContent)"),
    );
    check(
      "the address is not in the files",
      !JSON.stringify(await g.data()).includes("learner@"),
    );
    const b = await B.tab(HOME + "#settings");
    await click(B, b, "[data-sync=signIn]");
    check("B is up to date", await wait(B, "a=>a.sync&&a.sync.state==='ok'&&a.sync.last"));
    const what =
      "a=>({s:Object.entries(a).filter(([k])=>/^[sxl]:/.test(k)).sort((p,q)=>p[0]<q[0]?-1:1),t:Object.entries(a).filter(([k])=>k.startsWith('t:')).map(([k,r])=>[k,r.cues]).sort(),known:a.known||{},level:a.settings.myLevel,lang:a.settings.nativeLang})";
    const wa = await all(A, what), wb = await all(B, what);
    check(
      "a new computer has all words, videos, captions, level and language",
      same(wa, wb) && wb.s.length === 4 && wb.t.length === 2 &&
        Object.keys(wb.level).length > 0,
    );
    const wordsOf = async (m) => {
      const p = await m.tab(HOME + "#words");
      await until(p, "document.querySelectorAll('#tbl tbody tr').length>3");
      const r = await p.ev(
        "[...document.querySelectorAll('#tbl tbody tr')].map(x=>x.textContent.replace(/\\s+/g,' ')).join('|')",
      );
      await p.go("about:blank");
      return r;
    };
    check("My Words shows the same list and counts", same(await wordsOf(A), await wordsOf(B)));

    if (!end) {
      for (
      const [lang, word] of [["de", "Brücke", "Die Brücke ist lang."], [
        "es",
        "puente",
        "El puente es largo.",
      ]]
    ) {
      const T = (s) => lang + ": " + s, k = `s:${lang}:${word.toLowerCase()}`;
      const has = (key, n) =>
        `a=>a[${JSON.stringify(key)}]&&a[${
          JSON.stringify(key)
        }].occurrences.length===${n}`;
      const now = async (m) => {
        await sleep(200);
        await click(m, m === A ? a : b, "[data-sync=now]");
        await sleep(500);
        await wait(m, "a=>!a.sync.busy");
      };
      // 1: both ways. Nobody clicks "Sync now" on the computer with the change.
      const files = g.files.size;
      await save(B, lang, word, "Zwei.");
      for (let i = 0; i < 80 && g.files.size === files; i++) await sleep(100);
      check(T("a change goes out by itself"), g.files.size > files);
      await now(A);
      check(T("changed on B, there on A"), await wait(A, has(k, 2)));
      // 2: both offline, the same word
      g.offline = true;
      await save(A, lang, "neu", "auf A");
      await save(B, lang, "neu", "auf B");
      check(
        T("offline: says it waits"),
        await wait(A, "a=>a.sync.state==='offline'") &&
          await until(a, "document.getElementById('syncLine').textContent.includes('Waiting for the internet')"),
      );
      g.offline = false;
      await now(A);
      await now(B);
      await now(A);
      const n = `s:${lang}:neu`;
      check(
        T("saved on both while offline: one row, both sentences"),
        same((await rows(A))[n], ["auf A", "auf B"]) &&
          same((await rows(B))[n], ["auf A", "auf B"]),
      );
      // 3: deleted on My Words of A while B is offline, and Undo
      await sleep(3200);
      const s = await A.tab(HOME + "#saved");
      await until(s, `document.querySelector('#lang')&&!document.querySelector('#lang').disabled`);
      await s.ev(
        `(()=>{const l=document.querySelector('#lang');if(l.value!=='${lang}'){l.value='${lang}';l.dispatchEvent(new Event('change',{bubbles:true}))}})()`,
      );
      await until(s, "[...document.querySelectorAll('#tbl [data-del]')].length===2");
      await s.ev(
        "[...document.querySelectorAll('#tbl tr')].find(r=>/neu/.test(r.textContent)&&r.querySelector('[data-del]')).querySelector('[data-del]').click()",
      );
      check(T("deleted on A"), await wait(A, `a=>!a['${n}']`));
      await sleep(900);
      await now(B);
      check(T("deleted on B too"), await wait(B, `a=>!a['${n}']`));
      await now(A);
      await now(B);
      check(T("and it stays deleted"), !(await rows(A))[n] && !(await rows(B))[n]);
      await s.ev("document.getElementById('toast-undo').click()");
      await wait(A, has(n, 2));
      await sleep(900);
      await now(B);
      check(T("Undo brings it back on both"), await wait(B, has(n, 2)));
      await s.go("about:blank");
      // 5: ten times without a change
      const still = [await all(A, what), await all(B, what)], count = g.files.size;
      for (let i = 0; i < 5; i++) {
        await now(A);
        await now(B);
      }
      check(
        T("ten times without a change: the same numbers, no new file"),
        same(still, [await all(A, what), await all(B, what)]) &&
          g.files.size === count && same(still[0], still[1]),
      );
    }

      check("no errors", ![...c.logs, ...two.c.logs].some((l) => /^EXC|syncing failed/.test(l)));
      return;
    }

    // ---------- 7: the sign-in runs out ----------
    g.tokens.clear();
    g.signedIn = false;
    const v = await A.tab("https://www.youtube.com/watch?v=devid2");
    const windows = async () =>
      (await c.send("Target.getTargets")).result.targetInfos.filter((t) =>
        t.type === "page"
      ).length;
    const open = await windows();
    await save(A, "de", "Garten", "Im Garten.");
    check("sign-in ran out: noticed", await wait(A, "a=>a.sync.state==='signin'", 30000));
    check("no window opened", await windows() === open);
    check(
      "Settings asks to sign in again",
      await until(a, "document.getElementById('syncLine').textContent.includes('Sign in again to keep your words up to date')&&!!document.querySelector('[data-sync=signIn]')"),
    );
    await v.go("about:blank");
    await click(A, a, "[data-sync=signIn]");
    check("signed in again: goes on", await wait(A, "a=>a.sync.state==='ok'&&!a.sync.busy"));
    await sleep(700);
    g.signedIn = true;
    await click(B, b, "[data-sync=now]");
    check("the word from that time is on B", await wait(B, "a=>!!a['s:de:garten']"));

    // ---------- 8: remove a language, sign out, delete the copy, clear ----------
    await a.ev(
      "(()=>{const l=document.querySelector('#lang');if(l.value!=='es'){l.value='es';l.dispatchEvent(new Event('change',{bubbles:true}))}})()",
    );
    await until(a, "document.querySelector('#removeLang').dataset.lang==='es'");
    await sleep(3200);
    let asked = "";
    const pressed = click(A, a, "#removeLang");
    asked = await yes(A, a);
    await pressed;
    check("removing a language asks first", asked);
    check("Spanish is gone on A", await wait(A, "a=>!Object.keys(a).some(k=>k.startsWith('s:es')||k.startsWith('t:youtube:es'))"));
    await sleep(1500);
    await click(B, b, "[data-sync=now]");
    check(
      "and on B, German stays",
      await wait(B, "a=>!Object.keys(a).some(k=>k.startsWith('s:es')||k.startsWith('t:youtube:es'))&&!!a['s:de:garten']"),
    );
    await sleep(500);
    await wait(B, "a=>!a.sync.busy");
    await click(A, a, "[data-sync=now]");
    await sleep(800);
    await wait(A, "a=>!a.sync.busy");
    check("no Spanish line is left in the copy", !JSON.stringify(await g.data()).includes("El puente"));

    await click(B, b, "[data-sync=signOut]");
    check("signed out: the words stay", await wait(B, "a=>!a.sync.on&&!!a['s:de:garten']"));
    const quiet = g.files.size;
    await save(B, "de", "Leise", "Ganz leise.");
    await sleep(1500);
    check("signed out: nothing goes out", g.files.size === quiet && !JSON.stringify(await g.data()).includes("leise"));

    // The copy from before the first sync: B had nothing then but its language.
    const keptA = await rows(A);
    const back = click(A, a, "[data-sync=bringBack]");
    check("bringing the copy back asks first", await yes(A, a));
    await back;
    check(
      "the copy is back, later words stay, and A is signed out",
      await wait(A, "a=>!a.sync.on&&!!a['s:es:puente']&&a['s:es:puente'].occurrences.length===1&&!!a['s:de:garten']") &&
        Object.keys(await rows(A)).length === Object.keys(keptA).length + 1,
    );

    await click(A, a, "[data-sync=signIn]");
    await wait(A, "a=>a.sync.on&&a.sync.last&&!a.sync.busy");
    await click(B, b, "[data-sync=signIn]");
    await wait(B, "a=>a.sync.on&&a.sync.last&&!a.sync.busy&&!!a['s:es:puente']");
    const words = Object.keys(await rows(B)).length;
    const press = click(A, a, "[data-sync=delete]");
    check("deleting the copy asks first", await yes(A, a));
    await press;
    check(
      "the copy is deleted, the words stay",
      await wait(A, "a=>a.sync.state==='deleted'&&!!a['s:de:garten']") && !g.files.size &&
        await until(a, "document.getElementById('syncLine').textContent.startsWith('The synced copy is deleted')"),
    );
    check("B keeps its words", Object.keys(await rows(B)).length === words);

    await click(A, a, "[data-sync=signIn]");
    await wait(A, "a=>a.sync.on&&a.sync.last&&!a.sync.busy");
    // From Settings on My Words (since v0.64.0): the same.
    const clear = click(A, a, "#clearViews");
    check("Clear on My Words asks first", await yes(A, a));
    await clear;
    check("Clear on My Words: signs out, only here", await wait(A, "a=>!a.sync.on&&!Object.keys(a).some(k=>k.startsWith('x:'))"));
    check("the copy keeps the videos", JSON.stringify(await g.data()).includes("x:"));
    await click(A, a, "[data-sync=signIn]");
    await wait(A, "a=>a.sync.on&&a.sync.last&&!a.sync.busy");
    await A.pop.ev("window.confirm=t=>{window.__q=t;return true};document.getElementById('clear').click()");
    check("Clear: signs out, only here", await wait(A, "a=>!a.sync.on&&!Object.keys(a).some(k=>k.startsWith('x:'))"));
    check("Clear says so", (await A.pop.ev("window.__q")).includes("Only on this computer"));
    check("the copy still has the videos", JSON.stringify(await g.data()).includes("x:"));

    // ---------- the three languages ----------
    for (const [lang, title] of [["de", "Deine Wörter auf jedem Computer"], ["es", "Tus palabras en todos tus ordenadores"], ["en", "Your words on every computer"]]) {
      await a.ev(`(()=>{const l=document.getElementById('native');l.value='${lang}';l.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      check(lang + ": the section", await until(a, `document.querySelector('#syncRow b').textContent===${JSON.stringify(title)}`));
    }
    await A.pop.ev("location.reload()");
    check("the popup leads there", await until(A.pop, "!document.getElementById('syncSec').hidden&&document.getElementById('syncLink').textContent==='Have the same words on every computer'"));
    check("no errors", ![...c.logs, ...two.c.logs].some((l) => /^EXC|syncing failed/.test(l)));
  } finally {
    await two.c.stop();
  }
}
