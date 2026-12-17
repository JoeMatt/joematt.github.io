// /security: a privacy self-check that runs in the browser.
//
// Uses the same probes as the home page trace (js/probes.js): one IP lookup to
// ipwho.is, everything else computed here. The password check hashes with
// SHA-1 in the browser and sends only the first 5 hex characters of the hash
// to the Pwned Passwords range API; the password itself never leaves the page.
// Nothing is stored, logged or sent anywhere else.
(window.__pages ||= {}).security = function (signal) {
    'use strict';
    const root = document.querySelector('[data-page="security"]');
    if (!root) return;

    const PROBES = '/js/probes.js?v=4';
    const RANGE_URL = 'https://api.pwnedpasswords.com/range/';

    function loadProbes() {
        if (window.__probes) return Promise.resolve(window.__probes);
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = PROBES;
            s.onload = () => (window.__probes ? resolve(window.__probes) : reject(new Error('probes missing')));
            s.onerror = () => reject(new Error('could not load probes'));
            document.head.appendChild(s);
        });
    }

    // One result row: <div class="sc-row" data-key> label · value · note, with a tone.
    function row(key) { return root.querySelector('[data-key="' + key + '"]'); }
    function set(key, value, tone, note) {
        const r = row(key);
        if (!r) return;
        r.dataset.tone = tone || 'info';
        r.querySelector('.sc-value').textContent = value;
        const n = r.querySelector('.sc-note');
        if (n && note !== undefined) n.textContent = note;
    }

    const live = root.querySelector('#sc-status');
    function status(text) { if (live) live.textContent = text; }

    async function run() {
        status('Running checks…');
        root.querySelectorAll('.sc-row').forEach((r) => {
            if (r.dataset.static === undefined) { r.dataset.tone = 'pending'; r.querySelector('.sc-value').textContent = 'checking…'; }
        });
        let P;
        try {
            P = await loadProbes();
        } catch (e) {
            status('The checks could not load. Reload the page to try again.');
            root.querySelectorAll('.sc-row[data-tone="pending"]').forEach((r) => { r.dataset.tone = 'warn'; r.querySelector('.sc-value').textContent = 'not run'; });
            return;
        }
        if (signal.aborted) return;

        const ipP = P.ipLookup();
        const basicsP = P.basics();
        const fpP = P.withTimeout(P.fingerprint(), 10000);
        const rtcP = P.webrtc();
        const blockP = P.adblock();
        [ipP, basicsP, fpP, rtcP, blockP].forEach((p) => p.catch(() => {}));

        const b = await basicsP.catch(() => null);
        if (signal.aborted) return;
        if (b) {
            set('browser', b.browser + ' · ' + b.os, 'info');
            set('screen', b.screen, 'info');
            set('lang', b.languages, 'info');
            set('ref', b.referrer, 'info', b.referrer === 'none'
                ? 'Your browser did not say which page sent you here.'
                : 'Your browser told this site which page sent you here.');
            set('dnt', b.dnt ? 'on' : 'off', b.dnt ? 'ok' : 'info', b.dnt
                ? 'Sent, but most sites ignore it and it adds one more bit to your fingerprint.'
                : 'Not sent. Most sites ignore it anyway.');
            set('gpc', b.gpc ? 'on' : 'off', b.gpc ? 'ok' : 'warn', b.gpc
                ? 'Sent. In California and some other states, sites must treat it as an opt-out of selling your data.'
                : 'Not sent. Browsers like Firefox, Brave and DuckDuckGo can send it for you.');
            set('cookies', b.cookies ? 'enabled' : 'disabled', 'info');
        }

        const ip = await ipP.catch((e) => { set('ip', e && e.message === 'csp' ? 'blocked by this site\'s security policy' : 'lookup failed', 'warn', 'Without the lookup, the location, network and time zone checks are skipped.'); return null; });
        if (signal.aborted) return;
        if (ip) {
            set('ip', ip.ip, 'warn', 'Every site you visit sees this address.');
            const place = [ip.city, ip.region, ip.country].filter(Boolean).join(', ');
            set('loc', (place || 'unknown') + ' (approx)', 'warn', 'Worked out from the address alone, usually to the city.');
            set('isp', [ip.isp, ip.asn].filter(Boolean).join(' · ') || 'unknown', 'info', 'A VPN or relay shows its provider here instead of yours.');
            const match = b ? P.tzMatch(b.timezone, ip.timezone) : null;
            if (match === null) set('tz', b ? b.timezone : 'unknown', 'info', 'Could not compare with the address.');
            else if (match) set('tz', b.timezone + ' = address', 'info', 'Your clock and your address agree.');
            else set('tz', b.timezone + ' ≠ ' + ip.timezone, 'warn', 'Your clock and your address disagree. Sites use this to spot a VPN.');
        } else {
            ['loc', 'isp'].forEach((k) => set(k, 'skipped', 'info', ''));
            if (b) set('tz', b.timezone, 'info', 'Could not compare without the address lookup.');
        }

        const rtc = await rtcP.catch(() => ({ state: 'blocked', addresses: [] }));
        if (signal.aborted) return;
        const rtcText = {
            leaks: ['leaks ' + rtc.addresses.join(', '), 'bad', 'WebRTC hands out a local network address without asking.'],
            masked: ['masked (.local)', 'ok', 'WebRTC hides your local address behind a random name.'],
            blocked: ['blocked', 'ok', 'WebRTC gave no address.'],
            unsupported: ['not available', 'ok', 'This browser has no WebRTC.']
        }[rtc.state] || ['unknown', 'info', ''];
        set('webrtc', rtcText[0], rtcText[1], rtcText[2]);

        const blocked = await blockP.catch(() => null);
        if (signal.aborted) return;
        if (blocked === null) set('blocker', 'unknown', 'info', '');
        else set('blocker', blocked ? 'detected' : 'none detected', blocked ? 'ok' : 'warn', blocked
            ? 'A test element that blockers hide was hidden.'
            : 'A test element that blockers hide was shown. Most ad and tracker scripts would load.');

        const fp = await fpP.catch(() => null);
        if (signal.aborted) return;
        if (fp) {
            set('fp', fp.id, 'warn', 'Built from ' + fp.sources + ' signals. It stays the same after you clear cookies or open a private window.');
            set('canvas', fp.canvas || 'not read', fp.canvas ? 'warn' : 'ok', fp.canvas ? 'How your graphics stack draws a hidden image.' : 'Not read: canvas was blocked, randomised or unavailable.');
            set('audio', fp.audioHash || 'not read', fp.audioHash ? 'warn' : 'ok', fp.audioHash ? 'How your audio stack renders a silent test tone.' : 'Not read: audio was blocked, randomised or unavailable.');
            set('gpu', fp.gpu || 'hidden', fp.gpu ? 'warn' : 'ok', fp.gpu ? 'Your graphics card, read through WebGL.' : 'WebGL did not name the graphics card.');
            set('fonts', fp.fonts == null ? 'unknown' : fp.fonts + ' found', 'info', 'Checked against a fixed list of common fonts.');
            set('hw', [fp.cores ? fp.cores + ' cores' : null, fp.memory ? fp.memory + ' GB' : null].filter(Boolean).join(' · ') || 'hidden', 'info', 'Memory is rounded by the browser.');
        } else {
            ['fp', 'canvas', 'audio', 'gpu', 'fonts', 'hw'].forEach((k) => set(k, 'not available', 'info', 'The fingerprint library did not finish in time or was blocked.'));
        }

        status('Done. Nothing here was saved.');
    }

    // ---- Pwned Passwords k-anonymity check ----
    const form = root.querySelector('#pw-form');
    const input = root.querySelector('#pw-input');
    const out = root.querySelector('#pw-result');

    async function sha1Hex(text) {
        const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
    }

    let checkSeq = 0; // only the newest check may write a verdict

    async function checkPassword(e) {
        e.preventDefault();
        const seq = ++checkSeq;
        const pw = input.value;
        if (!pw) { out.dataset.tone = 'info'; out.textContent = 'Type a password first.'; input.focus(); return; }
        if (!window.crypto || !crypto.subtle) { out.dataset.tone = 'warn'; out.textContent = 'This browser cannot hash here (it needs HTTPS and Web Crypto).'; return; }
        out.dataset.tone = 'pending';
        out.textContent = 'Checking…';
        try {
            const hash = await sha1Hex(pw);
            const prefix = hash.slice(0, 5);
            const suffix = hash.slice(5);
            const res = await fetch(RANGE_URL + prefix, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal });
            if (!res.ok) throw new Error('status ' + res.status);
            const body = await res.text();
            let count = 0;
            for (const line of body.split('\n')) {
                const [s, n] = line.trim().split(':');
                if (s === suffix) { count = parseInt(n, 10) || 0; break; }
            }
            if (signal.aborted || seq !== checkSeq) return;
            if (count) {
                out.dataset.tone = 'bad';
                out.textContent = 'Found in known breaches ' + count.toLocaleString() + ' times. Stop using it anywhere you still do.';
            } else {
                out.dataset.tone = 'ok';
                out.textContent = 'Not found in known breaches. That does not make it strong, only not leaked yet.';
            }
        } catch (err) {
            if (signal.aborted || seq !== checkSeq) return;
            out.dataset.tone = 'warn';
            out.textContent = 'The check could not reach Pwned Passwords. Try again in a moment.';
        }
    }

    form.addEventListener('submit', checkPassword, { signal });
    root.querySelector('#sc-rerun').addEventListener('click', run, { signal });
    signal.addEventListener('abort', () => { input.value = ''; });

    run();
};
