"""Tests for scripts/blog_drafts.py.

Run from the repo root:

    python3 -m unittest discover -s tests -v

No network. GitHub is a fake that serves REST-shaped fixtures, and the git
flow runs against a throwaway repo with a local bare remote. The repos and
releases in the fixtures are made up.
"""

from __future__ import annotations

import datetime as dt
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import os
import types
import unittest
from pathlib import Path
from unittest import mock

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "scripts"))

import blog_drafts as bd  # noqa: E402

NOW = dt.datetime(2026, 12, 16, 12, 0, tzinfo=dt.timezone.utc)

# What a GitHub Actions runner sets. The script reads these, so the tests must not inherit them.
RUNNER_ENV = ("GITHUB_REPOSITORY", "GITHUB_ACTIONS", "GITHUB_STEP_SUMMARY", "GITHUB_TOKEN", "GH_TOKEN",
              "ANTHROPIC_API_KEY", "BLOG_SOURCES_TOKEN", "BLOG_DRAFTS_MODEL")


def setUpModule():
    patcher = mock.patch.dict(os.environ)
    patcher.start()
    for name in RUNNER_ENV:
        os.environ.pop(name, None)
    unittest.addModuleCleanup(patcher.stop)
SITE = "example/site"

CONFIG = {
    "site_repo": SITE,
    "base_branch": "master",
    "lookback_days": 14,
    "max_drafts_per_run": 3,
    "pr_authors": ["Maintainer"],
    "skip_release_patterns": ["nightly", "alpha", "beta", "\\brc\\d*\\b"],
    "pull_request_defaults": {"labels": ["blog"], "skip_labels": ["no-blog"], "min_changed_lines": 2000},
    "sources": [
        {"repo": "example/core", "name": "Example Core", "slug": "example-core",
         "tags": ["Open Source", "R&D"], "releases": True, "pull_requests": True},
    ],
}

NOTES = """## What's Changed
* Boot the CD image without a BIOS by @Maintainer in https://github.com/example/core/pull/40
* Fix `blitter_exec` overdraw <script>alert(1)</script>, see #38

**Full Changelog**: https://github.com/example/core/compare/v1.9.0...v2.0.0
"""


def release(tag, published, **extra):
    return {"tag_name": tag, "name": tag, "draft": False, "prerelease": False,
            "published_at": published, "html_url": f"https://github.com/example/core/releases/tag/{tag}",
            "body": NOTES, **extra}


def pull(number, title, merged, login="Maintainer", labels=(), kind="User"):
    return {"number": number, "title": title, "merged_at": merged,
            "user": {"login": login, "type": kind},
            "labels": [{"name": name} for name in labels],
            "html_url": f"https://github.com/example/core/pull/{number}",
            "merge_commit_sha": "0123456789abcdef0123456789abcdef01234567",
            "body": f"Body of #{number}."}


RELEASES = [
    release("v2.1.0-rc1", "2026-12-15T10:00:00Z", prerelease=True),
    release("nightly-2026-12-14", "2026-12-14T10:00:00Z"),
    release("v2.0.0", "2026-12-10T10:00:00Z"),
    release("v1.9.0", "2026-10-01T10:00:00Z"),
]
COMPARE = {"total_commits": 42, "html_url": "https://github.com/example/core/compare/v1.9.0...v2.0.0",
           "files": [{"additions": 1000, "deletions": 20}, {"additions": 234, "deletions": 1}]}
PULLS = [
    pull(50, "Rewrite the DSP core", "2026-12-12T09:00:00Z"),
    pull(51, "Typo fix", "2026-12-12T09:00:00Z"),
    pull(52, "Small but worth a post", "2026-12-11T09:00:00Z", labels=["Blog"]),
    pull(53, "Huge but private", "2026-12-11T09:00:00Z", labels=["no-blog"]),
    pull(54, "Dependency bump", "2026-12-11T09:00:00Z", login="dependabot[bot]", kind="Bot"),
    pull(55, "Drive-by from someone else", "2026-12-11T09:00:00Z", login="stranger"),
    pull(56, "Closed without merging", None),
    pull(57, "Old rewrite", "2026-09-01T09:00:00Z"),
]
PULL_SIZES = {50: (3000, 900), 51: (1, 1), 52: (10, 2), 53: (9000, 9000), 57: (5000, 5000)}


class FakeGitHub:
    def __init__(self, routes=None, post_error=None):
        self.routes = dict(routes or {})
        self.post_error = post_error
        self.gets = []
        self.posts = []

    def get(self, path, params=None, token=None):
        self.gets.append((path, params, token))
        if path not in self.routes:
            raise bd.GitHubError(404, path, "Not Found")
        value = self.routes[path]
        if isinstance(value, Exception):
            raise value
        return value

    def post(self, path, payload, token=None):
        self.posts.append((path, payload))
        if self.post_error:
            raise self.post_error
        return {"number": 7, "html_url": f"https://github.com/{SITE}/pull/7"}


class PagedGitHub(FakeGitHub):
    """Serves list routes one page at a time, the way the real API does."""

    def get(self, path, params=None, token=None):
        value = super().get(path, params, token)
        if isinstance(value, list) and params and "page" in params:
            size = params["per_page"]
            start = (params["page"] - 1) * size
            return value[start:start + size]
        return value


def standard_routes():
    routes = {
        "/repos/example/core/releases": RELEASES,
        "/repos/example/core/compare/v1.9.0...v2.0.0": COMPARE,
        "/repos/example/core/pulls": PULLS,
        f"/repos/{SITE}/pulls": [],
    }
    for number, (additions, deletions) in PULL_SIZES.items():
        routes[f"/repos/example/core/pulls/{number}"] = {
            "additions": additions, "deletions": deletions, "changed_files": 12, "commits": 5}
    return routes


def quiet():
    return bd.Log(stream=io.StringIO())


def tree(folder: Path) -> dict:
    return {str(p.relative_to(folder)): p.read_bytes() for p in sorted(folder.rglob("*")) if p.is_file()}


