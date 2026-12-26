# Blog draft automation

A daily GitHub Action watches the project repos for releases and notable merged pull requests. For each new one it opens a draft pull request on this repo with a draft post. It never publishes. Publishing is one command you run after editing.

## What runs

`.github/workflows/blog-drafts.yml` runs `python3 scripts/blog_drafts.py scan` every day at 13:17 UTC, and on demand from the Actions tab.

For each source in `data/blog-sources.json` it reads:

- **Releases** published in the last 14 days. Drafts, prereleases and anything whose tag or name matches `skip_release_patterns` (daily, nightly, alpha, beta, rc, preview, testflight) are skipped. Commit, file and line counts come from the compare API against the previous stable tag.
- **Merged pull requests** from the last 14 days, when the source has `"pull_requests": true`. A PR counts if it has the `blog` label, or it was opened by someone in `pr_authors` and changed at least 2,000 lines. Bot PRs and anything labelled `no-blog` are skipped.

Each event becomes one branch, `blog-draft/<slug>`, with one commit that adds two files:

- `drafts/blog/<slug>/index.html`: the full post page, marked `noindex`, with a draft banner and an editor-notes box.
- `drafts/blog/<slug>/draft.json`: where it came from and the numbers it used.

Then it opens a **draft** pull request for that branch. At most three per run. The rest wait for the next run.

## Why a draft cannot publish

- Only `static-site/` is deployed. Drafts live in `drafts/`, and `scan` refuses to write anywhere else.
- The Pages workflow runs `python3 scripts/blog_drafts.py guard` before it deploys. If any page under `static-site/` still carries a draft marker, the deploy fails.
- The pull requests are opened as drafts. Merging one as is only adds files under `drafts/`.

## What is in a draft

Facts only, by default: a lead sentence built from the API numbers, then the release notes or PR description as written on GitHub, converted to HTML, then a link to the source. Nothing is invented. All text from GitHub is escaped, and only `http(s)` links become links.

The editor-notes box lists the source, the numbers, and the voice-lint result for the post text. It sits outside the post body and is dropped on publish.

### Optional: Claude writes the first pass

If the repo has an `ANTHROPIC_API_KEY` secret, the body is drafted by Claude from the same facts and notes, with `VOICE.md` as the style guide. The draft and its pull request say so. The result is voice-linted. A blocked result gets one retry with the findings, and after that the run falls back to the facts-only draft. Any API failure or refusal falls back the same way.

The model is `claude-opus-5-5`; set `BLOG_DRAFTS_MODEL` in the workflow to change it. The call opts into Anthropic's server-side refusal fallbacks, so a declined request can be answered by another Claude model.

Without the secret, nothing calls Claude and nothing is installed.

## Publishing a draft

1. Check out the pull request's branch.
2. Edit `drafts/blog/<slug>/index.html`: the headline, the dek and everything between `<!-- post-body:begin -->` and `<!-- post-body:end -->`. `make drafts-preview` serves it at `http://127.0.0.1:8001/drafts/blog/<slug>/`.
3. Run `python3 scripts/blog_drafts.py publish <slug>`.
4. Look at `git diff`, commit, push, mark the pull request ready and merge. The merge is what publishes.

`publish` rebuilds the page from `scripts/blog_templates/post.html` with your edits, without the banner, the notes or `noindex`. It writes `static-site/blog/<slug>/index.html`, adds the card to the top of `static-site/blog/index.html`, adds the post to `sitemap.xml` and `llms.txt`, points the previous post's footer at the new one, and deletes the draft.

It voice-lints the whole page first, the same way the Voice Lint workflow does, and stops on a BLOCK. `--force` overrides. The author box in the template has one em-dash, so a post under 250 words blocks on em-dash density by that alone.

Options: `--as <new-slug>` to publish under a different slug, `--date YYYY-MM-DD` to change the date.

The post uses the generic `og-card.png`. For a custom card, add `og.png` to the post folder and change the two image tags by hand.

To reject a draft, close its pull request. The event is not drafted again while a pull request for its branch exists, open or closed.

## GitHub links and hover cards

`scan` and `publish` link GitHub mentions in the post body: the first mention of each repo in `data/github-links.json`, every `#123` in the post's own repo, and the hash after "merge commit" or "merged as". To add a repo, add its name to that file. List public repos only.

For a post edited by hand after publishing, run `python3 scripts/github_links.py link`. The GitHub Links workflow fails a pull request that has unlinked mentions, or that links to a repo, pull request, issue or commit that isn't public.

Links to repos, pull requests and issues get a hover card. The Pages workflow writes the data to `static-site/blog/github.json` (not committed), and the page refreshes it from the GitHub API. For cards in a local preview, run `GH_TOKEN=$(gh auth token) python3 scripts/github_links.py cards` first. The refresh needs `https://api.github.com` in the Cloudflare rule's `connect-src` (`strict_rule` in `cloudflare-transform-rules.json`); without it, cards show the deploy-time data.

## Setup

One repo setting is required. Until it is on, the run pushes the branch and then fails with a message naming the setting:

- Settings → Actions → General → Workflow permissions → **Allow GitHub Actions to create and approve pull requests**.

Optional secrets:

- `ANTHROPIC_API_KEY`: turns on the Claude first pass.
- `BLOG_SOURCES_TOKEN`: a fine-grained token with read access to private source repos. `JoeMatt/iFly` is listed with `"enabled": false` and needs this token and `"enabled": true` to be scanned.

## Running it by hand

```sh
# See what it would draft. Writes drafts/blog/ in the working tree. No branch, no pull request.
GITHUB_TOKEN=$(gh auth token) python3 scripts/blog_drafts.py scan --dry-run

# One source, further back
GITHUB_TOKEN=$(gh auth token) python3 scripts/blog_drafts.py scan --dry-run --source virtual-jaguar --lookback-days 90

python3 scripts/blog_drafts.py guard
make test
```

The same dry run is available from the Actions tab: run **Blog Drafts** with `dry_run` checked, and the drafts come back as an artifact.

## Things to know

- Pull requests opened by the Actions token do not trigger other workflows. Voice Lint will not run on the bot's pull request until you push to it. The lint result is in the pull request body instead.
- GitHub pauses scheduled workflows on a public repo after 60 days without repo activity.
- The template's "About the author" box is copied from the Virtual Jaguar 3.0.0 post. Change it in `scripts/blog_templates/post.html` when it goes stale.
- The compare API lists at most 300 files. Past that, the draft gives the commit count and leaves out file and line counts.
- A changed blog index, sitemap or `llms.txt` layout can break `publish`. The tests run against the real files and fail on a pull request when that happens.

## Virtual Jaguar cross-posting

Publishing the blog regenerates /blog/jaguar.json from indexed articles tagged
`Atari Jaguar`. Drafts stay private until published. Virtual Jaguar imports the
full articles with original links on its next Pages build (scheduled every six
hours). Run `python3 scripts/jaguar_feed.py` to preview the generated feed locally.
