// Visitor trace: a movie-style readout in the home page's right gutter that
// prints what any website can learn about this visitor. Data comes from
// /js/probes.js (one keyless IP lookup, everything else in the browser).
// Nothing is stored or sent anywhere else. Screens 900px and wider; see trace.css.
(function () {
    'use strict';
    const pages = window.__pages || (window.__pages = {});
    const SVGNS = 'http://www.w3.org/2000/svg';
    const VERSION = '5';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const wide = matchMedia('(min-width: 900px)');
    const overlay = matchMedia('(max-width: 1679px)'); // card over the hero, not the gutter
    const KEY_W = 9;

    let played = false;        // typed out once per visit; later visits show the result at once
    let hiddenByUser = false;  // kept in memory only, so a reload brings it back

    function loadCss() {
        if (document.querySelector('link[data-trace]')) return Promise.resolve();
        return new Promise((resolve) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = '/css/trace.css?v=' + VERSION;
            link.dataset.trace = '';
            link.onload = link.onerror = () => resolve();
            document.head.appendChild(link);
        });
    }

    function loadProbes() {
        if (window.__probes) return Promise.resolve(window.__probes);
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = '/js/probes.js?v=' + VERSION;
            s.onload = () => resolve(window.__probes);
            s.onerror = () => reject(new Error('probes failed to load'));
            document.head.appendChild(s);
        });
    }

    function el(tag, cls, text) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function svg(tag, attrs, parent) {
        const n = document.createElementNS(SVGNS, tag);
        for (const k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
    }

    // ---- the map: graticule, crosshair, radar sweep, pin ----
    function buildMap() {
        const root = svg('svg', { class: 'vt-map', viewBox: '0 0 360 180', 'aria-hidden': 'true' });
        const grid = svg('g', { class: 'vt-grid' }, root);
        for (let lon = -150; lon <= 150; lon += 30) svg('line', { x1: lon + 180, y1: 0, x2: lon + 180, y2: 180 }, grid);
        for (let lat = -60; lat <= 60; lat += 30) {
            svg('line', { x1: 0, y1: 90 - lat, x2: 360, y2: 90 - lat, class: lat === 0 ? 'vt-grid-eq' : '' }, grid);
        }
        const cross = svg('g', { class: 'vt-crosshair' }, root);
        cross.style.transform = 'translate(180px, 90px)';
        svg('line', { class: 'vt-hair', x1: -360, y1: 0, x2: 360, y2: 0 }, cross);
        svg('line', { class: 'vt-hair', x1: 0, y1: -180, x2: 0, y2: 180 }, cross);
        svg('circle', { class: 'vt-ring', r: 14 }, cross);
        svg('circle', { class: 'vt-ring', r: 30 }, cross);
        const sweep = svg('g', {}, cross);
        const R = 30, a = -50 * Math.PI / 180;
        svg('path', { class: 'vt-wedge', d: `M0 0 L${R} 0 A${R} ${R} 0 0 0 ${(R * Math.cos(a)).toFixed(2)} ${(R * Math.sin(a)).toFixed(2)} Z` }, sweep);
        svg('line', { class: 'vt-edge', x1: 0, y1: 0, x2: R, y2: 0 }, sweep);
        if (!reduced.matches) {
            svg('animateTransform', { attributeName: 'transform', type: 'rotate', from: '0 0 0', to: '360 0 0', dur: '2.6s', repeatCount: 'indefinite' }, sweep);
        }
        svg('circle', { class: 'vt-pulse', r: 2.5 }, cross);
        const pin = svg('circle', { class: 'vt-pin', r: 2.2 }, cross);
        pin.style.display = 'none';
        return {
            root,
            point: null,
            place(lat, lon) {
                const x = Math.max(4, Math.min(356, lon + 180));
                const y = Math.max(4, Math.min(176, 90 - lat));
                this.point = { x, y };
                cross.style.transform = `translate(${x}px, ${y}px)`;
                pin.style.display = '';
            }
        };
    }

    // ---- small formatting helpers ----
    const coords = (lat, lon) => `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
    const settle = (p) => p.then((v) => v, () => null);

    function build() {
        const panel = el('div', 'vt');
        panel.setAttribute('aria-hidden', 'true');
        panel.dataset.state = 'running';
        const head = el('div', 'vt-head');
        const title = el('span');
        title.append(el('b', null, 'trace'), document.createTextNode(' · this visit'));
        const status = el('span', 'vt-status', 'acquiring');
        head.append(title, status);
        const map = buildMap();
        const body = el('div', 'vt-body');
        const callout = svg('svg', { class: 'vt-callout', 'aria-hidden': 'true' });
        panel.append(head, map.root, body, callout);

        const ctrl = el('button', 'vt-ctrl');
        ctrl.type = 'button';
        const more = el('a', 'vt-ctrl vt-more');
        more.href = '/security/';
        more.textContent = 'full check ›';
        more.setAttribute('aria-label', 'Open the full privacy self-check');
        return { panel, status, map, body, callout, ctrl, more, tagged: [] };
    }

    function drawCallout(ui) {
        const c = ui.callout;
        while (c.firstChild) c.removeChild(c.firstChild);
        if (!ui.map.point || !ui.tagged.length) return;
        const box = ui.panel.getBoundingClientRect();
        const m = ui.map.root.getBoundingClientRect();
        if (!box.width || !m.width) return;
        const px = m.left - box.left + (ui.map.point.x / 360) * m.width;
        const py = m.top - box.top + (ui.map.point.y / 180) * m.height;
        const rail = box.width - 5;
        const mapBottom = m.bottom - box.top + 5;
        const d = Math.max(0, Math.min(rail - px, mapBottom - py));
        const rows = ui.tagged.map((row) => {
            const r = row.getBoundingClientRect();
            return r.top - box.top + r.height / 2;
        });
        const last = Math.max.apply(null, rows);
        const pts = [[px, py], [px + d, py + d], [rail, py + d], [rail, last]];
        const main = svg('polyline', { points: pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ') }, c);
        rows.forEach((y) => {
            svg('polyline', { points: `${rail},${y.toFixed(1)} ${rail - 9},${y.toFixed(1)}` }, c);
            svg('rect', { x: rail - 11, y: (y - 1.5).toFixed(1), width: 3, height: 3 }, c);
        });
        if (!ui.calloutDrawn && !reduced.matches) {
            const len = main.getTotalLength ? main.getTotalLength() : 0;
            if (len) {
                main.style.strokeDasharray = len;
                main.style.strokeDashoffset = len;
                main.getBoundingClientRect();
                requestAnimationFrame(() => { main.style.strokeDashoffset = '0'; });
            }
        }
        ui.calloutDrawn = true;
    }

    // ---- typing ----
    function makeRun(signal) {
        return { signal, fast: reduced.matches || played };
    }

    function frame() {
        return new Promise((r) => requestAnimationFrame(r));
    }

    function render(line, key, value) {
        line.textContent = '';
        if (key) line.append(el('span', 'k', key.padEnd(KEY_W)));
        line.append(document.createTextNode(value));
    }

    async function print(ui, run, key, value, cls) {
        if (run.signal.aborted) throw new DOMException('aborted', 'AbortError');
        const line = el('div', 'vt-line' + (cls ? ' ' + cls : ''));
        ui.body.appendChild(line);
        const full = (key ? key.padEnd(KEY_W) : '') + value;
        if (!run.fast) {
            line.classList.add('vt-caret');
            for (let i = 0; i < full.length; i += 3) {
                if (run.signal.aborted) throw new DOMException('aborted', 'AbortError');
                if (run.fast) break;
                line.textContent = full.slice(0, i + 3);
                await frame();
            }
            line.classList.remove('vt-caret');
        }
        render(line, key, value);
        return line;
    }

    async function wait(run, promise, label, ui) {
        // Show a "resolving" line while a probe is still out, then remove it.
        let pending = null;
        let done = false;
        promise.then(() => { done = true; }, () => { done = true; });
        await frame();
        if (!done) pending = await print(ui, run, null, '  ' + label, 'dim vt-caret');
        const value = await settle(promise);
        if (pending) pending.remove();
        return value;
    }

    async function trace(ui, run, P) {
        await print(ui, run, null, '> trace --visitor', 'note');

        const ip = await wait(run, P.ip.catch((e) => { P.ipError = e; throw e; }), 'resolving public address…', ui);
        if (ip) {
            ui.tagged.push(await print(ui, run, 'ip', ip.ip));
            const place = [ip.city, ip.region, ip.countryCode || ip.country].filter(Boolean).join(', ');
            ui.tagged.push(await print(ui, run, 'loc', (place || 'unknown') + ' (approx)'));
            if (ip.lat != null && ip.lon != null) {
                ui.map.place(ip.lat, ip.lon);
                ui.panel.dataset.located = '';
                ui.tagged.push(await print(ui, run, 'coords', coords(ip.lat, ip.lon)));
            }
            if (ip.isp || ip.asn) ui.tagged.push(await print(ui, run, 'isp', [ip.isp, ip.asn].filter(Boolean).join(' · ')));
            drawCallout(ui);
        } else {
            const why = P.ipError && P.ipError.message === 'csp' ? 'blocked by site policy' : 'lookup failed, offline or blocked';
            await print(ui, run, 'ip', why, 'warn');
        }

        const b = await settle(P.basics);
        if (b) {
            await print(ui, run, 'client', `${b.browser} · ${b.os}`);
            await print(ui, run, 'screen', b.screen);
            await print(ui, run, 'lang', b.languages);
            const match = ip ? P.tzMatch(b.timezone, ip.timezone) : null;
            const tzNote = match === true ? '  = ip' : match === false ? '  ≠ ip (vpn?)' : '';
            await print(ui, run, 'tz', b.timezone + tzNote, match === false ? 'warn' : '');
            await print(ui, run, 'ref', b.referrer);
            await print(ui, run, 'dnt/gpc', `${b.dnt ? 'on' : 'off'} / ${b.gpc ? 'on' : 'off'}`);
        }

        const rtc = await wait(run, P.webrtc, 'probing webrtc…', ui);
        if (rtc) {
            const v = rtc.state === 'leaks' ? 'local ip ' + rtc.addresses.join(', ')
                : rtc.state === 'masked' ? 'masked (mDNS)' : rtc.state === 'blocked' ? 'blocked' : 'unavailable';
            await print(ui, run, 'webrtc', v, rtc.state === 'leaks' ? 'warn' : '');
        }
        const ad = await settle(P.adblock);
        if (ad != null) await print(ui, run, 'blocker', ad ? 'detected' : 'none detected');

        const fp = await wait(run, P.fingerprint, 'hashing canvas, audio, webgl, fonts…', ui);
        if (fp) {
            await print(ui, run, 'fp', fp.id.slice(0, 16) + '…');
            await print(ui, run, null, `  canvas ${fp.canvas || '—'} · audio ${fp.audioHash || '—'}`, 'dim');
            if (fp.gpu) await print(ui, run, null, '  gpu ' + fp.gpu, 'dim');
            const hw = [fp.fonts != null ? fp.fonts + ' fonts' : '', fp.cores ? fp.cores + ' cores' : '', fp.memory ? fp.memory + 'GB' : '']
                .filter(Boolean).join(' · ');
            if (hw) await print(ui, run, null, '  ' + hw, 'dim');
        } else {
            await print(ui, run, 'fp', 'not computed', 'dim');
        }

        await print(ui, run, null, '─'.repeat(24), 'dim');
        await print(ui, run, null, 'this is what any site can see.', 'note');
        await print(ui, run, null, 'computed here · nothing saved', 'dim');
        await print(ui, run, null, 'one lookup: ipwho.is', 'dim');
        drawCallout(ui);
        return !!ip;
    }

    function mount(signal) {
        const ui = build();
        let running = false;
        let run = null;
        let collapsed = false;   // closed by itself after finishing in card mode
        let closeTimer = 0;
        let fadeTimer = 0;

        function setCtrl() {
            if (hiddenByUser || collapsed) {
                ui.ctrl.textContent = 'show trace';
                ui.ctrl.setAttribute('aria-label', 'Show the visitor trace');
            } else if (running) {
                ui.ctrl.textContent = 'skip ›';
                ui.ctrl.setAttribute('aria-label', 'Skip the visitor trace animation');
            } else {
                ui.ctrl.textContent = 'hide trace';
                ui.ctrl.setAttribute('aria-label', 'Hide the visitor trace');
            }
        }

        async function start() {
            if (running || signal.aborted) return;
            running = true;
            ui.panel.hidden = false;
            ui.panel.dataset.state = 'running';
            ui.status.textContent = 'acquiring';
            ui.body.textContent = '';
            ui.tagged = [];
            ui.calloutDrawn = false;
            setCtrl();
            run = makeRun(signal);
            let located = false;
            try {
                const probes = await loadProbes();
                const P = {
                    ip: probes.ipLookup(),
                    basics: probes.basics(),
                    webrtc: probes.webrtc(),
                    adblock: probes.adblock(),
                    fingerprint: probes.withTimeout(probes.fingerprint(), 8000),
                    tzMatch: probes.tzMatch
                };
                // Keep unhandled rejections quiet; each step reports its own failure.
                [P.ip, P.basics, P.webrtc, P.adblock, P.fingerprint].forEach((p) => p.catch(() => {}));
                located = await trace(ui, run, P);
                played = true;
            } catch (e) {
                if (e && e.name === 'AbortError') return;
                await print(ui, { signal, fast: true }, null, 'trace stopped: ' + (e && e.message ? e.message : 'error'), 'warn').catch(() => {});
            } finally {
                running = false;
            }
            if (signal.aborted) return;
            ui.panel.dataset.state = located ? 'done' : 'failed';
            ui.status.textContent = located ? 'complete' : 'partial';
            setCtrl();
            if (overlay.matches) scheduleClose(reduced.matches ? 8000 : 6000);
        }

        function scheduleClose(ms) {
            clearTimeout(closeTimer);
            closeTimer = setTimeout(() => {
                if (signal.aborted || hiddenByUser || !overlay.matches) return;
                ui.panel.dataset.state = 'closing';
                fadeTimer = setTimeout(() => {
                    if (signal.aborted || ui.panel.dataset.state !== 'closing') return;
                    ui.panel.hidden = true;
                    collapsed = true;
                    setCtrl();
                }, reduced.matches ? 0 : 1200);
            }, ms);
        }

        ui.ctrl.addEventListener('click', () => {
            clearTimeout(closeTimer);
            clearTimeout(fadeTimer);
            if (hiddenByUser || collapsed) {
                hiddenByUser = false;
                collapsed = false;
                if (ui.body.childNodes.length) {
                    ui.panel.hidden = false;
                    ui.panel.dataset.state = 'done';
                    setCtrl();
                    requestAnimationFrame(() => drawCallout(ui));
                } else start();
            } else if (running) {
                if (run) run.fast = true;
            } else {
                hiddenByUser = true;
                ui.panel.hidden = true;
                setCtrl();
            }
        }, { signal });

        // Crossing the card breakpoint after the trace has finished: a card
        // closes itself; going back to the gutter brings a closed card back.
        overlay.addEventListener('change', () => {
            if (signal.aborted || running || hiddenByUser || !ui.body.childNodes.length) return;
            if (overlay.matches) {
                if (!collapsed && !ui.panel.hidden) scheduleClose(reduced.matches ? 8000 : 6000);
            } else {
                clearTimeout(closeTimer);
                clearTimeout(fadeTimer);
                collapsed = false;
                ui.panel.hidden = false;
                ui.panel.dataset.state = 'done';
                setCtrl();
                requestAnimationFrame(() => drawCallout(ui));
            }
        }, { signal });

        let raf = 0;
        window.addEventListener('resize', () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => { if (!ui.panel.hidden) drawCallout(ui); });
        }, { signal });

        signal.addEventListener('abort', () => {
            cancelAnimationFrame(raf);
            clearTimeout(closeTimer);
            clearTimeout(fadeTimer);
            ui.panel.remove();
            ui.ctrl.remove();
            ui.more.remove();
        });

        loadCss().then(() => {
            if (signal.aborted) return;
            ui.panel.hidden = hiddenByUser;
            document.body.append(ui.panel, ui.ctrl, ui.more);
            setCtrl();
            if (hiddenByUser) return;
            // Let the hero settle first; the trace is the second thing to happen.
            const go = () => { if (!signal.aborted) start(); };
            if (played || reduced.matches) go();
            else if ('requestIdleCallback' in window) requestIdleCallback(() => setTimeout(go, 600), { timeout: 2000 });
            else setTimeout(go, 1200);
        });
    }

    pages.trace = function (signal) {
        if (wide.matches) { mount(signal); return; }
        // Loaded narrow: mount once the window is widened past the breakpoint.
        const onWide = () => {
            if (!wide.matches || signal.aborted) return;
            wide.removeEventListener('change', onWide);
            mount(signal);
        };
        wide.addEventListener('change', onWide, { signal });
    };
})();
