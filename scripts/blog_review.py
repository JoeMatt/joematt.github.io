#!/usr/bin/env python3
"""Select blog draft PRs to publish or reject.

Run `python3 scripts/blog_review.py` or `make drafts-review`.
Requires Python with curses, git, and an authenticated `gh` CLI.
Keys: arrows/j/k navigate; space selects; a selects all; p queues publication;
r queues rejection; c clears; v toggles preview; o opens the PR; Enter reviews
the batch; y confirms; q cancels. Nothing changes remotely until confirmation.

On failure the batch stops, preserving any local work. If a PR was merged but
publication failed before writing files, its local draft appears next launch.
For uncommitted publication changes, review/commit/push manually before rerunning.
For an unpushed publication commit, pull --rebase and push manually after review.
"""

from __future__ import annotations

import argparse
import curses
import functools
import http.server
import json
import re
import shutil
import subprocess
import sys
import threading
import webbrowser
from dataclasses import dataclass
from pathlib import Path

import blog_drafts as bd


class ReviewError(Exception):
    pass


def display(text: str) -> str:
    """Do not send control characters from PR titles to the terminal."""
    return "".join(char if char.isprintable() else " " for char in str(text))


@dataclass(frozen=True)
class Item:
    slug: str
    title: str
    number: int | None = None
    sha: str = ""
    draft: bool = False
    url: str = ""

    @property
    def key(self) -> str:
        return f"pr:{self.number}" if self.number is not None else f"local:{self.slug}"

    @property
    def label(self) -> str:
        return f"#{self.number}" if self.number is not None else "merged"


