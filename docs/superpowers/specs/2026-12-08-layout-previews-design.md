# Hidden layout previews: design

## Why
The homepage is about 31 screens with every section open. Joe wants to compare three alternative layouts on the real site before deciding anything. The live homepage stays exactly as it is. The pitch every layout has to land in the first screen: top-tier developer, architect and project manager across mobile, open source, high performance and devops.

## Goals
- Three unlinked pages on the live site: `/preview/bento/`, `/preview/tabs/`, `/preview/reel/`.
- Each one uses the real, current homepage content and the existing look (dark theme, mono type, neon accents).
- Each one is good enough to judge on desktop and on mobile.

## Non-goals
- Changing `static-site/index.html`, `home.js`, or any current page.
- Moving content into a data file. That happens later, and only if a layout wins.
- Polish beyond what's needed to judge the layout.

## Anti-goals
- Search engines indexing the previews, or the previews showing up in the sitemap, the nav or the footer.
- Content that differs from the homepage, such as invented quotes, titles or numbers.

## Approaches considered
1. **Borrow from the live page (chosen).** Each preview fetches `/`, parses it, and rearranges the real sections. No duplicated content, so the previews always stay current. Trade-off: the previews need JavaScript and depend on the homepage's markup (section ids, card classes).
2. **Data file first.** Move all content into `data/site.yml` and generate every page from it. This is the right long-term setup, but it's a large project that would rebuild the homepage. Deferred until a layout wins.
3. **Copy by hand.** Fast, but it goes stale immediately. Rejected.

## Design
- **Files**
  - `static-site/preview/borrow.js`: shared code. It fetches `/`, copies the homepage's inline `<style>` and fonts into the page, and exposes the hero, the glance cards and each section (`#impact`, `#projects`, `#experience`, `#press`, `#testimonials`, `#about`, `#skills`, `#opensource`, `#faq`, `#education`, `#beyond`) as cloned nodes.
  - `static-site/preview/preview.css`: shared panel and tile styles.
  - One `index.html` per layout, each with a small layout script. All scripts are external files, as the CSP requires.
- **Every preview page**
  - Has `<meta name="robots" content="noindex,nofollow">` and is left out of `sitemap.xml`.
  - Carries a small "Preview · layout A/B/C" badge that links to the other two layouts and to the live homepage.
  - Does not load `home.js`. It uses the same Plausible tag, so visits stay countable, and adds no Clarity.
- **A · Bento** (the recommended direction)
  - The first screen is a tile grid: the pitch with the five pillars (Mobile, Open source, Performance, DevOps, Leadership), then one tile per big project and employer logos from the existing markup.
  - Then one recommendation, built from the existing testimonial cards, and an impact tile.
  - Each tile opens its full section in a slide-over panel (`<dialog>`).
  - Panels get their own links (`#experience` and so on, plus `?for=hire` opening Experience), borrowed from B.
- **B · Tabs**
  - A compact hero above a sticky tab bar: Overview, Experience, Projects, Open source, Press, Hire.
  - One section group shows at a time. The hash and `?for=` choose the tab.
- **C · Highlight reel**
  - One scrolling page. Each section shows only its first 3 items, then a "see all N →" link that opens the full section in the same panel as A.
- **If the fetch fails**, the page shows a short message linking to the homepage.

## Left to the builder
- How each section's items are picked for the tiles and the reel truncation, read from the actual card classes in `index.html`.
- Tile sizes and breakpoints.
- Which recommendation is featured.

## Shipping
A branch and a pull request against `master`. Merging deploys the hidden pages live, and only happens on Joe's go-ahead.
