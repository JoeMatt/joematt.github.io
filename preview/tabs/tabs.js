import { loadHome, showAll, routeFromUrl, setHash, interceptHashLinks, addBadge, loadCatalog, failMessage } from '/preview/borrow.js';

const PILLARS = ['Mobile', 'Open source', 'Performance', 'DevOps', 'Leadership'];
const TABS = [
    { name: 'Overview', ids: ['glance', 'testimonials', 'about', 'beyond'] },
    { name: 'Experience', ids: ['experience', 'education'] },
    { name: 'Projects', ids: ['projects'] },
    { name: 'Open source', ids: ['opensource', 'skills'] },
    { name: 'Press', ids: ['press'] },
    { name: 'Hire', ids: ['impact', 'faq'] },
];

function compactHero(hero) {
    const text = hero?.querySelector('.hero-text');
    if (!text) return null;
    const header = document.createElement('header');
    header.className = 'tabs-hero hero';
    const pillars = document.createElement('div');
    pillars.className = 'tabs-pillars';
    pillars.append(...PILLARS.map(name => Object.assign(document.createElement('span'), { textContent: name })));
    const intro = document.createElement('div');
    intro.className = 'tabs-intro';
    intro.append(...[text.querySelector('.hero-badge'), text.querySelector('h1'), text.querySelector('.hero-subtitle'), pillars].filter(Boolean));
    header.append(intro);
    const cta = text.querySelector('.hero-cta-stack');
    if (cta) header.append(cta);
    return header;
}

try {
    const home = await loadHome();
    const parts = { ...home.sections, glance: home.glance };
    const tablist = document.createElement('div');
    tablist.className = 'tabs-bar';
    tablist.setAttribute('role', 'tablist');
    const panels = TABS.map((tab, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.role = 'tab';
        button.id = `tab-${index}`;
        button.textContent = tab.name;
        button.setAttribute('aria-controls', `tabpanel-${index}`);
        tablist.append(button);
        const panel = document.createElement('div');
        panel.className = 'tabs-panel';
        panel.id = `tabpanel-${index}`;
        panel.role = 'tabpanel';
        panel.setAttribute('aria-labelledby', button.id);
        panel.append(...tab.ids.map(id => parts[id]).filter(Boolean));
        return { tab, button, panel };
    });

    function select(index, { focus = false, sectionId = null } = {}) {
        panels.forEach((p, i) => {
            const on = i === index;
            p.button.setAttribute('aria-selected', String(on));
            p.button.tabIndex = on ? 0 : -1;
            p.panel.hidden = !on;
        });
        if (focus) panels[index].button.focus();
        setHash(sectionId || panels[index].tab.ids.find(id => home.sections[id]) || null);
        const target = sectionId && document.getElementById(sectionId);
        const top = tablist.getBoundingClientRect().top + scrollY;
        window.scrollTo({ top: target && target !== panels[index].panel.firstElementChild ? target.getBoundingClientRect().top + scrollY - 140 : Math.min(scrollY, top) });
    }
    const indexFor = id => panels.findIndex(p => p.tab.ids.includes(id));

    tablist.addEventListener('click', event => {
        const index = panels.findIndex(p => p.button === event.target.closest('[role=tab]'));
        if (index >= 0) select(index);
    });
    tablist.addEventListener('keydown', event => {
        const current = panels.findIndex(p => p.button === document.activeElement);
        if (current < 0) return;
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (event.key === 'Home' || event.key === 'End' || step) {
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? panels.length - 1 : (current + step + panels.length) % panels.length;
            select(next, { focus: true });
        }
    });

    const main = document.querySelector('#pv');
    main.replaceChildren(...[home.nav, compactHero(home.hero), tablist, ...panels.map(p => p.panel)].filter(Boolean));
    showAll(main);
    interceptHashLinks(main, id => {
        const index = indexFor(id);
        if (index >= 0) select(index, { sectionId: id });
    });
    addBadge('tabs');
    loadCatalog();
    const route = routeFromUrl();
    select(route && indexFor(route) >= 0 ? indexFor(route) : 0, { sectionId: route });
    if (!route) setHash(null);
} catch (err) {
    failMessage(err);
}
