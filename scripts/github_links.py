#!/usr/bin/env python3
"""GitHub links and hover card data for the blog.

    python3 scripts/github_links.py link           # link mentions in published posts
    python3 scripts/github_links.py link --check   # exit 1 if a post has unlinked mentions
    python3 scripts/github_links.py cards          # write static-site/blog/github.json
    python3 scripts/github_links.py verify         # exit 1 if a linked repo, PR, issue or commit is a 404

`link` turns three things in a post body into links, and leaves existing links,
headings and code blocks alone:

- the first mention of each repo named in data/github-links.json
- every #123, which means that number in the repo the post is about
- a hash straight after "merge commit" or "merged as"

blog_drafts.py runs the same code on new drafts and again on publish.

`cards` runs in the Pages workflow. static-site/js/github-cards.js reads the
file it writes, so a hover card shows without a call to GitHub.
"""

from __future__ import annotations

import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LINKS_PATH = "data/github-links.json"
SOURCES_PATH = "data/blog-sources.json"
POSTS_DIR = "static-site/blog"
CARDS_PATH = "static-site/blog/github.json"
WORKERS = 8

# Same body boundary as jaguar_feed.py: the author box and post footer stay out.
BODY_RE = re.compile(r'(<article class="body">\s*<div class="container">)(.*?)'
                     r'(<div class="section-rule"></div>\s*<aside class="about-author">)', re.S)
_TOKEN_RE = re.compile(r"(<!--.*?-->|<[^>]+>)", re.S)
_TAG_RE = re.compile(r"<(/?)([a-zA-Z][\w-]*)")
_SKIP_TAGS = {"a", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "script", "style", "svg", "button", "summary"}
_REF = r"(?<![\w/&#])#(\d{2,})\b"
_REF_RE = re.compile(r"(?<!test )" + _REF)
_COMMIT_LEAD_RE = re.compile(r"\bmerge commit (?:is |was )?$|\bmerged (?:[\w-]+ ){0,4}as (?:merge commit )?$", re.I)
_SHA_RE = re.compile(r"[0-9a-f]{7,40}")
_REPO_URL_RE = re.compile(r"https://github\.com/([\w.-]+/[\w.-]+?)(?:/tree/[^\"#?]*)?/?(?:[?#][^\"]*)?")
_HREF_RE = re.compile(r'href="(https://github\.com/[^"]+)"')
_COMMIT_RE = re.compile(r"https://github\.com/([\w.-]+/[\w.-]+)/commit/([0-9a-f]{7,40})")
_CARD_RE = re.compile(r"https://github\.com/([\w.-]+/[\w.-]+)(?:/(?:pull|issues)/(\d+))?")


def anchor(url: str, label_html: str) -> str:
    return f'<a href="{url}" target="_blank" rel="noopener">{label_html}</a>'


def load_names(root: Path) -> dict[str, str]:
    path = root / LINKS_PATH
    return json.loads(path.read_text(encoding="utf-8"))["names"] if path.exists() else {}


