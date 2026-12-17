# Handoff: terminal layer and hub refresh (branch `feat/terminal-layer`)

This branch adds the terminal layer from the website redesign plan to joemattiello.dev.
The logic is done and checked in jsdom. What's left is visual and interactive polish
that needs a real browser, best finished by GPT (Astra) through a Claude Code session
on Joe's Mac. Nothing here is deployed: only `master` deploys.

## What's on the branch

| File | What it does |
| --- | --- |
| `static-site/terminal/terminal.js` | Entry module and `<site-terminal>` element. Passive log, `>_` button, backtick and `~` toggle, CRT restore. Loads at idle. |
| `static-site/terminal/shell.js` | The open panel: dialog, output log, prompt, history, tab completion, Ctrl+L, Esc, phone bottom sheet. Loaded on first open. |
| `static-site/terminal/commands.js` | Command registry: help, clear, ls, cd, projects, open, resume, github, contact, hire, whoami, history, exit; hidden crt, scan/nmap, sudo, rm, jaguar, fortune. |
| `static-site/terminal/scan.js` | The playful "what you're leaking" view. Reads browser values locally, draws an nmap-style box, makes no request. Loaded on first `scan`. |
| `static-site/terminal/terminal.css` | Layers, passive log, panel, bottom sheet, CRT overlay, reduced motion. |
| `static-site/terminal.config.json` | Sections, projects, links, resume lines, whoami, fortunes. Facts copied from the page and `data/project-directory.yml`. |
| `static-site/index.html` | Two lines before `</body>`: the element and the module script. |
| `static-site/js/home.js` | "Open terminal" entry at the top of the ⌘K palette. |
| `tests/terminal/` | jsdom checks (`make test-terminal`). |

Choices that differ from the plan's build spec, on purpose:

- **Plain ES modules, no TypeScript or Vite.** The site is hand-written static HTML with no build step, so a bundler would be the only one in the repo. Same file split as the spec. If you want TS, compile to these same paths.
- **Sections come from config ids, not `data-term` attributes.** Nothing in `index.html` had to change besides the two lines.
- **The passive log sits at `z-index: -1`**, behind in-flow content and above the page background, so it reads as a watermark. It shows only where nothing is painted over it.
- **The panel has `data-clarity-mask`**, so Microsoft Clarity session replays don't record the scan output. Without it, "Nothing was sent" would not be true on this page.

## Real-browser polish (Dec 17)

Done and checked live in Chrome at 1440 and 500 wide:

- **Passive log placement.** The log shows only from 1704px wide, where the margin holds it. Narrower, the newest line peeks out of the `>_` button for about 2.6 s.
- **Boot typing.** Boot lines type out per character on the first visit of a session; other lines wait until boot ends. Skipped under reduced motion.
- **Panel styling.** Title bar with traffic-light dots like `.demo-window`, solid background, fade-and-lift open (instant under reduced motion), instant close.
- **Scan.** Adds canvas-id (local hash), storage-quota, pdf-viewer and automation rows; Chromium-only builds now report a browser name.
- **CRT.** Lighter scanlines; still one overlay, no `backdrop-filter`.
- **Bundle size.** Entry 3.5 KB gz, shell plus commands 5.8 KB, scan 2.4 KB, CSS 2.3 KB.

Still open:

- **Phone sheet on a real iPhone** (keyboard, chips, no zoom, home indicator).
- **Native caret** still blinks under reduced motion (OS-controlled).
- **Playwright tests** and axe-core on the open panel.
- **One source for ⌘K and the terminal.** The palette has richer entries than the config, so merging needs a content call.

## Hub refresh: needs Joe first

These are content calls, so they wait for his word:

- **RasterLab on the hub.** Not on the site yet. Add it to `data/project-directory.yml` (Apps group) and the terminal config once it's public in the App Store.
- **Fortunes.** `terminal.config.json` reuses the hero's typed lines as placeholders. The plan says Joe writes his own.
- **One source for ⌘K and the terminal.** The palette still has its own list in `js/shell.js`. Moving both to `terminal.config.json` (or a shared JSON) removes the duplication.
- **josephmattiello.dev.** No DNS or redirect was touched. If it should redirect here, that's a registrar or Cloudflare change for Joe.
- **Cache busting.** `static-site/_headers` marks `*.js` immutable for a year (where Cloudflare applies it), so every script and stylesheet carries a `?v=` query. The terminal files use `?v=2`: on every change bump `VERSION` in `terminal.js`, the query in the `shell-tail` block of `index.html` (then run `scripts/sync-shell.py`) and the `commands.js?v=` import in `terminal/shell.js` together.
- **⌘K search** now lives in `js/shell.js` and works on every page; its list is still separate from `terminal.config.json`.
