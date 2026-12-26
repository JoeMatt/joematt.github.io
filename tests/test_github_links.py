"""Tests for scripts/github_links.py. No network."""

from __future__ import annotations

import shutil
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "scripts"))

import blog_drafts as bd  # noqa: E402
import github_links as gl  # noqa: E402

NAMES = {"Widget": "example/Widget", "WidgetKit": "example/WidgetKit", "Host": "example/host"}


def link(body: str, repo: str = "example/host") -> str:
    return gl.linkify(body, repo, NAMES)


def a(path: str, label: str) -> str:
    return gl.anchor(f"https://github.com/{path}", label)


class LinkifyTests(unittest.TestCase):
    def test_first_mention_of_each_repo(self):
        self.assertEqual(link("<p>WidgetKit and Widget, then Widget.</p>"),
                         f"<p>{a('example/WidgetKit', 'WidgetKit')} and {a('example/Widget', 'Widget')}, then Widget.</p>")

    def test_names_in_code(self):
        self.assertEqual(link("<li><code>Widget</code></li>"),
                         f"<li>{a('example/Widget', '<code>Widget</code>')}</li>")
        self.assertEqual(link("<p><code>example/Widget</code></p>"),
                         f"<p>{a('example/Widget', '<code>example/Widget</code>')}</p>")

    def test_parts_of_other_words_are_left_alone(self):
        for text in ("WidgetFoo", "MyWidget", "Widget.swift", "a/Widget/b", "Widget-old", "Widget EMU", "Widget org"):
            self.assertEqual(link(f"<p>{text}</p>"), f"<p>{text}</p>")

    def test_existing_links_headings_and_code_blocks_are_left_alone(self):
        for body in ('<p><a href="https://example.com">Widget #12</a></p>', "<h2>Widget #12</h2>",
                     "<pre><code>Widget #12</code></pre>", "<p><code>use Widget</code></p>",
                     "<!-- Widget #12 -->"):
            self.assertEqual(link(body), body)

    def test_repo_already_linked_counts_as_its_mention(self):
        body = f"<p>Widget: {a('example/Widget/tree/abc', 'source')}</p>"
        self.assertEqual(link(body), body)
        run = a("example/Widget/actions/runs/1", "CI")
        self.assertEqual(link(f"<p>Widget: {run}</p>"), f"<p>{a('example/Widget', 'Widget')}: {run}</p>")

    def test_numbers(self):
        self.assertEqual(link("<p>PR #119 and <code>#120</code></p>"),
                         f"<p>PR {a('example/host/issues/119', '#119')} and "
                         f"{a('example/host/issues/120', '<code>#120</code>')}</p>")
        for text in ("test #143", "&#169;", "x#12", "<code>addq.l #18,sp</code>", "#1"):
            self.assertEqual(link(f"<p>{text}</p>"), f"<p>{text}</p>")
        self.assertEqual(link("<p>PR #119</p>", repo=""), "<p>PR #119</p>")

    def test_merge_commits(self):
        linked = a("example/host/commit/abc1234", "<code>abc1234</code>")
        for lead in ("Merge commit ", "The merge commit is ", "It merged on 2026-12-07 as "):
            self.assertEqual(link(f"<p>{lead}<code>abc1234</code></p>"), f"<p>{lead}{linked}</p>")
        for body in ("<p>built from <code>abc1234</code></p>", "<p>Merge commit</p><p><code>abc1234</code></p>"):
            self.assertEqual(link(body), body)

    def test_second_run_changes_nothing(self):
        once = link("<p>Widget #12, merge commit <code>abc1234</code>. <code>WidgetKit</code></p>")
        self.assertEqual(link(once), once)


class PublishedPostTests(unittest.TestCase):
    def test_no_unlinked_mentions(self):
        for path in gl.posts(REPO):
            page, linked = gl.link_page(REPO, path)
            self.assertEqual(page, linked, f"run scripts/github_links.py link: {path.parent.name}")

    def test_every_post_has_a_body_and_the_cards(self):
        for path in [*gl.posts(REPO), REPO / bd.TEMPLATE_PATH]:
            page = path.read_text(encoding="utf-8")
            # shell.js mounts as it runs, so the script has to come before it.
            self.assertLess(page.index('data-mount="github-cards"'), page.index("<!-- shell-tail -->"), path)
            self.assertIn("/css/github-cards.css", page, path)
            self.assertRegex(page, gl.BODY_RE, path)


class FakeGitHub:
    def __init__(self, responses: dict):
        self.responses = responses

    def get(self, path: str):
        if path not in self.responses:
            raise bd.GitHubError(404, path, "Not Found")
        if isinstance(self.responses[path], int):
            raise bd.GitHubError(self.responses[path], path, "error")
        return self.responses[path]


class CardTests(unittest.TestCase):
    def fetch(self, links: list[str], responses: dict, **kwargs):
        root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, root)
        post = root / gl.POSTS_DIR / "post" / "index.html"
        post.parent.mkdir(parents=True)
        body = "".join(a(path, "x") for path in links)
        post.write_text(f'<article class="body"><div class="container">{body}'
                        '<div class="section-rule"></div><aside class="about-author">', encoding="utf-8")
        return gl.fetch_cards(root, FakeGitHub(responses), bd.GitHubError, **kwargs)

    REPO_DATA = {"description": None, "language": "Swift", "stargazers_count": 3, "forks_count": 1,
                 "pushed_at": "2026-12-01T00:00:00Z"}

    def test_repo_pull_request_and_issue(self):
        issue = {"title": "T", "state": "closed", "user": {"login": "me"}, "created_at": "2026-12-01T00:00:00Z",
                 "closed_at": "2026-12-02T00:00:00Z"}
        data, missing, failed = self.fetch(["o/r/pull/12", "o/r/issues/13"], {
            "/repos/o/r": self.REPO_DATA,
            "/repos/o/r/issues/12": {**issue, "pull_request": {"merged_at": "2026-12-02T00:00:00Z"}},
            "/repos/o/r/pulls/12": {"additions": 1, "deletions": 2, "changed_files": 3},
            "/repos/o/r/issues/13": issue,
        })
        self.assertEqual((missing, failed), ([], []))
        self.assertEqual(data["repos"]["o/r"]["description"], "")
        self.assertEqual(data["refs"]["o/r#12"], {"kind": "pull", "title": "T", "state": "merged", "author": "me",
                                                  "date": "2026-12-02", "additions": 1, "deletions": 2, "files": 3})
        self.assertEqual(data["refs"]["o/r#13"]["state"], "closed")

    def test_missing_private_and_failed(self):
        data, missing, failed = self.fetch(["o/gone", "o/secret/pull/12", "o/down", "o/r/commit/abc1234"], {
            "/repos/o/secret": {**self.REPO_DATA, "private": True}, "/repos/o/down": 502,
            "/repos/o/r": self.REPO_DATA, "/repos/o/r/commits/abc1234": 422,
        }, commits=True)
        self.assertEqual(missing, ["o/gone", "o/r@abc1234", "o/secret (private)"])
        self.assertEqual(len(failed), 1)
        self.assertEqual((list(data["repos"]), data["refs"]), (["o/r"], {}))


if __name__ == "__main__":
    unittest.main()
