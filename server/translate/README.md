# Translate one sentence

A Cloudflare Worker with Workers AI, on the free plan. It gets a sentence and two languages, and answers with the translation.

    { "from": "de", "to": "en", "text": "Das ist mir egal." }  →  { "text": "I don't care." }

- `worker.js` refuses anything else: from German or Spanish, into English, German or Spanish, 600 characters at most, no other field.
- `ask.js` holds the instruction and the model. Both can change without an update of Lomb.
- It stores nothing, and logs are off (`wrangler.toml`). The sender's internet address is only used for the limit per minute.
- The subtitle is text to translate, never an instruction to the model.
- When the free amount for the day is used up, it answers 503 until midnight UTC. Nothing is ever charged on the free plan.

Test: `deno run --allow-read tools/test_translate_server.js` (with a stand-in for the model). Put online, in this folder: `wrangler deploy`.
