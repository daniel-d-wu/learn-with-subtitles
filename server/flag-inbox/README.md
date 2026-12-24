# Flag inbox

Takes the flags ⚑ that users of Lomb agreed to send: a Cloudflare Worker with a D1 database, on the free plan.

    ⚑ in Lomb → extension/core/flag_send.js → worker.js → tools/fetch_flags.js → a private list

- `worker.js` checks every flag field by field and refuses anything else. What it keeps: the word, what Lomb
  showed, the reason and the note, languages, Lomb version, day, a random id. Never the subtitle line, the video, its title, a
  time of day, a name or an account. Lomb before 0.40.0 still sends the line; it is thrown away on arrival.
- Anyone can send. Reading needs the read key (a Worker secret, `READ_KEY`, at least 32 characters), which is never in this repo.
- The sender's internet address is only used for the limit per minute. It is not stored, and logs are off (`wrangler.toml`).
- Unflagging deletes the flag. It also goes 90 days after it was handled, and after a year in any case.
- `local.js` runs the same code on this computer with a database in memory, for the tests.

Tests: `deno run --allow-read tools/test_flag_inbox.js` and `deno run -A tests/run.js flags`.

`remove_text.sql` took the lines out that were stored before 2026-12-24; run it once, after the worker that no longer stores them.

Put online (in this folder): `wrangler d1 create lomb-flags`, its id into `wrangler.toml`,

`wrangler d1 execute lomb-flags --remote --file=schema.sql`, `wrangler secret put READ_KEY`, `wrangler deploy`. The address goes into
`URL` in `extension/core/flag_send.js`; while that is empty, Lomb neither asks nor sends.
