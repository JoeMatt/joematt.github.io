"""Offline review-queue tests; all GitHub calls are mocked."""

from __future__ import annotations

import copy
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import blog_review as br
import blog_drafts as bd


def pull(**kwargs):
    result = {
        "state": "open", "title": "Blog draft: Example", "number": 12,
        "head": {"ref": "blog-draft/example", "sha": "abc123",
                 "repo": {"full_name": "example/site"}},
        "base": {"ref": "master"}, "draft": True, "changed_files": 2,
        "html_url": "https://github.com/example/site/pull/12",
    }
    result.update(kwargs)
    return result


def files():
    return [{"filename": f"drafts/blog/example/{name}", "status": "added"}
            for name in ("index.html", "draft.json")]


class ReviewCase(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "data").mkdir()
        (self.root / "data/blog-sources.json").write_text(json.dumps({
            "site_repo": "example/site", "base_branch": "master", "sources": [],
        }))
        self.review = br.Review(self.root)
        self.item = self.review.pr_item(pull())


class SelectionTests(ReviewCase):
    def test_accepts_both_draft_and_ready_blog_prs(self):
        self.assertIsNotNone(self.item)
        self.assertIsNotNone(self.review.pr_item(pull(draft=False)))

    def test_filters_unrelated_fork_closed_base_and_unsafe_slug(self):
        for field, value in (
                ("state", "closed"), ("base", {"ref": "other"}),
                ("head", {"ref": "feature/example", "repo": {"full_name": "example/site"}}),
                ("head", {"ref": "blog-draft/../oops", "repo": {"full_name": "example/site"}}),
                ("head", {"ref": "blog-draft/example", "repo": {"full_name": "fork/site"}}),
                ("head", {"ref": "blog-draft/example", "repo": None})):
            with self.subTest(field=field, value=value):
                self.assertIsNone(self.review.pr_item(pull(**{field: value})))

    def test_local_recovery_drafts_are_included_without_duplicates(self):
        for slug in ("example", "merged"):
            path = self.root / bd.DRAFTS_DIR / slug
            path.mkdir(parents=True)
            (path / "index.html").write_text("draft")
        with mock.patch.object(self.review, "api", return_value=[pull()]), \
                mock.patch.object(self.review, "git", return_value="tree-sha"):
            items = self.review.items()
        self.assertEqual([i.slug for i in items], ["example", "merged"])
        self.assertEqual(items[1].sha, "tree-sha")
        self.assertIsNone(items[1].number)

    def test_multi_selection_mixed_decisions_and_clear(self):
        other = br.Item("other", "Other", 13)
        local = br.Item("merged", "Merged")
        queue = br.Queue([self.item, other, local], False)
        queue.selected = {self.item.key, other.key}
        queue.assign("publish")
        self.assertEqual(set(queue.actions.values()), {"publish"})
        self.assertFalse(queue.selected)
        queue.cursor = 1
        queue.assign("reject")
        self.assertEqual(queue.actions[other.key], "reject")
        queue.cursor = 2
        queue.assign("reject")
        self.assertNotIn(local.key, queue.actions)
        queue.cursor = 0
        queue.assign("clear")
        self.assertNotIn(self.item.key, queue.actions)

    def test_empty_queue_assignment(self):
        queue = br.Queue([], False)
        queue.assign("publish")
        self.assertEqual(queue.actions, {})

    def test_display_removes_control_characters(self):
        self.assertEqual(br.display("bad\x1b\n\tname"), "bad   name")