def linkify(body: str, repo: str, names: dict[str, str]) -> str:
    """Link repo names, #numbers and merge commits in post body HTML. Safe to run twice."""
    lookup = {**names, **{full: full for full in names.values()}}
    seen = {match.group(1).lower() for url in _HREF_RE.findall(body)
            if (match := _REPO_URL_RE.fullmatch(url))}
    ordered = "|".join(re.escape(name) for name in sorted(lookup, key=len, reverse=True))
    # "Provenance EMU" is the app's name and links to its site; the org and the wiki aren't this repo.
    name_re = re.compile(rf"(?<![\w/.@#-])({ordered})(?![\w/-]|\.\w| (?:EMU|org|wiki)\b)") if ordered else None

    def name_link(name: str, label: str) -> str | None:
        target = lookup.get(name)
        if not target or target.lower() in seen:
            return None
        seen.add(target.lower())
        return anchor(f"https://github.com/{target}", label)

    def ref_link(number: str, label: str) -> str:
        # GitHub redirects /issues/N to the pull request when N is one.
        return anchor(f"https://github.com/{repo}/issues/{number}", label)

    def link_text(text: str) -> str:
        pattern = "|".join(part for part in (name_re and name_re.pattern, repo and _REF_RE.pattern) if part)
        if not pattern:
            return text

        def replace(match: re.Match) -> str:
            label = match.group(0)
            if label.startswith("#"):
                return ref_link(label[1:], label)
            return name_link(label, label) or label

        return re.sub(pattern, replace, text)

    tokens = _TOKEN_RE.split(body)
    out: list[str] = []
    skip: list[str] = []
    before = ""  # Plain text of the current run, to spot "merge commit <code>".
    index = 0
    while index < len(tokens):
        token = tokens[index]
        index += 1
        tag = _TAG_RE.match(token) if token.startswith("<") else None
        if tag:
            closing, name = bool(tag.group(1)), tag.group(2).lower()
            if name == "code" and not closing and not skip and tokens[index + 1:index + 2] == ["</code>"]:
                text = tokens[index]
                whole = f"{token}{text}</code>"
                ref = re.fullmatch(_REF, text)
                linked = None
                if ref and repo:
                    linked = ref_link(ref.group(1), whole)
                elif repo and _SHA_RE.fullmatch(text) and _COMMIT_LEAD_RE.search(re.sub(r"\s+", " ", before)):
                    linked = anchor(f"https://github.com/{repo}/commit/{text}", whole)
                out.append(linked or name_link(text, whole) or whole)
                before += text
                index += 2
                continue
            if name in _SKIP_TAGS:
                if not closing:
                    skip.append(name)
                elif name in skip:
                    while skip.pop() != name:
                        pass
            if name in ("p", "li", "div", "td"):
                before = ""
            out.append(token)
        elif token.startswith("<!--"):
            out.append(token)
        else:
            before += token
            out.append(token if skip else link_text(token))
    return "".join(out)


# ──────────────────────────────────────────────────────────────────────
# Published posts
# ──────────────────────────────────────────────────────────────────────

def post_repo(root: Path, slug: str) -> str:
    """The repo a post's bare #numbers belong to, or "" when it isn't about one repo."""
    links = json.loads((root / LINKS_PATH).read_text(encoding="utf-8"))
    if slug in links["posts"]:
        return links["posts"][slug]
    for source in json.loads((root / SOURCES_PATH).read_text(encoding="utf-8"))["sources"]:
        if slug.startswith(source["slug"] + "-"):
            return source["repo"]
    return ""


def posts(root: Path) -> list[Path]:
    return sorted((root / POSTS_DIR).glob("*/index.html"))


def link_page(root: Path, path: Path) -> tuple[str, str]:
    """A post's HTML as it is and with every mention linked."""
    page = path.read_text(encoding="utf-8")
    repo, names = post_repo(root, path.parent.name), load_names(root)
    return page, BODY_RE.sub(lambda m: m.group(1) + linkify(m.group(2), repo, names) + m.group(3), page, count=1)


def run_link(root: Path, check: bool) -> int:
    stale = []
    for path in posts(root):
        page, linked = link_page(root, path)
        if linked != page:
            stale.append(path)
            print(f"{'unlinked mentions' if check else 'linked'}: {path.relative_to(root)}")
            if not check:
                path.write_text(linked, encoding="utf-8")
    return 1 if check and stale else 0


# ──────────────────────────────────────────────────────────────────────
# Hover card data
# ──────────────────────────────────────────────────────────────────────

def linked_urls(root: Path) -> list[str]:
    """Every GitHub URL in the body of a published post."""
    bodies = (BODY_RE.search(path.read_text(encoding="utf-8")) for path in posts(root))
    return [url for body in bodies if body for url in _HREF_RE.findall(body.group(2))]


def linked_targets(root: Path) -> tuple[list[str], list[tuple[str, int]]]:
    """Every repo, and every (repo, number), that a published post links to."""
    repos, refs = {}, {}
    for url in linked_urls(root):
        match = _CARD_RE.match(url)
        if match:
            repo = repos.setdefault(match.group(1).lower(), match.group(1))
            if match.group(2):
                refs[(repo, int(match.group(2)))] = True
    return sorted(repos.values(), key=str.lower), sorted(refs, key=lambda ref: (ref[0].lower(), ref[1]))


