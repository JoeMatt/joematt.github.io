# Hidden Layout Previews Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build three unlinked pages, `/preview/bento/`, `/preview/tabs/` and `/preview/reel/`. Each one rearranges the live homepage's real content into a different layout.

**Architecture:** A shared ES module `static-site/preview/borrow.js` fetches `/`, parses it with `DOMParser`, copies the homepage's inline `<style>` and returns the nav, hero, glance and sections as nodes. Each layout page has a small module that arranges those nodes. A slide-over `<dialog>` panel is shared by bento and reel. A Ruby check script enforces the hiding rules.

**Tech Stack:** Plain HTML, CSS and ES modules served from `static-site/`. Ruby for the check script. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-08-layout-previews-design.md`

## Global Constraints

- `static-site/index.html`, `static-site/js/home.js` and every existing page stay unchanged.
- Every preview `index.html` has `<meta name="robots" content="noindex,nofollow">`.
- No preview URL appears in `sitemap.xml`, `llms.txt`, the nav, the footer or any other page.
- No inline `<script>` bodies, because of the CSP. Scripts are `<script type="module" src="…">` only. Inline `<style>` is allowed.
- Every word, number, quote and logo comes from the fetched homepage. Layout chrome (tab names, "see all N →", the badge) is the only new copy.
- Analytics: the homepage's Plausible and Clarity tags are commented out, so the previews load no analytics. This corrects the spec's line saying "same Plausible tag".
- Deep links: `#<section-id>` opens that section. `?for=hire` opens `experience`, `?for=oss` opens `projects`, `?for=consulting` opens `impact`.
- Section ids, in homepage order: `impact, projects, experience, press, testimonials, about, skills, opensource, faq, education, beyond`.
- Never commit `.claude/`, `content/projects/contributions/atari-jaguar-240p-test-suite.md` or `static-site/lab`.

## Review Focus

- **The homepage markup changes later** (a renamed class, a removed section). The previews must skip the missing section without throwing, and log the missing id with `console.warn`.
- **Hidden content.** `.reveal` elements stay invisible without `home.js`. `showAll()` must add `visible` to every `.reveal` in the borrowed content.
- **The repo search inside `#opensource`.** `/catalog/directory.js` needs `#project-menu` and the `#repo-*` controls in the DOM when it runs. Load it only after mounting, with the borrowed nav included.
- **Same-page hash links** (glance cards, "Timeline →") must open the panel or switch the tab. They must not jump to an empty anchor or reload.
- **Fetch failure or JavaScript off.** Show a short message with a link to `/`, never a blank page. A `<noscript>` line covers JavaScript being off.

---

### Task 1: Shared borrow layer and hiding check

**Files:**
- Create: `static-site/preview/borrow.js`
- Create: `static-site/preview/preview.css` (panel, badge, tile and tab styles, using the homepage CSS variables `--bg-card`, `--accent-green` and so on)
- Create: `scripts/check-previews.rb`
- Create: `static-site/preview/bento/index.html` (a shell that only mounts the badge and hero for now, so the check has something to run against)

**Interfaces:**
- Produces, all exported from `borrow.js`:
  - `SECTION_IDS: string[]`, the ids listed in Global Constraints.
  - `loadHome(): Promise<{nav: Element, hero: Element, glance: Element, sections: Record<string, Element>, titles: Record<string, string>}>`. It fetches `/`, appends the homepage's `<style>` text to `document.head`, and clones each `<section id>`. A missing id is left out and warned about. `titles[id]` is the section's `h2` text.
  - `showAll(root: Element): void` adds `visible` to every `.reveal`.
  - `routeFromUrl(): string | null` returns a section id from the hash or `?for=`, using the mapping in Global Constraints.
  - `createPanel(home): {open(id: string): void, close(): void}` builds a `<dialog class="pv-panel">` holding a clone of `home.sections[id]`. Opening sets `location.hash` with `history.replaceState`, and closing clears it. Esc and a backdrop click close it.
  - `interceptHashLinks(root: Element, onSection: (id: string) => void): void` catches clicks on `a[href^="#"]` whose target is in `SECTION_IDS` and calls `onSection` with `preventDefault`.
  - `addBadge(current: 'bento' | 'tabs' | 'reel'): void` adds a fixed bottom-left pill reading "Preview · A/B/C". It links to the other two layouts and to `/`.
  - `loadCatalog(): void` appends `/catalog/directory.css` and `/catalog/directory.js` once.
  - `failMessage(err: Error): void` replaces `<main>` with a message and a link to `/`.

- [ ] **Step 1: Write `scripts/check-previews.rb`**
  - It globs `static-site/preview/*/index.html`.
  - It fails, with the file name, if any of these holds:
    - a file has no `noindex` meta tag;
    - a file contains `<script>` without `src=`;
    - a file has no `<noscript>`;
    - `static-site/sitemap.xml` or `static-site/llms.txt` contains `/preview/`;
    - any non-preview `.html` under `static-site/` contains `/preview/`.
  - It prints `previews ok (N pages)` on success.
