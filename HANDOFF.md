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

## Best finished by GPT in a real browser

Do these through a Claude Code session on the Mac, in this order. Keep to the
limits: this branch and the draft PR only; no merge, no deploy.

1. **Look at it.** `make preview`, open http://127.0.0.1:8000 at 1440x900, 1280x800 and 390x844. Nobody has seen it rendered yet.
2. **Passive log placement.** At 1440 wide the left margin is only ~120px, so the log is clamped to 200px and runs behind the content edge. Decide: keep the watermark overlap, shrink the font, or show it only from ~1600px. Check it isn't hidden behind the hero, which paints its own background.
3. **Boot and typing feel.** Lines currently appear every 220ms with no per-character typing. Add a typing effect if it feels flat (skip it under reduced motion).
4. **Panel styling.** Match the existing `.demo-window` look (traffic-light dots, title bar), tune colours, shadow and the open/close transition. Respect `prefers-reduced-motion`.
5. **Scan box on narrow screens.** The box is 60 columns on desktop and 44 under 600px. Check that it doesn't scroll sideways at 390px; tighten the columns if it does.
6. **CRT filter.** Tune scanline density, vignette and a faint glow. Keep it one overlay element with no `backdrop-filter`.
7. **Phone sheet.** On a real iPhone: the sheet sits above the keyboard (`visualViewport`), the chips row scrolls, the input doesn't zoom, the `>_` button clears the home indicator.
8. **Native caret blink.** Under reduced motion the caret still blinks (OS-controlled). A custom block cursor would fix it if that matters.
9. **Real-browser tests.** Port `tests/terminal/terminal.test.mjs` to Playwright and add what jsdom can't check: `elementFromPoint` over the log returns the page, no horizontal scroll at 390px, axe-core on the open panel, zero network requests during `scan`, Lighthouse delta.
10. **Bundle size.** Today, unminified and gzipped: entry 2.8 KB, shell plus commands 5.5 KB, scan 1.8 KB, CSS 1.9 KB. The plan's budgets are 4 KB and 15 KB, so keep polish inside them.

## Hub refresh: needs Joe first

These are content calls, so they wait for his word:

- **RasterLab on the hub.** Not on the site yet. Add it to `data/project-directory.yml` (Apps group) and the terminal config once it's public in the App Store.
- **Fortunes.** `terminal.config.json` reuses the hero's typed lines as placeholders. The plan says Joe writes his own.
- **One source for ⌘K and the terminal.** The palette still has its own list in `js/shell.js`. Moving both to `terminal.config.json` (or a shared JSON) removes the duplication.
- **josephmattiello.dev.** No DNS or redirect was touched. If it should redirect here, that's a registrar or Cloudflare change for Joe.
- **Cache busting.** `static-site/_headers` marks `*.js` immutable for a year (where Cloudflare applies it), so every script and stylesheet carries a `?v=` query. The terminal files use `?v=2`: on every change bump `VERSION` in `terminal.js`, the query in the `shell-tail` block of `index.html` (then run `scripts/sync-shell.py`) and the `commands.js?v=` import in `terminal/shell.js` together.
- **⌘K search** now lives in `js/shell.js` and works on every page; its list is still separate from `terminal.config.json`.
