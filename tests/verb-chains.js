// Konjunktiv II and the passive under Verb Hunter (since v0.76.0): all pieces marked, one mark per chain, the box with what the chain does and
// what looks almost the same, Save keeps the verb. Every form: tools/test_chains.js. German and Spanish, made-up sentences.
import { sleep } from "./chrome.js";
const DIR = Deno.env.get("LOMB_SHOTS");                // pictures for the pull request, only when asked for
const LINES = {
  de: ["Es muss bis morgen repariert werden.", "Ich hätte gern mehr Zeit.", "Das könnte bald verkauft werden.", "Das Haus ist alt."],
  es: ["Tiene que ser reparado mañana.", "Sería genial.", "Podría ser vendido pronto.", "La casa es vieja."],
};
const PASSIVE = { de: "muss repariert werden", es: "Tiene que ser reparado" }, BOTH = { de: "könnte verkauft werden", es: "Podría ser vendido" }, WOULD = { de: "hätte", es: "Sería" };
const BOX = {
  de: { at: [1, 4, 5], name: "muss … repariert werden", says: "must be …", verb: "reparieren: ", not: "Not muss … reparieren: must repair", save: "s:de:repariert", base: "reparieren", alone: [1, "hätte", "hätte gern: would like", "Not hatte: had"], deutsch: "", spanish: "tiene que ser …" },
  es: { at: [0, 2, 3], name: "tiene que ser reparado", says: "has to be …", verb: "reparar: ", not: "Not tiene que reparar: has to fix", save: "s:es:reparado", base: "reparar", alone: [0, "Sería", "would be", "Not era: was"], deutsch: "muss … werden" },
};
export default (lang) => async function chains({ c, tab, check, until, setSettings, store, pop }) {
  const shot = async (name) => { if (DIR) await Deno.writeFile(`${DIR}/${lang}-${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, page.sessionId)).result.data)); };
  const base = { overlay: true, sidebar: true, hoverDict: true, nativeLang: "en", mode: "hunt", hunters: 2, hunts: { de: ["verb"], es: ["verb"] }, huntLevels: null, panelFloat: false };
  const set = (looks, more) => setSettings(pop, { ...base, myLevel: { de: "4.1", es: "4.1" }, looks: { [lang]: looks }, ...more });
  const others = { sep: null, refl: null, prep: null };
  await set({ ...others });
  const page = await tab("https://www.youtube.com/watch?v=" + lang + "chain1");
  const body = JSON.stringify({ events: LINES[lang].map((utf8, i) => ({ tStartMs: i * 3000, dDurationMs: 3000, segs: [{ utf8 }] })) });
  await page.ev(`document.querySelector("video").pause();document.querySelector("video").currentTime=1;
    window.postMessage({__lomb:true,type:"timedtext",url:location.origin+"/api/timedtext?v=${lang}chain1&lang=${lang}&fmt=json3",body:${JSON.stringify(body)}},"*")`);
  const marked = (i, cls) => `[...document.querySelectorAll('.lomb-row[data-i="${i}"] .lomb-sw${cls}')].map(w=>w.textContent).join(' ')`;
  const has = async (what, expr, want) => check(`${lang}: ${what}: wanted ${want}, got ${await page.ev(expr)}`, await until(page, `(${expr})===${JSON.stringify(want)}`));
  const rows = async (what, cls, want) => { for (let i = 0; i < 4; i++) await has(`${what}, line ${i + 1}`, marked(i, cls), want[i]); };
  const U = ".lomb-hv", C = ".lomb-hc-verb", all = [PASSIVE[lang], WOULD[lang], BOTH[lang], ""];
  await rows("both on", U, all);
  await has("the video too", `[...document.querySelectorAll('.lomb-ov-main .lomb-w${U}')].map(w=>w.textContent).join(' ')`, PASSIVE[lang]);
  await set({ ...others, passive: null, would: "underline" });
  await rows("only Konjunktiv II: a chain that is both counts there", U, ["", WOULD[lang], BOTH[lang], ""]);
  await set({ ...others, passive: "underline", would: null });
  await rows("only the passive", U, [PASSIVE[lang], "", BOTH[lang], ""]);
  await set({ ...others, passive: "color", would: "underline" });
  await rows("two looks: never two marks on a chain", C, [PASSIVE[lang], "", BOTH[lang], ""]);
  await rows("two looks: the other one", U, ["", WOULD[lang], "", ""]);
  await set({}, { myLevel: { de: "3.1", es: "3.1" } });
  await rows("level 3, nothing chosen: no passive", U, ["", WOULD[lang], BOTH[lang], ""]);
  await set({}, { myLevel: { de: "2.1", es: "2.1" } });
  await rows("level 2, nothing chosen: neither", U, ["", "", "", ""]);

  // The meaning in the box of a passive: the one that takes an object; and a participle whose own entry hides its verb.
  for (const [line, word, base, want] of lang === "de" ? [["Die Heizung wird morgen gewartet.", "gewartet", "warten", "to maintain, to service"], ["Wir warten auf dich.", "warten", null, "to wait, to wait for"]] : [["La torre fue volada.", "volada", "volar", "to blow up"], ["El caballo fue sacrificado.", "sacrificado", "sacrificar", "to sacrifice"]]) {
    const at = line.replace(".", "").split(" ").indexOf(word), r = await pop.ev(`chrome.runtime.sendMessage(${JSON.stringify({ type: "dict", lang, word, line, at })})`), u = r.uses && r.uses[0];
    check(`${lang}: ${word} in "${line}": ${JSON.stringify(u && [u.base, u.list && u.list[0]])}`, !!u && String(u.list && u.list[0]).startsWith(want) && (!base || u.base === base));
  }
  // The box, also while the patterns are not marked. Every piece leads to the same one.
  const tip = ".lomb-ov .lomb-tip", text = (sel) => `document.querySelector('${tip} ${sel}')?.textContent||''`;
  let moved = 10;
  const point = async (line, wi) => {
    await page.ev("for(const w of document.querySelectorAll('.lomb-w'))w.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))");
    await until(page, `!document.querySelector('${tip}')`, 2000);
    await page.ev(`document.querySelector("video").currentTime=${line * 3 + 1}`);
    const at = `document.querySelector('.lomb-ov-main[data-cue="${line}"] .lomb-w[data-wi="${wi}"]')`;
    check(`${lang}: word ${line}/${wi} is there`, await until(page, `!!${at}`));
    await sleep(150);
    await page.ev(`${at}.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,screenX:${++moved}}))`);
    await until(page, `!!document.querySelector('${tip} .lomb-use')`);
  };
  const b = BOX[lang], lit = "[...document.querySelectorAll('.lomb-ov-main .lomb-verb-pair')].map(w=>w.textContent).join(' ')";
  for (const wi of b.at) {
    await point(0, wi);
    await has(`piece ${wi}: the chain`, text(".lomb-tip-word > span"), b.name);
    await has(`piece ${wi}: what it does`, text(".lomb-here"), b.says);
    await has(`piece ${wi}: the look-alike`, text(".lomb-not"), b.not);
    await has(`piece ${wi}: the verb`, `(${text(".lomb-use")}).startsWith(${JSON.stringify(b.verb)})&&(${text(".lomb-use")}).length>${b.verb.length + 3}`, true);
    await has(`piece ${wi}: all pieces light up`, lit, PASSIVE[lang]);
  }
  await shot("chain");
  await page.ev(`document.querySelector('${tip} [data-save]').click()`);
  await until(page, `(${text("[data-save]")}).includes('★')`);
  const rec = await store(pop, b.save);
  check(`${lang}: Save keeps the verb: ${rec && rec.base}, ${rec && rec.occurrences.length} line`, !!rec && rec.base === b.base && rec.occurrences.length === 1 && !JSON.stringify(rec).includes("must be"));
  // The box above the transcript, from a click on the helper: the same chain, and Save means the same verb (it is saved already).
  const side = ".lomb-selbox", sideText = (sel) => `document.querySelector('${side} ${sel}')?.textContent||''`;
  await page.ev(`document.querySelector('.lomb-row[data-i="0"] .lomb-sw[data-wi="${b.at[0]}"]').click()`);
  await has("side box: the chain", sideText(".lomb-tip-word > span"), b.name);
  await has("side box: what it does", sideText(".lomb-here"), b.says);
  await has("side box: the look-alike", sideText(".lomb-not"), b.not);
  await has("side box: Save is about the verb", `(${sideText("[data-sel=save]")}).includes('★')`, true);
  await page.ev(`document.querySelector('${side} [data-sel=clear]').click()`);
  await point(1, b.alone[0]);
  await has("alone: the word on top", `document.querySelector('${tip} .lomb-tip-word')?.firstChild.textContent||''`, b.alone[1]);
  await has("alone: what it says", text(".lomb-here"), b.alone[2]);
  await has("alone: the look-alike", text(".lomb-not"), b.alone[3]);
  if (lang === "de") check("de: no “Part of gern haben” above it", !(await page.ev(`!!document.querySelector('${tip} [data-expr]')`)));
  await shot("alone");
  await set({}, { nativeLang: lang === "de" ? "es" : "de" });
  await point(0, b.at[0]);
  await has("in the user's language", text(".lomb-here"), lang === "de" ? b.spanish : b.deutsch);
  await set({}, { mode: "chill" });
  await has("Chill: nothing", "document.querySelectorAll('.lomb-hv,.lomb-hc-verb,.lomb-tip').length", 0);
};
