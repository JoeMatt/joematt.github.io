# joemattiello.dev

[![Pages deploy](https://github.com/JoeMatt/joematt.github.io/actions/workflows/pages.yml/badge.svg)](https://github.com/JoeMatt/joematt.github.io/actions/workflows/pages.yml)
[![Site Audit](https://github.com/JoeMatt/joematt.github.io/actions/workflows/site-audit.yml/badge.svg)](https://github.com/JoeMatt/joematt.github.io/actions/workflows/site-audit.yml)
[![License](https://img.shields.io/github/license/JoeMatt/joematt.github.io)](LICENSE.md)
[![Discussions](https://img.shields.io/badge/GitHub-Discussions-57606a?logo=github)](https://github.com/JoeMatt/joematt.github.io/discussions)

## Extensions

Source for my [portfolio and engineering blog](https://joemattiello.dev/). The project directory links to the apps I work on and their repositories. The blog covers the work behind those releases.

## Preview the site

With Python 3 and Make installed, run this from the repository root.

```sh
make preview
```

Open [localhost:8000](http://localhost:8000/) to browse the checked-in site, including the project directory. Edits under `static-site/` appear on refresh.

## Where to make changes

| Change | File or directory |
| --- | --- |
| Home page and navigation | [static-site/index.html](static-site/index.html) |
| Blog posts and blog index | [static-site/blog/](static-site/blog/) |
| Featured projects and groups | [data/project-directory.yml](data/project-directory.yml) |
| Directory styles and search behavior | [static-site/catalog/](static-site/catalog/) |
| Writing style | [VOICE.md](VOICE.md) |

After editing the project list, run `ruby scripts/project-directory.rb` with an authenticated GitHub CLI, then preview the result. The generator reads public repository metadata and updates the local directory snapshot.

## Publishing

The [Pages workflow](.github/workflows/pages.yml) refreshes the directory and publishes `static-site/` to `gh-pages` on pushes to `master`. Its weekly run refreshes repository metadata between edits.

The repository also contains the Hugo project from which the portfolio grew. To work on its templates, run `git submodule update --init --recursive`, then `make serve` with Hugo installed. The original Hugo Resume license is in [LICENSE.md](LICENSE.md).
