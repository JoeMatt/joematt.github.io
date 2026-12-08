// Shared code for the hidden layout previews. It borrows the live homepage's
// styles and sections so every preview shows the real, current content.

export const SECTION_IDS = ['impact', 'projects', 'experience', 'press', 'testimonials',
    'about', 'skills', 'opensource', 'faq', 'education', 'beyond'];

const FOR_VIEWS = { hire: 'experience', oss: 'projects', consulting: 'impact' };
const LAYOUTS = { bento: 'A · Bento', tabs: 'B · Tabs', reel: 'C · Highlight reel' };

// Relative paths on the homepage resolve against "/", not against /preview/<name>/.
function absolutize(doc) {
    for (const attr of ['src', 'href', 'poster']) {
        doc.querySelectorAll(`[${attr}]`).forEach(el => {
            const value = el.getAttribute(attr);
            if (!value || /^([a-z]+:|\/|#)/i.test(value)) return;
            el.setAttribute(attr, '/' + value);
        });
    }
    doc.querySelectorAll('[srcset]').forEach(el => {
        el.setAttribute('srcset', el.getAttribute('srcset').split(',').map(part => {
            const trimmed = part.trim();
            return /^([a-z]+:|\/)/i.test(trimmed) ? trimmed : '/' + trimmed;
        }).join(', '));
    });
}

export async function loadHome() {
    const response = await fetch('/', { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Homepage returned ${response.status}`);
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    absolutize(doc);
    doc.querySelectorAll('script').forEach(s => s.remove());

    doc.querySelectorAll('head style').forEach(style => {
        const copy = document.createElement('style');
        copy.textContent = style.textContent;
        document.head.prepend(copy);
    });

    const take = selector => {
        const el = doc.querySelector(selector);
        if (!el) console.warn(`preview: homepage has no ${selector}`);
        return el ? document.importNode(el, true) : null;
    };
    const sections = {};
    const titles = {};
    for (const id of SECTION_IDS) {
        const el = take(`section#${id}`);
        if (!el) continue;
        sections[id] = el;
        const heading = el.querySelector('h2') || doc.querySelector(`#drawer-${id} .drawer-title`);
        titles[id] = (heading?.textContent || id).trim().replace(/\s+/g, ' ');
    }
    if (!Object.keys(sections).length) throw new Error('Homepage has none of the expected sections');
    const nav = take('nav#nav');
    if (nav) {
        nav.querySelector('#searchTrigger')?.remove();
        const links = nav.querySelector('#navLinks');
        nav.querySelector('#hamburger')?.addEventListener('click', () => links?.classList.toggle('open'));
        links?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => links.classList.remove('open')));
    }
    return { nav, hero: take('section#hero'), glance: take('section#glance'), sections, titles };
}

export function showAll(root) {
    root.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
}

export function routeFromUrl() {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (SECTION_IDS.includes(hash)) return hash;
    const view = new URLSearchParams(location.search).get('for');
    return FOR_VIEWS[view] || null;
}

export function setHash(id) {
    history.replaceState(null, '', id ? `${location.pathname}${location.search}#${id}` : location.pathname + location.search);
}

// The dialog holds the original section nodes (shown one at a time), so scripts
// such as the repository search find their elements in the document.
export function createPanel(home) {
    const dialog = document.createElement('dialog');
    dialog.className = 'pv-panel';
    dialog.innerHTML = '<div class="pv-panel-bar"><span class="pv-panel-title"></span><button type="button" class="pv-panel-close" aria-label="Close">✕</button></div><div class="pv-panel-body"></div>';
    const body = dialog.querySelector('.pv-panel-body');
    for (const [id, section] of Object.entries(home.sections)) {
        section.hidden = true;
        body.append(section);
    }
    document.body.append(dialog);
    showAll(body);

    const close = () => { if (dialog.open) dialog.close(); };
    dialog.addEventListener('close', () => setHash(null));
    dialog.querySelector('.pv-panel-close').addEventListener('click', close);
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    interceptHashLinks(body, id => open(id));

    function open(id) {
        if (!home.sections[id]) return;
        for (const [key, section] of Object.entries(home.sections)) section.hidden = key !== id;
        dialog.querySelector('.pv-panel-title').textContent = home.titles[id];
        if (!dialog.open) dialog.showModal();
        body.scrollTop = 0;
        setHash(id);
    }
    return { open, close };
}

export function interceptHashLinks(root, onSection) {
    root.addEventListener('click', event => {
        const link = event.target.closest('a[href^="#"]');
        if (!link) return;
        const id = link.getAttribute('href').slice(1);
        if (!SECTION_IDS.includes(id)) return;
        event.preventDefault();
        onSection(id);
    });
}

export function addBadge(current) {
    const badge = document.createElement('div');
    badge.className = 'pv-badge';
    const others = Object.entries(LAYOUTS).filter(([key]) => key !== current)
        .map(([key, label]) => `<a href="/preview/${key}/${location.search}">${label}</a>`).join('');
    badge.innerHTML = `<strong>Preview · ${LAYOUTS[current]}</strong>${others}<a href="/">Live homepage</a>`;
    document.body.append(badge);
}

let catalogLoaded = false;
export function loadCatalog() {
    // directory.js needs both the repo controls and the nav's project menu.
    if (catalogLoaded || !document.querySelector('#repo-results') || !document.querySelector('#project-menu')) return;
    catalogLoaded = true;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/catalog/directory.css';
    const js = document.createElement('script');
    js.src = '/catalog/directory.js';
    document.head.append(css, js);
}

export function failMessage(err) {
    console.error(err);
    const main = document.querySelector('main') || document.body;
    main.innerHTML = '<p class="pv-fail">This preview couldn’t load the homepage content. <a href="/">Go to the live homepage →</a></p>';
}
