# Punctuation for automatic subtitles

A Cloudflare Worker with Workers AI, on the free plan. It gets a piece of subtitles without punctuation and its language, and answers with the same words, with punctuation and capitals.

    { "lang": "de", "text": "ja das ist mir egal kommst du mit" }  →  { "text": "Ja, das ist mir egal. Kommst du mit?" }

- `worker.js` refuses anything else: German or Spanish, 1,500 characters at most, no other field.
- `ask.js` holds the instruction and the model. Both can change without an update of Lomb.
- It stores nothing, and logs are off (`wrangler.toml`). The sender's internet address is only used for the limit per minute.
- Lomb takes only signs and capitals from the answer, never a word (`extension/core/punctuate.js`).
- When the free amount for the day is used up, it answers 503 until midnight UTC. Nothing is ever charged on the free plan.

Test: `deno run --allow-read tools/test_punctuate_server.js` (with a stand-in for the model). Put online, in this folder: `wrangler deploy`.
