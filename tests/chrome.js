const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { sleep };
export async function start(prof, installed = true, folder = "extension") {
  const ext = Deno.realPathSync(folder);
  const windows = Deno.build.os === "windows";
  const PORT = 0;
  const p = new Deno.Command(
    windows
      ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
      : "google-chrome",
    {
      args: [
        "--headless=new",
        "--mute-audio",
        // The real flag inbox is never contacted.
        "--host-resolver-rules=MAP *.workers.dev ~NOTFOUND,MAP *.googleapis.com ~NOTFOUND,MAP accounts.google.com ~NOTFOUND",
        `--remote-debugging-port=${PORT}`,
        `--user-data-dir=${windows ? prof.replaceAll("/", "\\") : prof}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--enable-unsafe-extension-debugging",
        "--lang=en-US",
        "--autoplay-policy=no-user-gesture-required",
        "about:blank",
      ],
      stdout: "null",
      stderr: "null",
    },
  ).spawn();
  try {
    let v;
    // Up to 45 seconds: on a fresh machine on GitHub three of them start at once, from a cold disk.
    for (let i = 0; i < 300 && !v; i++) {
      try {
        const port = parseInt(
          await Deno.readTextFile(prof + "/DevToolsActivePort"),
        );
        v = await (await fetch("http://127.0.0.1:" + port + "/json/version"))
          .json();
      } catch {
        await sleep(150);
      }
    }
    if (!v) throw Error("Chrome startup timeout");
    const ws = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((ok, no) => {
      ws.onopen = ok;
      ws.onerror = no;
    });
    let id = 0;
    const wait = new Map(), logs = [], handlers = {};
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(Error(method + " timed out")),
          20000,
        );
        const r = (m) => {
          clearTimeout(timer);
          resolve(m);
        };
        const n = ++id;
        wait.set(n, r);
        ws.send(JSON.stringify({ id: n, method, params, sessionId }));
      });
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && wait.has(m.id)) {
        wait.get(m.id)(m);
        wait.delete(m.id);
        return;
      }
      if (m.method === "Fetch.requestPaused") {
        const h = handlers[m.sessionId];
        if (h) h(m.params);
        return;
      }
      if (m.method === "Runtime.exceptionThrown") {
        logs.push(
          "EXC " +
            (m.params.exceptionDetails.exception?.description ||
              m.params.exceptionDetails.text).slice(0, 300),
        );
      }
      if (
        m.method === "Runtime.consoleAPICalled" &&
        ["error", "warning", "log"].includes(m.params.type)
      ) {
        logs.push(
          m.params.type + " " +
            m.params.args.map((a) => a.value ?? a.description).join(" ").slice(
              0,
              250,
            ),
        );
      }
      if (m.method === "Target.attachedToTarget") {
        const { sessionId, targetInfo: t } = m.params;
        // Nobody waits for these two. A page that closes right away never answers, and that must not stop the whole run.
        // If a test needs the page, its own request still times out and fails the test.
        const gone = (e) => logs.push("no answer: " + e.message + " " + t.url);
        send("Runtime.enable", {}, sessionId).catch(gone);
        logs.push("target " + t.type + " " + t.url);

        send("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(gone);
      }
    };
    await send("Target.setAutoAttach", {
      autoAttach: true,
      waitForDebuggerOnStart: true,
      flatten: true,
    });
    const xid = installed
      ? (await send("Extensions.loadUnpacked", { path: ext })).result.id
      : null;
    await sleep(1200);
    const open = async (url) => {
      const { result: { targetId } } = await send("Target.createTarget", {
        url,
      });
      const { result: { sessionId } } = await send("Target.attachToTarget", {
        targetId,
        flatten: true,
      });
      await sleep(500);
      return {
        targetId,
        sessionId,
        ev: async (expression, userGesture) => {
          const r = await send("Runtime.evaluate", {
            expression,
            awaitPromise: true,
            returnByValue: true,
            userGesture: !!userGesture,
          }, sessionId);
          if (r.error || r.result.exceptionDetails) {
            throw Error(JSON.stringify(r.error || r.result.exceptionDetails));
          }
          return r.result.result.value;
        },
      };
    };
    const stop = async () => {
      await Promise.race([send("Browser.close"), sleep(3000)]);
      await Promise.race([p.status, sleep(6000)]);
      try {
        p.kill();
      } catch { /* Chrome may have already exited. */ }
      try {
        await Deno.remove(prof, { recursive: true });
      } catch { /* Chrome may have already exited. */ }
    };
    return { send, open, xid, stop, logs, handlers, browser: v.Browser };
  } catch (e) {
    try {
      p.kill();
    } catch { /* Chrome may have already exited. */ }
    throw e;
  }
}