def repo_card(data: dict) -> dict:
    return {
        "description": data.get("description") or "",
        "language": data.get("language") or "",
        "stars": data["stargazers_count"],
        "forks": data["forks_count"],
        "pushed": (data.get("pushed_at") or "")[:10],
        "archived": bool(data.get("archived")),
    }


def ref_card(issue: dict, pull: dict | None) -> dict:
    merged = (issue.get("pull_request") or {}).get("merged_at")
    card = {
        "kind": "pull" if issue.get("pull_request") else "issue",
        "title": issue["title"],
        "state": "merged" if merged else "draft" if issue["state"] == "open" and issue.get("draft")
                 else issue["state"],
        "author": (issue.get("user") or {}).get("login", ""),
        "date": (merged or issue.get("closed_at") or issue["created_at"])[:10],
    }
    if pull:
        card.update(additions=pull["additions"], deletions=pull["deletions"], files=pull["changed_files"])
    return card


def fetch_cards(root: Path, gh, api_error: type[Exception], commits: bool = False) -> tuple[dict, list[str], list[str]]:
    """Card data, the links that are 404s, and the lookups that failed another way."""
    repos, refs = linked_targets(root)
    missing, failed = [], []

    def attempt(label: str, work):
        try:
            return work()
        except api_error as error:
            if error.status in (404, 410, 422):  # 422 is an unknown commit.
                missing.append(label)
            else:
                failed.append(f"{label}: {error}")
            return None

    def get_repo(repo: str):
        def work():
            data = gh.get(f"/repos/{repo}")
            if data.get("private"):
                missing.append(f"{repo} (private)")
                return None
            return repo_card(data)
        return attempt(repo, work)

    def get_ref(ref: tuple[str, int]):
        repo, number = ref

        def work():
            issue = gh.get(f"/repos/{repo}/issues/{number}")
            pull = gh.get(f"/repos/{repo}/pulls/{number}") if issue.get("pull_request") else None
            return ref_card(issue, pull)
        return attempt(f"{repo}#{number}", work)

    with ThreadPoolExecutor(WORKERS) as pool:
        repo_cards = dict(zip(repos, pool.map(get_repo, repos)))
        # Never publish a title from a repo that isn't public.
        public = [ref for ref in refs if repo_cards.get(ref[0])]
        ref_cards = dict(zip((f"{repo}#{number}" for repo, number in public), pool.map(get_ref, public)))
        if commits:
            wanted = sorted({match.groups() for url in linked_urls(root) if (match := _COMMIT_RE.match(url))})
            list(pool.map(lambda c: attempt("@".join(c), lambda: gh.get(f"/repos/{c[0]}/commits/{c[1]}")), wanted))
    data = {"repos": {key: card for key, card in repo_cards.items() if card},
            "refs": {key: card for key, card in ref_cards.items() if card}}
    return data, sorted(missing), sorted(failed)


def run_fetch(root: Path, write: bool) -> int:
    from blog_drafts import GitHub, GitHubError  # Here, because blog_drafts imports this module.

    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    data, missing, failed = fetch_cards(root, GitHub(token), GitHubError, commits=not write)
    level = "warning" if write else "error"
    for item in missing:
        print(f"::{level}::A blog post links to {item}, which is not public on GitHub")
    for item in failed:
        print(f"::warning::GitHub lookup failed for {item}")
    print(f"{len(data['repos'])} repos, {len(data['refs'])} pull requests and issues, "
          f"{len(missing)} not found, {len(failed)} failed")
    if write:
        (root / CARDS_PATH).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
                                       encoding="utf-8")
        return 0  # A card without data is still a link. Never hold up a deploy for it.
    return 1 if missing else 0


def main(argv: list[str]) -> int:
    if argv in (["link"], ["link", "--check"]):
        return run_link(ROOT, check="--check" in argv)
    if argv in (["cards"], ["verify"]):
        return run_fetch(ROOT, write=argv == ["cards"])
    print(__doc__.split("\n\n")[1], file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
