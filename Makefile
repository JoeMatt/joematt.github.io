
serve:
	hugo server

.PHONY: serve preview drafts-preview test test-terminal
preview:
	python3 -m http.server 8000 --bind 127.0.0.1 --directory static-site

# Draft posts from drafts/blog/, served from the repo root so /drafts/blog/<slug>/ works.
drafts-preview:
	python3 -m http.server 8001 --bind 127.0.0.1

test:
	python3 -m unittest discover -s tests

# <site-terminal> checks in jsdom. Needs Node 20+.
test-terminal:
	cd tests/terminal && npm install --no-audit --no-fund && npm test
