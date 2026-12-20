// <site-terminal>: a dim navigation log in the bottom-left corner that can
// open into a real prompt. Passive layer only; the shell loads on first open.
// It never sends anything anywhere: audio and configuration are served locally.
import { shortcuts } from './launch.js?v=4';
const VERSION = '9';
const asset = (p) => new URL(`${p}?v=${VERSION}`, import.meta.url).href;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = matchMedia('(min-width: 900px)');
// Below this width the side margin is too narrow for the log, so the latest
// line peeks out of the >_ button for a moment instead of sitting behind content.
const roomy = matchMedia('(min-width: 1440px)');
const MAX_LINES = 18;
const CRT_KEY = 'st-crt';
const BOOT_KEY = 'st-booted';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 1200));

function isEditable(el) {
    if (!el) return false;
    const tag = el.tagName;
    return el.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function loadCss() {
    if (document.querySelector('link[data-site-terminal]')) return Promise.resolve();
    return new Promise((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = asset('./terminal.css');
        link.dataset.siteTerminal = '';
        link.onload = link.onerror = () => resolve();
        document.head.appendChild(link);
    });
}

export function setCrt(on) {
    let el = document.querySelector('.st-crt');
    if (on && !el) {
        el = document.createElement('div');
        el.className = 'st-crt';
        el.setAttribute('aria-hidden', 'true');
        document.body.appendChild(el);
    } else if (!on && el) {
        el.remove();
    }
    document.documentElement.classList.toggle('st-crt-on', !!on);
    try { on ? localStorage.setItem(CRT_KEY, '1') : localStorage.removeItem(CRT_KEY); } catch (e) {}
}

class SiteTerminal extends HTMLElement {
    connectedCallback() {
        this.config = null;
        this.lines = [];
        this.queue = [];
        this.frame = 0;
        this.shell = null;
        this.shellLoading = null;
        this.onKey = this.onKey.bind(this);
        document.addEventListener('keydown', this.onKey);
        idle(() => this.start());
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
        clearTimeout(this.previewTimer);
        this.removeShortcuts?.();
        this.observer && this.observer.disconnect();
    }

    async start() {
        await loadCss();
        try {
            const res = await fetch(this.getAttribute('config') || '/terminal.config.json', { credentials: 'same-origin' });
            this.config = await res.json();
        } catch (e) {
            this.config = { sections: [], projects: [], links: {}, boot: [] };
        }
        try { if (localStorage.getItem(CRT_KEY)) setCrt(true); } catch (e) {}
        this.render();
        this.removeShortcuts = shortcuts(this);
        this.watchSections();
        this.watchLinks();
        await this.boot();
        this.preview();
    }

    render() {
        this.log = document.createElement('span');
        this.log.className = 'st-log';
        this.log.setAttribute('aria-hidden', 'true');


        this.button = document.createElement('button');
        this.button.type = 'button';
        this.button.className = 'st-button';
        this.button.setAttribute('aria-label', 'Open terminal');
        this.button.setAttribute('aria-haspopup', 'dialog');
        this.button.title = 'Open terminal ( ` )';
        this.button.textContent = '>_';
        this.peek = document.createElement('span');
        this.peek.className = 'st-peek';
        this.peek.setAttribute('aria-hidden', 'true');
        this.button.append(this.peek, this.log);
        this.button.addEventListener('click', () => this.open());
        document.body.appendChild(this.button);
    }

    // Lines are batched into one animation frame and the oldest element is
    // reused, so the log never holds more than MAX_LINES nodes. While the boot
    // lines type out, other lines wait so they don't land in the middle.
    write(text) {
        if (!this.log || !desktop.matches) return;
        this.queue.push(text);
        if (!this.frame && !this.booting) this.frame = requestAnimationFrame(() => this.flush());
    }

    flush() {
        this.frame = 0;
        for (const text of this.queue.splice(0)) this.addLine(text);
    }

    addLine(text) {
        const line = this.lines.length >= MAX_LINES ? this.lines.shift() : document.createElement('span');
        line.className = 'st-line';
        line.textContent = text;
        this.log.appendChild(line);
        this.lines.push(line);
        this.showPeek(text);
        return line;
    }

    showPeek(text) {
        if (!this.peek || roomy.matches || !text) return;
        this.peek.textContent = text;
        this.button.classList.add('st-peeking');
        clearTimeout(this.peekTimer);
        this.peekTimer = setTimeout(() => this.button.classList.remove('st-peeking'), 2600);
    }

    async typeLine(text) {
        const line = this.addLine('');
        this.showPeek(text);
        for (let i = 1; i <= text.length; i++) {
            line.textContent = text.slice(0, i);
            await wait(18);
        }
    }

    async boot() {
        let booted = false;
        try { booted = !!sessionStorage.getItem(BOOT_KEY); sessionStorage.setItem(BOOT_KEY, '1'); } catch (e) {}
        const lines = (this.config.boot || []);
        if (booted || reduced.matches || !desktop.matches) { lines.slice(-1).forEach((l) => this.write(l)); return; }
        this.booting = true;
        try {
            for (const l of lines) { await this.typeLine(l); await wait(140); }
        } finally {
            this.booting = false;
            if (this.queue.length && !this.frame) this.frame = requestAnimationFrame(() => this.flush());
        }
    }

    // Display examples only. Never run commands or copy arguments into the rail.
    preview() {
        const examples = [
            ['whoami', 'Joe Mattiello'],
            ['projects', ...(this.config.projects || []).slice(0, 3).map(p => p.name)],
            ['resume', 'iOS / systems'],
            ['arcade', '12 cartridges'],
            ['hire', '15 min intro'],
            ['help', 'click to type'],
        ];
        let index = 0;
        const next = () => {
            if (!this.isConnected) return;
            if (roomy.matches && !document.hidden && !this.isOpen() && !document.querySelector('.ah[open]')) {
                const [command, ...result] = examples[index++ % examples.length];
                this.write('> ' + command);
                result.forEach(line => this.write('  ' + line));
            }
            if (!reduced.matches) this.previewTimer = setTimeout(next, 6500);
        };
        if (reduced.matches) examples.forEach(next);
        else next();
    }

    // Sections are looked up again after each in-site navigation (the shared
    // shell fires site:navigate), so the log follows whichever page is shown.
    watchSections() {
        let byEl = new Map();
        let current = null;
        const onEntries = (entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const s = byEl.get(entry.target);
                if (!s || s === current) continue;
                current = s;
                const max = document.documentElement.scrollHeight - innerHeight;
                const pct = max > 0 ? Math.round((scrollY / max) * 100) : 0;
                this.write(`> cd ~/${s.label}  [${pct}%]`);
            }
        };
        // rootMargin percentages resolve against the root's width, even for top
        // and bottom, so the central band is built from the viewport height in px.
        const observe = () => {
            this.observer && this.observer.disconnect();
            this.observer = null;
            const sections = (this.config.sections || [])
                .map((s) => ({ ...s, el: document.getElementById(s.id) }))
                .filter((s) => s.el);
            byEl = new Map(sections.map((s) => [s.el, s]));
            current = null;
            if (!sections.length || !('IntersectionObserver' in window)) return;
            const inset = Math.round(window.innerHeight * 0.45);
            this.observer = new IntersectionObserver(onEntries, { rootMargin: `-${inset}px 0px -${inset}px 0px` });
            sections.forEach((s) => this.observer.observe(s.el));
        };
        observe();
        document.addEventListener('site:navigate', (e) => {
            this.write(`> cd ${e.detail && e.detail.path || location.pathname}`);
            observe();
        });
        let lastHeight = window.innerHeight;
        let timer = 0;
        window.addEventListener('resize', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                if (window.innerHeight === lastHeight) return;
                lastHeight = window.innerHeight;
                observe();
            }, 200);
        }, { passive: true });
    }

    watchLinks() {
        document.addEventListener('click', (e) => {
            const a = e.target.closest && e.target.closest('a[href]');
            if (!a || (this.panel && this.panel.contains(a))) return;
            const href = a.getAttribute('href');
            if (href.startsWith('#') || href.startsWith('/#')) return; // section changes are logged by the observer
            let label = href;
            try {
                const u = new URL(a.href);
                if (u.protocol === 'mailto:') label = 'mail';
                else label = u.origin === location.origin ? u.pathname : u.host + u.pathname.replace(/\/$/, '');
            } catch (e) {}
            this.write(`> open ${label}${a.target === '_blank' ? ' (new tab)' : ''}`);
        }, { capture: true, passive: true });
        document.addEventListener('toggle', (e) => {
            const d = e.target;
            if (d && d.classList && d.classList.contains('drawer') && d.open) {
                const label = d.querySelector('.drawer-label');
                if (label) this.write(`> expand ${label.textContent.trim().toLowerCase().replace(/\s+/g, '-')}`);
            }
        }, true);
    }

    onKey(e) {
        if (this.isOpen()) return;
        if (e.key !== '`' && e.key !== '~') return;
        if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
        if (isEditable(document.activeElement)) return;
        const search = document.getElementById('searchOverlay');
        if (search && search.classList.contains('open')) return;
        e.preventDefault();
        this.open();
    }

    isOpen() { return !!(this.shell && this.shell.isOpen()); }

    async open() {
        if (!this.shell) {
            if (!this.shellLoading) {
                this.shellLoading = Promise.all([loadCss(), import(asset('./shell.js'))]).then(([, mod]) => {
                    const host = this;
                    this.shell = mod.createShell(this, {
                        get config() { return host.config || { sections: [], projects: [], links: {}, resume: {}, whoami: [], fortunes: [] }; },
                        asset,
                        setCrt,
                        crtOn: () => !!document.querySelector('.st-crt'),
                    });
                    this.panel = this.shell.panel;
                });
            }
            await this.shellLoading;
        }
        this.write('> open terminal');
        this.shell.open(document.activeElement);
    }

    close() { this.shell && this.shell.close(); }
}

if (!customElements.get('site-terminal')) customElements.define('site-terminal', SiteTerminal);
