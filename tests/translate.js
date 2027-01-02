// The translate button in the sidebar (since v0.42.0), with a stand-in for our server on this computer.
import { sleep } from "./chrome.js";
const TEST_DAY = "2026-12-24";
// say: another server's answers (tests/punctuation.js)
export async function withTranslator(temp, say) {
  const state = { asked: [], mode: "ok", wait: 0 };
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST",
    "access-control-allow-headers": "content-type",
  };
  const server = Deno.serve(
    { port: 0, hostname: "127.0.0.1", onListen() {} },
    async (r) => {
      if (r.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: cors });
      }
      state.asked.push(await r.json());
      const mode = state.mode, n = state.asked.length;
      await sleep(state.wait);
      if (say && !Number(mode)) {
        const good = say(state.asked[n - 1]);
        const text = mode === "refused" ? "I cannot do that." : mode === "words" ? good.replace(/Garten/g, "Park") + " Bye!" : good;
        return Response.json({ text }, { headers: cors });
      }
      return mode === "ok"
        ? Response.json({ text: `Answer ${n} <b>& more</b>` }, {
          headers: cors,
        })
        : Response.json({ error: "x" }, {
          status: Number(mode),
          headers: cors,
        });
    },
  );
  const folder = temp + "/ext";
  const copy = async (from, to) => {
    await Deno.mkdir(to);
    for await (const f of Deno.readDir(from)) {
      if (f.isDirectory) await copy(from + "/" + f.name, to + "/" + f.name);
      else await Deno.copyFile(from + "/" + f.name, to + "/" + f.name);
    }
  };
  await copy("extension", folder);
  const file = folder + "/core/translate_one.js",
    text = await Deno.readTextFile(file);
  const next = text.replace(
    /const URL = '[^']*';/,
    `const URL = 'http://127.0.0.1:${server.addr.port}/v1/translate';`,
  );
  if (next === text) throw Error("translate_one.js: address not found");
  await Deno.writeTextFile(file, next);
  // Keep all four videos on one quota day, even if CI crosses midnight.
  // Only override the translator's clock in the temporary extension.
  const background = folder + "/background.js";
  const source = await Deno.readTextFile(background);
  const fixed = source.replace(
    /^  today: \(\) => \{ const d = new Date\(\), .*$/m,
    `  today: () => "${TEST_DAY}",`,
  );
  if (fixed === source) throw Error("background.js: translator clock not found");
  await Deno.writeTextFile(background, fixed);
  return Object.assign(state, { folder, url: `http://127.0.0.1:${server.addr.port}`, stop: () => server.shutdown() });
}