class RootCase(unittest.TestCase):
    """A scratch copy of the parts of the repo the script touches."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "site"
        for relative in ("scripts/blog_templates", "static-site/blog"):
            shutil.copytree(REPO / relative, self.root / relative)
        for relative in ("scripts/voice-lint.py", "VOICE.md", "static-site/sitemap.xml", "static-site/llms.txt"):
            (self.root / relative).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(REPO / relative, self.root / relative)
        self.addCleanup(self.tmp.cleanup)

    def scan(self, gh=None, **kwargs):
        gh = gh or FakeGitHub(standard_routes())
        kwargs.setdefault("dry_run", True)
        kwargs.setdefault("prose", "facts")
        log = quiet()
        status = bd.run_scan(self.root, CONFIG, gh, now=NOW, log=log, **kwargs)
        return status, gh, log

    def drafts(self):
        folder = self.root / bd.DRAFTS_DIR
        return sorted(p.name for p in folder.iterdir()) if folder.exists() else []


class HelperTests(unittest.TestCase):
    def test_jaguar_project_link(self):
        def article(slug, body):
            page = bd.render_page(REPO, slug=slug, title_html="Release", dek_html="New build",
                                  date="2026-12-21", tags=["Atari Jaguar"], body_html=body, draft=False)
            return page.split('<article class="body">')[1].split('<div class="section-rule">')[0]

        link = 'href="https://virtualjaguar.org/"'
        self.assertIn(link, article("virtual-jaguar-pr-42", "<p>Debugging</p>"))
        self.assertNotIn(link, article("jaguar-240p", "<p>Test suite</p>"))
        self.assertEqual(article("virtual-jaguar-4", f'<p><a {link}>Site</a></p>').count(link), 1)
        self.assertIn(link, article("gpu-traces", '<a href="https://github.com/libretro/virtualjaguar-libretro/pull/1">PR</a>'))


    def test_version_slug_matches_existing_post_slugs(self):
        self.assertEqual(bd.version_slug("v3.0.0"), "3-0-0")
        self.assertEqual(bd.version_slug("3.4.0"), "3-4-0")
        self.assertEqual(bd.version_slug("release/2026.12"), "release-2026-12")
        self.assertEqual(bd.version_slug("v"), "v")

    def test_stable_release_filter(self):
        patterns = CONFIG["skip_release_patterns"]
        self.assertTrue(bd.is_stable_release(RELEASES[2], patterns))
        self.assertFalse(bd.is_stable_release(RELEASES[0], patterns))
        self.assertFalse(bd.is_stable_release(RELEASES[1], patterns))
        self.assertFalse(bd.is_stable_release(release("v3", "2026-12-01T00:00:00Z", draft=True), patterns))
        self.assertFalse(bd.is_stable_release(release("v3.0.0-rc2", "2026-12-01T00:00:00Z"), patterns))
        self.assertFalse(bd.is_stable_release(release("v3", "2026-12-01T00:00:00Z", name="Beta 3"), patterns))

    def test_real_config_loads(self):
        config = bd.load_config(REPO)
        slugs = [source["slug"] for source in config["sources"]]
        self.assertIn("virtual-jaguar", slugs)
        for source in config["sources"]:
            self.assertRegex(source["repo"], r"^[\w.-]+/[\w.-]+$")

    def test_template_has_only_known_placeholders(self):
        template = (REPO / bd.TEMPLATE_PATH).read_text(encoding="utf-8")
        names = set(bd.re.findall(r"\{\{(\w+)\}\}", template))
        self.assertEqual(names, {
            "robots", "draft_meta", "draft_banner", "title_attr", "title_html", "title_json", "dek_attr",
            "dek_html", "slug", "date", "read_minutes", "meta_tags", "tag_spans", "body", "previous_link"})


class EventTests(unittest.TestCase):
    def collect(self, routes=None, config=CONFIG):
        gh = FakeGitHub(routes or standard_routes())
        log = quiet()
        events, failed = bd.collect_events(config, gh, NOW, 14, log)
        return events, failed, gh, log

    def test_release_inside_window_with_compare_facts(self):
        events, failed, _, _ = self.collect()
        releases = [event for event in events if event.kind == "release"]
        self.assertEqual([event.tag for event in releases], ["v2.0.0"])
        event = releases[0]
        self.assertEqual(event.slug, "example-core-2-0-0")
        self.assertEqual(event.title, "Example Core v2.0.0")
        self.assertEqual(event.date, "2026-12-10")
        self.assertEqual(event.facts, {"previous_tag": "v1.9.0", "commits": 42, "files": 2,
                                       "additions": 1234, "deletions": 21,
                                       "compare_url": COMPARE["html_url"]})
        self.assertEqual(failed, 0)
        self.assertEqual(events[0].kind, "release", "releases come before pull requests")

    def test_truncated_compare_omits_line_counts(self):
        routes = standard_routes()
        routes["/repos/example/core/compare/v1.9.0...v2.0.0"] = {
            "total_commits": 900, "files": [{"additions": 1, "deletions": 1}] * bd.COMPARE_FILE_LIMIT}
        events, _, _, _ = self.collect(routes)
        facts = events[0].facts
        self.assertEqual(facts["commits"], 900)
        self.assertNotIn("files", facts)
        self.assertNotIn("additions", facts)
        self.assertEqual(bd.facts_dek(events[0]), "900 commits since v1.9.0.")

    def test_compare_failure_keeps_the_release(self):
        routes = standard_routes()
        del routes["/repos/example/core/compare/v1.9.0...v2.0.0"]
        events, failed, _, log = self.collect(routes)
        self.assertEqual(events[0].facts, {"previous_tag": "v1.9.0"})
        self.assertEqual(failed, 0)
        self.assertTrue(any("could not compare" in w for w in log.warnings))
        self.assertEqual(bd.facts_dek(events[0]), "Example Core v2.0.0, released 2026-12-10.")

    def test_notable_pull_requests(self):
        events, _, _, _ = self.collect()
        pulls = {event.number: event for event in events if event.kind == "pull_request"}
        self.assertEqual(sorted(pulls), [50, 52], "big by the author, or labelled blog; nothing else")
        self.assertEqual(pulls[50].slug, "example-core-pr-50")
        self.assertEqual(pulls[50].facts["additions"], 3000)
        self.assertEqual(pulls[50].facts["merge_commit"][:7], "0123456")

    def test_blog_label_picks_a_pull_request_from_any_author(self):
        routes = standard_routes()
        routes["/repos/example/core/pulls"] = PULLS + [
            pull(58, "Contributor work worth a post", "2026-12-13T09:00:00Z",
                 login="stranger", labels=["blog"]),
            pull(59, "Contributor work marked private", "2026-12-13T09:00:00Z",
                 login="stranger", labels=["blog", "no-blog"]),
        ]
        routes["/repos/example/core/pulls/58"] = {
            "additions": 4, "deletions": 1, "changed_files": 1, "commits": 1}
        events, _, gh, _ = self.collect(routes)
        numbers = sorted(event.number for event in events if event.kind == "pull_request")
        self.assertEqual(numbers, [50, 52, 58])
        fetched = [path for path, _, _ in gh.gets]
        self.assertNotIn("/repos/example/core/pulls/55", fetched, "size never counts for a stranger")

    def test_pull_requests_are_read_past_the_first_page(self):
        busy = [dict(pull(1000 + n, "Closed unmerged", None), updated_at="2026-12-15T09:00:00Z")
                for n in range(bd.PAGE_SIZE)]
        wanted = dict(pull(50, "Rewrite the DSP core", "2026-12-12T09:00:00Z"),
                      updated_at="2026-12-12T09:00:00Z")
        old = [dict(pull(2000 + n, "Old", "2026-09-01T09:00:00Z"), updated_at="2026-09-01T09:00:00Z")
               for n in range(bd.PAGE_SIZE * 2)]
        routes = standard_routes()
        routes["/repos/example/core/pulls"] = busy + [wanted] + old
        gh = PagedGitHub(routes)
        events, failed = bd.collect_events(CONFIG, gh, NOW, 14, quiet())
        self.assertEqual(failed, 0)
        self.assertEqual([e.number for e in events if e.kind == "pull_request"], [50])
        pages = [params["page"] for path, params, _ in gh.gets if path == "/repos/example/core/pulls"]
        self.assertEqual(pages, [1, 2], "stops at the first page that ends before the window")

    def test_releases_are_read_past_a_page_of_nightlies(self):
        nightlies = [release(f"nightly-{n}", "2026-12-15T10:00:00Z", prerelease=True)
                     for n in range(bd.PAGE_SIZE)]
        routes = standard_routes()
        routes["/repos/example/core/releases"] = nightlies + RELEASES
        gh = PagedGitHub(routes)
        events, _ = bd.collect_events(CONFIG, gh, NOW, 14, quiet())
        releases = [e for e in events if e.kind == "release"]
        self.assertEqual([e.tag for e in releases], ["v2.0.0"])
        self.assertEqual(releases[0].facts["previous_tag"], "v1.9.0")

    def test_listing_stops_at_the_page_limit_with_a_warning(self):
        nightlies = [release(f"nightly-{n}", "2026-12-15T10:00:00Z", prerelease=True)
                     for n in range(bd.PAGE_SIZE * 3)]
        routes = standard_routes()
        routes["/repos/example/core/releases"] = nightlies
        gh = PagedGitHub(routes)
        log = quiet()
        with mock.patch.object(bd, "MAX_PAGES", 2):
            events, failed = bd.collect_events(CONFIG, gh, NOW, 14, log)
        self.assertEqual(failed, 0)
        self.assertFalse([e for e in events if e.kind == "release"])
        self.assertTrue(any("stopped after 2 pages" in w for w in log.warnings))
        pages = [params["page"] for path, params, _ in gh.gets if path == "/repos/example/core/releases"]
        self.assertEqual(pages, [1, 2])

    def test_pull_requests_off_by_default(self):
        config = json.loads(json.dumps(CONFIG))
        del config["sources"][0]["pull_requests"]
        events, _, gh, _ = self.collect(config=config)
        self.assertTrue(all(event.kind == "release" for event in events))
        self.assertNotIn("/repos/example/core/pulls", [path for path, _, _ in gh.gets])

    def test_failing_source_does_not_block_the_others(self):
        config = json.loads(json.dumps(CONFIG))
        config["sources"].insert(0, {"repo": "example/gone", "name": "Gone", "slug": "gone"})
        events, failed, _, log = self.collect(config=config)
        self.assertEqual(failed, 1)
        self.assertTrue(events)
        self.assertTrue(any("example/gone" in w for w in log.warnings))

    def test_private_source_needs_its_token(self):
        config = json.loads(json.dumps(CONFIG))
        config["sources"] = [{"repo": "example/private", "name": "Private", "slug": "private",
                              "token_env": "BLOG_DRAFTS_TEST_TOKEN_THAT_IS_NOT_SET"}]
        events, failed, gh, log = self.collect(config=config)
        self.assertEqual((events, failed, gh.gets), ([], 0, []))
        self.assertTrue(any("is not set" in w for w in log.warnings))

    def test_disabled_source_is_ignored(self):
        config = json.loads(json.dumps(CONFIG))
        config["sources"][0]["enabled"] = False
        events, _, gh, _ = self.collect(config=config)
        self.assertEqual((events, gh.gets), ([], []))


class MarkdownTests(unittest.TestCase):
    def test_notes_are_escaped(self):
        out = bd.md_to_html('<script>alert(1)</script> <img src=x onerror=alert(1)> "q" & <b>bold</b>')
        self.assertNotIn("<script", out)
        self.assertNotIn("<img", out)
        self.assertNotIn("<b>", out)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", out)
        self.assertIn("&amp;", out)

    def test_only_http_links_become_anchors(self):
        out = bd.md_to_html("[x](javascript:alert(1)) [ok](https://example.com/a?b=1&c=2)")
        self.assertNotIn('href="javascript', out)
        self.assertIn('<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener">ok</a>', out)

    def test_attribute_breakout_is_escaped(self):
        out = bd.md_to_html('[t](https://example.com/"onmouseover="x) https://example.com/"><svg>')
        self.assertNotIn('"onmouseover', out)
        self.assertNotIn("<svg", out)

    def test_github_release_notes_shape(self):
        out = bd.md_to_html(NOTES, "example/core")
        self.assertIn("<h2>What's Changed</h2>", out)
        self.assertIn('<a href="https://github.com/example/core/pull/40" target="_blank" rel="noopener">#40</a>', out)
        self.assertIn('<a href="https://github.com/example/core/issues/38" target="_blank" rel="noopener">#38</a>', out)
        self.assertIn("<code>blitter_exec</code>", out)
        self.assertIn("<strong>Full Changelog</strong>", out)
        self.assertIn(">v1.9.0...v2.0.0</a>", out)
        self.assertEqual(out.count("<li>"), 2)

    def test_blocks(self):
        out = bd.md_to_html("# Title\n\n### Sub\n\n1. one\n2. two\n   more\n\n> quote *here*\n\n"
                            "```c\nif (a < b) {}\n```\n\n---\n\n- [x] done\n\npara one\nstill one\n"
                            "<!-- hidden -->\n![shot](https://example.com/a.png)")
        self.assertIn("<h2>Title</h2>", out)
        self.assertIn("<h3>Sub</h3>", out)
        self.assertIn("<ol>\n    <li>one</li>\n    <li>two more</li>\n</ol>", out)
        self.assertIn("<blockquote><p>quote <em>here</em></p></blockquote>", out)
        self.assertIn("<pre><code>if (a &lt; b) {}</code></pre>", out)
        self.assertIn("<li>done</li>", out)
        self.assertIn("<p>para one still one</p>", out)
        self.assertNotIn("hidden", out)
        self.assertNotIn("a.png", out)

    def test_identifiers_survive(self):
        out = bd.md_to_html("call snake_case_name and __init__ with 2*3*4, see owner/repo#12")
        self.assertIn("snake_case_name and __init__ with 2*3*4", out)
        self.assertNotIn("<em>", out)

    def test_tool_footers_and_trailers_are_dropped(self):
        out = bd.md_to_html("Real text.\n\n\U0001f916 Generated with [Some Tool](https://example.com/tool)\n\n"
                            "Co-Authored-By: Someone <someone@example.com>\nSigned-off-by: A <a@example.com>\n"
                            "_Generated by [Some Tool](https://example.com/tool)_\n\n"
                            "This was generated with care, see [docs](https://example.com/docs).")
        self.assertEqual(out, '<p>Real text.</p>\n\n<p>This was generated with care, see '
                              '<a href="https://example.com/docs" target="_blank" rel="noopener">docs</a>.</p>')

    def test_empty_notes(self):
        self.assertEqual(bd.md_to_html(""), "")
        self.assertEqual(bd.md_to_html("<!-- only a comment -->\n\n"), "")


class DekMarkupTests(unittest.TestCase):
    def test_renders_links_code_and_emphasis(self):
        self.assertEqual(
            bd.dek_markup("[PR #7](https://example.com/7?a=1&amp;b=2) adds `a&lt;b` and **more**"),
            '<a href="https://example.com/7?a=1&amp;b=2" target="_blank" rel="noopener">PR #7</a>'
            " adds <code>a&lt;b</code> and <strong>more</strong>")

    def test_keeps_existing_html_and_is_stable(self):
        once = bd.dek_markup('Uses <code>`x`</code> in <a href="https://e.com/">`y`</a>, then `z`.')
        self.assertEqual(once, 'Uses <code>`x`</code> in <a href="https://e.com/">`y`</a>, then <code>z</code>.')
        self.assertEqual(bd.dek_markup(once), once)

    def test_escaped_markup_stays_escaped(self):
        self.assertEqual(bd.dek_markup("&lt;script&gt; `x`"), "&lt;script&gt; <code>x</code>")

    def test_titles_and_cards_have_no_links(self):
        self.assertEqual(bd.title_markup("[PR #7](https://example.com/7) `x`"), "PR #7 <code>x</code>")

    def test_published_previews_have_no_raw_markdown(self):
        raw = re.compile(r"`|\]\(https?://")
        index = (REPO / bd.BLOG_INDEX).read_text(encoding="utf-8")
        previews = re.findall(r'<(?:h2 class="post-title"|p class="post-dek")>(.*?)</(?:h2|p)>', index, re.S)
        self.assertTrue(previews)
        for page in (REPO / bd.POSTS_DIR).glob("*/index.html"):
            text = page.read_text(encoding="utf-8")
            previews += re.findall(r'<meta (?:name|property)="[^"]*(?:title|description)" content="([^"]*)"', text)
        self.assertEqual([text for text in previews if raw.search(text)], [])


class DraftTests(RootCase):
    def event(self):
        gh = FakeGitHub(standard_routes())
        events, _ = bd.collect_events(CONFIG, gh, NOW, 14, quiet())
        return events[0]

    def test_draft_page_is_marked_and_parseable(self):
        draft = bd.build_draft(self.root, self.event(), prose="facts", today="2026-12-16")
        self.assertEqual(sorted(draft.files), ["drafts/blog/example-core-2-0-0/draft.json",
                                               "drafts/blog/example-core-2-0-0/index.html"])
        page = draft.files["drafts/blog/example-core-2-0-0/index.html"]
        self.assertNotIn("{{", page)
        self.assertIn('<meta name="robots" content="noindex, nofollow">', page)
        self.assertIn(bd.DRAFT_META, page)
        self.assertEqual(page.count(bd.BODY_BEGIN), 1)
        self.assertEqual(page.count(bd.BODY_END), 1)
        self.assertIn("<h1 class=\"headline\">Example Core v2.0.0</h1>", page)
        self.assertIn("<p>Example Core v2.0.0 ships 42 commits since v1.9.0: 2 files, +1,234 / -21.</p>", page)
        self.assertIn('<span class="tag">R&amp;D</span>', page)
        self.assertIn('<meta property="article:tag" content="R&amp;D">', page)
        self.assertNotIn("<script>alert(1)</script>", page)
        self.assertLess(page.index("Editor notes"), page.index(bd.BODY_BEGIN), "notes sit outside the body")
        sidecar = json.loads(draft.files["drafts/blog/example-core-2-0-0/draft.json"])
        self.assertIs(sidecar["draft"], True)
        self.assertEqual(sidecar["source"], {"repo": "example/core", "kind": "release", "tag": "v2.0.0",
                                             "url": "https://github.com/example/core/releases/tag/v2.0.0"})
        self.assertEqual(sidecar["prose"], "facts")
        self.assertIn(sidecar["voice_lint"]["status"], ("CLEAN", "WARN", "BLOCK"))

    def test_json_ld_headline_cannot_close_the_script(self):
        event = self.event()
        event.title = 'Bad </script><script>alert(1)</script> "title"'
        page = bd.build_draft(self.root, event, prose="facts", today="2026-12-16").files[
            "drafts/blog/example-core-2-0-0/index.html"]
        self.assertNotIn("</script><script>alert(1)", page)
        block = page.split('<script type="application/ld+json">')[1].split("</script>")[0]
        self.assertEqual(json.loads(block)["headline"], event.title)

    def test_write_draft_refuses_paths_outside_drafts(self):
        draft = bd.build_draft(self.root, self.event(), prose="facts", today="2026-12-16")
        draft.files["static-site/blog/oops/index.html"] = "x"
        with self.assertRaises(RuntimeError):
            bd.write_draft(self.root, draft)
        self.assertFalse((self.root / "static-site/blog/oops").exists())

    def test_pull_request_event_body(self):
        gh = FakeGitHub(standard_routes())
        events, _ = bd.collect_events(CONFIG, gh, NOW, 14, quiet())
        event = next(e for e in events if e.number == 50)
        body = bd.facts_body(event)
        self.assertIn('>#50</a> merged into Example Core on 2026-12-12: 5 commits, 12 files, +3,000 / -900.', body)
        self.assertIn("Merge commit <code>0123456</code>.", body)
        self.assertEqual(bd.facts_dek(event), "Merged 2026-12-12: 12 files, +3,000 / -900.")


class ScanDryRunTests(RootCase):
    def test_dry_run_writes_drafts_and_nothing_else(self):
        before = tree(self.root / "static-site")
        status, gh, _ = self.scan()
        self.assertEqual(status, 0)
        self.assertEqual(self.drafts(), ["example-core-2-0-0", "example-core-pr-50", "example-core-pr-52"])
        self.assertEqual(tree(self.root / "static-site"), before, "scan must never touch static-site/")
        self.assertEqual(gh.posts, [], "a dry run opens no pull requests")
        self.assertEqual(bd.run_guard(self.root), 0)

    def test_limit_per_run(self):
        _, _, log = self.scan(max_drafts=1)
        self.assertEqual(self.drafts(), ["example-core-2-0-0"])
        self.assertTrue(any(line.startswith("defer ") for line in log.lines))

    def test_second_run_drafts_nothing_new(self):
        self.scan()
        first = tree(self.root / bd.DRAFTS_DIR)
        _, _, log = self.scan()
        self.assertEqual(tree(self.root / bd.DRAFTS_DIR), first)
        self.assertIn("nothing new to draft", log.lines)

    def test_skips_event_an_existing_post_already_links(self):
        post = self.root / "static-site/blog/hand-written/index.html"
        post.parent.mkdir()
        post.write_text('<a href="https://github.com/example/core/releases/tag/v2.0.0">v2.0.0</a>')
        _, _, log = self.scan()
        self.assertNotIn("example-core-2-0-0", self.drafts())
        self.assertTrue(any("already links it" in line for line in log.lines))

    def test_similar_url_is_not_a_match(self):
        post = self.root / "static-site/blog/hand-written/index.html"
        post.parent.mkdir()
        post.write_text('<a href="https://github.com/example/core/releases/tag/v2.0.0.1">x</a>'
                        '<a href="https://github.com/example/core/pull/505">y</a>')
        self.scan()
        self.assertIn("example-core-2-0-0", self.drafts())
        self.assertIn("example-core-pr-50", self.drafts())

    def test_closed_pull_request_means_rejected_for_good(self):
        routes = standard_routes()
        routes[f"/repos/{SITE}/pulls"] = [{"number": 3, "state": "closed"}]
        _, gh, log = self.scan(FakeGitHub(routes))
        self.assertEqual(self.drafts(), [])
        self.assertTrue(any("pull request #3 (closed)" in line for line in log.lines))
        heads = [params["head"] for path, params, _ in gh.gets if path == f"/repos/{SITE}/pulls"]
        self.assertIn("example:blog-draft/example-core-2-0-0", heads)

    def test_all_sources_failing_is_an_error(self):
        status, _, _ = self.scan(FakeGitHub({f"/repos/{SITE}/pulls": []}))
        self.assertEqual(status, 1)

    def test_site_repo_comes_from_the_runner_when_set(self):
        routes = standard_routes()
        del routes[f"/repos/{SITE}/pulls"]
        routes["/repos/fork/site/pulls"] = []
        with mock.patch.dict(os.environ, {"GITHUB_REPOSITORY": "fork/site"}):
            status, gh, _ = self.scan(FakeGitHub(routes), max_drafts=1)
        self.assertEqual(status, 0)
        heads = [params["head"] for path, params, _ in gh.gets if path == "/repos/fork/site/pulls"]
        self.assertEqual(heads[0], "fork:blog-draft/example-core-2-0-0")

    def test_source_filter(self):
        self.scan(only="someone/else")
        self.assertEqual(self.drafts(), [])


class ScanGitTests(RootCase):
    """The real flow: branch, commit, push, draft pull request."""

    def setUp(self):
        super().setUp()
        self.origin = Path(self.tmp.name) / "origin.git"
        subprocess.run(["git", "init", "-q", "--bare", "-b", "master", str(self.origin)], check=True)
        self.git("init", "-q", "-b", "master")
        self.git("add", "-A")
        self.git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "base")
        self.git("remote", "add", "origin", str(self.origin))
        self.git("push", "-q", "origin", "master")
        self.base = self.git("rev-parse", "HEAD")

    def git(self, *args, cwd=None):
        return subprocess.run(["git", "-C", str(cwd or self.root), *args], check=True,
                              capture_output=True, text=True).stdout.strip()

    def test_each_draft_gets_its_own_branch_and_draft_pull_request(self):
        status, gh, _ = self.scan(dry_run=False)
        self.assertEqual(status, 0)
        branches = self.git("branch", "--format=%(refname:short)", cwd=self.origin).split()
        self.assertEqual(sorted(branches), ["blog-draft/example-core-2-0-0", "blog-draft/example-core-pr-50",
                                            "blog-draft/example-core-pr-52", "master"])
        self.assertEqual(self.git("rev-parse", "master", cwd=self.origin), self.base, "master is untouched")
        for branch in branches:
            if branch == "master":
                continue
            slug = branch.split("/", 1)[1]
            changed = self.git("diff", "--name-only", f"master..{branch}", cwd=self.origin).split()
            self.assertEqual(sorted(changed), [f"drafts/blog/{slug}/draft.json", f"drafts/blog/{slug}/index.html"])
            self.assertEqual(self.git("log", "-1", "--format=%an", branch, cwd=self.origin), bd.BOT_NAME)
            self.assertEqual(self.git("rev-list", "--count", f"master..{branch}", cwd=self.origin), "1")
        self.assertEqual(self.git("rev-parse", "HEAD"), self.base, "the checkout ends back on the base commit")
        self.assertEqual(self.git("status", "--porcelain"), "")

        self.assertEqual(len(gh.posts), 3)
        for path, payload in gh.posts:
            self.assertEqual(path, f"/repos/{SITE}/pulls")
            self.assertIs(payload["draft"], True)
            self.assertEqual(payload["base"], "master")
            self.assertTrue(payload["head"].startswith("blog-draft/"))
            self.assertTrue(payload["title"].startswith("Blog draft: "))
            self.assertIn("## Change", payload["body"])
            self.assertIn("## Verification", payload["body"])
            self.assertIn("merging this does not publish it", payload["body"])
            self.assertIn("python3 scripts/blog_drafts.py publish ", payload["body"])

    def test_forbidden_pull_request_names_the_repo_setting(self):
        error = bd.GitHubError(403, "x", "GitHub Actions is not permitted to create or approve pull requests.")
        status, gh, log = self.scan(FakeGitHub(standard_routes(), post_error=error), dry_run=False)
        self.assertEqual(status, 1)
        self.assertEqual(len(gh.posts), 1, "stops after the first refusal")
        self.assertTrue(any("Allow GitHub Actions to create and approve pull requests" in w for w in log.warnings))
        self.assertEqual(self.git("rev-parse", "HEAD"), self.base)

    def test_pushed_branch_without_pull_request_is_not_rewritten(self):
        error = bd.GitHubError(403, "x", "not permitted")
        self.scan(FakeGitHub(standard_routes(), post_error=error), dry_run=False, max_drafts=1)
        pushed = self.git("rev-parse", "blog-draft/example-core-2-0-0", cwd=self.origin)
        status, gh, _ = self.scan(dry_run=False, max_drafts=1)
        self.assertEqual(status, 0)
        self.assertEqual(self.git("rev-parse", "blog-draft/example-core-2-0-0", cwd=self.origin), pushed)
        self.assertEqual(len(gh.posts), 1)
        self.assertIn("already existed", gh.posts[0][1]["body"])


FILLER = """<p>The old boot path read the BIOS image first and gave up when it was missing. That was fine in 2019.
It is not fine on a console where nobody can legally ship the BIOS, so the core now builds the vector table
itself, copies the boot stub to <code>0x3000</code>, and jumps.</p>
<p>Three games broke. One of them polls the CD subcode before the drive has spun up, which the real BIOS
hides by taking four hundred milliseconds to do anything at all. I added the delay. It felt wrong.</p>
<p>The blitter fix is smaller. <code>blitter_exec</code> clipped the inner loop against the destination
width but not against the window, so a sprite drawn half off the left edge wrapped around to the right.
Nobody noticed for years because most games clip in software before they ever call the blitter. The test
ROM does not. It draws a 64 by 64 block at x equals minus 32 and compares the frame buffer against a
capture from hardware, pixel for pixel.</p>
<p>What is not fixed: save states made on v1.9.0 will not load. The CD state block grew by twelve bytes and
I did not write a migration. If you have a save you care about, finish the level first.</p>
<p>Numbers, for the people who like them. Cold boot went from 1.9 seconds to 0.6 on my test machine. The
frame time did not move. Memory use went up by the size of one sector buffer, 2352 bytes, which I am
choosing not to worry about. The test suite takes eleven seconds longer because it now boots every disc
image twice, once with the BIOS and once without, and diffs the first hundred frames of each run.</p>
<p>Next is the DSP. It has the same class of bug, in a different place, and I already know which game
will tell me about it first.</p>
"""


class PublishTests(RootCase):
    SLUG = "example-core-2-0-0"

    def setUp(self):
        super().setUp()
        self.scan(max_drafts=1)
        self.draft = self.root / bd.DRAFTS_DIR / self.SLUG / "index.html"
        self.edit(bd.BODY_END, FILLER + bd.BODY_END)

    def edit(self, old, new):
        text = self.draft.read_text(encoding="utf-8")
        self.assertIn(old, text)
        self.draft.write_text(text.replace(old, new), encoding="utf-8")

    def test_round_trip_keeps_hand_edits(self):
        # Use a fixed older blog index date independent of later real posts.
        import re
        fixture = self.root / bd.SITEMAP
        fixture.write_text(re.sub(
            r"(<loc>https://joemattiello\.dev/blog/</loc>\s*<lastmod>)[^<]+",
            r"\g<1>2026-12-09", fixture.read_text(encoding="utf-8")), encoding="utf-8")
        self.edit('<h1 class="headline">Example Core v2.0.0</h1>',
                  '<h1 class="headline">Example Core v2.0.0: CD boot without a BIOS</h1>')
        self.edit(bd.BODY_END, "<p>I wrote this paragraph by hand, &amp; kept the entity.</p>\n" + bd.BODY_END)
        newest_before = bd.newest_post(self.root)[0]

        status = bd.run_publish(self.root, self.SLUG, log=quiet())
        self.assertEqual(status, 0)

        page = (self.root / "static-site/blog" / self.SLUG / "index.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">', page)
        for marker in bd.DRAFT_MARKERS + (bd.BODY_BEGIN, bd.BODY_END, "Editor notes", "{{", "noindex"):
            self.assertNotIn(marker, page)
        self.assertIn("<title>Example Core v2.0.0: CD boot without a BIOS · Joseph Mattiello</title>", page)
        self.assertIn('"headline": "Example Core v2.0.0: CD boot without a BIOS"', page)
        self.assertIn("I wrote this paragraph by hand, &amp; kept the entity.", page)
        self.assertIn(f'<a href="/blog/{newest_before}/">← Previous: ', page)
        self.assertIn(f"https://joemattiello.dev/blog/{self.SLUG}/", page)

        index = (self.root / bd.BLOG_INDEX).read_text(encoding="utf-8")
        self.assertEqual(bd.newest_post(self.root)[0], self.SLUG, "the new card is first")
        self.assertEqual(index.count(f'href="/blog/{self.SLUG}/"'), 1)
        self.assertIn('<span class="post-tag">R&amp;D</span>', index)

        sitemap = (self.root / bd.SITEMAP).read_text(encoding="utf-8")
        self.assertIn(f"<loc>https://joemattiello.dev/blog/{self.SLUG}/</loc>\n        <lastmod>2026-12-10</lastmod>",
                      sitemap)
        import xml.dom.minidom
        xml.dom.minidom.parseString(sitemap)
        self.assertIn("<loc>https://joemattiello.dev/blog/</loc>\n        <lastmod>2026-12-10</lastmod>", sitemap)

        llms = (self.root / bd.LLMS_TXT).read_text(encoding="utf-8")
        self.assertIn(f"- 2026-12-10 — [Example Core v2.0.0: CD boot without a BIOS]"
                      f"(https://joemattiello.dev/blog/{self.SLUG}/) — 42 commits since v1.9.0", llms)

        previous = (self.root / "static-site/blog" / newest_before / "index.html").read_text(encoding="utf-8")
        self.assertIn(f'<a href="/blog/{self.SLUG}/">Next: Example Core v2.0.0 →</a>', previous)

        self.assertFalse((self.root / bd.DRAFTS_DIR / self.SLUG).exists(), "the draft is removed")
        self.assertEqual(bd.run_guard(self.root), 0)

    def test_markdown_in_an_open_draft_is_rendered_on_publish(self):
        self.edit('<h1 class="headline">Example Core v2.0.0</h1>',
                  '<h1 class="headline">Example Core v2.0.0 adds `--dump`</h1>')
        self.edit('<p class="dek">', '<p class="dek">[PR #40](https://github.com/example/core/pull/40) adds `x`. ')
        self.assertEqual(bd.run_publish(self.root, self.SLUG, log=quiet()), 0)

        page = (self.root / "static-site/blog" / self.SLUG / "index.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="description" content="PR #40 adds x. ', page)
        self.assertIn('<meta property="og:title" content="Example Core v2.0.0 adds --dump">', page)
        self.assertIn('<p class="dek"><a href="https://github.com/example/core/pull/40"', page)
        index = (self.root / bd.BLOG_INDEX).read_text(encoding="utf-8")
        self.assertIn('<h2 class="post-title">Example Core v2.0.0 adds <code>--dump</code></h2>', index)
        self.assertIn('<p class="post-dek">PR #40 adds <code>x</code>. ', index)

    def test_publish_under_another_slug_and_date(self):
        status = bd.run_publish(self.root, self.SLUG, new_slug="core-two", date="2026-12-20", log=quiet())
        self.assertEqual(status, 0)
        page = (self.root / "static-site/blog/core-two/index.html").read_text(encoding="utf-8")
        self.assertIn('<meta property="article:published_time" content="2026-12-20">', page)
        self.assertIn('<link rel="canonical" href="https://joemattiello.dev/blog/core-two/">', page)

    def test_short_post_is_blocked_by_whole_page_lint(self):
        text = self.draft.read_text(encoding="utf-8")
        self.draft.write_text(text.replace(FILLER, ""), encoding="utf-8")
        self.assertEqual(bd.run_publish(self.root, self.SLUG, log=quiet()), 1)
        self.assertTrue(self.draft.exists())

    def test_voice_lint_block_stops_publish(self):
        self.edit(bd.BODY_END, "<p>Ultimately, it is worth it. Essentially.</p>\n" + bd.BODY_END)
        before = tree(self.root / "static-site")
        self.assertEqual(bd.run_publish(self.root, self.SLUG, log=quiet()), 1)
        self.assertEqual(tree(self.root / "static-site"), before, "a blocked publish writes nothing")
        self.assertTrue(self.draft.exists())
        self.assertEqual(bd.run_publish(self.root, self.SLUG, force=True, log=quiet()), 0)

    def test_refuses_to_overwrite_or_take_bad_input(self):
        (self.root / "static-site/blog" / self.SLUG).mkdir()
        self.assertEqual(bd.run_publish(self.root, self.SLUG, log=quiet()), 1)
        self.assertEqual(bd.run_publish(self.root, "no-such-draft", log=quiet()), 1)
        self.assertEqual(bd.run_publish(self.root, "../escape", log=quiet()), 1)
        self.assertEqual(bd.run_publish(self.root, self.SLUG, new_slug="ok", date="tomorrow", log=quiet()), 1)
        self.assertTrue(self.draft.exists())

    def test_missing_body_markers(self):
        self.edit(bd.BODY_BEGIN, "")
        self.assertEqual(bd.run_publish(self.root, self.SLUG, log=quiet()), 1)

    def test_guard_catches_a_draft_copied_into_the_site(self):
        target = self.root / "static-site/blog" / self.SLUG
        shutil.copytree(self.draft.parent, target)
        self.assertEqual(bd.run_guard(self.root), 1)
        self.assertEqual(bd.draft_marked_pages(self.root), [f"static-site/blog/{self.SLUG}/index.html"])


class FakeClaude:
    """Stands in for anthropic.Anthropic(); records what the script sends."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []
        self.beta = types.SimpleNamespace(messages=types.SimpleNamespace(create=self.create))

    def create(self, **kwargs):
        self.calls.append(kwargs)
        reply = self.replies.pop(0)
        if isinstance(reply, tuple):
            stop_reason, text = reply
        else:
            stop_reason, text = "end_turn", reply
        blocks = [types.SimpleNamespace(type="thinking", thinking=""),
                  types.SimpleNamespace(type="text", text=text)]
        return types.SimpleNamespace(stop_reason=stop_reason, content=blocks)


