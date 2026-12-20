import tempfile
import unittest
from pathlib import Path

from scripts.jaguar_feed import export


class FeedTest(unittest.TestCase):
    def test_only_indexed_jaguar_articles_and_no_author_card(self):
        with tempfile.TemporaryDirectory() as tmp:
            blog = Path(tmp)
            (blog / 'index.html').write_text('<a href="/blog/one/"></a>' * 2 + '<a href="/blog/two/"></a>')
            page = ('<meta property="article:tag" content="Atari Jaguar">'
                    '<meta property="article:published_time" content="2026-12-01">'
                    '<meta property="og:title" content="A &amp; B">'
                    '<article class="body"><div class="container"><p>Test</p>'
                    '<div class="section-rule"></div><aside class="about-author">Bio</aside></div></article>')
            for name in ('one', 'two', 'unlisted'):
                (blog / name).mkdir()
                (blog / name / 'index.html').write_text(page.replace('Atari Jaguar', 'Other') if name == 'two' else page)
            self.assertEqual(export(blog), [dict(slug='one', date='2026-12-01', title='A & B', body='<p>Test</p>')])
            for bad in (page + '<meta name="blog-draft">', page.replace('about-author', 'changed')):
                (blog / 'one/index.html').write_text(bad)
                with self.assertRaises(ValueError):
                    export(blog)
