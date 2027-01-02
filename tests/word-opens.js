// A saved word opens on My Words (since v0.47.0): the sentence it was saved from and everything heard of it, before and after the save, in all its forms.
// Words in All words don't open (since v0.57.3).
import { sleep } from "./chrome.js";
const HOME = "https://daniel-d-wu.github.io/learn-with-subtitles/";
export default async function wordOpens(
  { tab, check, until, setSettings, pop, focus, c },
) {
  const T = "2026-12-01T10:02:00.000Z", store = {};
  const video = (id, lang, day, lines) => {
    const content_id = "youtube:" + id, end = lines.length * 3;
    store["x:" + id] = {
      rec: "exposure", exp_id: id, content_id, vid: id, title: "Video " + id, audio_lang: lang, track_lang: lang, track_kind: "standard",
      watched_on: day, t_start: day + "T10:00:00.000Z", t_end: day + "T10:05:00.000Z", minutes: 1, plays: [[0, end, 1]],
    };
    store["t:" + id] = {
      rec: "track", content_id, vid: id, lang, audio_lang: lang, kind: "standard", cues: lines.map((t, i) => [i * 3, i * 3 + 3, t]),
    };
  };
  // Three videos, each watched with sound from start to end: before the saves, the one the words were saved in, and a later one.
  video("deOldddAA01", "de", "2026-11-20", [
    "Ihr wartet zu lange.", "Wir ziehen morgen um.", "Er ruft uns nie an.", "Unsere Küche ist alt.", "Er kam nicht, weil er schlief.", "Der Wagen ist rot.",
  ]);
  video("deTestAAA01", "de", "2026-12-01", [
    "Sie ist gestern umgezogen.", "Er zieht sich schnell um.", "Ich ziehe die Jacke an.", "Ich warte auf den Bus.", "Er ruft dich an.", "In der Küche ist es warm.",
    "Die Küchen sind klein.", "Ich bleibe hier, weil es regnet.", "Er schläft, weil er müde ist.", "Wir lesen, weil es Spaß macht.", "Sie geht, weil sie muss.",
    "Er kommt, weil er will.", "Wir essen, weil es schmeckt.", "Er lacht, weil es lustig ist.", "Er zieht den Wagen.", "Alles ist blau.",
  ]);
  video("deLaterAA01", "de", "2026-12-03", ["Wir warten auf dich.", "Sie zieht sich um.", "Bald ziehen wir um.", "Sie ruft ihre Mutter an.", "Sie rufen uns an.", "Ich warte schon."]);
  video("deSeinnAA01", "de", "2026-11-21", ["Hier bin ich gewesen.", "Das war gut.", "Er sucht seinen Hund.", "Seine Katze schläft.", "Was meint er?"]);
  video("esOldddAA01", "es", "2026-11-20", ["No se acuerda de nada.", "Ella soñó contigo.", "Sus manos tiemblan."]);
  video("esTestAAA01", "es", "2026-12-01", ["Me acuerdo de ti.", "Ayer soñé contigo.", "Dame la mano.", "Tiene las manos frías."]);
  video("esLaterAA01", "es", "2026-12-03", ["Nos acordamos de ella.", "Siempre sueña con el mar.", "Te acuerdas de mí."]);
  const occ = (cue_text, more = {}) => ({ t: T, vid: "deTestAAA01", content_id: "youtube:deTestAAA01", vt: 3, title: "Video", cue_text, ...more });
  const saved = (key, text, more, occs) => {
    store[key] = {
      rec: "saved", schema: 4, key: text.toLowerCase(), text, words: text.split(" "), lang: "de", phrase: false, first_saved: T, last_saved: T,
      saved_on: "2026-12-01", save_count: occs.length, ...more, occurrences: occs, cue_text: occs.at(-1).cue_text, title: "Video",
    };
  };
  saved("s:de:zieht sich um|verb", "zieht sich um", { verb: "umziehen", base: "sich umziehen", short_gloss: "change clothes" }, [
    occ("Er zieht sich schnell um.", { at: [1, 2, 4], meant: { base: "sich umziehen", short_gloss: "change clothes" } }),
  ]);
  saved("s:de:bank", "Bank", { gender: "f", short_gloss: "bench" }, [
    occ("Wir sitzen auf der Bank.", { meant: { short_gloss: "bench" } }),
    occ("Das Geld ist auf der Bank.", { meant: { short_gloss: "bank" }, vid: null, content_id: null }),
  ]);
  const one = (lang, text, line, more = {}) => saved(`s:${lang}:${text.toLowerCase()}`, text, { lang, ...more }, [occ(line, lang === "es" ? { vid: "esTestAAA01", content_id: "youtube:esTestAAA01" } : {})]);
  one("de", "umgezogen", "Sie ist gestern umgezogen.", { base: "umziehen" });
  one("de", "warte", "Ich warte auf den Bus.", { base: "warten" });
  one("de", "ruft an", "Er ruft dich an.", { verb: "anrufen", base: "anrufen" });
  one("de", "Küche", "In der Küche ist es warm.", { gender: "f" });
  one("de", "weil", "Ich bleibe hier, weil es regnet.");
  one("de", "blau", "Alles ist blau.");
  one("de", "Wagen", "Der Wagen ist rot.", { gender: "m", first_saved: "2026-12-02T10:00:00.000Z" });
  one("de", "gewesen", "Hier bin ich gewesen.", { base: "sein", form_tag: "past participle", short_gloss: "be" });
  one("de", "Berufseinsteigern", "Wir helfen Berufseinsteigern.", {
    gender: "m", noun_base: "Berufseinsteiger", noun_form: "plural", short_gloss: "professional + beginner",
    parts: [{ word: "Beruf", gloss: "professional" }, { word: "Einsteiger", gloss: "beginner" }],
  });
  one("de", "seinen", "Er sucht seinen Hund.", { base: "sein" });
  one("es", "acuerdo", "Me acuerdo de ti.", { base: "acordarse", verb: "acordarse", words: ["me", "acuerdo"], text: "me acuerdo" });
  one("es", "soñé", "Ayer soñé contigo.", { base: "soñar" });
  one("es", "mano", "Dame la mano.", { gender: "f" });
  // Another form, saved later: the earlier save counts.
  one("de", "umziehen", "Wir ziehen morgen um.", { short_gloss: "move", first_saved: "2026-12-05T10:00:00.000Z" });
  one("de", "Küchen", "Die Küchen sind klein.", { form_tag: "plural", gender: "p", noun_base: "Küche", first_saved: "2026-12-03T10:00:00.000Z" });
  await pop.ev(`chrome.storage.local.set(${JSON.stringify(store)})`);
  await setSettings(pop, { nativeLang: "en", myLevel: { de: "1", es: "1" }, askLevel: false });
  // Not meanings: when the user switches the language, the background adds the meaning in it to the saved words.
  const before = await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.entries(x).filter(([k])=>/^[stx]:/.test(k)).map(([k,{meanings,...v}])=>[k,v]).sort()))");

  const d = await tab(HOME);
  focus(d);
  await until(d, "!document.getElementById('app').hidden");
  const pick = (id, value) => d.ev(`{const x=document.getElementById('${id}');x.value='${value}';x.dispatchEvent(new Event('change',{bubbles:true}))}`);
  await pick("lang", "de");
  const row = (word) => `[...document.querySelectorAll('#tbl tbody tr:not(.fam)')].find(r=>r.querySelector('td.w')?.firstChild.textContent.replace(/^((der|die|das|el|la|los|las)\\/?)+ /,'')==='${word}')`;
  const more = "document.getElementById('more-btn').click()", tabTo = (name) => d.ev(`document.getElementById('tab-${name}').click()`);
  // What the open row says: "form n" for each heard form (the saved one stands at the sentence on top), and the lines around it.
  const shot = async name => { const dir = Deno.env.get("LOMB_SHOTS"); if (dir) await Deno.writeFile(`${dir}/${name}.png`, Uint8Array.fromBase64((await c.send("Page.captureScreenshot", {}, d.sessionId)).result.data)); };
  const FORMS = "[...document.querySelectorAll('.fam-heard li')].filter(l=>/\\d+ time/.test(l.querySelector('.fam-n').textContent)).map(l=>(l.querySelector('.fam-star')?'★ ':'')+l.dataset.form+' '+/(\\d+) time/.exec(l.querySelector('.fam-n').textContent)[1]).sort().join(', ')";
  const FROM = "document.querySelector('.fam-heard .fam-ex')?.textContent||''", HEARD = "[...document.querySelectorAll('.fam-heard .fam-ex')].map(a=>a.textContent).join(' ')";
  const GRAM = "document.querySelector('.fam-gram')?.textContent.trim()||''", FAM = "document.querySelector('.fam')?.textContent||''";
  const ALSO = "[...document.querySelectorAll('[data-fam-base]')].map(b=>b.textContent).sort().join()";
  const is = async (what, js, want) => check(`${what}: "${want}", but: "${await d.ev(js)}"`, await until(d, `(${js})===${JSON.stringify(want)}`));
  const open = async (word) => {
    await d.ev(`document.querySelector('tr.open [data-open]')?.click()`);
    check(word + " is listed", await until(d, `!!(${row(word)})`));
    await d.ev(`(${row(word)}).querySelector('td.date').click()`);
    check(word + " opens", await until(d, "!!document.querySelector('.fam li, .fam p')&&!document.querySelector('.fam').textContent.includes('Looking through')"));
  };

  // All words: one link to the video instead of the sentence (since v0.88.0).
  await until(d, `!!(${row("ziehen")})`, 1500) || (await d.ev(more), await sleep(200));
  await is("All words: the columns", "[...document.querySelectorAll('#tbl thead th')].map(x=>x.textContent.replace(/[↑↓↕]/g,'').trim()).join('|')", "Word|Word level|Times heard|Videos|First heard|Last heard|Looked up|Last heard in");
  await is("All words: the link says where", `(${row("ziehen")}).querySelector('td.video a').textContent.trim()+' '+(${row("ziehen")}).querySelector('td.video a').href`, "YouTube 0:06 ↗ https://www.youtube.com/watch?v=deLaterAA01&t=6s");
  check("All words: no sentence", await d.ev("!document.querySelector('#tbl td.ex')"));
  check("All words: short days", await d.ev("[...document.querySelectorAll('#tbl td.date')].every(x=>/^[A-Z][a-z]{2} \\d{1,2}(, \\d{4})?$/.test(x.textContent))"));

  // All words: nothing to open, and "Times heard" counts everything, also from before the save.
  for (const [lang, word, heard] of [["es", "manos", "2"], ["de", "warte", "2"]]) {
    await pick("lang", lang);
    if (!(await until(d, `!!(${row(word)})`, 1500))) { await d.ev(more); await sleep(200); }
    check(lang + ", All words: no arrow", await d.ev("!document.querySelector('.opener, [data-open], tr.opens')"));
    await d.ev(`(${row(word)}).querySelector('td.date').click()`);
    await sleep(150);
    check(lang + ", All words: a click opens nothing", await d.ev("!document.querySelector('.fam')"));
    await is(lang + ", times heard", `(${row(word)}).querySelector('td.n').textContent`, heard);
  }

  await tabTo("saved");
  await is("Saved words: the columns", "[...document.querySelectorAll('#tbl thead th')].map(x=>x.textContent.replace(/[↑↓↕]/g,'').trim()).filter(Boolean).join('|')", "Word|Word level|Saved|Video");
  // Two sections, both closed at first, and closed again with their word.
  const HEADS = "[...document.querySelectorAll('.sec-head')].map(b=>b.textContent+(b.getAttribute('aria-expanded')==='true'?' open':' closed')+(document.getElementById(b.getAttribute('aria-controls')).offsetParent?' shown':'')).join(' | ')";
  const section = (id) => d.ev(`document.querySelector('[data-section=${id}]').click()`);
  await open("sich umziehen");
  await is("both closed, with the count", HEADS, "Explore every formTense 1 of 4 heard · Person 1 of 7 heard closed | Meaning closed");
  await section("meaning");
  await is("Meaning opens", HEADS, "Explore every formTense 1 of 4 heard · Person 1 of 7 heard closed | Meaning open shown");
  await is("a single meaning has a dot too", "document.querySelector('.fam .lomb-means').children.length+' '+document.querySelector('.fam .lomb-means li').textContent.trim()", "1 to change clothes");
  await open("blau");
  await is("an adjective has only its sentences", HEADS.replace(".join(' | ')", "[0]"), "Where you heard it closed");
  await open("warten");
  await is("the next word: closed again", HEADS, "Explore every formTense 1 of 4 heard · Person 3 of 7 heard closed");
  await section("forms");
  await is("its section opens", HEADS, "Explore every formTense 1 of 4 heard · Person 3 of 7 heard open shown");
  await d.ev("document.querySelector('tr.open [data-open]').click()");
  check("the word is closed", await until(d, "!document.querySelector('.fam')"));
  await open("warten");
  await is("closed and opened again: both closed", HEADS, "Explore every formTense 1 of 4 heard · Person 3 of 7 heard closed");
  await section("forms");
  await d.ev("location.reload()");
  await sleep(1200);
  await until(d, "!document.getElementById('app').hidden");
  await pick("lang", "de");
  await tabTo("saved");
  await open("sich umziehen");
  await is("after a reload too", HEADS, "Explore every formTense 1 of 4 heard · Person 1 of 7 heard closed | Meaning closed");
  await section("forms");
  await is("and the other way round", HEADS, "Explore every formTense 1 of 4 heard · Person 1 of 7 heard open shown | Meaning closed");
  await is("one saved form across two sentences", "document.querySelectorAll('.fam-heard li').length", 1);
  await is("saved split verb", "document.querySelector('tr.open .lomb-form-note').textContent", "saved as zieht sich … um");
  await is("sich umziehen, heard twice", FORMS, "★ zieht sich um 2");
  await is("its sentence", HEARD, "Sie zieht sich um.");
  const summary = "document.querySelector('.forms-bar')?.getAttribute('aria-label')";
  await is("present fills one piece", summary, "1 of 4 heard");
  // Rare forms wait behind a button; they stay in the row, and don't count.
  const BOXES = "[...document.querySelectorAll('.tenses .bar-piece')].filter(b=>b.offsetWidth).map(b=>b.querySelector('small').textContent).join()", RARE = "document.querySelector('.rare-btn')";
  await is("the boxes of a verb", BOXES, "base form,present,perfect,command");
  await is("the button says so", `${RARE}.textContent+' '+${RARE}.getAttribute('aria-expanded')`, "Rarer forms false");
  await shot("verb-closed");
  await d.ev(`${RARE}.focus();${RARE}.click()`);
  await is("rarer forms", BOXES, "base form,present,perfect,command,past,past perfect,would");
  await is("still the same count", summary, "1 of 4 heard");
  await is("in one row, its words gone", `(t=>Math.max(...t)-Math.min(...t)<10?1:t.join())([...document.querySelectorAll('.tenses .bar-piece')].map(b=>b.getBoundingClientRect().top))+' '+${RARE}.innerText.trim()`, "1 ");
  await shot("verb-rare");
  // The second row: who does it (since v0.93.0).
  const WHO = "[...document.querySelectorAll('.people .bar-piece')]";
  await is("who does it: seven boxes", WHO + ".map(b=>b.querySelector('b').textContent+' = '+b.querySelector('small').textContent).join(' | ')", "ich = first | du = second, informal | Sie = second, formal | er, sie, es = third | wir = first, plural | ihr = second, plural | sie = third, plural");
  await is("its heading", "document.querySelector('.people').closest('.bar-part').querySelector('h3').textContent", "Person · 1 of 7 heard");
  await is("er, sie, es was heard", WHO + ".filter(b=>b.matches('.filled')).map(b=>b.getAttribute('aria-label')).join()", "er, sie, es, third, zieht sich um: heard 2 times");
  await is("seven in one row", `(t=>Math.max(...t)-Math.min(...t)<10)(${WHO}.map(b=>b.getBoundingClientRect().top))`, true);
  await c.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true }, d.sessionId);
  await sleep(300);
  check("phone: the rarer forms stand below, inside the page", await d.ev("(()=>{const p=[...document.querySelectorAll('.tenses .bar-piece')].map(b=>b.getBoundingClientRect());return p.every(r=>r.left>=0&&r.right<=382)&&p[4].top>=p[3].bottom-1&&document.documentElement.scrollWidth<=innerWidth})()"));
  check("phone: who does it, inside the page, no word cut off", await d.ev(`${WHO}.every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=382&&b.scrollWidth<=b.clientWidth+1})`));
  await d.ev("document.querySelector('.people').scrollIntoView({block:'center'})"); await shot("verb-rare-phone");
  await c.send("Emulation.clearDeviceMetricsOverride", {}, d.sessionId);
  await sleep(300);
  const past = "document.querySelector('.bar-rare .bar-piece')";
  await is("past is named for screen readers", past + ".getAttribute('aria-label')", "past, Not heard yet: zog sich … um");
  await d.ev(past + ".focus()");
  await is("focus reveals missing example", "document.querySelector('.bar-tip').textContent", "Not heard yet: zog sich … um");
  await d.ev(past + ".blur();document.querySelector('.filled.bar-piece').dispatchEvent(new PointerEvent('pointerover',{bubbles:true}))");
  await is("hover shows frequency", "document.querySelector('.bar-tip').textContent", "zieht sich um: heard 2 times");
  await d.ev(past + ".click()");
  await is("tap shows example", "document.querySelector('.bar-tip').textContent", "Not heard yet: zog sich … um");
  await is("its grammar", GRAM, "Separable: zieht … um · Reflexive: sich umziehen");
  await d.ev(`${RARE}.click()`);
  await is("and folded again", BOXES, "base form,present,perfect,command");
  await is("the link", ALSO, "umziehen");
  check("the pieces are marked", (await d.ev("[...document.querySelectorAll('.fam-heard mark')].map(m=>m.textContent).join(' ')")) === "zieht sich um");
  await is("the sentence goes to its moment", "document.querySelector('.fam-heard .yt').href", "https://www.youtube.com/watch?v=deLaterAA01&t=3s");
  await d.ev("document.querySelector('[data-fam-base]').click()");
  await is("the link opens umziehen, heard before and after the save", FORMS, "ziehen um 2, ★ umgezogen 1");
  await is("saved from, there", FROM, "Sie ist gestern umgezogen.");
  await is("its grammar, there", GRAM, "umziehen Separable: ziehen … um");
  await is("and back", ALSO, "sich umziehen");
  await open("warten");
  await is("warten: three forms, as often as in All words", FORMS, "warten 1, wartet 1, ★ warte 2");
  await is("the newest first, then the ones from before the save; not the one on top", HEARD, "Ich warte schon. Wir warten auf dich. Ihr wartet zu lange.");
  await shot("opened");
  await is("below each sentence: what it counted for, how often, the day, the video", "[...document.querySelectorAll('.fam-heard .fam-n')].map(x=>x.textContent.replace(/,? 2026/,'')).join(' | ')", "present · ich · 2 times · Dec 3 · YouTube 0:15 ↗ | present · wir · 1 time · Dec 3 · YouTube 0:00 ↗ | present · ihr · 1 time · Nov 20 · YouTube 0:00 ↗");
  await is("the word is bold, without a color behind it", "[...document.querySelectorAll('.fam-ex mark, td.ex mark')].map(m=>getComputedStyle(m)).filter(c=>+c.fontWeight<700||c.backgroundColor!=='rgba(0, 0, 0, 0)').length", 0);
  await is("no link to words that aren't saved", ALSO, "");
  await open("anrufen");
  await is("anrufen", FORMS, "rufen an 1, ★ ruft an 3");
  await is("anrufen, grammar", GRAM, "Separable: ruft … an");
  await open("Küche");
  await is("Küche, two bars", "[...document.querySelectorAll('.forms-bar')].map(x=>x.getAttribute('aria-label')).join(' | ')", "Singular 2 of 3 heard | Plural 1 of 3 heard");
  await is("Küche", FORMS, "die Küche 1, ★ der Küche 1, ★ die Küchen 1");
  await is("Küche, plural", GRAM, "Plural: die Küchen");
  await is("Küche and Küchen are one row, each form with its sentence", "[...document.querySelectorAll('.fam-heard li')].map(l=>(l.querySelector('.fam-star')?'★ ':'')+l.dataset.form+': '+l.querySelector('.fam-ex').textContent).sort().join(' | ')", "die Küche: Unsere Küche ist alt. | ★ der Küche: In der Küche ist es warm. | ★ die Küchen: Die Küchen sind klein.");
  await shot("two-forms");
  await is("no row of its own for Küchen", `!!(${row("Küchen")})`, false);
  await is("the rows are base words", "[...document.querySelectorAll('#tbl tr:not(.fam) td.w')].map(x=>x.firstChild.textContent.trim()).sort().join()", "anrufen,blau,der Berufseinsteiger,der Wagen,die Bank,die Küche,sein,seinen,sich umziehen,umziehen,warten,weil");
  await open("Berufseinsteiger");
  await is("only the saved spelling under the noun", "document.querySelector('tr.open .lomb-form-note').textContent", "saved as Berufseinsteigern");
  await is("compound parts above the forms", `(${GRAM}).startsWith("Made of: Beruf (professional) + Einsteiger (beginner)")`, true);
  await open("weil");
  await is("no note for base spelling", "!!document.querySelector('tr.open .lomb-form-note')", false);
  await is("weil", GRAM, "The verb goes to the end");
  await is("one form for all eight hearings", "document.querySelectorAll('.fam-heard li').length", 1);
  await is("the number counts everything", FORMS, "★ weil 8");
  await d.ev(`(${row("weil")}).querySelector('td.date').click()`);
  // sein (to be) and sein (his) are two words (since v0.63.3).
  const texts = "[...document.querySelectorAll('.fam-heard li')].map(l=>l.textContent).join(' ')";
  await open("sein");
  await is("participle under infinitive", "document.querySelector('tr.open .lomb-form-note').textContent", "saved as gewesen");
  await d.ev("document.querySelector('[data-fam-more]')?.click()");
  check("gewesen: with bin and war, not seinen", await until(d, `/Das war gut/.test(${texts})&&!/Hund|Katze/.test(${texts})`));
  check("the participle label is in the opened row", await d.ev("document.querySelector('.fam-heard li').textContent.includes('perfect')"));
  await open("seinen");
  check("seinen: with Seine, not war", await until(d, `/Katze/.test(${texts})&&!/war gut|gewesen/.test(${texts})`));
  await d.ev("document.querySelector('tr.open td.date').click()");
  check("a second click closes it", await until(d, "!document.querySelector('.fam')"));
  await open("Bank");
  await is("two meanings, each with its line", "document.querySelector('.fam .mean-each').textContent.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/\\s+/g,' ').trim()", "bench Wir sitzen auf der Bank.bank i Das Geld ist auf der Bank.");

  // Heard only before the save; heard only once; removed and saved again: everything is there again.
  await open("Wagen");
  await is("one row for each case, saved first", `(${HEARD})+'|'+(${FORMS})`, "Der Wagen ist rot. Er zieht den Wagen.|den Wagen 1, ★ der Wagen 1");
  await open("blau");
  await is("adjectives have no bar", "!!document.querySelector('.forms-bar')", false);
  await is("heard only once", `(${FROM})+'|'+(document.querySelector('.fam-none')?.textContent||'')+'|'+(${FORMS})`, "Alles ist blau.||★ blau 1");
  await open("warten");
  const again = async (key, first_saved) => {
    const rec = { ...store[key], first_saved, last_saved: first_saved, saved_on: first_saved.slice(0, 10), occurrences: store[key].occurrences.map((o) => ({ ...o, t: first_saved, vid: null, content_id: null })) };
    await pop.ev(`chrome.storage.local.remove('${key}')`);
    await until(d, `!(${row(rec.base)})`);
    await pop.ev(`chrome.storage.local.set(${JSON.stringify({ [key]: rec })})`);
    check(rec.text + " is back", await until(d, `!!(${row(rec.base)})`));
    if (!(await d.ev("!!document.querySelector('.fam')"))) await open(rec.base);
  };
  await again("s:de:warte", "2026-12-04T10:00:00.000Z");
  await is("saved again: everything shows", FORMS, "warten 1, wartet 1, ★ warte 2");
  await pop.ev(`chrome.storage.local.set(${JSON.stringify({ "s:de:warte": store["s:de:warte"] })})`);
  await is("and as before", FORMS, "warten 1, wartet 1, ★ warte 2");

  // Keyboard: the arrow is a button, and keeps the focus.
  await d.ev(`document.querySelector('tr.open [data-open]')?.click()`);
  await until(d, `!!(${row("warten")})`);
  await d.ev(`(${row("warten")}).querySelector('[data-open]').focus()`);
  await d.ev("document.activeElement.click()");
  check("keyboard: open, the focus stays", await until(d, "!!document.querySelector('.fam li')&&document.activeElement.matches('tr.open [data-open][aria-expanded=true]')"));
  // The flag and the level card are not the row.
  await d.ev(`(${row("weil")}).querySelector('.flag').click()`);
  check("a click on the flag opens nothing", await d.ev("document.querySelectorAll('.fam').length===1&&document.querySelector('tr.open td.w').textContent.startsWith('warten')"));
  // ✕ takes a row with all its forms, Undo brings all of them back.
  const keys = "chrome.storage.local.get(null).then(x=>Object.keys(x).filter(k=>/^s:de:(küche|umz|umg)/.test(k)).sort().join())";
  await d.ev(`(${row("Küche")}).querySelector('.del').click()`);
  check("the row is gone", await until(d, `!(${row("Küche")})`));
  await is("both forms are deleted", "document.getElementById('toast-msg').textContent", "Deleted “Küche”");
  check("and only they", (await pop.ev(keys)) === "s:de:umgezogen,s:de:umziehen");
  await d.ev("document.getElementById('toast-undo').click()");
  check("Undo brings the row back", await until(d, `!!(${row("Küche")})`));
  await sleep(300);
  check("with both forms", (await pop.ev(keys)) === "s:de:küche,s:de:küchen,s:de:umgezogen,s:de:umziehen");
  // The search finds a row by any of its forms.
  await d.ev("(()=>{const q=document.getElementById('q');q.value='umgez';q.dispatchEvent(new Event('input'))})()");
  check("search by a form", await until(d, `document.querySelectorAll('#tbl tr.opens').length===1&&!!(${row("umziehen")})`));
  await d.ev("(()=>{const q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input'))})()");
  await tabTo("phrases");
  check("phrases don't open", await d.ev("!document.querySelector('tr.opens, .opener')"));

  await tabTo("saved");
  await pick("lang", "es");
  await open("acordarse");
  await is("Spanish saved spelling", "document.querySelector('tr.open .lomb-form-note').textContent.toLowerCase()", "saved as me acuerdo");
  await is("acordarse", FORMS, "nos acordamos 1, se acuerda 1, te acuerdas 1, ★ me acuerdo 1");
  await is("acordarse, saved from", FROM, "Me acuerdo de ti.");
  await is("acordarse, grammar", GRAM, "Needs: de · Reflexive: acordarse");
  await open("soñar");
  await is("Spanish verb, with the command, without rarer forms", "document.querySelectorAll('.tenses .bar-piece').length+'+'+document.querySelectorAll('.people .bar-piece').length+' '+!!document.querySelector('.rare-btn')", "7+8 false");
  await is("soñar", FORMS, "soñó 1, sueña 1, ★ soñé 1");
  await open("mano");
  await is("Spanish noun", summary, "2 of 2 heard");
  await is("mano", FORMS, "manos 2, ★ mano 1");
  await is("mano, plural", GRAM, "Plural: las manos");

  for (const [lang, text] of [["de", "Plural: las manos|2 von 2 gehört|Wo du es gehört hast"], ["es", "Plural: las manos|2 de 2 oídas|Dónde lo has oído"]]) {
    await setSettings(pop, { nativeLang: lang });
    await is("in " + lang, `(${GRAM})+'|'+[...document.querySelectorAll('.fam h3')].map(h=>h.textContent).join('|')`, text);
  }
  await c.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true }, d.sessionId);
  await sleep(300);
  check("phone: the open word fits the screen", await d.ev("(()=>{const r=document.querySelector('.fam > td > div').getBoundingClientRect();return r.left>=0&&r.right<=376})()"));
  await c.send("Emulation.setEmulatedMedia", { features: [{name:"prefers-color-scheme", value:"dark"}] }, d.sessionId);
  await is("dark theme applied to the open word", "document.documentElement.hasAttribute('data-dark') && !!document.querySelector('.bar-piece')", true);
  check("dark, mobile: pieces fit the word", await d.ev("[...document.querySelectorAll('.bar-piece')].every(b=>b.getBoundingClientRect().right<=376 && getComputedStyle(b).borderTopColor==='rgb(255, 138, 61)')"));
  await d.ev("document.querySelector('tr.open').scrollIntoView()"); await shot("opened-phone");
  await is("phone: nothing is wider than the table", "(w=>w.scrollWidth-w.clientWidth+[...w.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>w.getBoundingClientRect().right).map(x=>' '+x.tagName+'.'+x.className).join(''))(document.getElementById('tblWrap'))", "0");
  check("phone: the day is never beside the word", await d.ev("[...document.querySelectorAll('#tbl tr.opens')].every(r=>r.querySelector('td.date').getBoundingClientRect().top>r.querySelector('td.w').getBoundingClientRect().top+10)"));
  await pick("lang", "de");
  await open("Berufseinsteiger");
  check("phone: the saved spelling wraps", await d.ev("(()=>{const n=document.querySelector('tr.open .lomb-form-note');return n.scrollWidth<=n.clientWidth+1&&n.clientWidth<375})()"));
  const after = await pop.ev("chrome.storage.local.get(null).then(x=>JSON.stringify(Object.entries(x).filter(([k])=>/^[stx]:/.test(k)).map(([k,{meanings,...v}])=>[k,v]).sort()))");
  check("saved words, viewings and subtitles are untouched", before === after);

  const x = await tab(HOME + "?example");
  focus(x);
  await until(x, "!!document.querySelector('#tbl tr.opens')");
  await x.ev("document.querySelector('#tbl tr.opens td.date').click()");
  check("example: a saved word opens", await until(x, "!!document.querySelector('.fam-heard .fam-star')&&document.querySelector('.fam-heard .fam-ex').textContent.length>10"));
  const heard = await x.ev("(()=>{let n=0;for(const b of [...document.querySelectorAll('#tbl tr.opens')].map(r=>r.dataset.id)){const r=[...document.querySelectorAll('#tbl tr.opens')].find(r=>r.dataset.id===b);if(!r.matches('.open'))r.querySelector('td.date').click();if(document.querySelector('.fam-heard li'))n++}return n})()");
  check("example: some were heard again: " + heard, heard > 0);
  await x.ev("document.getElementById('tab-words').click()");
  check("example: All words doesn't open", await x.ev("!document.querySelector('.opener, tr.opens')&&document.querySelectorAll('#tbl tbody tr').length>5"));
  await sleep(300);
}
