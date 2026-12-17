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
            const brand = (v.fullVersionList || uad.brands || []).find((b) => !/not.a.brand|chromium/i.test(b.brand));
            return { browser: brand ? `${brand.brand} ${brand.version}` : 'unknown', os: `${uad.platform} ${v.platformVersion || ''}`.trim() };
        } catch (e) {}
    }
    const ua = navigator.userAgent;
    const browser = (ua.match(/(Firefox|Edg|OPR|Chrome|Version)\/([\d.]+)/) || [])
        .slice(1).join(' ').replace('Version', 'Safari').replace('Edg', 'Edge') || 'unknown';
    const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android'
        : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'unknown';
    return { browser, os };
}

const yes = (b) => (b ? 'yes' : 'no');
const mq = (q) => matchMedia(q).matches;

export async function collect() {
    const { browser, os } = await browserAndOs();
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
    ];
}

export function render(rows, width = 58) {
    const inner = width - 2;
    const line = (s) => `│${(' ' + s).padEnd(inner).slice(0, inner)}│`;
    const out = [];
    out.push(`┌${'─'.repeat(inner)}┐`);
    out.push(line('PLAYFUL SCAN  ·  nmap -sV localhost'));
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
