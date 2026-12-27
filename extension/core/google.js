// Signing in with Google and Lomb's hidden folder in the user's own Google Drive (since v0.57.2, for core/sync.js).
// Nothing here runs, and nothing is asked of Google, before the user clicks "Sign in with Google" on My Words.
//
// What Lomb asks for: drive.appdata (a folder only Lomb can open; no other file of the user) and the email address, to show who is
// signed in. The pass Google gives lasts an hour and is kept in memory only (chrome.storage.session); a new one is fetched silently as long as the
// user is signed in to Google in this browser. There is no secret in here, and none is needed.
//
// Lomb's ID at Google stands in a file of its own, core/google_id.js, one line: globalThis.LOMB_GOOGLE_ID = '…';
// That file is not in the repository (.gitignore). Without it signing in is not offered anywhere and nothing goes to Google.
(function (g) {
  'use strict';
  const CLIENT_ID = typeof g.LOMB_GOOGLE_ID === 'string' ? g.LOMB_GOOGLE_ID.trim() : '';
  const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  const API = 'https://www.googleapis.com';
  const DRIVE = 'https://www.googleapis.com/auth/drive.appdata', SCOPES = `openid https://www.googleapis.com/auth/userinfo.email ${DRIVE}`;
  // kind: offline · signin (the user has to sign in again) · cancelled · scope (the box for the folder was not ticked) · full · error
  const fail = (kind, more = '') => Object.assign(new Error('google: ' + kind + ' ' + more), { kind });

  // identity: chrome.identity · session: chrome.storage.session · hint(): the email address signed in, or ''
  function create({ identity, session, fetch, hint = () => '', online = () => navigator.onLine, now = Date.now }) {
    const forget = () => session.remove('googlePass');
    async function ask(interactive) {
      const state = crypto.randomUUID(), back = identity.getRedirectURL(), who = await hint();
      const url = AUTH + '?' + new URLSearchParams(Object.assign({ client_id: CLIENT_ID, redirect_uri: back, response_type: 'token', scope: SCOPES, state },
        interactive ? { prompt: who ? 'consent' : 'select_account consent' } : { prompt: 'none' }, who ? { login_hint: who } : {}));
      let got;
      try { got = await identity.launchWebAuthFlow(interactive ? { url, interactive } : { url, interactive, abortOnLoadForNonInteractive: false, timeoutMsForNonInteractive: 20000 }); }
      catch (e) {
        if (!online() || /could not be loaded/i.test(e && e.message)) throw fail('offline');
        throw fail(interactive ? 'cancelled' : 'signin', e && e.message);
      }
      const p = new URLSearchParams(new URL(got || back).hash.slice(1));
      if (!got || !got.startsWith(back) || p.get('state') !== state || !p.get('access_token')) throw fail(interactive ? 'cancelled' : 'signin', p.get('error') || '');
      if (!(p.get('scope') || '').split(' ').includes(DRIVE)) throw fail('scope');
      const pass = { token: p.get('access_token'), until: now() + (Number(p.get('expires_in')) || 3600) * 1000 - 120e3 };
      await session.set({ googlePass: pass });
      return pass.token;
    }
    async function token() {
      const { googlePass: pass } = await session.get('googlePass');
      return pass && pass.until > now() ? pass.token : ask(false);
    }
    async function call(path, options = {}, again = true) {
      const pass = await token();
      let r;
      try { r = await fetch(API + path, Object.assign({ cache: 'no-store', credentials: 'omit' }, options, { headers: Object.assign({ Authorization: 'Bearer ' + pass }, options.headers) })); }
      catch { throw fail('offline'); }
      if (r.ok) return r;
      if (r.status === 404) return null;
      if (r.status === 401 && again) { await forget(); return call(path, options, false); }
      if (r.status === 401) throw fail('signin');
      const text = await r.text().catch(() => '');
      if (/storageQuotaExceeded/.test(text)) throw fail('full');
      if (/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/.test(text)) throw fail('scope');
      throw fail('error', r.status);
    }
    const zip = text => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const unzip = blob => new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();

    // The folder, as core/sync.js wants it.
    const drive = {
      async list() {
        const out = []; let page = '';
        do {
          const r = await call('/drive/v3/files?' + new URLSearchParams(Object.assign({ spaces: 'appDataFolder', pageSize: '1000', fields: 'nextPageToken,files(id,name)' }, page ? { pageToken: page } : {})));
          if (!r) throw fail('error', 'list');
          const j = await r.json();
          out.push(...(j.files || [])); page = j.nextPageToken || '';
        } while (page);
        return out;
      },
      async read(id) {
        const r = await call(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`);
        if (!r) return null;
        let blob;
        try { blob = await r.blob(); } catch { throw fail('offline'); }
        try { return JSON.parse(await unzip(blob)); } catch { return null; }
      },
      async write(name, data) {
        const line = 'lomb' + crypto.randomUUID();
        const body = new Blob([`--${line}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'] })}\r\n--${line}\r\nContent-Type: application/gzip\r\n\r\n`,
          await zip(JSON.stringify(data)), `\r\n--${line}--`]);
        const r = await call('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body, headers: { 'Content-Type': 'multipart/related; boundary=' + line } });
        const id = r && (await r.json()).id;
        if (!id) throw fail('error', 'write');
        return id;
      },
      async remove(id) { await call('/drive/v3/files/' + encodeURIComponent(id), { method: 'DELETE' }); },
    };
    // Who is signed in: { sub (Google's number for the account), email }.
    async function who() {
      const r = await call('/oauth2/v3/userinfo'), j = r && await r.json();
      if (!j || !j.sub) throw fail('error', 'who');
      return { sub: String(j.sub), email: String(j.email || '') };
    }
    return { signIn: () => ask(true), who, drive, forget };
  }
  g.LombGoogle = { create, ready: !!CLIENT_ID };
})(typeof window !== 'undefined' ? window : globalThis);
