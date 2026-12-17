// Nav scroll effect
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 50);
}, { passive: true });

// Hamburger menu
const hamburger = document.getElementById('hamburger');
const navLinks = document.getElementById('navLinks');
hamburger.addEventListener('click', () => {
    navLinks.classList.toggle('open');
});
navLinks.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => navLinks.classList.remove('open'));
});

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
typeLoop();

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
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) openFor(targetForHash(a.getAttribute('href')));
}, true);
function openFromHash() {
    const el = targetForHash(location.hash);
    if (!el || !el.closest('details:not([open])')) return;
    openFor(el);
    requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}
// Which drawers start open depends on who's visiting. ?for=hire|oss|consulting|all
// picks a view outright; otherwise the referrer decides, then the visitor's own
// last choice wins. The HTML ships every drawer open, so no-JS readers see it all.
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

window.addEventListener('hashchange', openFromHash);
openFromHash();

// The terminal resume starts once the page is idle, past its empty prompt.
const demoVideo = document.querySelector('.hero-demo video');
if (demoVideo && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    demoVideo.addEventListener('loadedmetadata', () => { demoVideo.currentTime = 8; }, { once: true });
    // Loop by hand so each pass skips the empty prompt too.
    demoVideo.addEventListener('ended', () => { demoVideo.currentTime = 8; demoVideo.play().catch(() => {}); });
    addEventListener('load', () => (window.requestIdleCallback || setTimeout)(() => demoVideo.play().catch(() => {})));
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

// Hero canvas - subtle floating particles
// Pauses when the hero scrolls out of view to save CPU.
const canvas = document.getElementById('heroCanvas');
const ctx = canvas.getContext('2d');
let particles = [];
let particlesActive = true;

const heroEl = document.querySelector('.hero');
if (heroEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { particlesActive = e.isIntersecting; }, { threshold: 0 }).observe(heroEl);
}

function resizeCanvas() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
}

function initParticles() {
    particles = [];
    const count = Math.floor((canvas.width * canvas.height) / 18000);
    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            vx: (Math.random() - 0.5) * 0.3,
            vy: (Math.random() - 0.5) * 0.3,
            r: Math.random() * 1.2 + 0.3,
            alpha: Math.random() * 0.3 + 0.05
        });
    }
}

function drawParticles() {
    if (!particlesActive) {
        requestAnimationFrame(drawParticles);
        return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 229, 153, ${p.alpha})`;
        ctx.fill();
    });

    // Draw connections
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 120) {
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.strokeStyle = `rgba(0, 229, 153, ${0.04 * (1 - dist / 120)})`;
                ctx.lineWidth = 0.5;
                ctx.stroke();
            }
        }
    }

    requestAnimationFrame(drawParticles);
}

resizeCanvas();
initParticles();
drawParticles();
window.addEventListener('resize', () => { resizeCanvas(); initParticles(); });

// ===== DEFERRED NON-CRITICAL JS =====
// Search modal, skill tooltips, link-preview hover positioning are all
// off-LCP critical path — schedule them when the browser is idle so the
// initial paint isn't blocked.
const __idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 1); };

__idle(() => {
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

// ===== UNIVERSAL SEARCH =====
const searchIndex = [
    // Actions
    { title: 'Open terminal', desc: 'A real prompt: help, projects, resume, github. Shortcut: ` (backtick)', section: '', icon: '>_', category: 'Actions', action: 'terminal' },
    // Sections
    { title: 'About', desc: '17+ years, engineering leader, mobile architect', section: 'about', icon: '👤', category: 'Sections' },
    { title: 'Featured Projects', desc: 'Provenance, Virtual Jaguar, iCube, iFly, Content Server, Mac storage drivers', section: 'projects', icon: '🚀', category: 'Sections' },
    { title: 'Case Studies / Impact', desc: 'Wayfair $2M savings, NewsCorp leadership, Cameo, AI multi-agent CI', section: 'impact', icon: '📈', category: 'Sections' },
    { title: 'Consulting / Hire Me', desc: 'Mobile AI Launch Readiness Audit — 3 weeks, $25–35K fixed-fee', section: 'consulting', icon: '💼', category: 'Sections', url: '/consulting/' },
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
    { title: 'Virtual Jaguar desktop app (just shipped!)', desc: 'Standalone macOS / Windows / Linux app for the core · SDL3 + Dear ImGui · shaders, RetroAchievements, netplay · CI-built packages', section: 'projects', icon: '🖥', category: 'Projects', url: 'https://jaguar.provenance-emu.com/app.html' },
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
    searchOverlay.classList.add('open');
    searchInput.value = '';
    searchInput.focus();
    renderResults('');
    activeResultIdx = -1;
}

function closeSearch() {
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
    if (el.dataset.action === 'terminal') {
        closeSearch();
        const term = document.querySelector('site-terminal');
        if (term && term.open) term.open();
        return;
    }
    if (el.dataset.url) {
        window.open(el.dataset.url, '_blank');
    } else {
        const section = document.getElementById(el.dataset.section);
        if (section) { openFor(section); section.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
    closeSearch();
}

searchTrigger.addEventListener('click', openSearch);
searchClose.addEventListener('click', closeSearch);
searchOverlay.addEventListener('click', (e) => { if (e.target === searchOverlay) closeSearch(); });

searchInput.addEventListener('input', () => {
    renderResults(searchInput.value);
    activeResultIdx = -1;
});

document.addEventListener('keydown', (e) => {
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

// ===== LINK PREVIEW POSITIONING =====
// Move-to-body + hover wiring is not LCP-critical — runs idle.
__idle(() => {
    document.querySelectorAll('.link-preview').forEach(preview => {
        const parent = preview.parentElement;
        document.body.appendChild(preview);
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

}); // end __idle (skill tooltips, search modal, link previews)
