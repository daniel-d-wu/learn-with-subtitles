# Lomb — Learn German with YouTube

Lomb is a Chrome extension for learning German from videos you already enjoy. Replay a sentence, look up a word without leaving the video, and come back to it later in the scene where you heard it.

[Install Lomb](#install-lomb) · [Try your first video](#try-your-first-video) · [Open My Words](https://daniel-d-wu.github.io/learn-with-subtitles/)

## From *ging* to *gehen*

Imagine someone in a video says:

> **Ich ging gestern mit meinen Freunden ins Kino.**<br>
> I went to the movies with my friends yesterday.

You might already know *gehen* and *der Freund*. Recognizing them at speaking speed as *ging* and *Freunden* is a different skill.

Lomb helps you make those connections while the sentence is still in front of you. Look up **ging** to find *gehen* (“to go”). Check **Freunden** to see the singular noun *der Freund* (“friend”), along with its article. Then replay the line and listen for both words.

Sometimes the whole expression matters. If someone says *Ich verstehe nur Bahnhof*, a translation of *Bahnhof* (“train station”) won’t get you very far. Lomb can point you to the expression *nur Bahnhof verstehen* (“to have no idea what’s going on”). You can save the phrase as a unit.

Lomb also supports **Spanish** videos. The interface is available in English, German, and Spanish.

## Install Lomb

1. [Download the repository as a ZIP](https://github.com/daniel-d-wu/learn-with-subtitles/archive/refs/heads/main.zip) and unzip it, or clone this repository.
2. Keep the folder somewhere permanent. Chrome loads the extension from that location.
3. Open `chrome://extensions` in desktop Chrome and turn on **Developer mode**.
4. Click **Load unpacked** and select the [`extension/`](extension/) folder inside the repository. It contains `manifest.json`.
5. Open Lomb from Chrome’s Extensions menu. Pin it for easy access while watching.

No build step is required. To update, replace the files in the same location, click **Reload** on Lomb’s card in `chrome://extensions`, and refresh any open YouTube tabs.

## Try your first video

1. **Pick a German video with German captions.** Start with a topic you know well enough to follow even if you miss a few words.
2. **Choose your language and your German level.** Your language controls the interface and the meanings you see. Your level helps Lomb choose which words to highlight or suggest. You can change it later.
3. **Start in Hunt.** Follow the subtitles on the video or read ahead in the synced sidebar. If you don’t understand a sentence, click its translate button in the sidebar.
4. **Pause on one useful sentence.** Click a word to see its meaning, base form, and frequency. You can also enable lookup on hover. Save a word or expression you’d like to recognize next time.
5. **Listen again.** Press **S** to replay the line. Try it once without looking at the subtitles.

For a German-only session, choose German as **Your language** to see German definitions where available. Lomb uses built-in dictionaries and can use Chrome’s on-device translation when a meaning is missing. Chrome may need to download a language pack first.

### Choose how much help you want

Click the Lomb icon at the top of Chrome and pick a mode. Chrome hides new icons: click the puzzle piece, then the pin next to Lomb.

| Mode | When to use it | What Lomb does |
| --- | --- | --- |
| **Hunt** | You want to follow the story and notice words at your level, whole verbs or genders. | Shows subtitles and sidebar and marks what you switch on: Vocabulary Hunter, Verb Hunter, Article Hunter, saved words. The switches are in the Lomb icon; levels from 1 to 5.3 and a look for each hunter are on My Words, under **Learn Modes**. With everything off you get plain subtitles. When your own level isn’t marked, a sidebar link appears at the end if there are words to review. |
| **Chill** | You want to relax and just watch, or the video already has subtitles built into the picture (burned-in subtitles). | Hides subtitles and the sidebar while still tracking what you hear. The Lomb icon brings Hunt back. You can review suggestions afterward. |

In Chill, Lomb keeps the player’s captions running in the background so it can follow the dialogue. YouTube’s **CC** button may appear to do nothing. Switch to Hunt to bring the subtitles and the sidebar back.

### Replay a line with the keyboard

| Key | Action |
| --- | --- |
| **A** | Restart the line, or go to the previous line if you’re near the start |
| **S** | Replay the current line |
| **D** | Jump to the next line |
| **Q** | Turn automatic pausing after each line on or off |

## Review what you heard

Open **My words** from the extension or visit the [My Words dashboard](https://daniel-d-wu.github.io/learn-with-subtitles/) in the same Chrome profile.

- **Suggested words** groups words by video: at most 10 for each, near your level, the ones you hear most often. **Show more** opens the rest. Read the original line and expand **Meaning** when you need a hint. Other forms you’ve heard appear below when available. Choose **Save** or **I know it**. You can undo either choice.
- **Saved words** and **Saved phrases** keep the vocabulary you picked yourself.
- **All words** shows how often you’ve heard a word and which videos it came from.

**What does “heard” mean?** Lomb counts a caption line when you play at least half of it with sound on. The same line counts once per day, so you can replay it as often as you like. Muted playback doesn’t count. These numbers measure exposure. Recognizing a word without help is a separate milestone.

**What do the labels mean?** Lomb groups words by frequency. The five word levels are **1 · Essential**, **2 · Everyday**, **3 · Conversational**, **4 · Fluent**, and **5 · Proficient**. **Rare** sits outside the five levels. A common word can still be new to you, especially inside an expression. Use the labels to decide where to spend your attention.

## Data and privacy

Lomb stores viewing records, caption text, saved vocabulary, and settings locally in your Chrome profile. The hosted dashboard reads your learning data directly from the extension in that browser.

You can sign in with Google to have the same words on every computer. Then, and only then, Lomb also keeps a copy in a hidden folder in your own Google Drive: your saved words, viewing records, lookups, caption text, answers to suggested words, level and language. Lomb asks Google for that folder and your email address, nothing else. We run no server for this and can't see the copy. You can delete it in Settings on My Words; your words on your computers stay. The rules for joining two computers are in [`extension/core/sync_join.js`](extension/core/sync_join.js).

You can export your learning records as JSONL and open the file in the dashboard without the extension. The dashboard also offers CSV downloads. Keep exports private because they can reveal what you watched and saved.

When you click the translate button on a sentence in the sidebar, Lomb sends that sentence and the two languages to a small server of ours, which has an AI model at Cloudflare translate it. When you save a phrase that the dictionary doesn't know, Lomb sends the phrase and the two languages there too, but not the sentence it was in. The video, its title and your name are never sent, and the server stores and logs nothing. Its code is in [`server/translate/`](server/translate/).

Some automatic subtitles have no periods or commas. If you turn on “Add missing punctuation” in Settings (it is off at first), Lomb sends the subtitle text of the part you are watching and of up to three parts after it (about 130 words each), and its language, to another small server of ours, which has the same AI model add them. The video, its title and your name are not sent, and the server stores and logs nothing. Lomb takes only punctuation and capitals from the answer and keeps them on your computer. Its code is in [`server/punctuate/`](server/punctuate/).

## Repository guide

| Location | What you’ll find |
| --- | --- |
| [`extension/sites/youtube/`](extension/sites/youtube/) | Player integration, interactive subtitles, and the transcript sidebar |
| [`extension/core/`](extension/core/) | Shared logic for word forms, frequency, listening counts, suggestions, and interface languages |
| [`extension/dashboard_bridge.js`](extension/dashboard_bridge.js) | The connection between Chrome storage and My Words |
| [`dashboard/`](dashboard/) | My Words and its supporting data. The [publishing workflow](.github/workflows/dashboard.yml) deploys the dashboard to GitHub Pages. |
| [`tools/`](tools/) | Scripts for building language data and checking the extension’s behavior |

## Language data and attribution

Definitions and expressions come from [Wiktionary](https://en.wiktionary.org/). The [German expression list](extension/lists/de.json) is derived from Wiktionary categories and is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