class ValidationTests(ReviewCase):
    def validate_with(self, changed=None, detail=None, latest=None):
        detail = detail or pull()
        with mock.patch.object(self.review, "api",
                               side_effect=[detail, changed if changed is not None else files(),
                                            latest or detail]):
            return self.review.validate(self.item)

    def test_valid_draft(self):
        self.assertEqual(self.validate_with()["number"], 12)

    def test_rejects_extra_or_renamed_removed_and_traversal_files(self):
        for name, status, extra in (
                ("scripts/blog_drafts.py", "modified", {}),
                ("static-site/index.html", "modified", {}),
                ("drafts/blog/example/../../escape", "added", {}),
                ("drafts/blog/example/index.html", "renamed", {"previous_filename": "outside"}),
                ("drafts/blog/example/index.html", "removed", {})):
            with self.subTest(name=name, status=status):
                changed = files()
                changed[0] = {"filename": name, "status": status, **extra}
                with self.assertRaises(br.ReviewError):
                    self.validate_with(changed)

    def test_rejects_incomplete_files_or_missing_page(self):
        for changed in ([], files()[:1], [files()[1], files()[1]]):
            with self.assertRaises(br.ReviewError):
                self.validate_with(changed)

    def test_stale_sha_or_race_stops_validation(self):
        stale = copy.deepcopy(pull())
        stale["head"]["sha"] = "new"
        for detail, latest in ((stale, None), (pull(), stale)):
            with self.assertRaises(br.ReviewError):
                self.validate_with(detail=detail, latest=latest)

    def test_reject_closes_without_deleting_branch(self):
        with mock.patch.object(self.review, "validate") as validate, \
                mock.patch.object(self.review, "gh") as gh:
            self.review.reject(self.item)
        validate.assert_called_once_with(self.item)
        gh.assert_called_once_with("pr", "close", "12", "--repo", "github.com/example/site")
        with self.assertRaises(br.ReviewError):
            self.review.reject(br.Item("local", "Local"))

    def test_api_paginates_and_pins_hostname(self):
        with mock.patch.object(self.review, "gh", return_value='[[1,2],[3]]') as gh:
            self.assertEqual(self.review.api("repos/example/site/pulls", paginate=True), [1, 2, 3])
        self.assertIn("--paginate", gh.call_args.args)
        self.assertIn("github.com", gh.call_args.args)

    def test_origin_url_formats(self):
        for url in ("https://github.com/Example/site.git", "git@github.com:Example/site.git",
                    "ssh://git@github.com/Example/site", "https://github.com/Example/site/"):
            self.assertEqual(br.Review.origin_repo(url), "example/site")
        for url in ("/tmp/site", "https://evil.test/example/site",
                    "https://github.com.evil.test/example/site", "https://user@github.com/example/site"):
            self.assertEqual(br.Review.origin_repo(url), "")


