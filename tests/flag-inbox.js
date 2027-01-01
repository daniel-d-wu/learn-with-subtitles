import { sleep } from "./chrome.js";
// A copy of the extension that sends to an inbox on this computer.
export async function withInbox(temp) {
  const { serve } = await import(
    new URL("server/flag-inbox/local.js", "file:///" + Deno.cwd() + "/").href
  );
  const inbox = await serve("test-key-".repeat(5)), folder = temp + "/ext";
  const copy = async (from, to) => {
    await Deno.mkdir(to);
    for await (const f of Deno.readDir(from)) {
      if (f.isDirectory) await copy(from + "/" + f.name, to + "/" + f.name);
      else await Deno.copyFile(from + "/" + f.name, to + "/" + f.name);
    }
  };
  await copy("extension", folder);
  const file = folder + "/core/flag_send.js",
    text = await Deno.readTextFile(file);
  const next = text.replace(
    /const URL = '[^']*';/,
    `const URL = '${inbox.url}';`,
  );
  // 1.5 s after the last change here, not 8: the waiting itself is not what is tested.
  const fast = next.replace("SOON = 8000", "SOON = 1500");
  if (next === text || fast === next) {
    throw Error("flag_send.js: address or SOON not found");
  }
  await Deno.writeTextFile(file, fast);
  return Object.assign(inbox, { folder });
}

