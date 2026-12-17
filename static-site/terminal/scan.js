// The playful "scan": what any website can read from this browser, computed
// here and shown back. It makes no network request and stores nothing.
function gpu() {
    try {
        const gl = document.createElement('canvas').getContext('webgl');
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
    } catch (e) { return null; }
}

async function browserAndOs() {
    const uad = navigator.userAgentData;
    if (uad && uad.getHighEntropyValues) {
        try {
            const v = await uad.getHighEntropyValues(['platformVersion', 'fullVersionList']);
            const list = (v.fullVersionList || uad.brands || []).filter((b) => !/not.?a.?brand/i.test(b.brand));
            const brand = list.find((b) => !/chromium/i.test(b.brand)) || list[0];
            // Some browsers report no brands at all; fall back to the UA string then.
            if (brand) return { browser: `${brand.brand} ${brand.version.split('.')[0]}`, os: `${uad.platform} ${v.platformVersion || ''}`.trim() };
        } catch (e) {}
    }
    const ua = navigator.userAgent;
    const browser = (ua.match(/(Firefox|Edg|OPR|Chrome|Version)\/([\d.]+)/) || [])
        .slice(1).join(' ').replace('Version', 'Safari').replace('Edg', 'Edge') || 'unknown';
    const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android'
        : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'unknown';
    return { browser, os };
}

// A short hash of how this browser draws text and shapes. Sites use the same
// trick to tell visitors apart without cookies. Computed and kept here.
function canvasId() {
    try {
        const c = document.createElement('canvas');
        c.width = 220; c.height = 30;
        const g = c.getContext('2d');
        g.textBaseline = 'top';
        g.font = '14px Arial';
        g.fillStyle = '#f60'; g.fillRect(100, 1, 62, 20);
        g.fillStyle = '#069'; g.fillText('joemattiello.dev <canvas> 😃', 2, 15);
        g.fillStyle = 'rgba(102, 204, 0, 0.7)'; g.fillText('joemattiello.dev <canvas> 😃', 4, 17);
        const data = c.toDataURL();
        let h = 0x811c9dc5;
        for (let i = 0; i < data.length; i++) { h ^= data.charCodeAt(i); h = Math.imul(h, 0x01000193); }
        return (h >>> 0).toString(16).padStart(8, '0');
    } catch (e) { return null; }
}

async function storageQuota() {
    try {
        const est = navigator.storage && navigator.storage.estimate && await navigator.storage.estimate();
        return est && est.quota ? `${Math.round(est.quota / 1e9)} GB` : null;
    } catch (e) { return null; }
}

const yes = (b) => (b ? 'yes' : 'no');
const mq = (q) => matchMedia(q).matches;

export async function collect() {
    const [{ browser, os }, quota] = await Promise.all([browserAndOs(), storageQuota()]);
    const conn = navigator.connection;
    let referrer = 'none';
    try { if (document.referrer) referrer = new URL(document.referrer).host; } catch (e) {}
    return [
        ['browser', browser],
        ['os', os],
        ['languages', (navigator.languages || [navigator.language]).join(', ')],
        ['timezone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown'],
        ['screen', `${screen.width}x${screen.height} @${window.devicePixelRatio || 1}x`],
        ['viewport', `${innerWidth}x${innerHeight}`],
        ['dark-mode', yes(mq('(prefers-color-scheme: dark)'))],
        ['reduced-motion', yes(mq('(prefers-reduced-motion: reduce)'))],
        ['cpu-cores', String(navigator.hardwareConcurrency || 'hidden')],
        ['memory-hint', navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'hidden'],
        ['touch', yes(navigator.maxTouchPoints > 0)],
        ['connection', conn && conn.effectiveType ? conn.effectiveType : 'hidden'],
        ['cookies', navigator.cookieEnabled ? 'enabled' : 'disabled'],
        ['do-not-track', navigator.doNotTrack === '1' ? 'on' : 'off'],
        ['global-privacy', navigator.globalPrivacyControl ? 'on' : 'off'],
        ['referrer', referrer],
        ['gpu', gpu() || 'hidden'],
        ['canvas-id', canvasId() || 'hidden'],
        ['storage-quota', quota || 'hidden'],
        ['pdf-viewer', yes(navigator.pdfViewerEnabled)],
        ['automation', navigator.webdriver ? 'yes' : 'no'],
    ];
}

export function render(rows, width = 58) {
    const inner = width - 2;
    const line = (s) => `│${(' ' + s).padEnd(inner).slice(0, inner)}│`;
    const out = [];
    out.push(`┌${'─'.repeat(inner)}┐`);
    out.push(line('PLAYFUL SCAN  ·  nmap -sV localhost'));
    out.push(line('what this browser tells every site'));
    out.push(`├${'─'.repeat(inner)}┤`);
    out.push(line(`${'PROBE'.padEnd(16)}${'STATE'.padEnd(7)}VALUE`));
    rows.forEach(([probe, value]) => {
        const state = /^(hidden|no|off|none|unknown|disabled)$/.test(value) ? 'closed' : 'open';
        const v = value.length > inner - 25 ? value.slice(0, inner - 26) + '…' : value;
        out.push(line(`${probe.padEnd(16)}${state.padEnd(7)}${v}`));
    });
    out.push(`├${'─'.repeat(inner)}┤`);
    out.push(line('Computed in your browser.'));
    out.push(line('Nothing was sent or saved.'));
    out.push(`└${'─'.repeat(inner)}┘`);
    return out.join('\n');
}

export async function runScan(t) {
    const rows = await collect();
    const narrow = innerWidth < 600;
    t.pre(render(rows, narrow ? 44 : 60));
    const gpc = rows.find((r) => r[0] === 'global-privacy')[1] === 'on';
    t.print(t.dim(gpc
        ? 'Tip: Global Privacy Control is on. Nice.'
        : 'Tip: turn on Global Privacy Control (Firefox, Brave, DuckDuckGo) to tell sites not to sell your data.'));
}
