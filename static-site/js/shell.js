// Shared shell for joemattiello.dev.
//
// Every page carries the same shell: the animated background (#siteBg), the
// top nav, ⌘K search and the terminal. This file runs them, and turns clicks
// on links to other pages of this site into in-place navigation: it fetches
// the next page, swaps its content into #page, updates the title, meta and
// page styles, and pushes a real URL. The background keeps animating the
// whole time. Every page is still a complete HTML file, so direct loads,
// crawlers and shared links get the full server-rendered page, and any
// failure falls back to a normal page load.
//
// Page scripts register a mount function instead of running at load:
//   (window.__pages ||= {}).home = function (signal) { ... }
// and mark their <script> tag with data-mount="home". The shell calls the
// mount each time that page is shown, with an AbortSignal that fires when the
// visitor leaves it.
(function () {
    'use strict';

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pages = window.__pages || (window.__pages = {});

    // ===== BACKGROUND =====
    // Subtle floating particles across the whole viewport. One canvas lives
    // outside #page, so it never restarts on in-site navigation.
    function startBackground() {
        const canvas = document.getElementById('siteCanvas');
        if (!canvas || !canvas.getContext) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        let particles = [];
        let w = 0, h = 0, frame = 0;

        function resize() {
            w = canvas.width = canvas.offsetWidth;
            h = canvas.height = canvas.offsetHeight;
            particles = [];
            const count = Math.min(140, Math.floor((w * h) / 18000));
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: (Math.random() - 0.5) * 0.3,
                    r: Math.random() * 1.2 + 0.3,
                    alpha: Math.random() * 0.3 + 0.05
                });
            }
        }

        function draw(move) {
            ctx.clearRect(0, 0, w, h);
            for (const p of particles) {
                if (move) {
                    p.x += p.vx; p.y += p.vy;
                    if (p.x < 0) p.x = w; else if (p.x > w) p.x = 0;
                    if (p.y < 0) p.y = h; else if (p.y > h) p.y = 0;
                }
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(0, 229, 153, ${p.alpha})`;
                ctx.fill();
            }
            ctx.lineWidth = 0.5;
            for (let i = 0; i < particles.length; i++) {
                for (let j = i + 1; j < particles.length; j++) {
                    const dx = particles[i].x - particles[j].x;
                    const dy = particles[i].y - particles[j].y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < 14400) {
                        const dist = Math.sqrt(d2);
                        ctx.beginPath();
                        ctx.moveTo(particles[i].x, particles[i].y);
                        ctx.lineTo(particles[j].x, particles[j].y);
                        ctx.strokeStyle = `rgba(0, 229, 153, ${0.04 * (1 - dist / 120)})`;
                        ctx.stroke();
                    }
                }
            }
        }

        function loop() {
            frame = 0;
            if (document.hidden || reduced.matches) return;
            draw(true);
            frame = requestAnimationFrame(loop);
        }
        function start() {
            if (reduced.matches) { draw(false); return; }
            if (!frame && !document.hidden) frame = requestAnimationFrame(loop);
        }

        resize();
        draw(false);
        start();
        let timer = 0;
        addEventListener('resize', () => {
            clearTimeout(timer);
            timer = setTimeout(() => { resize(); draw(false); }, 150);
        }, { passive: true });
        document.addEventListener('visibilitychange', start);
        reduced.addEventListener && reduced.addEventListener('change', start);
    }

    // ===== NAV =====
    const nav = document.getElementById('nav');
    const navLinks = document.getElementById('navLinks');
    const hamburger = document.getElementById('hamburger');
    const projectMenu = document.getElementById('project-menu');

    function syncNavScroll() {
        if (nav) nav.classList.toggle('scrolled', window.scrollY > 50);
    }

    function markCurrent() {
        if (!navLinks) return;
        const path = location.pathname;
        navLinks.querySelectorAll('a[href^="/"]').forEach((a) => {
            const href = a.getAttribute('href');
            const on = !href.includes('#') && href !== '/' && path.startsWith(href);
            if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        });
    }

    function startNav() {
        addEventListener('scroll', syncNavScroll, { passive: true });
        syncNavScroll();
        if (hamburger && navLinks) {
            hamburger.addEventListener('click', () => navLinks.classList.toggle('open'));
            navLinks.addEventListener('click', (e) => {
                if (e.target.closest('a')) navLinks.classList.remove('open');
            });
        }
        if (projectMenu) {
            document.addEventListener('click', (event) => {
                if (!projectMenu.contains(event.target) || event.target.closest('a')) projectMenu.open = false;
            });
            document.addEventListener('keydown', (event) => {
                if (event.key === 'Escape' && projectMenu.open) {
                    projectMenu.open = false;
                    projectMenu.querySelector('summary').focus();
                }
            });
        }
        markCurrent();
    }

    // Open every <details> drawer around a target, then scroll to it.
    function reveal(target, smooth) {
        for (let d = target && target.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
            if (d.id !== 'project-menu') d.open = true;
        }
        requestAnimationFrame(() => target.scrollIntoView({
            behavior: smooth && !reduced.matches ? 'smooth' : 'auto', block: 'start'
        }));
    }

    // ===== PAGE MOUNTS =====
    let controller = new AbortController();
    const loadedScripts = new Set();

    function mountAll(root) {
        const names = [];
        root.querySelectorAll('script[data-mount]').forEach((s) => names.push(s.dataset.mount));
        for (const name of names) {
            const fn = pages[name];
            if (typeof fn !== 'function') continue;
            try {
                const result = fn(controller.signal);
                if (result && typeof result.catch === 'function') result.catch((e) => console.warn(e));
            } catch (e) {
                console.warn('mount ' + name + ' failed', e);
            }
        }
    }

    function loadScript(src) {
        return new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = src;
            s.async = false;
            s.onload = s.onerror = () => resolve();
            document.body.appendChild(s);
        });
    }

    // ===== IN-SITE NAVIGATION =====
    const HEAD_SELECTORS = [
        'title', 'meta[name="description"]', 'meta[name="robots"]', 'meta[name="keywords"]',
        'meta[property^="og:"]', 'meta[property^="article:"]', 'meta[name^="twitter:"]',
        'link[rel="canonical"]', 'link[rel="alternate"]', 'script[type="application/ld+json"]',
        'style[data-page-style]'
    ].join(',');

    function routable(url) {
        if (url.origin !== location.origin) return false;
        // A document navigation is needed to enter or leave the range-check CSP.
        if ([location.pathname, url.pathname].some(path => path.startsWith('/security/'))) return false;
        const last = url.pathname.split('/').pop();
        // Folders and .html pages only; files (images, JSON, PDFs, video) load normally.
        return last === '' || last.endsWith('.html');
    }

    function samePage(url) {
        return url.pathname === location.pathname && url.search === location.search;
    }

    function stylesheetsReady(doc) {
        const waits = [];
        const have = new Set([...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href));
        doc.querySelectorAll('head link[rel="stylesheet"]').forEach((l) => {
            const href = new URL(l.getAttribute('href'), location.href).href;
            if (have.has(href)) return;
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            waits.push(new Promise((r) => { link.onload = link.onerror = r; setTimeout(r, 2500); }));
            document.head.appendChild(link);
        });
        return Promise.all(waits);
    }

    function swapHead(doc) {
        document.head.querySelectorAll(HEAD_SELECTORS).forEach((n) => n.remove());
        const anchor = document.head.querySelector('link[rel="stylesheet"][href^="/catalog/directory.css"]');
        doc.head.querySelectorAll('title, meta[name="description"], meta[name="robots"], meta[name="keywords"], meta[property^="og:"], meta[property^="article:"], meta[name^="twitter:"], link[rel="canonical"], link[rel="alternate"], script[type="application/ld+json"]')
            .forEach((n) => document.head.appendChild(document.importNode(n, true)));
        doc.head.querySelectorAll('style').forEach((n) => {
            const style = document.importNode(n, true);
            style.setAttribute('data-page-style', '');
            if (anchor && anchor.nextSibling) document.head.insertBefore(style, anchor.nextSibling);
            else document.head.appendChild(style);
        });
    }

    let navId = 0;
    async function navigate(href, opts) {
        opts = opts || {};
        const url = new URL(href, location.href);
        if (!routable(url)) { location.assign(url.href); return; }
        if (samePage(url) && !opts.pop) {
            if (url.hash) {
                const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
                history.pushState(history.state, '', url.href);
                if (target) reveal(target, true);
            } else {
                window.scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
            }
            return;
        }
        const id = ++navId;
        const page = document.getElementById('page');
        if (page && !reduced.matches) page.classList.add('is-leaving');

        let doc;
        try {
            const res = await fetch(url.pathname + url.search, { headers: { Accept: 'text/html' }, credentials: 'same-origin' });
            const type = res.headers.get('content-type') || '';
            if (!res.ok || !type.includes('text/html')) throw new Error('not a page');
            doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        } catch (e) {
            if (id === navId) location.assign(url.href);
            return;
        }
        if (id !== navId) return;
        const next = doc.getElementById('page');
        if (!next || !page) { location.assign(url.href); return; }

        await stylesheetsReady(doc);
        if (id !== navId) return;

        // Leave the current page.
        controller.abort();
        controller = new AbortController();
        if (!opts.pop) history.replaceState(Object.assign({}, history.state, { scrollY: window.scrollY }), '');

        swapHead(doc);
        if (!opts.pop) history.pushState({ scrollY: 0 }, '', url.href);

        const fresh = document.importNode(next, true);
        if (!reduced.matches) fresh.classList.add('is-leaving');
        page.replaceWith(fresh);
        if (navLinks) navLinks.classList.remove('open');
        if (projectMenu) projectMenu.open = false;
        markCurrent();
        closeSearch();

        // Scroll before mounting so page scripts see the right hash and position.
        const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (!target) window.scrollTo({ top: opts.scrollY || 0, behavior: 'instant' });

        // Load scripts this page needs that haven't run yet, then mount.
        for (const s of doc.querySelectorAll('script[data-mount][src]')) {
            const src = new URL(s.getAttribute('src'), location.href).href;
            if (loadedScripts.has(src)) continue;
            loadedScripts.add(src);
            await loadScript(src);
        }
        if (id !== navId) return;
        mountAll(doc);
        if (target) reveal(target, false);
        syncNavScroll();
        requestAnimationFrame(() => requestAnimationFrame(() => fresh.classList.remove('is-leaving')));

        const focusTarget = fresh.querySelector('h1') || fresh;
        if (focusTarget && !target) {
            if (!focusTarget.hasAttribute('tabindex')) focusTarget.setAttribute('tabindex', '-1');
            focusTarget.focus({ preventScroll: true });
        }
        document.dispatchEvent(new CustomEvent('site:navigate', { detail: { path: url.pathname } }));
    }

    function startRouter() {
        if (!window.fetch || !window.DOMParser || !history.pushState) return;
        document.querySelectorAll('script[data-mount][src]').forEach((s) => loadedScripts.add(s.src));
        document.head.querySelectorAll('style').forEach((s) => s.setAttribute('data-page-style', ''));
        if (!history.state) history.replaceState({ scrollY: window.scrollY }, '');

        document.addEventListener('click', (e) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = e.target.closest && e.target.closest('a[href]');
            if (!a || a.hasAttribute('download') || a.hasAttribute('data-no-route')) return;
            if (a.target && a.target !== '_self') return;
            if (a.closest('st-panel, .st-panel')) return;
            let url;
            try { url = new URL(a.href, location.href); } catch (err) { return; }
            if (!routable(url)) return;
            // Same page with a #hash: the browser handles it (and fires hashchange).
            if (samePage(url) && url.hash) return;
            e.preventDefault();
            navigate(url.href);
        });

        let current = location.pathname + location.search;
        document.addEventListener('site:navigate', () => { current = location.pathname + location.search; });
        addEventListener('popstate', (e) => {
            // Hash-only history entries on the same page are the browser's to handle.
            if (location.pathname + location.search === current) return;
            navigate(location.href, { pop: true, scrollY: e.state && e.state.scrollY });
        });
    }

    // ===== SEARCH =====
    const searchIndex = [
        // Actions
        { title: 'Open terminal', desc: 'A real prompt: help, projects, resume, github. Shortcut: ` (backtick)', section: '', icon: '>_', category: 'Actions', action: 'terminal' },
        // Sections
        { title: 'About', desc: '17+ years, engineering leader, mobile architect', section: 'about', icon: '👤', category: 'Sections' },
        { title: 'Featured Projects', desc: 'Provenance, Virtual Jaguar, iCube, iFly, Content Server, Mac storage drivers', section: 'projects', icon: '🚀', category: 'Sections' },
        { title: 'Case Studies / Impact', desc: 'Wayfair $2M savings, NewsCorp leadership, Cameo, AI multi-agent CI', section: 'impact', icon: '📈', category: 'Sections' },
        { title: 'Consulting / Hire Me', desc: 'Free 15-minute intro, $450 working session and custom project quotes', section: 'consulting', icon: '💼', category: 'Sections', url: '/consulting/' },
        { title: 'What I\'m looking for', desc: 'Open to roles, consulting types, hard constraints, comp bands — direct read for recruiters', section: 'looking-for', icon: '🎯', category: 'Sections', url: '/looking-for/' },
        { title: 'AI Engineering Hub', desc: 'Multi-agent CI · MCP servers · 240p AI-built · How I use AI in production', section: 'ai', icon: '🤖', category: 'Sections', url: '/ai/' },
        { title: 'Site Status', desc: 'Live operational dashboard — Lighthouse, security, OSS impact', section: 'status', icon: '📊', category: 'Sections', url: '/status/' },
        { title: 'Writing / Blog', desc: 'Long-form posts on AI engineering, mobile, open source. Sparse — only when there is something worth saying.', section: 'blog', icon: '✍️', category: 'Sections', url: '/blog/' },
        { title: 'Multi-Agent CI Pipeline (blog)', desc: 'Long-form: 3 agents, 9 workflow files, model auto-selection by static diff analysis', section: 'blog', icon: '✍️', category: 'Writing', url: '/blog/multi-agent-ci-pipeline/' },
        { title: 'Wayfair — ~$2M/year saved', desc: 'MP4 compression + caching, SwiftUI perf, Datadog bootup tracking', section: 'impact', icon: '💰', category: 'Case Studies' },
        { title: 'NewsCorp — iOS past Android', desc: '8-region team, shared platform SDK, Knewz launch from scratch', section: 'impact', icon: '🌍', category: 'Case Studies' },
        { title: 'Cameo — RN build + HD video', desc: 'Rebuilt React Native CI, shipped native HD video module', section: 'impact', icon: '🎥', category: 'Case Studies' },
        { title: 'AI Multi-Agent CI Pipeline', desc: 'Claude + Cursor + Kimi orchestration across Provenance, wiki, libretro', section: 'impact', icon: '🤖', category: 'Case Studies' },
        { title: 'Experience', desc: 'Career timeline from 2007 to present', section: 'experience', icon: '💼', category: 'Sections' },
        { title: 'Skills', desc: 'Languages, tools, SDKs & APIs', section: 'skills', icon: '⚡', category: 'Sections' },
        { title: 'Open Source', desc: 'Community contributions and maintained projects', section: 'opensource', icon: '🌐', category: 'Sections' },
        { title: 'Recognition', desc: 'Patents, press mentions, open source impact', section: 'press', icon: '🏆', category: 'Sections' },
        { title: 'Education', desc: 'BS Computer Science, University at Buffalo', section: 'education', icon: '🎓', category: 'Sections' },
        { title: 'Beyond Code', desc: 'BMW M2 CS, music, DJ sets, off the clock', section: 'beyond', icon: '🏎️', category: 'Sections' },
        // Patents & Press
        { title: 'US Patent — Spatial-Temporal Trails', desc: 'US8224766B2 — Comparing spatial-temporal trails in location analytics (Sense Networks, 2012)', section: 'press', icon: '🏛️', category: 'Patents', url: 'https://patents.google.com/patent/US8224766B2/en' },
        { title: 'US Patent — Event Identification', desc: 'US8620624B2 — Event identification in sensor analytics (Sense Networks, 2013)', section: 'press', icon: '🏛️', category: 'Patents', url: 'https://patents.google.com/patent/US8620624B2/en' },
        { title: 'US Patent — Location Analytics', desc: 'US9571962B2 — System and method of performing location analytics (2017)', section: 'press', icon: '🏛️', category: 'Patents', url: 'https://patents.google.com/patent/US9571962B2/en' },
        { title: 'Newsweek Cover — "The Next Google"', desc: 'Sense Networks featured on the cover of Newsweek (Feb 2009)', section: 'press', icon: '📰', category: 'Press' },
        { title: 'BusinessWeek — 25 Most Intriguing Startups', desc: 'Sense Networks named one of the top startups in the world (2009)', section: 'press', icon: '📰', category: 'Press' },
        { title: 'NY Times — CabSense', desc: '"Need a Cab? New Analysis Shows Where to Find One" (2010)', section: 'press', icon: '📰', category: 'Press', url: 'https://www.nytimes.com/2010/04/03/nyregion/03icab.html' },
        { title: 'TechCrunch — Sense Networks', desc: 'Citysense launch coverage — "Where Is Everybody?" (2008)', section: 'press', icon: '📰', category: 'Press', url: 'https://techcrunch.com/2008/06/09/location-tracking-startup-sense-networks-emerges-from-stealth-to-answer-the-question-where-is-everybody/' },
        { title: 'Citysense — Top 10 IoT Products', desc: 'Named Top 10 Internet of Things Products of 2009 by ReadWriteWeb', section: 'press', icon: '📰', category: 'Press' },
        { title: 'MobileGamer.biz — featured interview (Apr 2026)', desc: '60M emulator downloads retrospective. Joe gets the only in-depth dev interview — more real estate than Delta.', section: 'press', icon: '📰', category: 'Press', url: 'https://mobilegamer.biz/emulation-arrived-on-the-app-store-two-years-ago-60m-downloads-later-whats-changed/' },
        { title: '9to5Mac — Provenance App Store', desc: 'Provenance emulator coming to the App Store with PlayStation support (2024)', section: 'press', icon: '📰', category: 'Press', url: 'https://9to5mac.com/2024/04/19/provenance-playstation-emulator-app-store/' },
        { title: 'iMore — Provenance Beta Launch', desc: 'Exclusive announcement of Provenance for iPhone, iPad, and Apple TV (2024)', section: 'press', icon: '📰', category: 'Press', url: 'https://www.imore.com/gaming/the-provenance-playstation-nintendo-and-atari-game-emulator-is-now-available-for-beta-download-on-iphone-and-ipad-and-an-apple-tv-version-is-next' },
        { title: 'Pocket Gamer — Provenance Launch', desc: '"All the nostalgic arcade goodness you want on mobile" (Jan 2025)', section: 'press', icon: '📰', category: 'Press', url: 'https://www.pocketgamer.com/provenance/launch/' },
        { title: 'Spawn Wave — Apple TV Emulation', desc: '"The Apple TV Is An Emulation Beast" featuring Provenance (1M+ subs)', section: 'press', icon: '📰', category: 'Press', url: 'https://www.youtube.com/watch?v=2MgJ6wsDvFU' },
        { title: 'Provenance iOS Guide (58k views)', desc: '"Mastering Retro Gaming on Your iPhone" by Techjunkie Aman', section: 'press', icon: '▶️', category: 'YouTube', url: 'https://www.youtube.com/watch?v=OqKeJYLRwJI' },
        { title: 'Hero Transitions — 22k+ Stars', desc: 'Admin of one of the most starred iOS libraries on GitHub', section: 'press', icon: '⭐', category: 'Impact', url: 'https://github.com/HeroTransitions/Hero' },
        { title: 'Provenance — 6.3k Stars', desc: 'Creator of the most popular open-source iOS emulator, now on the App Store', section: 'press', icon: '⭐', category: 'Impact', url: 'https://github.com/Provenance-Emu/Provenance' },
        // Experience
        { title: 'Wayfair — App Infrastructure', desc: 'Datadog RUM, custom dashboards, AI skills, MCP servers, n8n, Jira automation', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Wayfair — Product Discovery', desc: 'Startup optimization, homepage revamp, shimmer UI, performance bottlenecks', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Matti Media LLC — Founder', desc: 'Provenance-EMU creator, SwiftUI, 100k+ downloads, ARM optimization', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Cameo — Principal iOS Engineer', desc: 'ReactNative, HD video compression, AR filters, GitHub Actions, CI/CD', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'NewsCorp — Director iOS Platform', desc: 'Global team 8 regions, SDK foundation, DowJones, NYPost, Knewz app, Barcelona team', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Salido — Lead Developer', desc: 'XML-SOAP framework, Codable, RxSwift, MVVM-C, Clean Architecture', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Hearst — Lead Mobile Architect', desc: 'App Store 4+ stars, 80% crash reduction, Swift 2.0, CoreData, Hadoop', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Sooloos / Roonlabs', desc: 'Core Audio, MonoMac, C#/Mono, iOS sync app, LUA', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'Sense Networks', desc: 'Citysense, CabSense, pre-SDK iPhone, patents, NY Times, GNUstep', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'People Security', desc: 'Secure coding, buffer overflows, stack exploits, Dr. Hugh Thompson', section: 'experience', icon: '💼', category: 'Experience' },
        { title: 'AT&T Tech Channel', desc: 'Emanuel Goldstein, Whit Diffie, Jack Dorsey, H.D. Moore, Bell Labs', section: 'experience', icon: '💼', category: 'Experience' },
        // Projects
        { title: 'Provenance', desc: '6.3k stars, most popular open-source iOS emulator, 50+ systems, SwiftUI, iCloud sync, App Store, 388k+ downloads', section: 'projects', icon: '🎮', category: 'Projects', url: 'https://provenance-emu.com' },
        { title: 'Virtual Jaguar desktop app (just shipped!)', desc: 'Standalone macOS / Windows / Linux app for the core · SDL3 + Dear ImGui · shaders, RetroAchievements, netplay · CI-built packages', section: 'projects', icon: '🖥', category: 'Projects', url: 'https://virtualjaguar.org/app.html' },
        { title: 'Virtual Jaguar v3.9.0', desc: '1,559 commits since v2.3.2 · first open-source Jaguar CD emulation · first shipped Jaguar Voice Modem · JagLink netplay', section: 'projects', icon: '🐆', category: 'Projects', url: 'https://github.com/libretro/virtualjaguar-libretro/releases' },
        { title: 'Virtual Jaguar v3.0.0 (blog)', desc: 'Long-form: Jaguar CD, link-cable multiplayer, CI gates that can fail', section: 'blog', icon: '✍️', category: 'Writing', url: '/blog/virtual-jaguar-3-0-0/' },
        { title: 'Virtual Jaguar — AI methodology case study', desc: 'Doom retraction, 105 headless probes, worktree-parallel agents, acid-test CI gate', section: 'cs-virtual-jaguar', icon: '🐆', category: 'AI-assisted dev' },
        { title: 'RetroArch Apple drivers', desc: 'CoreMIDI, CoreLocation, CoreAudio microphone drivers merged. AVFoundation camera driver credited by name upstream', section: 'projects', icon: '🔌', category: 'Open Source', url: 'https://github.com/libretro/RetroArch' },
        { title: 'Jaguar 240p Test Suite', desc: '31 PRs in 9 days · Claude Code + Copilot + Qodo on bare-metal m68k Atari Jaguar', section: 'projects', icon: '📺', category: 'Projects', url: 'https://github.com/JoeMatt/atari_jaguar_240p_test_suite' },
        { title: '240p Test Suite — PAL pass PR', desc: 'Cross-cutting region switch on bare-metal Jaguar — PAL/NTSC, 50Hz timing, VDP register diagnostics', section: 'projects', icon: '🤖', category: 'AI-assisted dev', url: 'https://github.com/JoeMatt/atari_jaguar_240p_test_suite/pull/27' },
        { title: 'Jaguar smoke-test CI', desc: 'libretro virtualjaguar boots every PR ROM, uploads framebuffer as artifact, signature verifier', section: 'projects', icon: '🤖', category: 'AI-assisted dev', url: 'https://github.com/JoeMatt/atari_jaguar_240p_test_suite/blob/main/.github/workflows/build.yml' },
        { title: 'iCube', desc: 'GameCube/Wii emulator for iPhone, iPad, Apple TV · JIT-less Dolphin · App Store review, TestFlight now', section: 'projects', icon: '🟣', category: 'Projects', url: 'https://icube-emu.com' },
        { title: 'iFly', desc: 'Dreamcast, NAOMI, Atomiswave emulator for iPhone, iPad, Apple TV · JIT-free · Apple Watch VMU · App Store review', section: 'projects', icon: '🔵', category: 'Projects', url: 'https://ifly-emu.com' },
        { title: 'Emulator Content Server', desc: 'Headless library server for ROMs, saves, artwork and BIOS shared by Provenance, iCube and iFly', section: 'projects', icon: '🗄️', category: 'Projects', url: 'https://provenance-emu.com/emulator-content-server/' },
        { title: 'Drobo DriverKit', desc: 'DriverKit driver + dashboard for the Drobo 8D on Apple silicon, no kext', section: 'projects', icon: '💽', category: 'Mac storage', url: '/drobo-driverkit/' },
        { title: 'USBSmart', desc: 'SMART data for SATA drives in USB docks on Apple silicon', section: 'projects', icon: '🩺', category: 'Mac storage', url: '/usbsmart/' },
        { title: 'Drive Manager', desc: 'macOS dashboard for external drives: ports, hubs, volumes, speed, verified copies', section: 'projects', icon: '🗂️', category: 'Mac storage', url: '/DriveManager/' },
        { title: 'DriveLink', desc: 'Swift package: Bonjour discovery, pairing and encrypted channel shared by the storage apps', section: 'projects', icon: '🔗', category: 'Mac storage', url: 'https://github.com/JoeMatt/drivelink' },
        // Skills
        { title: 'Swift', desc: 'Programming language — 5/5', section: 'skills', icon: '⌨️', category: 'Skills' },
        { title: 'Objective-C', desc: 'Programming language — 5/5', section: 'skills', icon: '⌨️', category: 'Skills' },
        { title: 'C++', desc: 'Programming language — 4/5', section: 'skills', icon: '⌨️', category: 'Skills' },
        { title: 'C', desc: 'Programming language — 5/5', section: 'skills', icon: '⌨️', category: 'Skills' },
        { title: 'JavaScript', desc: 'Programming language — 4/5', section: 'skills', icon: '⌨️', category: 'Skills' },
        { title: 'Python', desc: 'Programming language — 3/5', section: 'skills', icon: '⌨️', category: 'Skills' },
        { title: 'AI/LLM Tooling', desc: 'MCPs, Skills, Plugins, Agents — 5/5', section: 'skills', icon: '🔧', category: 'Skills' },
        { title: 'GitHub Actions / CI/CD', desc: 'Tools & Platforms — 5/5', section: 'skills', icon: '🔧', category: 'Skills' },
        { title: 'Datadog', desc: 'RUM, Dashboards, APM — 4/5', section: 'skills', icon: '🔧', category: 'Skills' },
        { title: 'n8n', desc: 'Workflow Automation — 4/5', section: 'skills', icon: '🔧', category: 'Skills' },
        { title: 'iOS/tvOS SDK', desc: 'SDK & API — 5/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'UIKit', desc: 'SDK & API — 5/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'SwiftUI', desc: 'SDK & API — 5/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'Core Audio / MIDI', desc: 'SDK & API — 5/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'AVFoundation', desc: 'SDK & API — 4/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'Combine', desc: 'SDK & API — 4/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'Realm', desc: 'SDK & API — 5/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'Metal', desc: 'GPU programming, shaders — 3/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'RxSwift', desc: 'Reactive programming — 4/5', section: 'skills', icon: '📱', category: 'Skills' },
        { title: 'React Native', desc: 'Cross-platform mobile — 3/5', section: 'skills', icon: '📱', category: 'Skills' },
        // OSS
        { title: 'RetroArch', desc: 'Apple platform drivers — camera (AVFoundation), microphone, CoreMIDI, WiFi — merged to mainline iOS/macOS/tvOS', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://github.com/libretro/RetroArch' },
        { title: 'UTM', desc: 'Virtual machine host for iOS/macOS', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://getutm.app/' },
        { title: 'Hero Transitions', desc: 'Custom view controller transitions in Swift', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://github.com/HeroTransitions/Hero' },
        { title: 'RxSwift Community', desc: 'Maintainer of RxRealm & RxReachability', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://github.com/RxSwiftCommunity/RxRealm' },
        { title: 'XMLCoder', desc: 'Attributed intrinsic value coding, dynamic node encoding', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://github.com/CoreOffice/XMLCoder' },
        { title: 'SideStore', desc: '21 merged PRs — Rust build, error handling, pairing, settings. SideStore admin', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://github.com/SideStore/SideStore' },
        { title: 'mupen64plus', desc: 'Buffer overflow fix, iOS/tvOS compatibility', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://github.com/mupen64plus/mupen64plus-core' },
        { title: 'Mono / Xamarin', desc: 'CoreMIDI, CoreAudio C# wrappers for MonoMac', section: 'opensource', icon: '🌐', category: 'Open Source', url: 'https://www.mono-project.com/' },
        // Beyond Code
        { title: 'BMW M2 CS', desc: '@m2_cs_6mt — 6-speed manual, track days, weekend wrenching', section: 'beyond', icon: '🏎️', category: 'Life', url: 'https://www.instagram.com/m2_cs_6mt/' },
        { title: 'Music & DJ Sets', desc: 'House, techno, mixes and original tracks on SoundCloud', section: 'beyond', icon: '🎧', category: 'Life', url: 'https://soundcloud.com/joemattiello' },
    ];


    const searchOverlay = document.getElementById('searchOverlay');
    const searchInput = document.getElementById('searchInput');
    const searchResults = document.getElementById('searchResults');
    const searchTrigger = document.getElementById('searchTrigger');
    const searchClose = document.getElementById('searchClose');
    let activeResultIdx = -1;

    function openSearch() {
        if (!searchOverlay) return;
        searchOverlay.classList.add('open');
        searchInput.value = '';
        searchInput.focus();
        renderResults('');
        activeResultIdx = -1;
    }

    function closeSearch() {
        if (!searchOverlay) return;
        searchOverlay.classList.remove('open');
        searchInput.value = '';
    }

    function highlightMatch(text, query) {
        if (!query) return text;
        const re = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        return text.replace(re, '<span class="search-match">$1</span>');
    }

    function renderResults(query) {
        const q = query.toLowerCase().trim();
        let filtered = searchIndex;
        if (q) {
            filtered = searchIndex.filter(item =>
                item.title.toLowerCase().includes(q) ||
                item.desc.toLowerCase().includes(q) ||
                (item.category && item.category.toLowerCase().includes(q))
            );
        }

        if (filtered.length === 0) {
            searchResults.innerHTML = `<div class="search-empty">No results for <code>${query}</code></div>`;
            return;
        }

        const grouped = {};
        filtered.forEach(item => {
            if (!grouped[item.category]) grouped[item.category] = [];
            grouped[item.category].push(item);
        });

        let html = '';
        let idx = 0;
        for (const [cat, items] of Object.entries(grouped)) {
            html += `<div class="search-section-label">${cat}</div>`;
            items.forEach(item => {
                html += `<div class="search-result" data-idx="${idx}" data-section="${item.section}" ${item.url ? `data-url="${item.url}"` : ''} ${item.action ? `data-action="${item.action}"` : ''}>
                    <div class="search-result-icon">${item.icon}</div>
                    <div class="search-result-text">
                        <h4>${highlightMatch(item.title, q)}</h4>
                        <p>${highlightMatch(item.desc, q)}</p>
                    </div>
                </div>`;
                idx++;
            });
        }
        searchResults.innerHTML = html;

        searchResults.querySelectorAll('.search-result').forEach(el => {
            el.addEventListener('click', () => navigateResult(el));
            el.addEventListener('mouseenter', () => {
                searchResults.querySelectorAll('.search-result').forEach(r => r.classList.remove('active'));
                el.classList.add('active');
                activeResultIdx = parseInt(el.dataset.idx);
            });
        });
    }

    function navigateResult(el) {
        closeSearch();
        if (el.dataset.action === 'terminal') {
            const term = document.querySelector('site-terminal');
            if (term && term.open) term.open();
            return;
        }
        const url = el.dataset.url;
        if (url && url.startsWith('/')) { navigate(url); return; }
        if (url) { window.open(url, '_blank', 'noopener'); return; }
        const section = el.dataset.section;
        if (!section) return;
        const target = document.getElementById(section);
        if (target) reveal(target, true);
        else navigate('/#' + section);
    }

    if (searchOverlay) {
    searchTrigger.addEventListener('click', openSearch);
    searchClose.addEventListener('click', closeSearch);
    searchOverlay.addEventListener('click', (e) => { if (e.target === searchOverlay) closeSearch(); });

    searchInput.addEventListener('input', () => {
        renderResults(searchInput.value);
        activeResultIdx = -1;
    });

    }

    document.addEventListener('keydown', (e) => {
        if (!searchOverlay) return;
        if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
            e.preventDefault();
            searchOverlay.classList.contains('open') ? closeSearch() : openSearch();
        }
        if (e.key === 'Escape' && searchOverlay.classList.contains('open')) {
            closeSearch();
        }
        if (!searchOverlay.classList.contains('open')) return;

        const results = searchResults.querySelectorAll('.search-result');
        if (!results.length) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            activeResultIdx = Math.min(activeResultIdx + 1, results.length - 1);
            results.forEach(r => r.classList.remove('active'));
            results[activeResultIdx].classList.add('active');
            results[activeResultIdx].scrollIntoView({ block: 'nearest' });
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            activeResultIdx = Math.max(activeResultIdx - 1, 0);
            results.forEach(r => r.classList.remove('active'));
            results[activeResultIdx].classList.add('active');
            results[activeResultIdx].scrollIntoView({ block: 'nearest' });
        }
        if (e.key === 'Enter' && activeResultIdx >= 0) {
            e.preventDefault();
            navigateResult(results[activeResultIdx]);
        }
    });

    // ===== START =====
    window.__site = { navigate, reveal, openSearch };
    startNav();
    startRouter();
    mountAll(document);
    (window.requestIdleCallback || setTimeout)(startBackground);
})();