class Review:
    def __init__(self, root: Path, merge_method: str = "squash"):
        self.root = root
        config = bd.load_config(root)
        self.repo = config["site_repo"]
        self.base = config.get("base_branch", "master")
        self.merge_method = merge_method
        if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", self.repo):
            raise ReviewError("Invalid site_repo in blog-sources.json")
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9/_.-]*", self.base):
            raise ReviewError("Invalid base_branch in blog-sources.json")

    def run(self, *args: str) -> str:
        result = subprocess.run(args, cwd=self.root, capture_output=True, text=True)
        if result.returncode:
            detail = display((result.stderr or result.stdout).strip())
            raise ReviewError(f"{' '.join(args[:3])} failed: {detail}")
        return result.stdout.strip()

    def git(self, *args: str) -> str:
        return self.run("git", "--no-pager", *args)

    def gh(self, *args: str) -> str:
        return self.run("gh", *args)

    def api(self, path: str, *, paginate: bool = False):
        args = ["api", "--hostname", "github.com", "--method", "GET", path]
        if paginate:
            args += ["--paginate", "--slurp"]
        result = json.loads(self.gh(*args))
        return [row for page in result for row in page] if paginate else result

    def clean(self) -> None:
        if self.git("status", "--porcelain", "--untracked-files=all"):
            raise ReviewError("Working tree is not clean. Commit or stash your changes manually first.")

    def preflight(self) -> None:
        self.clean()
        branch = self.git("symbolic-ref", "--quiet", "--short", "HEAD")
        if branch != self.base:
            raise ReviewError(f"Check out {self.base} first (currently {branch}).")
        expected = self.repo.casefold()
        for args in (("remote", "get-url", "--all", "origin"),
                     ("remote", "get-url", "--push", "--all", "origin")):
            urls = self.git(*args).splitlines()
            if not urls or any(self.origin_repo(url) != expected for url in urls):
                raise ReviewError(f"origin must fetch and push only github.com/{self.repo}.")
        if self.git("config", "--get-all", f"branch.{self.base}.merge") != f"refs/heads/{self.base}":
            raise ReviewError(f"{self.base} must track origin/{self.base}.")
        if self.git("config", "--get", f"branch.{self.base}.remote") != "origin":
            raise ReviewError(f"{self.base} must track origin/{self.base}.")
        self.gh("auth", "status", "--hostname", "github.com")

    @staticmethod
    def origin_repo(url: str) -> str:
        match = re.fullmatch(
            r"(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)"
            r"([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+?)(?:\.git)?/?", url)
        return match.group(1).casefold() if match else ""

    def sync(self) -> None:
        self.preflight()
        self.git("fetch", "origin", f"+refs/heads/{self.base}:refs/remotes/origin/{self.base}")
        ahead = self.git("rev-list", "--count", f"origin/{self.base}..HEAD")
        if ahead != "0":
            raise ReviewError("Local branch has unpushed/diverged commits. Resolve and push manually first.")
        self.git("merge", "--ff-only", f"origin/{self.base}")

    def pr_item(self, pull: dict) -> Item | None:
        head, base = pull["head"], pull["base"]
        branch = head["ref"]
        if (pull["state"] != "open" or base["ref"] != self.base
                or (head.get("repo") or {}).get("full_name", "").casefold() != self.repo.casefold()
                or not branch.startswith(bd.BRANCH_PREFIX)):
            return None
        slug = branch[len(bd.BRANCH_PREFIX):]
        if not bd.SLUG_RE.fullmatch(slug):
            return None
        return Item(slug, pull["title"], pull["number"], head["sha"],
                    pull.get("draft", False), pull.get("html_url", ""))

    def items(self) -> list[Item]:
        pulls = self.api(f"repos/{self.repo}/pulls?state=open&per_page=100", paginate=True)
        items = [item for pull in pulls if (item := self.pr_item(pull)) is not None]
        slugs = {item.slug for item in items}
        for path in sorted((self.root / bd.DRAFTS_DIR).glob("*/index.html")):
            slug = path.parent.name
            if bd.SLUG_RE.fullmatch(slug) and slug not in slugs:
                sha = self.git("rev-parse", f"HEAD:{bd.DRAFTS_DIR}/{slug}")
                items.append(Item(slug, slug, sha=sha))
        return items

    def validate(self, item: Item) -> dict:
        pull = self.api(f"repos/{self.repo}/pulls/{item.number}")
        current = self.pr_item(pull)
        if current is None or current.sha != item.sha or current.slug != item.slug:
            raise ReviewError(f"PR #{item.number} changed or closed. Refresh and review it again.")
        files = self.api(f"repos/{self.repo}/pulls/{item.number}/files?per_page=100", paginate=True)
        prefix = f"{bd.DRAFTS_DIR}/{item.slug}/"
        if not files or len(files) != pull.get("changed_files"):
            raise ReviewError(f"PR #{item.number}: incomplete file listing; refusing to merge.")
        for file in files:
            name = file["filename"]
            if (not name.startswith(prefix) or ".." in Path(name).parts
                    or file["status"] not in ("added", "modified")
                    or file.get("previous_filename")):
                raise ReviewError(f"PR #{item.number} changes files outside its draft: {display(name)}")
        if prefix + "index.html" not in {file["filename"] for file in files}:
            raise ReviewError(f"PR #{item.number} has no draft page.")
        latest = self.api(f"repos/{self.repo}/pulls/{item.number}")
        if self.pr_item(latest) != current:
            raise ReviewError(f"PR #{item.number} changed during validation. Refresh and review again.")
        return pull

    def reject(self, item: Item) -> None:
        if item.number is None:
            raise ReviewError("Already-merged drafts cannot be rejected by closing a PR.")
        self.validate(item)
        self.gh("pr", "close", str(item.number), "--repo", f"github.com/{self.repo}")

    def publish(self, item: Item, *, preview: bool, port: int) -> None:
        self.sync()
        if bd.load_linter(self.root) is None:
            raise ReviewError("scripts/voice-lint.py is required; publication stopped.")
        if item.number is not None:
            pull = self.validate(item)
            if pull.get("draft"):
                self.gh("pr", "ready", str(item.number), "--repo", f"github.com/{self.repo}")
            self.gh("pr", "merge", str(item.number), "--repo", f"github.com/{self.repo}",
                    f"--{self.merge_method}", "--match-head-commit", item.sha)
            merged = self.api(f"repos/{self.repo}/pulls/{item.number}")
            if not merged.get("merged"):
                raise ReviewError("PR has not merged (possibly queued). Rerun after it merges.")
            self.sync()
            self.git("merge-base", "--is-ancestor", merged["merge_commit_sha"], "HEAD")
        elif self.git("rev-parse", f"HEAD:{bd.DRAFTS_DIR}/{item.slug}") != item.sha:
            raise ReviewError("Merged draft changed since selection. Refresh and review again.")
        draft = self.root / bd.DRAFTS_DIR / item.slug
        if (any(path.is_symlink() for path in
                (self.root / "drafts", self.root / bd.DRAFTS_DIR, draft))
                or any(path.is_symlink() for path in draft.rglob("*"))):
            raise ReviewError("Draft contains symbolic links; review it manually.")
        head = self.git("rev-parse", "HEAD")
        previous = bd.newest_post(self.root)
        allowed = {f"{bd.DRAFTS_DIR}/{item.slug}/index.html",
                   f"{bd.DRAFTS_DIR}/{item.slug}/draft.json",
                   f"{bd.POSTS_DIR}/{item.slug}/index.html",
                   bd.BLOG_INDEX, bd.SITEMAP, bd.LLMS_TXT}
        if previous:
            allowed.add(f"{bd.POSTS_DIR}/{previous[0]}/index.html")
        # run_publish removes the draft directory, including any sidecar assets.
        allowed.update(str(path.relative_to(self.root)) for path in draft.rglob("*") if path.is_file())
        if bd.run_publish(self.root, item.slug) != 0:
            raise ReviewError("Publication blocked. Fix the merged draft and retry; no publication committed.")
        if bd.run_guard(self.root) != 0:
            raise ReviewError("Draft guard failed. Review local changes; nothing committed.")
        page = self.root / bd.POSTS_DIR / item.slug / "index.html"
        if preview and not preview_post(self.root, item.slug, port):
            raise ReviewError("Preview declined. Publication changes left uncommitted for review.")
        # Recheck after preview: manual edits must still pass before committing.
        lint = bd.lint_page(self.root, page.read_text(encoding="utf-8"))
        if lint["status"] not in ("CLEAN", "WARN") or bd.run_guard(self.root) != 0:
            raise ReviewError("Voice lint or draft guard did not pass. Nothing committed.")
        if self.git("rev-parse", "HEAD") != head:
            raise ReviewError("HEAD changed during publication. Review local changes manually.")
        tracked = self.git("diff", "--name-only", "--no-renames", "-z", "HEAD")
        untracked = self.git("ls-files", "--others", "--exclude-standard", "-z")
        changed = set(filter(None, tracked.split("\0"))) | set(filter(None, untracked.split("\0")))
        if not changed or changed - allowed:
            raise ReviewError("Unexpected working-tree changes. Review manually; nothing committed.")
        self.git("add", "-A", "--", *sorted(changed))
        message = (f"Publish blog post for {item.slug}\n\n{bd.lint_line(lint)}"
                   "\n\nCo-Authored-By: Warp <agent@warp.dev>")
        self.git("commit", "-m", message)
        self.git("push", "origin", f"HEAD:refs/heads/{self.base}")
        self.sync()


