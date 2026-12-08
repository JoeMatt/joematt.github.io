import { loadHome, showAll, routeFromUrl, createPanel, interceptHashLinks, addBadge, loadCatalog, failMessage } from '/preview/borrow.js';

const PILLARS = ['Mobile', 'Open source', 'Performance', 'DevOps', 'Leadership'];

function tile(className, ...children) {
    const el = document.createElement('div');
    el.className = `bento-tile ${className}`;
    el.append(...children.filter(Boolean));
    return el;
}

function pitchTile(hero) {
    const text = hero?.querySelector('.hero-text');
    if (!text) return null;
    const pillars = document.createElement('div');
    pillars.className = 'bento-pillars';
    pillars.append(...PILLARS.map(name => Object.assign(document.createElement('span'), { textContent: name })));
    const pick = selector => text.querySelector(selector);
    return tile('bento-pitch hero', pick('.hero-badge'), pick('h1'), pick('.hero-subtitle'), pillars, pick('.hero-cta-stack'));
}

function quoteTile(testimonials) {
    const cards = [...(testimonials?.querySelectorAll('.testimonial-card') || [])];
    const card = cards.find(c => /wayfair/i.test(c.textContent)) || cards[0];
    if (!card) return null;
    const copy = card.cloneNode(true);
    copy.classList.add('visible');
    const more = Object.assign(document.createElement('a'), { href: '#testimonials', className: 'bento-more', textContent: 'All recommendations & press →' });
    return tile('bento-quote', copy, more);
}

function logoTile(experience) {
    const seen = new Set();
    const logos = [...(experience?.querySelectorAll('img.co-logo') || [])].filter(img => {
        const src = img.getAttribute('src');
        if (seen.has(src)) return false;
        seen.add(src);
        return true;
    }).map(img => img.cloneNode(true));
    if (!logos.length) return null;
    const label = Object.assign(document.createElement('div'), { className: 'bento-label', textContent: 'Where I’ve worked' });
    const strip = document.createElement('a');
    strip.href = '#experience';
    strip.className = 'bento-logos';
    strip.append(...logos);
    return tile('bento-employers', label, strip);
}

try {
    const home = await loadHome();
    const grid = document.createElement('div');
    grid.className = 'bento';
    grid.append(...[
        pitchTile(home.hero),
        ...(home.glance ? [...home.glance.querySelectorAll('.glance-card')] : []),
        logoTile(home.sections.experience),
        quoteTile(home.sections.testimonials),
    ].filter(Boolean));

    document.querySelector('#pv').replaceChildren(...[home.nav, grid].filter(Boolean));
    showAll(grid);
    const panel = createPanel(home);
    interceptHashLinks(document.querySelector('#pv'), id => panel.open(id));
    addBadge('bento');
    loadCatalog();
    const route = routeFromUrl();
    if (route) panel.open(route);
} catch (err) {
    failMessage(err);
}
