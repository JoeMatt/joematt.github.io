#!/usr/bin/env python3
"""Build homepage layout prototypes in static-site/lab/ from static-site/index.html.

Each prototype is the live homepage plus a per-layout stylesheet and script
that rearrange the existing sections in the browser. Content stays in sync
with index.html: rerun this after editing the homepage.

    python3 scripts/lab-layouts.py [path/to/index.html]

Then `make preview` and open http://127.0.0.1:8000/lab/.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "static-site/index.html"
OUT = ROOT / "static-site/lab"

LAYOUTS = {
    "a": "Tabbed hub",
    "b": "Section rail + condensed cards",
    "c": "Resume-first dashboard",
}


def base(html: str) -> str:
    # Prototypes must not be indexed, counted, or claim to be the canonical page.
    html = re.sub(r'\s*<script type="application/ld\+json">.*?</script>', "", html, flags=re.S)
    html = re.sub(r'\s*<script[^>]*plausible[^>]*></script>', "", html)
    html = re.sub(r'\s*<link rel="canonical"[^>]*>', "", html)
    # Relative asset paths break one directory down; make them root-absolute.
    html = re.sub(
        r'(\s(?:src|srcset|poster)=")(?!https?:|/|#|data:)([^"]+)"',
        r'\1/\2"',
        html,
    )
    return html


def build(html: str, key: str, name: str) -> str:
    html = html.replace(
        "<head>",
        '<head>\n    <meta name="robots" content="noindex, nofollow">',
        1,
    )
    html = re.sub(r"<title>(.*?)</title>", rf"<title>[Lab {key.upper()}: {name}] \1</title>", html, count=1)
    html = html.replace(
        "</head>",
        f'    <link rel="stylesheet" href="/lab/lab.css">\n'
        f'    <link rel="stylesheet" href="/lab/{key}.css">\n</head>',
        1,
    )
    html = html.replace(
        "</body>",
        f'<script>window.LAB_LAYOUT = "{key}";</script>\n'
        f'<script src="/lab/lab.js"></script>\n'
        f'<script src="/lab/{key}.js"></script>\n</body>',
        1,
    )
    return html


def main() -> None:
    html = base(SRC.read_text(encoding="utf-8"))
    for key, name in LAYOUTS.items():
        out = OUT / f"layout-{key}.html"
        out.write_text(build(html, key, name), encoding="utf-8")
        print(f"wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