export default async function flags(
  { pop, tab, check, c, until, store, setSettings, playToEnd, focus, inbox },
) {
  await setSettings(pop, { mode: "standard" });
  const rows = () =>
    inbox.env.rows("SELECT * FROM flags ORDER BY id").map((r) =>
      JSON.parse(r.data)
    );
  const wait = async (what, ms = 14000) => {
    const end = Date.now() + ms;
    while (!what() && Date.now() < end) await sleep(100);
    return !!what();
  };
  const kept = async () => Object.values((await store(pop, "reports")) || {});
  const state = () => store(pop, "flagInbox");
  const V = "document.querySelector('video')";
  const TIP = "document.querySelector('.lomb-ov .lomb-tip')";

  const y = await tab("https://www.youtube.com/watch?v=secretvid");
  const click = async (sel, page = y, modifiers = 0) => {
    const p = Array.isArray(sel) ? sel : await page.ev(
      `(()=>{const x=${sel};if(!x)return null;const r=x.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`,
    );
    if (!p) throw Error("nothing to click: " + sel);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await c.send("Input.dispatchMouseEvent", {
        type,
        modifiers,
        x: p[0],
        y: p[1],
        button: type === "mouseMoved" ? "none" : "left",
        clickCount: type === "mouseMoved" ? 0 : 1,
      }, page.sessionId);
    }
    await sleep(200);
  };
  const flagWord = async (word) => {
    await y.ev(V + ".muted=true;" + V + ".pause();" + V + ".currentTime=1");
    await until(
      y,
      "/buchen/.test((document.querySelector('.lomb-ov-main')||{}).textContent||'')",
    );
    if (await y.ev("!!" + TIP)) await click([5, 700]);
    await click(
      `[...document.querySelectorAll('.lomb-ov-main .lomb-w')].find(x=>x.textContent==='${word}')`,
    );
    await until(
      y,
      "!!document.querySelector('.lomb-ov .lomb-tip [data-flag]')",
    );
    await click("document.querySelector('.lomb-ov .lomb-tip [data-flag]')");
    await until(y, "!!document.querySelector('.lomb-ov .lomb-tip .lomb-rep')");
  };
  const ASK = "document.querySelector('.lomb-ov .lomb-rep-ask')";

  await sleep(1500);
  await flagWord("buchen");
  check(
    "the first flag asks, and the question with its buttons fits a small video",
    await y.ev(
      `/Send your flags to the Lomb team\\?/.test(${ASK}?.innerText)&&(()=>{const v=document.querySelector('#movie_player').getBoundingClientRect(),t=${TIP}.getBoundingClientRect();return [${ASK}.querySelector('b'),...${ASK}.querySelectorAll('button')].every(x=>{const r=x.getBoundingClientRect();return r.top>=Math.max(v.top,t.top)&&r.bottom<=t.bottom&&r.left>=0})})()`,
    ),
  );
  await sleep(4000);
  check(
    "no answer: nothing is sent, the flag is kept",
    inbox.requests.length === 0 && (await kept()).length === 1,
  );
  await click("document.querySelector('.lomb-ov [data-rep-send=no]')");
  check(
    "no: it says so",
    await y.ev("/stay on your computer/.test(" + TIP + ".innerText)"),
  );
  await click("document.querySelector('.lomb-ov [data-rep-why=definition]')");
  check(
    "then the reasons",
    await until(
      pop,
      `(async()=>Object.values((await chrome.storage.local.get("reports")).reports)[0].reason==="definition")()`,
    ),
  );
  await flagWord("Hotel");
  check("after a no it does not ask again", !await y.ev("!!" + ASK));
  await sleep(4000);
  check(
    "no: nothing is sent",
    inbox.requests.length === 0 && (await kept()).length === 2,
  );

  focus(pop);
  check(
    "no switch in the popup: it is in Settings on My Words",
    await pop.ev("!document.querySelector('#flagSec,#optFlags')"),
  );
  inbox.down = true;
  await pop.ev("chrome.runtime.sendMessage({type:'flagAnswer',on:true})"); // what the switch there sends (tests/choose-marks.js clicks it)
  check(
    "yes, but the inbox is down: one try",
    await wait(() => inbox.requests.length === 1),
  );
  await sleep(1500);
  const down = await state();
  check(
    "it waits, and nothing is lost " + JSON.stringify(down),
    down.on === true && down.fails === 1 && down.next > Date.now() + 30000 &&
      (await kept()).length === 2 && inbox.requests.length <= 2,
  );
  focus(y);
  await flagWord("Flug");
  check(
    "the word box works as before while the inbox is down",
    (await kept()).length === 3,
  );
  inbox.down = false;
  // The pause is over (a minute, in real life), and Lomb is awake.
  await pop.ev(
    `(async()=>{const s=(await chrome.storage.local.get("flagInbox")).flagInbox;await chrome.storage.local.set({flagInbox:{...s,next:0}})})()`,
  );
  await click("document.querySelector('.lomb-ov [data-rep-why=other]')");
  check(
    "all three arrive, with the ones from before",
    await wait(() => rows().length === 3),
  );
  check(
    "words " + rows().map((r) => r.word),
    rows().map((r) => r.word).sort().join() === "Flug,Hotel,buchen",
  );

  await flagWord("finden");
  await click("document.querySelector('.lomb-ov .lomb-rep-note')");
  await c.send("Input.insertText", { text: "a test note" }, y.sessionId);
  await click("document.querySelector('.lomb-ov [data-rep-ok]')");
  check(
    "the note goes along",
    await wait(() => rows().some((r) => r.note === "a test note")),
  );
  check(
    "no flag next to the subtitle lines, only on words",
    await y.ev(
      "document.querySelectorAll('.lomb-ov .lomb-flag').length===1&&!document.querySelector('.lomb-ov > button')",
    ),
  );
  await click("document.querySelector('.lomb-ov .lomb-tip [data-flag]')");
  check(
    "unflagged: deleted from the inbox",
    await wait(() => rows().length === 3),
  );

  await flagWord("Einen");
  await click("document.querySelector('.lomb-ov [data-rep-off]')");
  await sleep(500);

  // A phrase picked with Shift, on the video and in the transcript (since v0.53.0). Its flag stays on this computer.
  const PICKED = "Flug buchen", SHIFT = 8;
  const phraseFlags = async () => (await kept()).filter((r) => r.word === PICKED);
  await click([5, 700]);
  for (const [where, word, box, attr] of [
    ["the video", (w) => `[...document.querySelectorAll('.lomb-ov-main .lomb-w')].find(x=>x.textContent==='${w}')`, "document.querySelector('.lomb-pick-tip')", "data-pick"],
    ["the transcript", (w) => `[...document.querySelectorAll('.lomb-row .lomb-sw')].find(x=>x.textContent==='${w}'&&x.getBoundingClientRect().height)`, "document.querySelector('.lomb-sel')", "data-spick"],
  ]) {
    if (!await until(y, "!!" + word("Flug"))) throw Error("no words on " + where);
    for (const w of PICKED.split(" ")) await click(word(w), y, SHIFT);
    const flag = `document.querySelector('[${attr}=flag]')`, BOX = `${flag}.closest('.lomb-tip, .lomb-sel')`;
    check(where + ": the phrase has a flag", await until(y, `!!${flag}&&${flag}.offsetWidth>0&&!document.querySelector('[${attr}=save]').disabled`));
    check(where + ": it says phrase, not word", await y.ev(`${flag}.title==='Report a problem with this phrase'`));
    await sleep(800);
    check(where + ": nothing covers it, with the mouse still on the word", await y.ev(`(()=>{const r=${flag}.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===${flag}})()`));
    await click(flag);
    check(where + ": flagged, with its words and line", await until(pop, `chrome.storage.local.get('reports').then(x=>Object.values(x.reports).some(r=>r.word==='${PICKED}'&&r.where==='box'&&/Flug/.test(r.line)))`));
    await until(y, "!!document.querySelector('.lomb-rep .lomb-rep-said')");
    const said = await y.ev("(()=>{const b=document.querySelector('.lomb-rep');return [[...b.querySelectorAll('[data-rep-why]')].map(x=>x.dataset.repWhy).join(),/stays on your computer/.test(b.innerText),!!b.querySelector('.lomb-rep-ask')].join()})()");
    check(where + ": the reasons for a phrase, and that it stays here: " + said, said === "definition,no_definition,other,true,false");
    check(where + ": the words stay picked", await y.ev(`!!${flag}&&/Flug buchen/.test(document.querySelector('${attr === "data-pick" ? ".lomb-pick-tip" : ".lomb-sel"}')?.innerText||${flag}.parentElement.parentElement.innerText)`));
    await click("document.querySelector('.lomb-rep [data-rep-why=other]')");
    await c.send("Input.insertText", { text: "should be one verb" }, y.sessionId);
    await click("document.querySelector('.lomb-rep [data-rep-ok]')");
    check(where + ": reason and note are kept", await until(pop, `chrome.storage.local.get('reports').then(x=>Object.values(x.reports).some(r=>r.word==='${PICKED}'&&r.reason==='other'&&r.note==='should be one verb'))`));
    check(where + ": the flag is on", await y.ev(`${flag}.classList.contains('on')`));
    await click(flag);
    check(where + ": a second click takes it back", await until(pop, `chrome.storage.local.get('reports').then(x=>!Object.values(x.reports).some(r=>r.word==='${PICKED}'))`));
    if (attr === "data-pick") {
      await click("document.querySelector('.lomb-pick-tip [data-pick=clear]')");
    } else {
      await click(flag);
      await until(pop, `chrome.storage.local.get('reports').then(x=>Object.values(x.reports).some(r=>r.word==='${PICKED}'))`);
      await click("document.querySelector('[data-spick=clear]')");
    }
  }
  check("one phrase flag is left, for the check of what was sent", (await phraseFlags()).length === 1);
  await playToEnd(y);
  // Saved phrases can be a whole subtitle line: one is saved, and two flags on it still wait from an older version.
  const PHRASE = "Das Wetter bleibt heute schön";
  await pop.ev(
    `(async(text)=>{const old=(where,n)=>({id:"old-phrase-flag-"+n,at:"2026-12-20T10:00:00.000Z",lang:"de",word:text,where,line:text+".",at_word:0,shown:{readings:[],meaning:"",gender:null,level:null,missing:true},vid:"v",title:"",t:1,reason:null,note:"",sent:null,ext:"0.39.1"});const r=(await chrome.storage.local.get("reports")).reports||{};for(const x of [old("phrases",1),{...old("box",2),inbox:"try"}])r[x.id]=x;await chrome.storage.local.set({reports:r,"s:de:das wetter bleibt heute schön":{rec:"saved",schema:4,lang:"de",text,cue_text:text+".",occurrences:[{t:"2026-01-03T12:00:00Z"}],last_saved:"2026-01-03T12:00:00Z",saved_on:"2026-01-03"}})})(${
      JSON.stringify(PHRASE)
    })`,
  );
  const d = await tab("https://daniel-d-wu.github.io/learn-with-subtitles/");
  await until(d, "!!document.querySelector('#tbl td.w .flag')", 8000);
  // A word that was not flagged on the video; found by its text, because the table is drawn anew.
  const ROW = (w) =>
    `[...document.querySelectorAll('#tbl tbody tr')].find(r=>(r.querySelector('td.w :is(.lomb-g-m,.lomb-g-f,.lomb-g-n)')||r.querySelector('td.w')?.firstChild)?.textContent===${
      JSON.stringify(w)
    })`;
  const word = await d.ev(
    "(r=>(r.querySelector('td.w :is(.lomb-g-m,.lomb-g-f,.lomb-g-n)')||r.querySelector('td.w').firstChild).textContent)([...document.querySelectorAll('#tbl tbody tr')].find(r=>r.querySelector('.flag')&&!r.querySelector('.flag').classList.contains('on')))",
  );
  const FLAG = ROW(word) + ".querySelector('td.w .flag')";
  // With wide fonts (Linux, Spanish headings) the table scrolls sideways and the flag is outside the window: scroll to it first.
  const clickFlag = async () => {
    await d.ev(FLAG + ".scrollIntoView({block:'center',inline:'nearest'})");
    await click(FLAG, d);
  };
  const ASKBOX = "!document.getElementById('repAsk').hidden";
  const tabs = JSON.parse(
    await d.ev(
      "(async()=>{const out={};for(const b of document.querySelectorAll('#nav [id^=tab-]')){b.click();await new Promise(r=>setTimeout(r,300));const rows=[...document.querySelectorAll('#tbl tbody tr,.sug-card')].filter(r=>r.offsetParent&&!r.querySelector('.empty'));out[b.id.slice(4)]=[rows.length,Math.max(0,...rows.map(r=>r.querySelectorAll('[data-flag]').length))]}document.querySelector('#tab-words').click();return JSON.stringify(out)})()",
    ),
  );
  check(
    "My Words: one flag per word, none for a sentence " + JSON.stringify(tabs),
    tabs.words[0] > 0 && tabs.words[1] === 1 &&
      Object.values(tabs).every(([, n]) => n <= 1),
  );
  check(
    "My Words: a saved phrase has a flag too",
    tabs.phrases[0] === 1 && tabs.phrases[1] === 1,
  );
  // The old flags on it count: a click takes them back, the next one flags it anew.
  const PF = "document.querySelector('#tbl td.w .flag')";
  await d.ev("document.querySelector('#tab-phrases').click()");
  check("the old flag on it shows", await until(d, PF + "?.classList.contains('on')"));
  await click(PF, d);
  check("and can be taken back", await until(d, "!" + PF + ".classList.contains('on')"));
  await click(PF, d);
  await until(d, ASKBOX);
  const forPhrase = await d.ev("[[...document.querySelectorAll('#repWhy .btn')].map(x=>x.dataset.why).join(),!document.getElementById('repSent').hidden&&/stays on your computer/.test(document.getElementById('repSent').textContent),document.getElementById('repSend').hidden].join()");
  check("its box: the reasons for a phrase, and that it stays here: " + forPhrase, forPhrase === "definition,no_definition,other,true,true");
  check("it is kept as a phrase", (await kept()).filter((r) => r.word === PHRASE && r.where === "phrases" && r.line === PHRASE + ".").length === 1);
  await d.ev("document.getElementById('repDone').click();document.querySelector('#tab-words').click()");
  // Two ways the first click got lost (found by qa on 0.52.0). The flags here are for a word of its own, removed again.
  await until(d, "!!" + FLAG);
  const flagsOf = async () => (await kept()).filter((r) => r.where === "words");
  const askShown = "!document.getElementById('repAsk').hidden";
  // The box opens at once (since v0.55.1); the flag is stored a moment later.
  const storedFlag = async () => {
    for (let i = 0; i < 80 && !(await flagsOf()).length; i++) await sleep(100);
    return (await flagsOf()).length === 1;
  };
  // 1. New data arrives between pressing the button and letting go.
  await d.ev(FLAG + ".scrollIntoView({block:'center',inline:'nearest'})");
  const at = await d.ev(`(()=>{window.held=${FLAG};const r=held.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  const mouse = (type) => c.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }, d.sessionId);
  await d.ev("window.datas=0;addEventListener('message',e=>{if(e.data&&e.data.__lomb==='data')window.datas++})");
  await mouse("mouseMoved");
  await mouse("mousePressed");
  await pop.ev('chrome.storage.local.set({"s:de:suppe":{rec:"saved",schema:4,lang:"de",text:"Suppe",cue_text:"Heute essen wir Suppe.",occurrences:[{t:"2026-01-03T12:00:00Z"}],last_saved:"2026-01-03T12:00:00Z",saved_on:"2026-01-03"}})');
  check("new data came during the press, and nothing was drawn anew", await until(d, "window.datas>0") && await d.ev("held.isConnected"));
  await mouse("mouseReleased");
  check("the click still counts, for the same word", await until(d, askShown) && await storedFlag() && (await flagsOf())[0].word.toLowerCase() === word.toLowerCase());
  check("then the new data is shown", await until(d, "!held.isConnected&&document.querySelector('#nav #tab-saved').textContent.includes('1')"));
  await d.ev("document.getElementById('repOff').click()");
  await until(d, `!${FLAG}.classList.contains('on')`);
  // 2. The extension doesn't answer: the page's message is held back.
  await d.ev("window.real=window.postMessage;window.sentIds=[];window.postMessage=function(m,o){if(m&&m.__lomb==='report'){window.sentIds.push(m.report.id);window.lost=m;return}return window.real.call(window,m,o)}");
  await clickFlag();
  check("no answer yet: the flag is on, but pale, and the box is there", await d.ev(`${FLAG}.matches('.on.wait')&&${askShown}`));
  await clickFlag();
  check("a second click asks again, for the same flag", await d.ev("sentIds.length===2&&sentIds[0]===sentIds[1]"));
  await d.ev("window.real({__lomb:'reportFailed',id:sentIds[0]},location.origin)");
  check("it failed: the flag goes off, and it says so", await until(d, `!${FLAG}.classList.contains('on')&&/Could not save the report/.test(document.getElementById('toast').innerText)`));
  await d.ev("window.postMessage=window.real");
  await clickFlag();
  check("the next click works, with the same id", await until(d, askShown) && await storedFlag() && (await flagsOf())[0].id === await d.ev("sentIds[0]"));
  await d.ev("document.getElementById('repNote').value='half a note';window.postMessage(lost,location.origin)");
  await sleep(500);
  check("a late second answer makes no second flag and keeps the note being written", (await flagsOf()).length === 1 && await d.ev("document.getElementById('repNote').value==='half a note'"));
  await d.ev("document.getElementById('repOff').click()");
  await until(d, `!${FLAG}.classList.contains('on')`);
  // Hold a second flag across the first flag's failure timeout.
  await d.ev(`window.postMessage=function(m,o){if(m&&m.__lomb==='report')return;return window.real.call(window,m,o)}`);
  await clickFlag();
  await d.ev("document.getElementById('repDone').click()"); // it would cover the second flag
  await sleep(7000);
  const second = await d.ev(`(()=>{
    const other=[...document.querySelectorAll('#tbl tbody .flag')].find(b=>b!==${FLAG});
    window.secondClicks=0;
    other.addEventListener('click',e=>{e.stopPropagation();window.secondClicks++},{once:true});
    other.scrollIntoView({block:'center'});
    const r=other.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]
  })()`);
  for (const type of ["mousePressed","mouseReleased"]) {
    await c.send("Input.dispatchMouseEvent",{type,x:second[0],y:second[1],button:"left",clickCount:1},d.sessionId);
    if(type==="mousePressed") await sleep(1100);
  }
  check("retry timeout preserves a second flag click", await d.ev("window.secondClicks===1"));
  await d.ev("window.postMessage=window.real");
  await sleep(300);
  // Drop the first message in each direction of the toggle, without a refresh or second click.
  await d.ev(`window.dropped={};window.postMessage=function(m,o){
    if(m && ['report','reportRemove'].includes(m.__lomb) && !dropped[m.__lomb]){
      dropped[m.__lomb]=m.id||m.report.id;return
    }
    return window.real.call(window,m,o)
  }`);
  await clickFlag();
  check("one click recovers a missed add with the original id",
    await until(d, askShown) && await storedFlag() &&
    (await flagsOf())[0].id === await d.ev("dropped.report"));
  await d.ev("document.getElementById('repOff').click()");
  check("one click recovers a missed removal",
    await until(d, `!${FLAG}.classList.contains('on')`) &&
    await d.ev("dropped.reportRemove===dropped.report") && !(await flagsOf()).length);
  await d.ev("window.postMessage=window.real");
  await d.ev("window.fails=0;addEventListener('message',e=>{if(e.data&&e.data.__lomb==='reportFailed')window.fails++});window.postMessage({__lomb:'report',report:{id:'broken-flag-000001',lang:'??',word:'x'}},location.origin)");
  check("the extension says when it can't keep a flag", await until(d, "window.fails===1"));
  await pop.ev('chrome.storage.local.remove("s:de:suppe")');
  await until(d, "!document.querySelector('#nav #tab-saved').textContent.includes('1')");
  await until(d, "!!" + FLAG);
  await clickFlag();
  await until(d, "!document.getElementById('repAsk').hidden");
  const box = JSON.parse(
    await d.ev(
      "(()=>{const b=document.getElementById('repAsk'),r=b.getBoundingClientRect();return JSON.stringify({ask:!document.getElementById('repSend').hidden,fits:r.top>=0&&r.bottom<=innerHeight,why:[...document.querySelectorAll('#repWhy .btn')].map(x=>x.dataset.why).join()})})()",
    ),
  );
  check(
    "its box has the reasons for a word " + JSON.stringify(box),
    box.why === "definition,no_definition,not_word,other" && !box.ask &&
      box.fits,
  );
  await d.ev("document.querySelector('#repWhy [data-why=definition]').click()");
  const mine = (r) => r.where === "words" && r.reason === "definition";
  check(
    "it arrives, with its reason: " + word,
    await wait(() =>
      rows().some((r) => mine(r) && r.word.toLowerCase() === word.toLowerCase())
    ),
  );
  await d.ev("document.getElementById('repDone').click()");
  await clickFlag();
  check(
    "a second click takes it back, in the inbox too",
    await wait(() => !rows().some((r) => r.where === "words")),
  );
  for (
    const [name, lang, text] of [["German", "de", "Meldungen senden"], [
      "Spanish",
      "es",
      "Enviar mis informes",
    ]]
  ) {
    // Lomb notes a removal after the inbox has answered. Written before that, this new state would be overwritten.
    await until(
      pop,
      "chrome.storage.local.get('flagInbox').then(x=>!x.flagInbox.gone.length)",
    );
    await pop.ev(
      "chrome.storage.local.set({flagInbox:{on:null,asked:0,gone:[],fails:0,next:0}})",
    );
    await setSettings(pop, { nativeLang: lang });
    await until(d, `document.documentElement.lang==='${lang}'`);
    await clickFlag();
    // The box has to be open: the question in it keeps its last state while the box is closed.
    check(
      "My Words asks too, in " + name + ", and fits",
      await until(
        d,
        ASKBOX + "&&!document.getElementById('repSend').hidden",
      ) && await d.ev(
        `document.getElementById('repSend').innerText.includes('${text}')&&document.getElementById('repAsk').getBoundingClientRect().bottom<=innerHeight`,
      ),
    );
    await d.ev("document.getElementById('repOff').click()");
    check(
      "and the flag is taken back, in " + name,
      await until(d, `!${FLAG}.classList.contains('on')`),
    );
  }

  // What went over the line, all of it.
  const sent = JSON.stringify(
    inbox.requests.map((r) => [r.method, r.path, r.body]),
  );
  check(
    "never the subtitle line or a piece of it",
    !/und ein Hotel|Einen Flug|"line"|"whole"|"trans"|"at_word"/.test(sent) &&
      inbox.requests.some((r) => r.method === "POST"),
  );
  check(
    "never a phrase; it stays on the computer",
    !/Wetter|Flug buchen/.test(sent) &&
      (await kept()).filter((r) => [PHRASE, PICKED].includes(r.word)).length === 2,
  );
  check(
    "never the video, its title, or a time",
    !/secretvid|Test - YouTube|"vid"|"title"|"t":|"before"|"after"|T\d\d:\d\d/
      .test(sent),
  );
  check(
    "no cookie, no key, no page address",
    inbox.requests.every((r) =>
      !r.headers.cookie && !r.headers.authorization && !r.headers.referer
    ),
  );
  check(
    "asked three times at most",
    await (async () => {
      await pop.ev(
        "chrome.storage.local.set({flagInbox:{on:null,asked:3,gone:[],fails:0,next:0}})",
      );
      await clickFlag();
      return await until(d, ASKBOX) &&
        await d.ev("document.getElementById('repSend').hidden");
    })(),
  );
}
