// Layout C: resume-first. The terminal resume sits in the hero, an
// at-a-glance grid summarises every section, and the full sections fold into
// drawers below it. Cards and links open the right drawer.
(() => {
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

    // 1. Terminal resume into the hero, photo shrinks to an avatar by the name.
    const heroContent = $('.hero-content');
    const photo = $('.hero-photo');
    const win = $('#demo .demo-window');
    const cmd = $('#demo .demo-install');
    if (win) {
        const video = $('video', win);
        video.removeAttribute('autoplay');
        video.preload = 'none';
        video.poster = '/lab/demo-poster.webp';
        const slot = document.createElement('div');
        slot.className = 'lab-hero-demo';
        slot.appendChild(win);
        if (cmd) slot.appendChild(cmd);
        photo.replaceWith(slot);
        $('.hero-text h1').prepend(photo);
        // Start the video once the page is idle so it never competes with first paint.
        // Skip the empty prompt at the start of the recording.
        video.addEventListener('loadedmetadata', () => { video.currentTime = 8; }, { once: true });
        addEventListener('load', () => (window.requestIdleCallback || setTimeout)(() => video.play().catch(() => {})));
    }
    $('#demo')?.remove();

    // 2. Drawers for every section, in reading order.
    const DRAWERS = ['impact', 'projects', 'experience', 'press', 'testimonials', 'about', 'skills', 'opensource', 'faq', 'education', 'beyond'];
    const wrap = document.createElement('div');
    wrap.className = 'lab-drawers';
    $('#hero').after(wrap); // in the document before the glance grid queries it
    wrap.innerHTML = '<h2 class="lab-drawers-title"><span>$</span> ls ~/joe --long</h2>';
    DRAWERS.forEach((id) => {
        const s = document.getElementById(id);
        if (!s) return;
        const d = document.createElement('details');
        d.className = 'lab-drawer';
        d.id = `drawer-${id}`;
        const label = text($('.section-label', s));
        const title = text($('.section-title', s));
        d.innerHTML = `<summary><span class="lab-dr-label">${label}</span><span class="lab-dr-title">${title}</span><span class="lab-dr-toggle">+</span></summary>`;
        d.appendChild(s);
        wrap.appendChild(d);
    });

    // 3. At-a-glance grid built from the real content.
    const cases = $$('.case-study').map((cs) => ({
        v: text($('.cs-metric-value', cs)), l: text($('.cs-metric-label', cs)), who: text($('.cs-meta strong', cs)),
    })).filter((c) => c.v);
    const projects = $$('#projects .project-card').map((c) => {
        const h3 = $('h3', c);
        const name = h3 ? text(h3.firstChild) || text(h3) : '';
        const icon = $('.project-icon', c);
        return { name, icon: icon ? icon.innerHTML : '' };
    }).filter((p) => p.name);
    const roles = $$('#experience .timeline-item').map((i) => ({
        logo: $('.co-logo', i)?.outerHTML || '', co: text($('.timeline-company', i)), date: text($('.timeline-date', i)),
    }));
    const seenCo = new Set();
    const cos = roles.filter((r) => r.co && !seenCo.has(r.co) && seenCo.add(r.co));
    const seenPub = new Set();
    const pubs = $$('#press .press-logo').filter((img) => !seenPub.has(img.src) && seenPub.add(img.src)).slice(0, 12);
    const quote = $('#testimonials .testimonial-card');
    const stats = $$('#about .stat-card').map((s) => ({ n: text($('.stat-number', s)), l: text($('.stat-label', s)) }));

    const card = (id, cls, label, body, cta) => `
        <a class="lab-card ${cls}" href="#${id}">
            <div class="lab-card-label">${label}</div>
            ${body}
            <div class="lab-card-cta">${cta} →</div>
        </a>`;

    const glance = document.createElement('section');
    glance.id = 'glance';
    glance.className = 'lab-glance';
    glance.innerHTML = `
        <div class="section-label">At a glance</div>
        <div class="lab-grid">
            ${card('impact', 'wide', 'Case studies', `<div class="lab-metrics">${cases.slice(0, 4).map((c) => `<div><b>${c.v}</b><span>${c.l}</span><i>${c.who}</i></div>`).join('')}</div>`, `Read ${cases.length} case studies`)}
            ${card('about', 'tall', 'In numbers', `<div class="lab-stats">${stats.map((s) => `<div><b>${s.n}</b><span>${s.l}</span></div>`).join('')}</div>`, 'About Joe')}
            ${card('projects', 'wide', 'Projects', `<div class="lab-chips">${projects.map((p) => `<span>${p.icon ? `<i>${p.icon}</i>` : ''}${p.name}</span>`).join('')}</div>`, 'All featured projects')}
            ${card('experience', '', 'Experience', `<div class="lab-logos">${cos.slice(0, 8).map((r) => `<span title="${r.co}">${r.logo}</span>`).join('')}</div><p class="lab-card-sub">${roles.length} roles · ${roles[0] ? `${roles[0].co} ${roles[0].date}` : ''}</p>`, 'Timeline')}
            ${card('press', '', 'Press', `<div class="lab-logos round">${pubs.map((i) => `<img src="${i.src}" alt="">`).join('')}</div><p class="lab-card-sub">${$$('#press .press-item').length} articles, patents and videos</p>`, 'Coverage')}
            ${card('testimonials', '', 'What people say', quote ? `<blockquote>${text($('.testimonial-quote', quote))}</blockquote><p class="lab-card-sub">${text($('.testimonial-author', quote))} · ${text($('.testimonial-role', quote))}</p>` : '', 'More quotes')}
            ${card('faq', 'hire', 'Hire / consult', `<p class="lab-card-big">Strategy, audits, retainers and fractional leadership for iOS and AI infrastructure.</p>`, 'FAQ & how it works')}
        </div>`;

    $('#hero').after(glance);

    // The hire card should go to the consulting page, not the FAQ drawer.
    const hire = $('.lab-card.hire', glance);
    hire.href = '/consulting/';

    // Opening: links, hashes and ⌘K all open the drawer that holds the target.
    LAB.revealers.push((el) => {
        const d = el.closest && el.closest('details.lab-drawer');
        if (d && !d.open) d.open = true;
    });
})();
