# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Part of `personal-os`

This repo is a satellite of `personal-os` at `~/Workspace/personal-os`. A fresh agent session here should read `personal-os/AGENTS.md` first for shared conventions:

- **`VOICE.md`** — voice rules. **Mandatory** for blog posts. There's also a `VOICE.md` at the root of this repo that mirrors the central one — keep them in sync; the central copy in `personal-os` is the source of truth.
- **`decisions/`** — cross-repo MADR-numbered ADRs.
- **`journal/`** — daily orchestration log; touch entries when shipping a blog post.
- **`INBOX.md`** — things-to-act-on across all projects.
- **`wiki/projects-index.md`** — registry of every active repo.

Don't edit `personal-os/raw/` from a satellite — that's the central drop-zone, one-way.

## Project Overview

The live portfolio and blog are maintained in `static-site/`. Run `make preview` for a local copy. The Pages workflow refreshes the project directory and publishes this tree to `gh-pages`.

## Architecture

- Every page shares one shell: the animated background, top nav, ⌘K search and terminal. The nav lives in `static-site/index.html` between `<!-- site-shell -->` markers; edit it there, then run `python3 scripts/sync-shell.py` to copy it into every other page (the Pages workflow also runs it). Shared styles are in `static-site/css/shell.css`.
- `static-site/js/shell.js` handles in-site navigation: links to other pages of the site swap `#page` in place so the background keeps running, with real URLs and full HTML pages for direct loads. Page scripts register a mount function (`(window.__pages ||= {}).name = function (signal) {...}`) and carry `data-mount="name"` on their `<script>` tag; tie every window or document listener and timer to that signal. Bump the `?v=` query on any script or stylesheet you change, because `_headers` caches them for a year.
- `static-site/js/trace.js` draws the visitor trace on the home page: a dim map in wide gutters and a compact button on smaller screens. Hover previews the panel, pinning reveals the address. The shared probes read /cdn-cgi/trace and HEAD /trace.txt (same-origin, no-store response headers added by Cloudflare). Fingerprinting uses FingerprintJS 5.3.0 (MIT), self-hosted in `static-site/js/vendor/` with its usage ping off (`monitoring: false`). Keep both rules: no other network calls, no storage. `static-site/security/` is the fuller self-check built on the same probes; its only extra request is the Pwned Passwords range lookup (5-character SHA-1 prefix, also in connect-src).
- Blog posts live in `static-site/blog/<slug>/index.html`. Edit the HTML directly.
- GitHub links in posts: `scripts/github_links.py link` links repo names (`data/github-links.json`), `#123` and merge commits in post bodies. New drafts and `publish` run it. After editing a post by hand, run it yourself; the GitHub Links workflow fails on unlinked mentions and 404s. Hover cards are `static-site/js/github-cards.js`, fed by `blog/github.json`, which the Pages workflow writes.
- Featured project groups live in `data/project-directory.yml`. Run `ruby scripts/project-directory.rb` to refresh the directory.
- The Hugo project uses `content/`, `layouts/` and the theme submodules in `themes/`. Run `make serve` for its development server.

- **OG images**: 1200x630 cards live under `static-site/blog/<slug>/`; `og:image` and `twitter:image` both reference the same file.
- **Cloudflare**: `cloudflare-transform-rules.json` and `MIGRATION.md` document the Mozilla Observatory C → A migration path that's pending.

## Blog draft automation

`.github/workflows/blog-drafts.yml` runs `scripts/blog_drafts.py scan` daily. It opens one draft PR per new release or notable merged PR in the repos listed in `data/blog-sources.json`, with a draft under `drafts/blog/<slug>/`. Drafts never deploy: only `static-site/` is published, and the Pages workflow runs `blog_drafts.py guard` first. Promote a reviewed draft with `python3 scripts/blog_drafts.py publish <slug>`. Details in `docs/blog-automation.md`. Tests: `make test`.

## Hard rules

- **Voice-lint every blog post before commit.** Joe's commit messages reference voice-lint stats (`5 em-dashes / 2786 words, stddev 11.3, 0 violations`) — that's the standard. Use the `voice-check` skill in `personal-os/.claude/skills/voice-check/`.
- **Verify facts before drafting.** Pull actual release data, PR numbers, line counts, and game names from the source repos. Don't invent.
- **Diagnostic before fix.** When writing about a bug fix in a post, the broken behavior gets a paragraph and the fix gets a sentence — see `personal-os/VOICE.md` Sample 2.
- **Never publish hashtag spam.** Tweet drafts in `content/<slug>/x.md` should have at most 1–2 highly relevant tags or none.

## Common edits

- Adding a new blog post: usually a new dir under `static-site/blog/<slug>/index.html` for the body and `<slug>/og.png` for the card. Update `static-site/blog/index.html` (the index page) to list it.
- Tweaking voice rules: edit `personal-os/VOICE.md` (canonical) and copy to this repo's `VOICE.md` to keep them aligned.
