
serve:
	hugo server

.PHONY: serve preview
preview:
	python3 -m http.server 8000 --bind 127.0.0.1 --directory static-site
