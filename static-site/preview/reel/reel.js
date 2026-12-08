import { SECTION_IDS, loadHome, showAll, routeFromUrl, createPanel, interceptHashLinks, addBadge, loadCatalog, failMessage } from '/preview/borrow.js';

const PILLARS = ['Mobile', 'Open source', 'Performance', 'DevOps', 'Leadership'];
const KEEP = 3;
const ITEMS = {
    impact: '.case-study', projects: '.project-card', experience: '.timeline-item', press: '.press-item',
    testimonials: '.testimonial-card', about: '.stat-card', skills: '.skill-group', opensource: '.oss-item', faq: '.faq-item',
};
// Long items are cut to a fixed height with a fade; the full text is in the panel.
const CLAMP = ['.case-study', '.project-card', '.timeline-item', '.about-text', '.video-grid', '.skill-group'];

function hero(home) {
    const text = home.hero?.querySelector('.hero-text');
    if (!text) return null;
    const header = document.createElement('header');
    header.className = 'reel-hero hero';
    const pillars = document.createElement('div');
    pillars.className = 'reel-pillars';
    pillars.append(...PILLARS.map(name => Object.assign(document.createElement('span'), { textContent: name })));
    header.append(...[text.querySelector('.hero-badge'), text.querySelector('h1'), text.querySelector('.hero-subtitle'), pillars, text.querySelector('.hero-cta-stack')].filter(Boolean));
    return header;
}

// A trimmed copy of a section: its first few items and a link to the full version.
function highlight(id, section) {
    const copy = section.cloneNode(true);
    copy.querySelectorAll('.repo-controls, [id^="repo-"]').forEach(el => el.remove());
    copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    copy.removeAttribute('id');
    copy.hidden = false;
    copy.dataset.section = id;
    copy.classList.add('reel-section');
    const items = ITEMS[id] ? [...copy.querySelectorAll(ITEMS[id])] : [];
    items.slice(KEEP).forEach(el => el.remove());
    copy.querySelectorAll('.video-item').forEach((el, i) => { if (i >= 2) el.remove(); });
    copy.querySelectorAll('.press-category').forEach(el => { if (!el.querySelector('.press-item, .video-item')) el.remove(); });
    copy.querySelectorAll(CLAMP.join(',')).forEach(el => el.classList.add('reel-clamp'));
    const total = ITEMS[id] ? section.querySelectorAll(ITEMS[id]).length : 0;
    const more = Object.assign(document.createElement('a'), {
        href: `#${id}`, className: 'reel-more',
        textContent: total > KEEP ? `See all ${total} →` : 'Open full section →',
    });
    copy.append(more);
    return copy;
}

try {
    const home = await loadHome();
    const reel = SECTION_IDS.filter(id => home.sections[id]).map(id => highlight(id, home.sections[id]));
    const main = document.querySelector('#pv');
    main.replaceChildren(...[home.nav, hero(home), ...reel].filter(Boolean));
    showAll(main);
    const panel = createPanel(home);
    interceptHashLinks(main, id => panel.open(id));
    addBadge('reel');
    loadCatalog();
    const route = routeFromUrl();
    if (route) panel.open(route);
} catch (err) {
    failMessage(err);
}