GOOD_REPLY = """TITLE: Example Core v2.0.0 boots CDs without a BIOS
DEK: 42 commits since v1.9.0, 2 files, +1,234 / -21.

Example Core v2.0.0 is out. The CD image boots without a BIOS now ([#40](https://github.com/example/core/pull/40)).

`blitter_exec` no longer overdraws.
"""
BLOCKED_REPLY = GOOD_REPLY + "\nUltimately, this matters. Essentially.\n"


class ProseTests(RootCase):
    PAGE = "drafts/blog/example-core-2-0-0/index.html"

    def build(self, replies):
        gh = FakeGitHub(standard_routes())
        events, _ = bd.collect_events(CONFIG, gh, NOW, 14, quiet())
        client = FakeClaude(replies)
        log = quiet()
        draft = bd.build_draft(self.root, events[0], prose="claude", today="2026-12-16",
                               prose_client=client, log=log)
        return draft, client, log

    def test_markdown_in_claude_title_and_dek_is_rendered(self):
        reply = GOOD_REPLY.replace("without a BIOS\nDEK: 42", "with `hle`\nDEK: "
                                   "[PR #40](https://github.com/example/core/pull/40): 42", 1)
        draft, _, _ = self.build([reply])
        page = draft.files[self.PAGE]
        self.assertEqual(draft.prose, "claude")
        self.assertIn("boots CDs with <code>hle</code></h1>", page)
        self.assertIn('<meta name="description" content="PR #40: 42 commits', page)

    def test_claude_prose_is_used_and_labelled(self):
        draft, client, _ = self.build([GOOD_REPLY])
        self.assertEqual(draft.prose, "claude")
        self.assertEqual(draft.title, "Example Core v2.0.0 boots CDs without a BIOS")
        page = draft.files[self.PAGE]
        self.assertIn("The CD image boots without a BIOS now", page)
        self.assertIn("Body drafted by Claude", page)
        self.assertIn("Release: <a href=", page, "the source link is appended by the script, not the model")
        self.assertIn("drafted by Claude", bd.pull_request_body(draft, "2026-12-16"))
        call = client.calls[0]
        self.assertEqual(call["model"], bd.PROSE_MODEL)
        self.assertEqual(call["fallbacks"], "default")
        self.assertEqual(call["betas"], [bd.PROSE_FALLBACK_BETA])
        self.assertEqual(call["output_config"], {"effort": "high"})
        self.assertNotIn("thinking", call)
        self.assertNotIn("temperature", call)
        self.assertIn("<voice_guide>", call["system"])
        self.assertEqual([m["role"] for m in call["messages"]], ["user"])
        self.assertIn("<notes>", call["messages"][0]["content"])

    def test_refusal_falls_back_to_facts(self):
        draft, _, log = self.build([("refusal", "")])
        self.assertEqual(draft.prose, "facts")
        self.assertIn("Claude prose was not used", draft.prose_note)
        self.assertIn("ships 42 commits since v1.9.0", draft.files[self.PAGE])
        self.assertTrue(log.warnings)

    def test_bad_format_falls_back_to_facts(self):
        draft, _, _ = self.build(["Here is your post!"])
        self.assertEqual(draft.prose, "facts")

    def test_lint_block_gets_one_retry_with_findings(self):
        draft, client, _ = self.build([BLOCKED_REPLY, GOOD_REPLY])
        self.assertEqual(draft.prose, "claude")
        self.assertEqual(len(client.calls), 2)
        retry = client.calls[1]["messages"][0]["content"]
        self.assertIn("<previous_draft>", retry)
        self.assertIn("banned phrase", retry)

    def test_two_lint_blocks_fall_back_to_facts(self):
        draft, client, _ = self.build([BLOCKED_REPLY, BLOCKED_REPLY])
        self.assertEqual(len(client.calls), 2)
        self.assertEqual(draft.prose, "facts")
        self.assertNotIn("Ultimately", draft.files[self.PAGE])

    def test_model_output_is_escaped_too(self):
        reply = GOOD_REPLY.replace("is out.", "is out. <script>alert(1)</script>")
        draft, _, _ = self.build([reply])
        self.assertNotIn("<script>alert(1)", draft.files[self.PAGE])


if __name__ == "__main__":
    unittest.main()