class GitTests(ReviewCase):
    """Real local git operations; URL validation alone is patched for bare origin."""

    def setUp(self):
        super().setUp()
        self.remote = self.root / "remote.git"
        self.checkout = self.root / "checkout"
        subprocess.run(["git", "init", "--bare", str(self.remote)], check=True, capture_output=True)
        self.checkout.mkdir()
        shutil.copytree(self.root / "data", self.checkout / "data")
        self.review = br.Review(self.checkout)
        self.git("init", "-b", "master")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.test")
        self.git("config", "commit.gpgsign", "false")
        self.git("remote", "add", "origin", str(self.remote))
        self.git("add", ".")
        self.git("commit", "-m", "Initial")
        self.git("push", "-u", "origin", "master")
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(self.review, "origin_repo", return_value="example/site").start()
        self.gh = mock.patch.object(self.review, "gh", return_value="").start()

    def git(self, *args):
        return self.review.git(*args)

    def test_sync_and_preflight(self):
        self.review.sync()
        self.assertEqual(self.git("status", "--porcelain"), "")

    def test_dirty_wrong_branch_wrong_origin_and_upstream_stop(self):
        scratch = self.checkout / "scratch"
        scratch.write_text("uncommitted")
        with self.assertRaisesRegex(br.ReviewError, "not clean"):
            self.review.preflight()
        scratch.unlink()
        self.git("checkout", "-b", "feature")
        with self.assertRaisesRegex(br.ReviewError, "Check out master"):
            self.review.preflight()
        self.git("checkout", "master")
        with mock.patch.object(self.review, "origin_repo", return_value="other/site"):
            with self.assertRaisesRegex(br.ReviewError, "origin must"):
                self.review.preflight()
        self.git("config", "branch.master.remote", "other")
        with self.assertRaisesRegex(br.ReviewError, "must track"):
            self.review.preflight()

    def test_unpushed_commits_are_never_pushed(self):
        self.git("commit", "--allow-empty", "-m", "Unrelated")
        with self.assertRaisesRegex(br.ReviewError, "unpushed/diverged"):
            self.review.sync()
        self.assertEqual(self.git("rev-list", "--count", "origin/master..HEAD"), "1")

    def test_sync_fast_forwards_remote_updates(self):
        other = self.root / "other"
        subprocess.run(["git", "clone", "-b", "master", str(self.remote), str(other)],
                       check=True, capture_output=True)
        for args in (("config", "user.name", "Test"), ("config", "user.email", "test@example.test"),
                     ("-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "Remote update"),
                     ("push", "origin", "master")):
            subprocess.run(["git", "-C", str(other), *args], check=True, capture_output=True)
        self.review.sync()
        self.assertEqual(self.git("log", "-1", "--format=%s"), "Remote update")

    def draft(self):
        for relative in ("scripts/blog_templates/post.html", "scripts/voice-lint.py",
                         "static-site/blog/index.html", "static-site/sitemap.xml",
                         "static-site/llms.txt"):
            path = self.checkout / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / relative, path)
        event = bd.Event(kind="release", source={"repo": "example/core", "name": "Example",
                                               "tags": ["Open Source"]},
                         slug="example", title="Example v1", date="2026-12-20",
                         url="https://github.com/example/core/releases/tag/v1", notes="Shipped.", tag="v1")
        draft = bd.build_draft(self.checkout, event, today="2026-12-20")
        bd.write_draft(self.checkout, draft)
        # Keep the fixture long enough not to fail the template author's dash density.
        page = self.checkout / "drafts/blog/example/index.html"
        page.write_text(page.read_text().replace(
            bd.BODY_END, "<p>" + " ".join(f"Sentence {n} has enough ordinary words for testing."
                                         for n in range(50)) + "</p>" + bd.BODY_END))
        self.git("add", ".")
        self.git("commit", "-m", "Draft fixture")
        self.git("push", "origin", "master")
        return br.Item("example", "Example", sha=self.git("rev-parse", "HEAD:drafts/blog/example"))

    def test_real_publisher_commit_push_and_lint_stats(self):
        item = self.draft()
        with mock.patch("sys.stdout", new=io.StringIO()):
            self.review.publish(item, preview=False, port=0)
        self.assertTrue((self.checkout / "static-site/blog/example/index.html").exists())
        self.assertFalse((self.checkout / "drafts/blog/example").exists())
        self.assertEqual(self.git("status", "--porcelain"), "")
        self.assertEqual(self.git("rev-parse", "HEAD"), self.git("rev-parse", "origin/master"))
        message = self.git("log", "-1", "--format=%B")
        self.assertIn("Co-Authored-By: Warp <agent@warp.dev>", message)
        self.assertIn("em-dashes /", message)

    def test_preview_decline_preserves_uncommitted_publication(self):
        item = self.draft()
        before = self.git("rev-parse", "HEAD")
        with mock.patch.object(br, "preview_post", return_value=False), \
                mock.patch("sys.stdout", new=io.StringIO()):
            with self.assertRaisesRegex(br.ReviewError, "Preview declined"):
                self.review.publish(item, preview=True, port=0)
        self.assertEqual(self.git("rev-parse", "HEAD"), before)
        self.assertTrue(self.git("status", "--porcelain"))

    def test_lint_failure_does_not_commit_or_delete_draft(self):
        item = self.draft()
        before = self.git("rev-parse", "HEAD")
        with mock.patch.object(bd, "lint_page", return_value={
                "status": "BLOCK", "words": 10, "em_dashes": 3, "sentence_stddev": 0,
                "violations": []}), mock.patch("sys.stdout", new=io.StringIO()):
            with self.assertRaisesRegex(br.ReviewError, "Publication blocked"):
                self.review.publish(item, preview=False, port=0)
        self.assertEqual(self.git("rev-parse", "HEAD"), before)
        self.assertEqual(self.git("status", "--porcelain"), "")

    def test_pr_ready_merge_sha_pin_and_sync_order(self):
        self.draft()
        events = []
        with mock.patch.object(self.review, "sync", side_effect=lambda: events.append("sync")), \
                mock.patch.object(self.review, "validate", return_value=pull()), \
                mock.patch.object(self.review, "api", return_value={
                    "merged": True, "merge_commit_sha": self.git("rev-parse", "HEAD")}), \
                mock.patch.object(self.review, "gh",
                                  side_effect=lambda *args: events.append(args)), \
                mock.patch("sys.stdout", new=io.StringIO()):
            self.review.publish(self.item, preview=False, port=0)
        self.assertEqual(events[0], "sync")
        self.assertEqual(events[1][:2], ("pr", "ready"))
        self.assertEqual(events[2][-2:], ("--match-head-commit", "abc123"))
        self.assertEqual(events[3:], ["sync", "sync"])

    def test_queued_merge_does_not_publish(self):
        self.draft()
        with mock.patch.object(self.review, "validate", return_value=pull()), \
                mock.patch.object(self.review, "api", return_value={"merged": False}), \
                mock.patch.object(bd, "run_publish") as publish:
            with self.assertRaisesRegex(br.ReviewError, "not merged"):
                self.review.publish(self.item, preview=False, port=0)
        publish.assert_not_called()

    def test_missing_linter_stops_before_merge(self):
        with mock.patch.object(bd, "load_linter", return_value=None):
            with self.assertRaisesRegex(br.ReviewError, "required"):
                self.review.publish(self.item, preview=False, port=0)
        self.assertFalse(any(call.args[:2] == ("pr", "merge") for call in self.gh.call_args_list))

    def test_push_failure_preserves_commit_and_stops(self):
        item = self.draft()
        before = self.git("rev-parse", "HEAD")
        real_git = self.review.git

        def fail_push(*args):
            if args[0] == "push":
                raise br.ReviewError("push rejected")
            return real_git(*args)

        with mock.patch.object(self.review, "git", side_effect=fail_push), \
                mock.patch("sys.stdout", new=io.StringIO()):
            with self.assertRaisesRegex(br.ReviewError, "push rejected"):
                self.review.publish(item, preview=False, port=0)
        self.assertNotEqual(self.git("rev-parse", "HEAD"), before)
        self.assertEqual(self.git("rev-parse", "origin/master"), before)
        self.assertEqual(self.git("status", "--porcelain"), "")

    def test_merged_draft_changed_since_selection_stops(self):
        item = self.draft()
        stale = br.Item(item.slug, item.title, sha="old-tree")
        with mock.patch.object(bd, "run_publish") as publish:
            with self.assertRaisesRegex(br.ReviewError, "changed since selection"):
                self.review.publish(stale, preview=False, port=0)
        publish.assert_not_called()

    def test_unrelated_preview_edit_prevents_commit(self):
        item = self.draft()
        before = self.git("rev-parse", "HEAD")

        def edit(*args):
            (self.checkout / "unrelated.txt").write_text("Do not commit")
            return True

        with mock.patch.object(br, "preview_post", side_effect=edit), \
                mock.patch("sys.stdout", new=io.StringIO()):
            with self.assertRaisesRegex(br.ReviewError, "Unexpected"):
                self.review.publish(item, preview=True, port=0)
        self.assertEqual(self.git("rev-parse", "HEAD"), before)

    def test_symlink_draft_stops_before_publisher(self):
        self.draft()
        (self.checkout / "drafts/blog/example/link").symlink_to(self.checkout / "data")
        self.git("add", ".")
        self.git("commit", "-m", "Symlink")
        self.git("push", "origin", "master")
        item = br.Item("example", "Example", sha=self.git("rev-parse", "HEAD:drafts/blog/example"))
        with mock.patch.object(bd, "run_publish") as publish:
            with self.assertRaisesRegex(br.ReviewError, "symbolic"):
                self.review.publish(item, preview=False, port=0)
        publish.assert_not_called()