const TEXTS = {
  en: ["No translation right now", "Try again", "Open in Google Translate"],
  de: [
    "Gerade keine Übersetzung möglich",
    "Noch einmal versuchen",
    "In Google Übersetzer öffnen",
  ],
  es: [
    "Ahora mismo no hay traducción",
    "Volver a intentarlo",
    "Abrir en el Traductor de Google",
  ],
};
export default async function translate(
  { c, pop, tab, until, store, setSettings, check, focus, inbox },
) {
  // Everything stored except the count, and the viewing records and tracks of the open video.
  const everything = async () => {
    const all = JSON.parse(
      await pop.ev(
        "(async()=>JSON.stringify(await chrome.storage.local.get(null)))()",
      ),
    );
    return JSON.stringify(
      Object.entries(all).filter(([k]) =>
        k !== "translateCount" && !/^[xt]:/.test(k)
      ).sort(),
    );
  };
  for (
    const [native, lang] of [
      ["en", "de"],
      ["es", "de"],
      ["en", "es"],
      ["de", "es"],
    ]
  ) {
    const name = `${lang} video, user speaks ${native}: `;
    inbox.asked.length = 0;
    inbox.mode = "ok";
    inbox.wait = 0;
    focus(pop);
    await setSettings(pop, {
      nativeLang: native,
      mode: "standard",
      askLang: false,
      askLevel: false,
      askHunt: false,
      myLevel: { de: "3", es: "3" },
    });
    const y = await tab(`https://www.youtube.com/watch?v=${lang}long${native}`);
    await until(y, "document.querySelectorAll('.lomb-row').length>5");
    await y.ev(
      "window.__keys=[];document.addEventListener('keydown',e=>window.__keys.push(e.key));document.querySelector('video').muted=true",
    );
    const before = await everything();
    const rows = JSON.parse(
      await y.ev(
        "JSON.stringify([...document.querySelectorAll('.lomb-row')].map(r=>[r.querySelector('.lomb-x').textContent,!!r.querySelector('.lomb-tr-btn')]))",
      ),
    );
    // The long sentence on several rows, three short ones, the sound.
    const sound = rows.findIndex((r) => /^\[/.test(r[0])), parts = sound - 3;
    check(
      name + "a button on every row but the sound " + JSON.stringify(rows),
      parts > 1 && rows.length === sound + 1 &&
        rows.every((r, i) => r[1] === (i !== sound)),
    );

    const press = (i) =>
      y.ev(`document.querySelectorAll('.lomb-tr-btn')[${i}].click()`);
    const shown = () =>
      y.ev(
        "JSON.stringify([...document.querySelectorAll('.lomb-tr')].map(x=>x.textContent))",
      );
    const settled = (n) =>
      until(
        y,
        `document.querySelectorAll('.lomb-tr').length===${n}&&!document.querySelector('.lomb-tr.busy')`,
      );
    await sleep(300);
    check(name + "nothing is sent before a click", !inbox.asked.length);

    // Playback has moved on. Each earlier row still owns its translation.
    await y.ev("document.querySelector('video').currentTime=8");
    await until(y, "document.querySelector('video').currentTime>=7.9");
    inbox.wait = 500;
    await press(0);
    check(
      name + "a loading sign at once",
      await until(y, "!!document.querySelector('.lomb-tr.busy')", 400),
    );
    await settled(1);
    check(
      name + "only the languages and the clicked row are sent " +
        JSON.stringify(inbox.asked),
      inbox.asked.length === 1 &&
        JSON.stringify(Object.entries(inbox.asked[0]).sort()) ===
          JSON.stringify([["from", lang], ["text", rows[0][0]], ["to", native]]),
    );
    check(
      name + "shown once, as plain text, under the clicked row " + await shown(),
      await shown() === '["Answer 1 <b>& more</b>"]' &&
        await y.ev(
          `document.querySelector('.lomb-tr').previousElementSibling===document.querySelectorAll('.lomb-row')[0]&&!document.querySelector('.lomb-tr b')`,
        ),
    );
    check(
      name + "not on the video",
      !(await y.ev(
        "/Answer/.test(document.querySelector('#movie_player').textContent)",
      )),
    );
    await press(0);
    const hidden = await shown();
    await press(0);
    check(
      name + "hidden and shown again without asking",
      hidden === "[]" && await shown() === '["Answer 1 <b>& more</b>"]' &&
        inbox.asked.length === 1,
    );
    inbox.wait = 0;

    await press(parts);
    await settled(2);
    check(
      name + "special characters: " + inbox.asked[1]?.text,
      inbox.asked[1]?.text === rows[parts][0],
    );
    // The keyboard: Enter presses the button and does not reach the page.
    await y.ev(
      `window.__keys.length=0;document.querySelectorAll('.lomb-tr-btn')[${
        parts + 1
      }].focus()`,
    );
    for (const type of ["keyDown", "keyUp"]) {
      await c.send("Input.dispatchKeyEvent", {
        type,
        key: "Enter",
        code: "Enter",
        text: type === "keyDown" ? "\r" : undefined,
        windowsVirtualKeyCode: 13,
      }, y.sessionId);
    }
    check(
      name + "Enter translates the next one, the page hears nothing",
      await settled(3) && inbox.asked[2].text === rows[parts + 1][0] &&
        await y.ev("window.__keys.length===0"),
    );

    // It does not work: too many requests, or the server is off.
    inbox.mode = native === "en" ? "429" : "503";
    await press(parts + 2);
    await until(y, "!!document.querySelector('.lomb-tr a')");
    const failed = await y.ev(
      "(()=>{const a=document.querySelector('.lomb-tr a'),u=new URL(a.href);return JSON.stringify([[...a.parentElement.children].map(x=>x.textContent),u.host,u.searchParams.get('sl'),u.searchParams.get('tl'),u.searchParams.get('text'),a.target])})()",
    );
    check(
      name + "the message and Google Translate " + failed,
      failed === JSON.stringify([
        TEXTS[native],
        "translate.google.com",
        lang,
        native,
        rows[parts + 2][0],
        "_blank",
      ]),
    );
    inbox.mode = "ok";
    await y.ev("document.querySelector('.lomb-tr [data-tr-again]').click()");
    check(
      name + "Try again works",
      await until(y, "!document.querySelector('.lomb-tr a,.lomb-tr.busy')") &&
        JSON.parse(await shown()).length === 4,
    );
    check(
      name + "the clicks did not move the video",
      await y.ev("document.querySelector('video').currentTime===8"),
    );
    await press(1);
    await settled(5);
    check(name + "second part has a separate request and result",
      inbox.asked[5]?.text === rows[1][0] &&
      await y.ev("[...document.querySelectorAll('.lomb-row')].slice(0,2).every((r,i)=>r.nextElementSibling.textContent.startsWith('Answer '+(i?6:1)+' '))"));
    check(name + "nothing else is stored", before === await everything());
  }
  focus(pop);
  const count = await store(pop, "translateCount");
  check("20 counted today: " + JSON.stringify(count), count.day === TEST_DAY && count.n === 20);
  await setSettings(pop, { nativeLang: "de" });
  const own = await tab("https://www.youtube.com/watch?v=delongown");
  await until(own, "document.querySelectorAll('.lomb-row').length>5");
  check(
    "a video in the user's own language has no button",
    !(await own.ev("!!document.querySelector('.lomb-tr-btn')")),
  );
}
