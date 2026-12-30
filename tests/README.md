# Lomb browser tests

Run from the repository root with Deno 2.9 and stable Google Chrome. On Linux,
put google-chrome on PATH. On Windows, use Chrome installed at C:/Program
Files/Google/Chrome/Application/chrome.exe. No package install, browser sign-in
or extension build is needed.

    deno run -A tests/run.js
    deno run -A tests/run.js reports
    deno run -A tests/run.js modes
    deno run -A tests/run.js dashboard
    deno run -A tests/run.js languages
    deno run -A tests/run.js flags

On builds with the public example, the runner also includes example (installed
extension), visitor (without the extension) and legacy (a saved word with
missing metadata). Use the area name as the last argument to run it alone. To
review another checkout, run from that checkout with the absolute path to this
runner. The current working directory supplies the app files.

The flags area starts the flag inbox (server/flag-inbox/worker.js) on this
computer with a database in memory, and loads a copy of the extension with that
address. It never contacts the real inbox. In the other
areas the user has answered no, and no test browser can resolve the real address.
The review area (the comment page, dashboard/review/) uses the same pretend inbox.

Use a trusted checkout. The command launches Chrome and runs the report reader
with local permissions. Each area gets a new temporary profile and downloads
folder. The browser loads extension/ over DevTools. The fixture intercepts watch
and dashboard requests and serves invented captions and local assets. A
generated tone plays unmuted in the player with Chrome output silenced. The
English caption element stands in for the player's own captions. Real YouTube
shortcuts, translation quality and appearance still need review.

Each area stops at its first failure. The other areas continue. The final list
gives the error and screenshot path in the system temp folder when a page was
available. Exit code 1 means at least one failure.

## Pull request checks

Lomb QA runs every tools/test_*.js script and the full browser suite on Ubuntu
when a pull request targeting main opens, reopens, becomes ready for review or
gets new commits. A new run cancels the previous run for that PR. The job has a
15-minute limit. Browser tests still run if a unit script fails.

For a failed browser run, open the Actions run and download browser-failures
under Artifacts within seven days. Only screenshots from failed areas with a
reachable page are included. Startup failures may have only a log. Set
LOMB_FAILURE_DIR to an existing folder to collect these PNGs locally.

## Add a check

Add a check to reports.js (flags, meaning, download and layout) or modes.js
(Chill, Standard, Hunt and suggestions). Use focus(page) before switching back
to an earlier tab so the failure screenshot shows it. For example, after opening
the dashboard as d in modes.js, insert this inside the language loop.

    focus(d);
    check(lang + " shows cards", await until(d,
      "document.querySelectorAll('.sug-card').length > 0"));

Use page.ev(expression) for an immediate read or click. Use until for a
condition that may take time. Pick levels from LombMyLevel.LEVELS in the popup.
Keep new example sentences fictional. Run the area, then the full suite. For an
independent area, export a function like reports, import it in run.js and add it
to areas. Each receives a popup after the initial language and level choices.
Check formatting and lint with deno fmt --check tests and deno lint tests.