class TerminalTests(ReviewCase):
    def screen(self, keys):
        screen = mock.Mock()
        screen.getmaxyx.return_value = (24, 100)
        screen.getch.side_effect = keys
        return screen

    def test_tui_multi_publish_reject_preview_and_confirm(self):
        other = br.Item("other", "Other", 13)
        screen = self.screen(map(ord, " pjrv\nn\ny"))
        with mock.patch.object(self.review, "items", return_value=[self.item, other]), \
                mock.patch.object(br.curses, "curs_set"):
            # n returns to selection, Enter reopens the confirmation, y executes.
            batch, preview = br.tui(screen, self.review, False)
        self.assertEqual(batch, [(self.item, "publish"), (other, "reject")])
        self.assertTrue(preview)

    def test_quit_never_executes_queued_actions(self):
        with mock.patch.object(self.review, "items", return_value=[self.item]), \
                mock.patch.object(br.curses, "curs_set"):
            batch, _ = br.tui(self.screen(map(ord, "pq")), self.review, False)
        self.assertEqual(batch, [])

    def test_preview_uses_loopback_and_stops_server(self):
        with mock.patch("builtins.input", return_value="y"), \
                mock.patch.object(br.webbrowser, "open") as browser, \
                mock.patch("sys.stdout", new=io.StringIO()):
            self.assertTrue(br.preview_post(self.root, "example", 0))
        self.assertRegex(browser.call_args.args[0], r"^http://127\.0\.0\.1:\d+/blog/example/$")


if __name__ == "__main__":
    unittest.main()