def preview_post(root: Path, slug: str, port: int) -> bool:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler,
                                directory=str(root / bd.SITE_DIR))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = f"http://127.0.0.1:{server.server_port}/blog/{slug}/"
        print(f"\nPreview: {url}")
        try:
            webbrowser.open(url)
            return input("Commit and push this post? [y/N] ").strip().lower() == "y"
        finally:
            server.shutdown()
            thread.join()


class Queue:
    def __init__(self, items: list[Item], preview: bool):
        self.items = items
        self.selected: set[str] = set()
        self.actions: dict[str, str] = {}
        self.cursor = 0
        self.preview = preview

    def assign(self, action: str) -> None:
        targets = self.selected or ({self.items[self.cursor].key} if self.items else set())
        for item in self.items:
            if item.key in targets:
                if action == "clear":
                    self.actions.pop(item.key, None)
                elif action != "reject" or item.number is not None:
                    self.actions[item.key] = action
        self.selected.clear()


def tui(screen, review: Review, preview: bool):
    queue = Queue(review.items(), preview)
    confirming = False
    notice = ""
    try:
        curses.curs_set(0)
    except curses.error:
        pass
    screen.keypad(True)

    def put(y, text, style=0):
        height, width = screen.getmaxyx()
        if 0 <= y < height:
            try:
                screen.addnstr(y, 0, display(text), max(0, width - 1), style)
            except curses.error:
                pass

    while True:
        screen.erase()
        height, _ = screen.getmaxyx()
        put(0, f"Blog draft review | {review.repo} | preview {'ON' if queue.preview else 'OFF'}")
        put(1, "j/k move  Space select  a all  p publish  r reject  c clear")
        put(2, "v preview  o open PR  R refresh  Enter review batch  q quit")
        rows = max(1, height - 8)
        start = max(0, queue.cursor - rows + 1)
        for index in range(start, min(len(queue.items), start + rows)):
            item = queue.items[index]
            selected = "*" if item.key in queue.selected else " "
            action = queue.actions.get(item.key, "-")
            put(4 + index - start, f"[{selected}] {action:7} {item.label:8} {item.title}",
                curses.A_REVERSE if index == queue.cursor else 0)
        if not queue.items:
            put(4, "No open draft-post PRs or merged local drafts.")
        publish_count = sum(a == "publish" for a in queue.actions.values())
        reject_count = sum(a == "reject" for a in queue.actions.values())
        put(height - 3, f"Queued: {publish_count} publish, {reject_count} reject. {notice}")
        put(height - 2, "CONFIRM: y executes queued actions; n goes back. Reject closes PRs."
            if confirming else "Actions run serially and stop on the first error.")
        screen.refresh()
        key = screen.getch()
        if confirming:
            if key == ord("y"):
                return [(item, queue.actions[item.key]) for item in queue.items
                        if item.key in queue.actions], queue.preview
            if key in (ord("n"), ord("q"), 27):
                confirming = False
            continue
        if key in (ord("q"), 27):
            return [], queue.preview
        if key in (curses.KEY_DOWN, ord("j")):
            queue.cursor = min(len(queue.items) - 1, queue.cursor + 1) if queue.items else 0
        elif key in (curses.KEY_UP, ord("k")):
            queue.cursor = max(0, queue.cursor - 1)
        elif key == ord(" ") and queue.items:
            item_key = queue.items[queue.cursor].key
            queue.selected.symmetric_difference_update({item_key})
        elif key == ord("a"):
            keys = {item.key for item in queue.items}
            queue.selected = set() if queue.selected == keys else keys
        elif key in (ord("p"), ord("r"), ord("c")):
            queue.assign({ord("p"): "publish", ord("r"): "reject", ord("c"): "clear"}[key])
            notice = "Merged drafts cannot be rejected." if key == ord("r") else ""
        elif key == ord("v"):
            queue.preview = not queue.preview
        elif key == ord("o") and queue.items:
            item = queue.items[queue.cursor]
            if item.number is not None:
                webbrowser.open(f"https://github.com/{review.repo}/pull/{item.number}")
        elif key == ord("R"):
            queue = Queue(review.items(), queue.preview)
            notice = "Refreshed; selections cleared."
        elif key in (10, 13, curses.KEY_ENTER) and queue.actions:
            confirming = True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=bd.ROOT, help="Repository checkout.")
    parser.add_argument("--preview", action="store_true", help="Preview each post before committing.")
    parser.add_argument("--port", type=int, default=8000, help="Preview port (0 chooses a free port).")
    parser.add_argument("--merge-method", choices=("squash", "merge", "rebase"), default="squash")
    args = parser.parse_args(argv)
    if not 0 <= args.port <= 65535:
        parser.error("--port must be between 0 and 65535")
    try:
        for tool in ("git", "gh"):
            if not shutil.which(tool):
                raise ReviewError(f"{tool} is required. Install it and run gh auth login.")
        if not sys.stdin.isatty() or not sys.stdout.isatty():
            raise ReviewError("Run this interactive tool in a terminal.")
        review = Review(args.root.resolve(), args.merge_method)
        print("Checking checkout and synchronizing with origin…")
        review.sync()
        batch, preview = curses.wrapper(tui, review, args.preview)
        for item, action in batch:
            print(f"\n{action.upper()} {item.label}: {display(item.title)}", flush=True)
            if action == "reject":
                review.preflight()
                review.reject(item)
            else:
                review.publish(item, preview=preview, port=args.port)
            print(f"Completed {action}: {item.label}", flush=True)
        print(f"\nFinished: {len(batch)} draft(s) processed.")
        return 0
    except (ReviewError, OSError, ValueError, KeyError, EOFError, curses.error) as error:
        print(f"\nStopped: {display(str(error))}\n"
              "No further drafts processed. Inspect git status and the PR before retrying.\n"
              "Local changes/commits are preserved; nothing is reset or force-pushed.",
              file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nCancelled. Inspect git status before retrying; any local work is preserved.",
              file=sys.stderr)
        return 130


if __name__ == "__main__":
    sys.exit(main())