- [ ] **Step 2: Run `ruby scripts/check-previews.rb`.** Expected: FAIL, "no preview pages", because none exist yet. Make zero pages a failure.
- [ ] **Step 3: Implement `borrow.js` and `preview.css` to the interfaces above. Add the bento shell `index.html`.**
  - The shell has the noindex meta tag, `<main id="pv">`, `<noscript>`, and `<script type="module" src="./bento.js">`.
  - `bento.js` only calls `loadHome`, mounts the hero and calls `addBadge('bento')` for now.
- [ ] **Step 4: Run `ruby scripts/check-previews.rb`.** Expected: `previews ok (1 pages)`.
- [ ] **Step 5: Smoke test.** With `make preview` running, open `http://127.0.0.1:8000/preview/bento/`. Expected: the hero renders in the site's fonts and colors, the badge shows, and the console has no errors.
- [ ] **Step 6: Commit** `static-site/preview/ scripts/check-previews.rb` as "preview: shared borrow layer".

### Task 2: Layout A, bento

**Files:**
- Modify: `static-site/preview/bento/index.html`
- Create: `static-site/preview/bento/bento.js`
- Create: `static-site/preview/bento/bento.css`

**Interfaces:** consumes every export from Task 1.

- [ ] **Step 1: Build the first screen as a CSS grid.**
  - A pitch tile, built from the borrowed hero's `h1`, `.hero-subtitle`, `.hero-badge` and its CTA stack. The empty `#typed` tagline is hidden.
  - A pillars row with the labels Mobile, Open source, Performance, DevOps and Leadership. This row is the only new copy, and it comes from the approved pitch.
  - The borrowed `.glance-card` tiles, reused as they are.
  - One `.testimonial-card` from `#testimonials`: the first one whose text names Wayfair, otherwise the first card.
  - An employer strip from the `.press-logo` or `.timeline-header` images in `#experience`.
  - Every tile links to a section id, and `interceptHashLinks` routes those links to `panel.open`.
- [ ] **Step 2: Open the route on load.** If `routeFromUrl()` returns an id, open the panel on that section.
- [ ] **Step 3: Run the check script, then smoke test at 1440×900 and 375×812.**
  - The pitch, pillars and at least 4 tiles sit above the fold on desktop.
  - `?for=hire` opens Experience.
  - `#press` opens Press.
  - Esc closes the panel.
  - Repo search works inside the Open source panel.
  - The console is clean.
- [ ] **Step 4: Commit** as "preview: bento layout".

### Task 3: Layout B, tabs

**Files:**
- Create: `static-site/preview/tabs/index.html`, `tabs.js` and `tabs.css`

**Interfaces:** consumes `loadHome`, `showAll`, `routeFromUrl`, `interceptHashLinks`, `addBadge`, `loadCatalog` and `failMessage`. No panel.

- [ ] **Step 1: Build a compact hero, then a sticky `role="tablist"`.**
  - The tabs map to sections as follows:
    - Overview: `glance` and `testimonials`
    - Experience: `experience` and `education`
    - Projects: `projects`
    - Open source: `opensource` and `skills`
    - Press: `press`
    - Hire: `impact` and `faq`
  - `about` and `beyond` go under Overview.
  - Only the active tab's sections are shown. Arrow keys move between tabs.
- [ ] **Step 2: Wire the URL.** `routeFromUrl()` and hash links pick the tab that holds that section. Switching tabs updates the hash with `replaceState`.
- [ ] **Step 3: Run the check script and smoke test at both sizes.**
  - `?for=hire` lands on Experience.
  - Glance-card links switch tabs.
  - The console is clean.
- [ ] **Step 4: Commit** as "preview: tabs layout".

### Task 4: Layout C, highlight reel

**Files:**
- Create: `static-site/preview/reel/index.html`, `reel.js` and `reel.css`

**Interfaces:** consumes every Task 1 export, including `createPanel`.

- [ ] **Step 1: Mount the hero and every section in homepage order. Trim each section to its first 3 items.**
  - Item selectors:
    - `impact`: `.case-study`
    - `press`: `.press-item`
    - `testimonials`: `.testimonial-card`
    - `opensource`: `.oss-item`
    - `faq`: `.faq-item`
    - `skills`: `.skill-group`
    - `about`: `.stat-card`
    - `experience`: `.timeline-item`, or the element that holds `.timeline-header`
    - `projects`: the element that holds `.project-links`
  - A section with 3 or fewer items isn't trimmed.
  - The trimmed copy gets a "see all N →" link that opens the full, untrimmed section in the panel.
- [ ] **Step 2: Run the check script and smoke test at both sizes.**
  - The page is no taller than 8 screens at 1440×900. Measure it with `document.documentElement.scrollHeight / innerHeight`.
  - "See all" opens the full section.
  - The console is clean.
- [ ] **Step 3: Commit** as "preview: highlight reel layout".

### Task 5: Ship

- [ ] **Step 1: Verify.**
  - `git diff master --stat -- static-site/index.html static-site/js/home.js static-site/sitemap.xml` is empty.
  - `ruby scripts/check-previews.rb` passes.
- [ ] **Step 2: Push the branch** `layout-previews` (cut from `master`). Open a pull request against `JoeMatt/joematt.github.io` `master` listing the three URLs. Don't merge without Joe's go-ahead.
