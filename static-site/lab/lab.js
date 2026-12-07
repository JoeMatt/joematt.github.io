// Shared by every layout prototype: the switcher, and a hook that lets a
// layout reveal a hidden section before anything scrolls to it (nav links,
// #hash deep links, and the ⌘K search all land here).
(() => {
    const LAB = (window.LAB = { revealers: [] });

    // Each layout registers fn(el) that unhides whatever container hides el.
    LAB.ensureVisible = (el) => {
        if (!el) return;
        LAB.revealers.forEach((fn) => fn(el));
    };

    const origScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...args) {
        LAB.ensureVisible(this);
        return origScroll.apply(this, args);
    };

    const targetFor = (hash) => {
        if (!hash || hash.length < 2) return null;
        try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return null; }
    };

    // Capture phase: unhide before the browser (or the page's own handler) scrolls.
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[href^="#"]');
        if (a) LAB.ensureVisible(targetFor(a.getAttribute('href')));
    }, true);

    const fromHash = () => {
        const el = targetFor(location.hash);
        if (!el) return;
        LAB.ensureVisible(el);
        requestAnimationFrame(() => origScroll.call(el, { block: 'start' }));
    };
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('load', fromHash);

    // Switcher pill
    const here = window.LAB_LAYOUT;
    const nav = document.createElement('div');
    nav.setAttribute('role', 'navigation');
    nav.className = 'lab-switch';
    nav.setAttribute('aria-label', 'Layout prototypes');
    nav.innerHTML = '<span>LAB</span>' +
        [['/', 'Live', ''], ['/lab/layout-a.html', 'A', ' · Tabs'], ['/lab/layout-b.html', 'B', ' · Rail'], ['/lab/layout-c.html', 'C', ' · Resume-first']]
            .map(([href, key, name]) => `<a href="${href}"${href.endsWith(`layout-${here}.html`) ? ' aria-current="page"' : ''}>${key}<em>${name}</em></a>`)
            .join('');
    document.body.appendChild(nav);
})();
