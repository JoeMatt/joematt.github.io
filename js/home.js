// Home page behaviour. The shared shell (/js/shell.js) owns the nav, search,
// background and in-site navigation; it calls this once per visit to the home
// page with an AbortSignal that fires when the visitor navigates away, so
// every listener, timer and observer here is tied to that signal.
(window.__pages || (window.__pages = {})).home = function (signal) {
'use strict';

// Typing effect
const phrases = [
    '> writing iOS apps since before the App Store',
    '> 3 patents, 29k+ GitHub stars, 17 years deep',
    '> admin of Hero (22k stars) + creator of Provenance (6k stars)',
    '> building emulators that run on Apple Silicon without JIT',
    '> wrote the camera, mic, and MIDI drivers in RetroArch for Apple',
    '> wrench on an M2 CS and spin records when AFK'
];
let phraseIdx = 0, charIdx = 0, deleting = false;
const typedEl = document.getElementById('typed');

function typeLoop() {
    if (signal.aborted || !typedEl) return;
    const current = phrases[phraseIdx];
    if (!deleting) {
        typedEl.textContent = current.substring(0, charIdx + 1);
        charIdx++;
        if (charIdx === current.length) {
            setTimeout(() => { deleting = true; typeLoop(); }, 2200);
            return;
        }
        setTimeout(typeLoop, 45);
    } else {
        typedEl.textContent = current.substring(0, charIdx - 1);
        charIdx--;
        if (charIdx === 0) {
            deleting = false;
            phraseIdx = (phraseIdx + 1) % phrases.length;
            setTimeout(typeLoop, 400);
            return;
        }
        setTimeout(typeLoop, 25);
    }
}
const phone = matchMedia('(max-width: 600px)');
if (!phone.matches) typeLoop();
else phone.addEventListener('change', typeLoop, { once: true, signal });


// Sections live in <details> drawers. Anything that points into one (nav
// links, #hash deep links, ⌘K results) opens every drawer around the target.
function openFor(el) {
    for (let d = el && el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
        if (d.id !== 'project-menu') d.open = true;
    }
}
function targetForHash(hash) {
    if (!hash || hash.length < 2) return null;
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { return null; }
}
document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"], a[href^="/#"]');
    if (a) openFor(targetForHash(a.getAttribute('href').replace(/^\//, '')));
}, { capture: true, signal });
function openFromHash() {
    const el = targetForHash(location.hash);
    if (!el || !el.closest('details:not([open])')) return;
    openFor(el);
    requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}
// Which drawers start open depends on who's visiting. ?for=hire|oss|consulting|all
// picks a view outright; otherwise the referrer decides, then the visitor's own
// last choice wins. HTML matches the default view. Native summaries work without JS.
const drawers = [...document.querySelectorAll('details.drawer')];
const drawerViews = {
    default: ['impact', 'projects', 'experience', 'testimonials'],
    hire: ['impact', 'experience', 'testimonials', 'about', 'skills', 'education'],
    oss: ['projects', 'opensource', 'press', 'testimonials'],
    consulting: ['impact', 'testimonials', 'experience', 'faq'],
};
function viewFromReferrer() {
    let host = '';
    try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
    const utm = new URLSearchParams(location.search).get('utm_source') || '';
    const hay = host + ' ' + utm.toLowerCase();
    if (/linkedin|indeed|greenhouse|lever\.co|ashbyhq|wellfound|workable|glassdoor|resume/.test(hay)) return 'hire';
    if (/buymeacoffee|github|patreon|opencollective|provenance-emu|icube-emu|ifly-emu|emuskins|reddit|libretro/.test(hay)) return 'oss';
    return null;
}
const DRAWER_KEY = 'jm-drawers';
function savedDrawers() {
    try { return JSON.parse(localStorage.getItem(DRAWER_KEY)); } catch (e) { return null; }
}
function saveDrawers() {
    try { localStorage.setItem(DRAWER_KEY, JSON.stringify(Object.fromEntries(drawers.map(d => [d.id, d.open])))); } catch (e) {}
}
const forParam = (new URLSearchParams(location.search).get('for') || '').toLowerCase();
const saved = savedDrawers();
let drawerView = null;
if (forParam === 'all') drawers.forEach(d => { d.open = true; });
else if (drawerViews[forParam]) drawerView = forParam;
else if (saved) drawers.forEach(d => { if (d.id in saved) d.open = !!saved[d.id]; });
else drawerView = viewFromReferrer() || 'default';
if (drawerView) {
    const wanted = new Set(drawerViews[drawerView].map(k => 'drawer-' + k));
    drawers.forEach(d => { d.open = wanted.has(d.id); });
}

// "$ ls ~/joe --long" shows the active view and gets an expand/collapse-all toggle.
const drawersTitle = document.querySelector('.drawers-title');
if (drawersTitle && drawers.length) {
    if (drawerView && drawerView !== 'default') {
        const flag = document.createElement('span');
        flag.className = 'drawers-for';
        flag.textContent = ' --for=' + drawerView;
        drawersTitle.append(flag);
    }
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'drawers-all';
    const sync = () => {
        const allOpen = drawers.every(d => d.open);
        all.textContent = allOpen ? 'collapse all' : 'expand all';
        all.setAttribute('aria-pressed', String(allOpen));
    };
    all.addEventListener('click', () => {
        const open = !drawers.every(d => d.open);
        drawers.forEach(d => { d.open = open; });
        saveDrawers();
        sync();
    });
    drawersTitle.append(all);
    drawers.forEach(d => d.addEventListener('toggle', sync));
    sync();
}
// Remember drawers the visitor opens or closes by hand, not ones a link opened.
drawers.forEach(d => d.querySelector('summary').addEventListener('click', () => setTimeout(saveDrawers)));

window.addEventListener('hashchange', openFromHash, { signal });
openFromHash();

// Keep the poster until playback is requested on phones and reduced-motion devices.
const demoVideo = document.querySelector('.hero-demo video');
if (demoVideo) {
    // Skip the empty prompt on both manual and automatic playback.
    demoVideo.addEventListener('loadedmetadata', () => { demoVideo.currentTime = 8; }, { once: true });
}
if (demoVideo && (phone.matches || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData)) {
    demoVideo.controls = true;
} else if (demoVideo) {
    // Loop by hand so each pass skips the empty prompt too.
    demoVideo.addEventListener('ended', () => { demoVideo.currentTime = 8; demoVideo.play().catch(() => {}); });
    const play = () => (window.requestIdleCallback || setTimeout)(() => { if (!signal.aborted) demoVideo.play().catch(() => {}); });
    if (document.readyState === 'complete') play(); else addEventListener('load', play, { once: true, signal });
}


// Intersection Observer for reveals
const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');

            // Animate skill bars
            if (entry.target.id === 'skillsContainer') {
                entry.target.classList.add('animate');
            }
        }
    });
}, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
signal.addEventListener('abort', () => observer.disconnect());

