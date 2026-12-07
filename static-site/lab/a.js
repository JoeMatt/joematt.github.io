// Layout A: a tabbed hub straight after a compact hero. Every section still
// exists with its id; it just lives in one of five panels.
(() => {
    const TABS = [
        { id: 'hire', label: 'Hire me', hint: 'About · what people say · FAQ', sections: ['about', 'testimonials', 'faq'] },
        { id: 'work', label: 'Work', hint: 'Case studies · experience · skills', sections: ['impact', 'experience', 'skills', 'education'] },
        { id: 'projects', label: 'Projects', hint: 'Featured · repo directory · off the clock', sections: ['projects', 'opensource', 'beyond'] },
        { id: 'press', label: 'Press', hint: 'Patents · coverage · videos', sections: ['press'] },
        { id: 'resume', label: 'Resume.app', hint: 'The terminal resume, live', sections: ['demo'], mono: true },
    ];

    const hero = document.getElementById('hero');
    const hub = document.createElement('div');
    hub.id = 'hub';
    hub.className = 'hub';
    hub.innerHTML = `
        <div class="hub-bar-wrap"><div class="hub-bar" role="tablist" aria-label="Sections">
            ${TABS.map((t) => `<button role="tab" id="hub-tab-${t.id}" aria-controls="hub-${t.id}" data-tab="${t.id}" class="${t.mono ? 'mono' : ''}">
                <span class="hub-label">${t.label}</span><span class="hub-hint">${t.hint}</span></button>`).join('')}
        </div></div>
        <div class="hub-panels">${TABS.map((t) => `<div class="hub-panel" role="tabpanel" id="hub-${t.id}" aria-labelledby="hub-tab-${t.id}" data-tab="${t.id}" hidden></div>`).join('')}</div>`;
    hero.after(hub);

    TABS.forEach((t) => {
        const panel = hub.querySelector(`#hub-${t.id}`);
        t.sections.forEach((id) => {
            const s = document.getElementById(id);
            if (s) panel.appendChild(s);
        });
    });

    const tabs = [...hub.querySelectorAll('[role="tab"]')];
    const panels = [...hub.querySelectorAll('.hub-panel')];

    function activate(id) {
        tabs.forEach((b) => {
            const on = b.dataset.tab === id;
            b.setAttribute('aria-selected', on);
            b.tabIndex = on ? 0 : -1;
        });
        panels.forEach((p) => { p.hidden = p.dataset.tab !== id; });
        // Let the directory script and any lazy media notice the new layout.
        window.dispatchEvent(new Event('resize'));
    }

    tabs.forEach((b) => {
        b.addEventListener('click', () => {
            activate(b.dataset.tab);
            history.replaceState(null, '', `#hub-${b.dataset.tab}`);
            const top = hub.getBoundingClientRect().top + scrollY - document.getElementById('nav').offsetHeight;
            if (scrollY > top) scrollTo({ top, behavior: 'smooth' });
        });
        b.addEventListener('keydown', (e) => {
            const i = tabs.indexOf(b);
            const next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
            if (next) { e.preventDefault(); next.focus(); next.click(); }
        });
    });

    LAB.revealers.push((el) => {
        const panel = el.closest && el.closest('.hub-panel');
        if (panel && panel.hidden) activate(panel.dataset.tab);
        else if (el.classList && el.classList.contains('hub-panel')) activate(el.dataset.tab);
    });

    activate('hire');

    // Hero lane "Read the case studies" now opens the Work tab.
    document.querySelectorAll('.hero a[href="#impact"]').forEach((a) => a.setAttribute('href', '#hub-work'));
    const navH = () => document.getElementById('nav').offsetHeight;
    document.documentElement.style.setProperty('--nav-h', navH() + 'px');
})();
