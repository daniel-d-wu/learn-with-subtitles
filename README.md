# learn-with-subtitles

A Chrome extension that turns YouTube into a language-learning environment.
It replaces the native captions with an interactive subtitle layer, explains
words and expressions in context, and records the language input each viewer
is exposed to.

## Features

**Interactive subtitles**
- Clear, readable subtitle overlay on the video, with optional subtitles in
  your own language (English, German or Spanish) shown underneath.
- The interface is available in English, German and Spanish ("Your language" in the popup).
- Movable side panel with the full transcript, synced to playback.
- Keyboard controls for replaying, skipping and pausing line by line.

**In-context dictionary**
- Hover over any word to pause the video and see what it means. German and Spanish have an offline dictionary with base forms,
  der/die/das and el/la in color, and a label for each word that says how often you will hear it (from "Very common" to "Rare").
- Meanings in English, or in German or Spanish if that is your language: from an offline dictionary in that language, otherwise
  translated on your computer by Chrome and marked as machine-translated.
- German explained in German, Spanish explained in Spanish: choose the language of the video as your language.
- Automatic detection of idioms, fixed expressions and slang
  (e.g. *nur Bahnhof verstehen*), highlighted directly in the subtitles.
- Save words and expressions to a personal list for later review.

**Input tracking**
- Records which parts of each video were watched, tagged by spoken language.
- All data is stored locally in the browser and can be exported as JSONL
  for analysis.

**Control**
- One-click on/off switch, plus separate toggles for the side panel,
  subtitles in your language and hover dictionary.
- Choose what shows on the video: Lomb's subtitles, YouTube's own captions, or
  nothing (sidebar transcript only), for videos with subtitles burned into the picture.

## My Words dashboard

A dashboard of every word you have heard, with how often and in which videos, plus your saved
words and phrases: <https://daniel-d-wu.github.io/learn-with-subtitles/>

Open it from the extension's popup (**My words**). The page reads your data straight from the
extension in your browser; nothing is uploaded. Without the extension, it can load a JSONL export.

## Repository layout

| Folder | What it is |
|---|---|
| `extension/` | The Chrome extension (one for every site). `sites/youtube/` holds the YouTube-specific scripts; other sites get their own folder under `sites/`. `core/` holds code shared across sites (and with the dashboard). `dashboard_bridge.js` hands the dashboard your data. |
| `dashboard/` | The My Words website. `.github/workflows/dashboard.yml` publishes it to GitHub Pages whenever it changes on `main` (Pages source must be set to **GitHub Actions**). |

## Installation

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `extension` folder.
5. Open any YouTube video with subtitles.

## Keyboard shortcuts

| Key | Action |
|---|---|
| A | Previous line |
| S | Replay current line |
| D | Next line |
| Q | Toggle auto-pause after each line |

## Data sources

Definitions and the expression list are sourced from
[Wiktionary](https://en.wiktionary.org/). `extension/lists/de.json` is derived from
Wiktionary categories and is licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