// ===== DEFERRED NON-CRITICAL JS =====
// Skill tooltips and link-preview hover positioning are off the LCP critical
// path, so they run when the browser is idle.
const __idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 1); };

__idle(() => {
if (signal.aborted) return;
// ===== SKILL TOOLTIPS =====
document.querySelectorAll('.skill-item[data-projects]').forEach(item => {
    const projects = item.dataset.projects;
    const tooltip = document.createElement('div');
    tooltip.className = 'skill-tooltip';
    tooltip.innerHTML = `<div class="skill-tooltip-label">Used in</div><div class="skill-tooltip-projects">${
        projects.split(', ').map(p => `<span class="skill-tooltip-tag">${p}</span>`).join('')
    }</div>`;
    item.appendChild(tooltip);
});

// ===== LINK PREVIEW POSITIONING =====
// Move-to-body + hover wiring is not LCP-critical — runs idle.
__idle(() => {
    if (signal.aborted) return;
    document.querySelectorAll('.link-preview').forEach(preview => {
        const parent = preview.parentElement;
        document.body.appendChild(preview);
        signal.addEventListener('abort', () => preview.remove());
        function showPreview() {
            const rect = parent.getBoundingClientRect();
            const pw = 300;
            let left = rect.left + rect.width / 2 - pw / 2;
            if (left < 8) left = 8;
            if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
            preview.style.left = left + 'px';
            preview.classList.add('visible');
            const above = rect.top > preview.offsetHeight + 8;
            preview.style.bottom = above ? (window.innerHeight - rect.top + 8) + 'px' : 'auto';
            preview.style.top = above ? 'auto' : (rect.bottom + 8) + 'px';
        }
        const hidePreview = () => preview.classList.remove('visible');
        parent.addEventListener('mouseenter', showPreview);
        parent.addEventListener('mouseleave', hidePreview);
        parent.addEventListener('focus', showPreview);
        parent.addEventListener('blur', hidePreview);
    });
});

}); // end __idle (skill tooltips, link previews)
};
