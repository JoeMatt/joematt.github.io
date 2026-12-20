"""Export published Atari Jaguar articles for virtualjaguar.org/news.html."""
import html
import json
import re
from datetime import date
from pathlib import Path


def export(blog):
    index = (blog / "index.html").read_text(encoding="utf-8")
    posts = []
    for slug in sorted(set(re.findall(r'href="/blog/([a-z0-9-]+)/"', index))):
        page = (blog / slug / "index.html").read_text(encoding="utf-8")
        if '<meta property="article:tag" content="Atari Jaguar">' not in page:
            continue
        if 'name="blog-draft"' in page or "data-blog-draft" in page:
            raise ValueError(f"Draft in public blog: {slug}")
        # The shared blog template keeps bylines and navigation outside this span.
        body = re.search(r'<article class="body">\s*<div class="container">(.*?)'
                         r'<div class="section-rule"></div>\s*<aside class="about-author">', page, re.S)
        if not body or not body[1].strip():
            raise ValueError(f"Missing article body: {slug}")
        meta = dict(re.findall(r'<meta property="([^"]+)" content="([^"]*)"', page))
        posts.append(dict(slug=slug, title=html.unescape(meta["og:title"]),
                          date=date.fromisoformat(meta["article:published_time"]).isoformat(),
                          body=body[1].strip()))
    if not posts:
        raise ValueError("Refusing to publish an empty Jaguar feed")
    return sorted(posts, key=lambda p: (p["date"], p["slug"]), reverse=True)


if __name__ == "__main__":
    blog = Path(__file__).resolve().parents[1] / "static-site" / "blog"
    posts = export(blog)
    (blog / "jaguar.json").write_text(json.dumps(posts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {len(posts)} Jaguar posts")
