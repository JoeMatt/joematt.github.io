// Hover cards for GitHub links in blog posts.
//
// Repos show their description, language and stars. Pull requests and issues
// show their state, title and diff size. A card first shows the copy in
// /blog/github.json, which the Pages workflow writes at deploy
// (scripts/github_links.py cards), then asks the GitHub API for anything that
// can still change. Signed-out API calls are limited per visitor, so each
// answer is kept for an hour, merged pull requests are never asked for again,
// and the first refusal stops the calls for this visit.
//
// Cards open on mouse hover and keyboard focus. On touch a link is just a link.
(function () {
    'use strict';

    const LINKS = 'article.body a[href^="https://github.com/"]';
    const API = 'https://api.github.com/repos/';
    const CACHE = 'gh-card:';
    const TTL = 60 * 60 * 1000;
    const OPEN_DELAY = 180;
    const CLOSE_DELAY = 160;
    const GAP = 8;
    const EDGE = 12;

    let snapshot = null;
    let live = true;

    function parse(href) {
        const [owner, repo, kind, number] = new URL(href).pathname.split('/').filter(Boolean);
        if (!repo) return null;
        const name = owner + '/' + repo;
        if (!kind || kind === 'tree') return { type: 'repo', key: name, path: name };
        if ((kind === 'pull' || kind === 'issues') && /^\d+$/.test(number || '')) {
            return { type: 'ref', key: name + '#' + number, path: name + '/issues/' + number };
        }
        return null;
    }

    function loadSnapshot() {
        snapshot = snapshot || fetch('/blog/github.json')
            .then((r) => (r.ok ? r.json() : {}))
            .catch(() => ({}));
        return snapshot;
    }

    function readCache(key) {
        try {
            const hit = JSON.parse(sessionStorage.getItem(CACHE + key));
            return hit && Date.now() - hit.at < TTL ? hit.data : null;
        } catch (e) { return null; }
    }

    function writeCache(key, data) {
        try { sessionStorage.setItem(CACHE + key, JSON.stringify({ at: Date.now(), data })); } catch (e) { /* full or blocked */ }
    }

    // The same shapes scripts/github_links.py writes, minus the diff size.
    function shape(type, d) {
        if (type === 'repo') {
            return {
                description: d.description || '', language: d.language || '', stars: d.stargazers_count,
                forks: d.forks_count, pushed: (d.pushed_at || '').slice(0, 10), archived: !!d.archived
            };
        }
        const merged = d.pull_request && d.pull_request.merged_at;
        return {
            kind: d.pull_request ? 'pull' : 'issue',
            title: d.title,
            state: merged ? 'merged' : d.state === 'open' && d.draft ? 'draft' : d.state,
            author: d.user ? d.user.login : '',
            date: (merged || d.closed_at || d.created_at).slice(0, 10)
        };
    }

    async function refresh(target) {
        const cached = readCache(target.key);
        if (cached) return cached;
        if (!live) return null;
        try {
            const r = await fetch(API + target.path, { headers: { Accept: 'application/vnd.github+json' } });
            if (r.status === 404) return null;
            if (!r.ok) throw new Error('GitHub ' + r.status);
            const data = shape(target.type, await r.json());
            writeCache(target.key, data);
            return data;
        } catch (e) {
            live = false;
            return null;
        }
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    const count = (n) => Number(n).toLocaleString('en-US');
    const day = (iso) => new Date(iso + 'T00:00:00Z')
        .toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

    function draw(card, target, data) {
        const head = el('div', 'gh-card-head');
        const meta = el('div', 'gh-card-meta');
        const add = (text, className) => meta.appendChild(el('span', className, text));
        card.replaceChildren(head);

        if (target.type === 'repo') {
            const [owner, name] = target.key.split('/');
            const title = el('span', 'gh-card-repo', owner + '/');
            title.appendChild(el('strong', '', name));
            head.appendChild(title);
            if (data.archived) head.appendChild(el('span', 'gh-card-state', 'archived'));
            if (data.description) card.appendChild(el('p', 'gh-card-text', data.description));
            if (data.language) add(data.language, 'gh-card-lang');
            if (data.stars) add(count(data.stars) + (data.stars === 1 ? ' star' : ' stars'));
            if (data.forks) add(count(data.forks) + (data.forks === 1 ? ' fork' : ' forks'));
            if (data.pushed) add('Updated ' + day(data.pushed));
        } else {
            head.appendChild(el('span', 'gh-card-repo', target.key));
            const state = el('span', 'gh-card-state', data.state);
            state.dataset.state = data.kind === 'issue' && data.state === 'closed' ? 'done' : data.state;
            head.appendChild(state);
            card.appendChild(el('p', 'gh-card-title', data.title.replace(/`/g, '')));
            if (data.files !== undefined) {
                add('+' + count(data.additions), 'gh-card-add');
                add('\u2212' + count(data.deletions), 'gh-card-del');
                add(count(data.files) + (data.files === 1 ? ' file' : ' files'));
            }
            const verb = data.state === 'open' || data.state === 'draft' ? 'Opened' : data.state === 'merged' ? 'Merged' : 'Closed';
            add(verb + ' ' + day(data.date));
            if (data.author) add('by ' + data.author);
        }
        if (meta.childElementCount) card.appendChild(meta);
    }

    // Under the line of the link that was pointed at, or above it when there is no room.
    function place(card, link, y) {
        const rects = [...link.getClientRects()];
        const rect = rects.find((r) => y >= r.top && y <= r.bottom) || rects[0];
        if (!rect) return;
        const width = document.documentElement.clientWidth;
        const left = Math.max(EDGE, Math.min(rect.left, width - card.offsetWidth - EDGE));
        const below = rect.bottom + GAP;
        const above = rect.top - GAP - card.offsetHeight;
        const top = below + card.offsetHeight > window.innerHeight - EDGE && above > EDGE ? above : below;
        card.style.left = left + window.scrollX + 'px';
        card.style.top = top + window.scrollY + 'px';
    }

    (window.__pages || (window.__pages = {}))['github-cards'] = function (signal) {
        const article = document.querySelector('article.body');
        if (!article) return;
        const card = el('div', 'gh-card');
        card.id = 'gh-card';
        card.setAttribute('role', 'tooltip');
        card.hidden = true;
        document.body.appendChild(card);

        let active = null;
        let timer = 0;

        function close() {
            clearTimeout(timer);
            if (active) active.removeAttribute('aria-describedby');
            active = null;
            card.hidden = true;
        }

        async function open(link, target, y) {
            close();
            active = link;
            const current = () => active === link && !signal.aborted;
            const show = (data) => {
                draw(card, target, data);
                card.hidden = false;
                link.setAttribute('aria-describedby', card.id);
                place(card, link, y);
            };
            const saved = await loadSnapshot();
            if (!current()) return;
            const known = (saved[target.type === 'repo' ? 'repos' : 'refs'] || {})[target.key];
            if (known) show(known);
            if (known && known.state === 'merged') return;
            const fresh = await refresh(target);
            if (fresh && current()) show(Object.assign({}, known, fresh));
        }

        function later(link, y, delay) {
            const target = parse(link.href);
            clearTimeout(timer);
            if (link === active) return;
            timer = setTimeout(target ? () => open(link, target, y) : close, delay);
        }

        function closeSoon() {
            clearTimeout(timer);
            timer = setTimeout(close, CLOSE_DELAY);
        }

        article.addEventListener('pointerover', (e) => {
            const link = e.pointerType !== 'touch' && e.target.closest(LINKS);
            if (link) later(link, e.clientY, OPEN_DELAY);
        }, { signal });
        article.addEventListener('pointerout', (e) => {
            const link = e.target.closest(LINKS);
            if (link && !link.contains(e.relatedTarget)) closeSoon();
        }, { signal });
        article.addEventListener('focusin', (e) => {
            const link = e.target.closest(LINKS);
            if (link && link.matches(':focus-visible')) later(link, NaN, 0);
        }, { signal });
        article.addEventListener('focusout', closeSoon, { signal });
        card.addEventListener('pointerenter', () => clearTimeout(timer), { signal });
        card.addEventListener('pointerleave', closeSoon, { signal });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); }, { signal });
        window.addEventListener('resize', close, { signal });
        signal.addEventListener('abort', () => { close(); card.remove(); });
    };
})();
