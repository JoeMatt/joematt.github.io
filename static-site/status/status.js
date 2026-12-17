const NUMBER_FMT = (n) => {
    if (n === null || n === undefined) return '–';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
};

function classify(value, threshold) {
    if (value === null || value === undefined || value === 0) return 'unknown';
    if (value >= 90) return 'good';
    if (value >= threshold) return 'ok';
    return 'bad';
}

function gradeClass(grade) {
    if (!grade || grade === 'N/A' || grade === '–') return 'unknown';
    if (grade === 'A+' || grade === 'A') return 'good';
    if (grade === 'B' || grade === 'C') return 'ok';
    return 'bad';
}

function renderLighthouse(lh) {
    const cards = [
        { label: 'Performance',    value: lh.performance,    threshold: 70 },
        { label: 'Accessibility',  value: lh.accessibility,  threshold: 80 },
        { label: 'Best Practices', value: lh.best_practices, threshold: 80 },
        { label: 'SEO',            value: lh.seo,            threshold: 90 },
    ];
    const grid = document.getElementById('lighthouse-grid');
    grid.innerHTML = cards.map(c => {
        const cls = classify(c.value, c.threshold);
        const display = (c.value && c.value > 0) ? c.value : '–';
        return `<div class="score-card ${cls}">
            <div class="score-value">${display}</div>
            <div class="score-label">${c.label}</div>
            <div class="score-threshold">Min: ${c.threshold}</div>
        </div>`;
    }).join('');
    if (lh.report_url) {
        const link = document.getElementById('lh-report-link');
        link.href = lh.report_url;
        link.style.display = 'inline';
    }
}

function renderChecks(d) {
    const html = d.html_check || {};
    const obs = d.observatory || {};
    const ssl = d.ssl || {};

    const items = [
        {
            icon: '📄',
            title: 'HTML & Links',
            value: html.passed === true ? '✅ Passed' : (html.error_count ? `❌ ${html.error_count} errors` : '–'),
            sub: 'html-proofer',
            cls: html.passed === true ? 'good' : (html.error_count ? 'bad' : 'unknown'),
        },
        {
            icon: '🔒',
            title: 'Security Headers',
            value: obs.grade && obs.grade !== 'N/A' ? `${obs.grade} (${obs.score || 0}/100)` : '–',
            sub: 'Mozilla Observatory',
            cls: gradeClass(obs.grade),
        },
        {
            icon: '🛡️',
            title: 'SSL / TLS',
            value: ssl.grade && ssl.grade !== 'N/A' ? ssl.grade : '–',
            sub: 'SSL Labs',
            cls: gradeClass(ssl.grade),
        },
    ];

    document.getElementById('check-grid').innerHTML = items.map(i => `
        <div class="check-card ${i.cls}">
            <span class="check-icon">${i.icon}</span>
            <div class="check-title">${i.title}</div>
            <div class="check-value">${i.value}</div>
            <div class="check-sub">${i.sub}</div>
        </div>
    `).join('');
}

function renderBanner(d) {
    const banner = document.getElementById('banner');
    const text = document.getElementById('banner-text-content');
    const badge = document.getElementById('banner-badge');

    if (!d.last_updated) {
        text.innerHTML = 'No audit data yet — run the <strong>Site Audit</strong> workflow to populate.';
        badge.textContent = 'Pending';
        badge.className = 'badge warn';
        banner.className = 'banner warn';
        return;
    }

    const lh = d.lighthouse || {};
    const html = d.html_check || {};
    const allPassing =
        html.passed === true &&
        (lh.performance || 0) >= 70 &&
        (lh.accessibility || 0) >= 80 &&
        (lh.best_practices || 0) >= 80 &&
        (lh.seo || 0) >= 90;

    const date = new Date(d.last_updated).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    let html_text = `Last audited <strong>${date}</strong>`;
    if (d.run_url) {
        html_text += ` · <a href="${d.run_url}" target="_blank" rel="noopener">View Actions run →</a>`;
    }
    text.innerHTML = html_text;

    if (allPassing) {
        badge.textContent = 'All checks passing';
        badge.className = 'badge pass';
        banner.className = 'banner';
    } else {
        badge.textContent = 'Issues detected';
        badge.className = 'badge warn';
        banner.className = 'banner warn';
    }
}

function renderImpact(d) {
    const oss = d.oss_impact || {};
    const set = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = NUMBER_FMT(val);
    };
    set('m-stars', oss.total_stars);
    set('m-prs', oss.total_prs_merged);
    set('m-prov-stars', oss.provenance_stars);
    set('m-prov-downloads', oss.provenance_downloads);
    set('m-contributors', oss.total_contributors);
    set('m-discord', oss.discord_members);

    const ai = d.ai_pipeline || {};
    if (ai.workflow_count) set('m-workflows', ai.workflow_count);
}

// The shared shell (/js/shell.js) calls this each time the status page is shown.
(window.__pages || (window.__pages = {})).status = async function loadStatus() {
    try {
        const res = await fetch('./data.json', { cache: 'no-store' });
        if (!res.ok) throw new Error('No data.json');
        const data = await res.json();
        renderBanner(data);
        renderLighthouse(data.lighthouse || {});
        renderChecks(data);
        renderImpact(data);
    } catch (err) {
        console.warn('Status data load failed:', err);
        const banner = document.getElementById('banner');
        const text = document.getElementById('banner-text-content');
        const badge = document.getElementById('banner-badge');
        text.innerHTML = '⚠️ Failed to load audit data. Check the <a href="https://github.com/JoeMatt/joematt.github.io/actions/workflows/site-audit.yml" target="_blank" rel="noopener">workflow runs</a>.';
        badge.textContent = 'Data unavailable';
        badge.className = 'badge fail';
        banner.className = 'banner fail';
    }
};
