#!/usr/bin/env python3
"""Copy the shared shell from static-site/index.html into every other page.

Every page carries the same nav, background, search and terminal, between
these marker pairs:

    <!-- shell-head --> ... <!-- /shell-head -->   stylesheets, in <head>
    <!-- site-shell --> ... <!-- /site-shell -->   background canvas and nav
    <!-- site-search --> ... <!-- /site-search --> the ⌘K search dialog
    <!-- shell-tail --> ... <!-- /shell-tail -->   terminal and /js/shell.js

static-site/index.html is the source. Edit the nav there, then run

    python3 scripts/sync-shell.py          # rewrite the other pages
    python3 scripts/sync-shell.py --check  # exit 1 if any page is out of date

The Pages workflow runs it after scripts/project-directory.rb, which refreshes
the Projects menu in index.html only.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "static-site" / "index.html"
BLOCKS = ("shell-head", "site-shell", "site-search", "shell-tail")
TARGETS = ("static-site/**/index.html", "scripts/blog_templates/*.html", "drafts/blog/*/index.html")


def pattern(name: str) -> re.Pattern:
    return re.compile(rf"<!-- {name} -->\n.*?<!-- /{name} -->\n", re.S)


def main() -> int:
    check = "--check" in sys.argv[1:]
    source = SOURCE.read_text(encoding="utf-8")
    blocks = {}
    for name in BLOCKS:
        match = pattern(name).search(source)
        if not match:
            print(f"sync-shell: {SOURCE.relative_to(ROOT)} has no {name} block", file=sys.stderr)
            return 2
        blocks[name] = match.group(0)

    stale = []
    for glob in TARGETS:
        for path in sorted(ROOT.glob(glob)):
            if path == SOURCE:
                continue
            text = path.read_text(encoding="utf-8")
            if "<!-- site-shell -->" not in text:
                continue
            updated = text
            for name, block in blocks.items():
                updated = pattern(name).sub(lambda _m: block, updated, count=1)
            if updated != text:
                stale.append(path.relative_to(ROOT))
                if not check:
                    path.write_text(updated, encoding="utf-8")

    verb = "out of date" if check else "updated"
    for path in stale:
        print(f"sync-shell: {verb}: {path}")
    if not stale:
        print("sync-shell: every page matches index.html")
    return 1 if check and stale else 0


if __name__ == "__main__":
    sys.exit(main())
