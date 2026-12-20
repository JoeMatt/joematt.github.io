// Visitor-side self-check. Only the compact map is visible until interaction.
(function () {
    'use strict';
    const pages = window.__pages ||= {};
    // Natural Earth country label positions, not inferred visitor coordinates.
    const centers = {"FJ":[178.0,-17.8],"TZ":[35.0,-6.1],"EH":[-12.6,24.0],"CA":[-101.9,60.3],"US":[-97.5,39.5],"KZ":[68.7,49.1],"UZ":[64.0,41.7],"PG":[143.9,-5.7],"ID":[101.9,-1.0],"AR":[-64.2,-33.5],"CL":[-72.3,-38.2],"CD":[23.5,-1.9],"SO":[45.2,3.6],"KE":[37.9,0.5],"SD":[29.3,16.3],"TD":[18.6,15.1],"HT":[-72.2,19.3],"DO":[-70.7,19.1],"RU":[44.7,58.2],"BS":[-77.1,26.4],"FK":[-58.7,-51.6],"NO":[9.7,61.4],"GL":[-39.3,74.3],"TF":[69.1,-49.3],"TL":[125.9,-8.8],"ZA":[23.7,-29.7],"LS":[28.2,-29.5],"MX":[-102.3,23.9],"UY":[-56.0,-33.0],"BR":[-49.6,-12.1],"BO":[-64.6,-16.7],"PE":[-72.9,-13.0],"CO":[-73.2,3.4],"PA":[-80.4,8.7],"CR":[-84.1,10.1],"NI":[-85.1,12.7],"HN":[-86.9,14.8],"SV":[-88.9,13.7],"GT":[-90.5,15.0],"BZ":[-88.7,17.2],"VE":[-64.6,7.2],"GY":[-58.9,5.1],"SR":[-55.9,4.1],"FR":[2.6,46.7],"EC":[-78.2,-1.3],"PR":[-66.5,18.2],"JM":[-77.3,18.1],"CU":[-78.0,21.3],"ZW":[29.9,-18.9],"BW":[24.2,-22.1],"NA":[17.1,-20.6],"SN":[-14.8,15.1],"ML":[-2.0,18.7],"MR":[-9.7,19.6],"BJ":[2.4,10.3],"NE":[9.5,17.4],"NG":[7.5,9.4],"CM":[12.5,4.6],"TG":[1.1,8.8],"GH":[-1.0,7.7],"CI":[-5.6,7.5],"GN":[-10.0,10.6],"GW":[-14.5,12.2],"LR":[-9.5,6.4],"SL":[-11.8,8.6],"BF":[-1.4,12.7],"CF":[20.9,7.0],"CG":[15.9,0.1],"GA":[11.8,-0.4],"GQ":[9.0,2.3],"ZM":[26.4,-14.7],"MW":[33.6,-13.4],"MZ":[37.8,-13.9],"SZ":[31.5,-26.5],"AO":[18.0,-12.2],"BI":[29.9,-3.3],"IL":[34.8,30.9],"LB":[36.0,34.1],"MG":[46.7,-18.6],"PS":[35.3,32.0],"GM":[-15.0,13.6],"TN":[9.0,33.7],"DZ":[2.8,27.4],"JO":[36.4,30.8],"AE":[54.5,23.5],"QA":[51.1,25.2],"KW":[47.3,29.4],"IQ":[43.3,33.1],"OM":[57.3,22.1],"VU":[166.9,-15.4],"KH":[104.5,12.6],"TH":[101.1,15.5],"LA":[102.5,19.4],"MM":[95.8,21.6],"VN":[105.4,21.7],"KP":[126.4,39.9],"KR":[128.1,36.4],"MN":[104.2,46.0],"IN":[79.4,22.7],"BD":[89.7,24.2],"BT":[90.0,27.5],"NP":[83.6,28.3],"PK":[68.5,29.3],"AF":[66.5,34.2],"TJ":[72.6,38.2],"KG":[74.5,41.7],"TM":[58.7,39.9],"IR":[54.9,32.2],"SY":[38.3,35.0],"AM":[44.8,40.5],"SE":[19.0,65.9],"BY":[28.4,53.8],"UA":[32.1,49.7],"PL":[19.5,52.0],"AT":[14.1,47.5],"HU":[19.4,47.1],"MD":[28.5,47.4],"RO":[25.0,45.7],"LT":[24.1,55.1],"LV":[25.5,57.1],"EE":[25.9,58.7],"DE":[9.7,51.0],"BG":[25.2,42.5],"GR":[21.7,39.5],"TR":[34.5,39.3],"AL":[20.1,40.7],"HR":[16.4,45.8],"CH":[7.5,46.7],"LU":[6.1,49.7],"BE":[4.8,50.8],"NL":[5.6,52.4],"PT":[-8.3,39.6],"ES":[-3.5,40.1],"IE":[-7.8,53.1],"NC":[165.1,-21.1],"SB":[159.2,-8.0],"NZ":[172.8,-39.8],"AU":[134.0,-24.1],"LK":[80.7,7.6],"CN":[106.3,32.5],"TW":[120.9,23.7],"IT":[11.1,44.7],"DK":[9.0,56.0],"GB":[-2.1,54.4],"IS":[-18.7,64.8],"AZ":[47.2,40.4],"GE":[43.7,41.9],"PH":[122.5,11.2],"MY":[113.8,2.5],"BN":[114.6,4.4],"SI":[14.9,46.1],"FI":[27.3,63.3],"SK":[19.0,48.7],"CZ":[15.4,49.9],"ER":[38.3,15.8],"JP":[138.4,36.1],"PY":[-60.1,-21.7],"YE":[45.9,15.3],"SA":[44.7,23.8],"AQ":[35.9,-79.8],"CY":[33.1,34.9],"MA":[-7.2,31.7],"EG":[29.4,26.2],"LY":[18.0,26.6],"ET":[39.1,8.0],"DJ":[42.5,12.0],"UG":[32.9,2.0],"RW":[30.1,-1.9],"BA":[18.1,44.1],"MK":[21.6,41.6],"RS":[20.8,44.2],"ME":[19.1,42.8],"XK":[20.9,42.6],"TT":[-60.9,11.0],"SS":[30.4,7.2]};
    const node = (tag, cls, text) => {
        const el = document.createElement(tag);
        el.className = cls;
        if (text) el.textContent = text;
        return el;
    };
    let loading;
    function probes() {
        if (window.__probes) return Promise.resolve(window.__probes);
        return loading ||= new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '/js/probes.js?v=6';
            script.onload = () => window.__probes ? resolve(window.__probes) : reject(new Error());
            script.onerror = reject;
            document.head.append(script);
        }).catch(e => { loading = null; throw e; });
    }

    pages.trace = function (signal) {
        const wrap = node('aside', 'vt');
        wrap.setAttribute('aria-label', 'Visitor network and device check');
        wrap.setAttribute('data-clarity-mask', 'true');
        const toggle = node('button', 'vt-toggle');
        toggle.type = 'button';
        const title = node('span', 'vt-title', 'Trace');
        const mode = node('span', 'vt-mode', 'Preview');
        const map = node('span', 'vt-map');
        map.setAttribute('aria-hidden', 'true');
        const point = node('span', 'vt-point');
        point.hidden = true;
        map.append(point);
        const location = node('span', 'vt-place', 'Network check');
        const edge = node('span', 'vt-edge');
        toggle.append(title, mode, map, location, edge);
        const detail = node('div', 'vt-detail');
        detail.id = 'vt-detail';
        toggle.setAttribute('aria-controls', detail.id);
        const lines = node('dl', 'vt-lines');
        const note = node('p', 'vt-note', 'Local readout · no GPS');
        const more = node('a', 'vt-more', 'Full privacy check ↗');
        more.href = '/security/';
        more.setAttribute('data-no-route', ''); // Load the dedicated range-check CSP.
        const retry = node('button', 'vt-retry', 'Retry');
        retry.hidden = true;
        retry.type = 'button';
        detail.append(lines, note, more, retry);
        wrap.append(toggle, detail);

        let address;
        let pinned = false, hover = false, dismissed = false, started = false;
        const rows = new Map();
        function row(key, value) {
            if (!value || signal.aborted) return;
            if (!rows.has(key)) {
                const dd = node('dd', '');
                lines.append(node('dt', '', key), dd);
                rows.set(key, dd);
            }
            const cell = rows.get(key);
            cell.textContent = value;
            cell.title = value;
        }
        async function inspect() {
            if (started || signal.aborted) return;
            started = true;
            let p;
            try {
                p = await probes();
                if (signal.aborted) return;
                const results = await Promise.allSettled([
                    p.basics(), p.withTimeout(p.webrtc(), 3000), p.adblock(), p.withTimeout(p.fingerprint(), 8000)
                ]);
                const [b, rtc, ad, fp] = results.map(r => r.value);
                if (b) {
                    row('Client', b.browser + ' · ' + b.os);
                    row('Display', b.screen);
                    row('Language', b.languages);
                    row('Time zone', b.timezone);
                    row('Referrer', b.referrer);
                    row('DNT / GPC', [b.dnt, b.gpc].map(v => v ? 'on' : 'off').join(' / '));
                }
                row('WebRTC', rtc?.state === 'masked' ? 'masked (mDNS)' :
                    rtc?.state === 'leaks' ? 'local address visible' : rtc?.state || 'unavailable');
                row('Filter', ad == null ? 'unavailable' : ad ? 'detected' : 'not detected');
                row('Fingerprint', fp ? fp.id.slice(0, 16) + '…' : 'unavailable');
                if (fp) {
                    row('Canvas', fp.canvas || 'unavailable');
                    row('Audio', fp.audioHash || 'unavailable');
                    row('GPU', fp.gpu);
                    row('Hardware', [fp.fonts != null && fp.fonts + ' fonts', fp.cores && fp.cores + ' cores',
                        fp.memory && fp.memory + ' GB'].filter(Boolean).join(' · '));
                }
            } catch { started = false; retry.hidden = false; }
        }
        async function network() {
            retry.hidden = true;
            try {
                const p = await probes();
                if (signal.aborted) return;
                const ip = await p.ipLookup();
                if (signal.aborted) return;
                location.textContent = ip.city || ip.region || ip.country || 'Unknown region';
                edge.textContent = ip.edge || '';
                const marker = ip.coordinates || centers[ip.countryCode];
                if (marker) {
                    const [lon, lat] = marker;
                    point.style.left = (lon + 180) / 3.6 + '%';
                    point.style.top = (90 - lat) / 1.8 + '%';
                    point.hidden = false;
                }
                address = ip.ip;
                row('IP', pinned ? address : 'Pin to reveal');
                row('Location', [ip.city, ip.region, ip.country].filter(Boolean).join(', '));
                row('Network', ip.asn);
                if (ip.coordinates) row('Estimate', ip.coordinates.slice().reverse().map(n => n.toFixed(1) + '°').join(', '));
                row('Edge', ip.edge);
                row('Transport', [ip.tls, ip.protocol].filter(Boolean).join(' · '));
                row('WARP', ip.warp);
                note.textContent = (ip.coordinates ? 'Approximate IP location' : 'Country map') +
                    ' · edge is the data center. No GPS. Device checks stay in this tab.';
            } catch {
                location.textContent = 'Network unavailable';
                retry.hidden = false;
            }
        }

        function sync() {
            const open = pinned || (hover && !dismissed);
            wrap.classList.toggle('is-open', open);
            wrap.classList.toggle('is-pinned', pinned);
            detail.hidden = !open;
            mode.textContent = pinned ? 'Unpin ×' : open ? 'Pin +' : 'This visit';
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-pressed', String(pinned));
            if (address) row('IP', pinned ? address : 'Pin to reveal');
            if (open) inspect();
        }
        const on = (target, type, fn) => target.addEventListener(type, fn, { signal });
        on(wrap, 'pointerenter', e => {
            if (e.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) { hover = true; sync(); }
        });
        on(wrap, 'pointerleave', () => { hover = dismissed = false; sync(); });
        on(toggle, 'click', () => { pinned = !pinned; dismissed = !pinned; sync(); });
        on(retry, 'click', () => { network(); inspect(); });
        on(document, 'keydown', e => {
            if (e.key !== 'Escape' || detail.hidden) return;
            if (wrap.contains(document.activeElement)) toggle.focus({ preventScroll: true });
            pinned = false; dismissed = true; sync();
        });
        signal.addEventListener('abort', () => wrap.remove(), { once: true });
        sync();
        document.body.append(wrap);
        network();
    };
})();
