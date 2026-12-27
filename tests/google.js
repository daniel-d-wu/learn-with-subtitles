// A stand-in for signing in with Google and for the hidden folder in Google Drive, on this computer. No test ever contacts Google.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization,content-type",
  "access-control-allow-methods": "GET,POST,DELETE",
};
const unzip = (bytes) =>
  new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
export function google() {
  const me = {
    files: new Map(), // id -> { name, bytes }
    asked: [], // every request: "GET /drive/v3/files"
    signedIn: true, // in this browser, at Google
    tick: true, // the box for Lomb's folder
    offline: false,
    email: "learner@example.com",
    tokens: new Set(),
    data: () => Promise.all([...me.files.values()].map((f) => unzip(f.bytes))),
  };
  let n = 0;
  const server = Deno.serve(
    { port: 0, hostname: "127.0.0.1", onListen() {} },
    async (r) => {
      const u = new URL(r.url), path = u.pathname;
      if (r.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS });
      }
      me.asked.push(r.method + " " + path);
      if (me.offline) return new Response("no internet", { status: 599 }); // without CORS: for the page the request fails
      const json = (o, status = 200) =>
        Response.json(o, { status, headers: CORS });
      if (path === "/auth") {
        const q = u.searchParams,
          back = (o) =>
            Response.redirect(
              q.get("redirect_uri") + "#" +
                new URLSearchParams({ state: q.get("state"), ...o }),
              302,
            );
        me.last = Object.fromEntries(q);
        if (q.get("prompt") === "none" && !me.signedIn) {
          return back({ error: "login_required" });
        }
        const token = "pass-" + ++n;
        me.tokens.add(token);
        me.signedIn = true;
        return back({
          access_token: token,
          token_type: "Bearer",
          expires_in: "3600",
          scope: q.get("scope").split(" ").filter((s) =>
            me.tick || !s.includes("drive")
          ).join(" "),
        });
      }
      if (
        !me.tokens.has(
          (r.headers.get("authorization") || "").replace("Bearer ", ""),
        )
      ) return json({ error: { code: 401 } }, 401);
      if (path === "/oauth2/v3/userinfo") {
        return json({ sub: "1234", email: me.email });
      }
      if (path === "/upload/drive/v3/files") {
        const body = new Uint8Array(await r.arrayBuffer()),
          text = new TextDecoder("latin1").decode(body);
        const line = "--" +
          r.headers.get("content-type").split("boundary=")[1];
        const parts = text.split(line),
          meta = JSON.parse(parts[1].split("\r\n\r\n")[1]);
        if (meta.parents[0] !== "appDataFolder") return json({}, 400);
        const from = text.indexOf("\r\n\r\n", text.indexOf(parts[2])) + 4,
          to = text.lastIndexOf("\r\n" + line + "--");
        const id = "f" + ++n;
        me.files.set(id, { name: meta.name, bytes: body.slice(from, to) });
        return json({ id });
      }
      if (path === "/drive/v3/files") {
        // Two pages, as with more than 1000 files.
        const all = [...me.files].map(([id, f]) => ({ id, name: f.name })),
          half = Math.ceil(all.length / 2),
          second = u.searchParams.get("pageToken");
        if (u.searchParams.get("spaces") !== "appDataFolder") {
          return json({}, 400);
        }
        return json(
          second
            ? { files: all.slice(half) }
            : { files: all.slice(0, half), nextPageToken: "p2" },
        );
      }
      const f = me.files.get(path.split("/").pop());
      if (!f) return json({ error: { code: 404 } }, 404);
      if (r.method === "DELETE") {
        me.files.delete(path.split("/").pop());
        return new Response(null, { status: 204, headers: CORS });
      }
      return new Response(f.bytes, { headers: CORS });
    },
  );
  me.url = "http://127.0.0.1:" + server.addr.port;
  me.stop = () => server.shutdown();
  return me;
}

// A copy of the extension that signs in at the stand-in.
export async function withGoogle(temp) {
  const g = google(), folder = temp + "/ext";
  const copy = async (from, to) => {
    await Deno.mkdir(to);
    for await (const f of Deno.readDir(from)) {
      if (f.isDirectory) await copy(from + "/" + f.name, to + "/" + f.name);
      else await Deno.copyFile(from + "/" + f.name, to + "/" + f.name);
    }
  };
  await copy("extension", folder);
  const change = async (file, pairs) => {
    let text = await Deno.readTextFile(folder + "/core/" + file);
    for (const [a, b] of pairs) {
      if (!a.test(text)) throw Error(file + ": not found: " + a);
      text = text.replace(a, b);
    }
    await Deno.writeTextFile(folder + "/core/" + file, text);
  };
  await Deno.writeTextFile(folder + "/core/google_id.js", "globalThis.LOMB_GOOGLE_ID = 'test-client';\n");
  await change("google.js", [
    [/const AUTH = '[^']*';/, `const AUTH = '${g.url}/auth';`],
    [/const API = '[^']*';/, `const API = '${g.url}';`],
  ]);
  // 0.6 s after a change, not 4: the waiting itself is not what is tested.
  await change("sync_service.js", [[/SOON = 4000/, "SOON = 600"]]);
  return Object.assign(g, { folder });
}
