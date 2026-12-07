// Layout B: one scrolling page, but shorter, with a sticky section rail.
// Long text is clamped behind "more", older roles and extra press items fold
// away, and the terminal resume moves up to sit after About.
(() => {
    const ORDER = ['about', 'demo', 'projects', 'impact', 'experience', 'press', 'testimonials', 'skills', 'opensource', 'faq', 'education', 'beyond'];
    const SHORT = { about: 'About', demo: 'Resume.app', projects: 'Projects', impact: 'Case studies', experience: 'Experience', press: 'Press', testimonials: 'Testimonials', skills: 'Skills', opensource: 'Directory', faq: 'FAQ', education: 'Education', beyond: 'Life' };

    // Reorder: resume demo right after About; case studies after projects.
    let anchor = document.getElementById('hero');
    ORDER.forEach((id) => {
        const s = document.getElementById(id);
        if (s) { anchor.after(s); anchor = s; }
    });

    const more = (label, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lab-more';
        b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
    };

    // 1. Project cards: three lines of copy, then "more".
    document.querySelectorAll('#projects .project-card').forEach((card) => {
        const p = card.querySelector(':scope > p, :scope > div > p');
        if (!p) return;
        p.classList.add('lab-clamp');
        const extra = card.querySelectorAll('.project-links');
        extra.forEach((x) => x.classList.add('lab-fold'));
        const btn = more('more ↓', () => {
            const open = card.classList.toggle('lab-open');
            btn.textContent = open ? 'less ↑' : 'more ↓';
        });
        p.after(btn);
    });

    // 2. Case studies: header, headline and the metric; the write-up folds.
    document.querySelectorAll('.case-study').forEach((cs) => {
        const body = cs.querySelector('.cs-body');
        const metric = cs.querySelector('.cs-metric');
        if (!body) return;
        if (metric) {
            const chip = document.createElement('div');
            chip.className = 'lab-cs-chip';
            chip.innerHTML = `<b>${metric.querySelector('.cs-metric-value')?.textContent || ''}</b> ${metric.querySelector('.cs-metric-label')?.textContent || ''}`;
            cs.querySelector('.cs-headline')?.before(chip);
        }
        body.hidden = true;
        const btn = more('Read the case study ↓', () => {
            body.hidden = !body.hidden;
            btn.textContent = body.hidden ? 'Read the case study ↓' : 'Close ↑';
        });
        (cs.querySelector('.cs-subhead') || body).after(btn);
    });

    // 3. Experience: four most recent roles, two bullets each.
    const items = [...document.querySelectorAll('#experience .timeline-item')];
    items.forEach((item) => {
        const lis = [...item.querySelectorAll('.timeline-details > li')];
        if (lis.length > 2) {
            lis.slice(2).forEach((li) => li.hidden = true);
            const btn = more(`+${lis.length - 2} more`, () => { lis.forEach((li) => li.hidden = false); btn.remove(); });
            item.querySelector('.timeline-details').after(btn);
        }
    });
    if (items.length > 4) {
        const rest = items.slice(4);
        rest.forEach((i) => i.hidden = true);
        const btn = more(`Show ${rest.length} earlier roles ↓`, () => { rest.forEach((i) => i.hidden = false); btn.remove(); });
        btn.classList.add('lab-more-wide');
        items[3].after(btn);
    }

    // 4. Press: three items per category.
    document.querySelectorAll('#press .press-items').forEach((list) => {
        const kids = [...list.children];
        if (kids.length <= 3) return;
        kids.slice(3).forEach((k) => k.hidden = true);
        const btn = more(`Show ${kids.length - 3} more ↓`, () => { kids.forEach((k) => k.hidden = false); btn.remove(); });
        list.after(btn);
    });

    // 5. About: the lead paragraph stays, the life story folds.
    const story = [...document.querySelectorAll('#about .about-text > *')].slice(1);
    if (story.length) {
        story.forEach((n) => n.hidden = true);
        const btn = more('Read the full story ↓', () => { story.forEach((n) => n.hidden = false); btn.remove(); });
        document.querySelector('#about .about-text').appendChild(btn);
    }

    // 6. Community contributions: first six.
    const oss = [...document.querySelectorAll('#opensource .oss-item')];
    if (oss.length > 6) {
        oss.slice(6).forEach((n) => n.hidden = true);
        const btn = more(`Show ${oss.length - 6} more contributions ↓`, () => { oss.forEach((n) => n.hidden = false); btn.remove(); });
        document.querySelector('#opensource .oss-grid').after(btn);
    }

    // Anything hidden above must open when a link or ⌘K points into it.
    LAB.revealers.push((el) => {
        let n = el;
        while (n && n !== document.body) {
            if (n.hidden) n.hidden = false;
            n = n.parentElement;
        }
    });

    // Rail with scroll-spy
    const rail = document.createElement('div');
    rail.setAttribute('role', 'navigation');
    rail.className = 'lab-rail';
    rail.setAttribute('aria-label', 'On this page');
    const present = ORDER.filter((id) => document.getElementById(id));
    rail.innerHTML = `<div class="lab-rail-track"><div class="lab-rail-fill"></div></div><ol>${present.map((id) => `<li><a href="#${id}" data-id="${id}">${SHORT[id]}</a></li>`).join('')}</ol>`;
    document.body.appendChild(rail);
    const links = new Map([...rail.querySelectorAll('a')].map((a) => [a.dataset.id, a]));
    const fill = rail.querySelector('.lab-rail-fill');
    let current = null;
    const spy = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            if (!e.isIntersecting) return;
            current?.removeAttribute('aria-current');
            current = links.get(e.target.id);
            current?.setAttribute('aria-current', 'true');
            const ol = rail.querySelector('ol');
            if (current && ol.scrollWidth > ol.clientWidth) ol.scrollTo({ left: current.parentElement.offsetLeft - 16, behavior: 'smooth' });
        });
    }, { rootMargin: '-35% 0px -60% 0px' });
    present.forEach((id) => spy.observe(document.getElementById(id)));
    const onScroll = () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        fill.style.transform = `scaleY(${max > 0 ? scrollY / max : 0})`;
        rail.classList.toggle('lab-rail-on', scrollY > document.getElementById('hero').offsetHeight - 200);
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    document.documentElement.style.setProperty('--nav-h', document.getElementById('nav').offsetHeight + 'px');
})();
