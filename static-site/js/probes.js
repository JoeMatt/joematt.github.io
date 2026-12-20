// Probes: what any website can learn about a visitor without asking.
// Shared by the home page trace (js/trace.js) and the /security self-check.
//
// Privacy rules for everything in this file:
// - Same-origin Cloudflare requests only. No third-party IP service.
// - Nothing is stored, logged or sent anywhere else. FingerprintJS has its
//   usage ping switched off (monitoring: false and window.__fpjs_d_m).
// - No permission prompts: no geolocation, camera or microphone.
(function () {
    'use strict';
    if (window.__probes) return;

    const VENDOR_FP = '/js/vendor/fingerprintjs-5.3.0.min.js';

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.onload = resolve;
            s.onerror = () => reject(new Error('could not load ' + src));
            document.head.appendChild(s);
        });
    }

    function withTimeout(promise, ms) {
        return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
    }

    // Cloudflare returns only the caller's network, never a GPS position.
    async function ipLookup() {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5500);
        try {
            const options = {
                signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store'
            };
            // Optional city hints are added at the edge, after the shared cache.
            const hints = fetch('/trace.txt', { ...options, method: 'HEAD' })
                .then(r => r.ok ? r.headers : null).catch(() => null);
            const res = await fetch('/cdn-cgi/trace', options);
            if (!res.ok) throw new Error('Network lookup unavailable');
            const fields = {};
            for (const line of (await res.text()).trim().split(/\r?\n/)) {
                const m = /^(ip|loc|colo|tls|http|warp)=(.+)$/.exec(line);
                if (m) fields[m[1]] = m[2];
            }
            if (!/^[0-9a-f:.]+$/i.test(fields.ip || '')) throw new Error('No address returned');
            const code = /^[A-Z]{2}$/.test(fields.loc) && fields.loc !== 'XX' ? fields.loc : '';
            let country = code;
            try { if (code) country = new Intl.DisplayNames(['en'], { type: 'region' }).of(code); } catch {}
            const headers = await hints;
            const hint = name => headers?.get('x-trace-' + name)?.trim() || '';
            const lat = parseFloat(hint('lat')), lon = parseFloat(hint('lon'));
            const coordinates = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : null;
            return {
                ip: fields.ip, countryCode: code, country, coordinates,
                city: hint('city'), region: hint('region'),
                asn: /^\d+$/.test(hint('asn')) ? 'AS' + hint('asn') : '',
                edge: fields.colo, tls: fields.tls, protocol: fields.http, warp: fields.warp
            };
        } finally {
            clearTimeout(timer);
        }
    }

    // ---- browser basics ----
    async function browserAndOs() {
        const uad = navigator.userAgentData;
        if (uad && uad.getHighEntropyValues) {
            try {
                const v = await uad.getHighEntropyValues(['platformVersion', 'fullVersionList']);
                const brand = (v.fullVersionList || uad.brands || []).find((b) => !/not.a.brand|chromium/i.test(b.brand));
                // Some browsers report no brands at all; fall back to the UA string then.
                if (brand) return { browser: brand.brand + ' ' + brand.version.split('.')[0], os: (uad.platform + ' ' + (v.platformVersion || '')).trim() };
            } catch (e) { /* fall through to the UA string */ }
        }
        const ua = navigator.userAgent;
        const m = ua.match(/(Firefox|Edg|OPR|Chrome|Version)\/(\d+)/);
        const browser = m ? (m[1] === 'Version' ? 'Safari' : m[1] === 'Edg' ? 'Edge' : m[1] === 'OPR' ? 'Opera' : m[1]) + ' ' + m[2] : 'unknown';
        const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android'
            : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'unknown';
        return { browser, os };
    }

    async function basics() {
        const bo = await browserAndOs();
        let referrer = 'none';
        try { if (document.referrer) referrer = new URL(document.referrer).host; } catch (e) { /* keep none */ }
        return {
            browser: bo.browser,
            os: bo.os,
            screen: screen.width + '×' + screen.height + ' @' + (window.devicePixelRatio || 1) + 'x',
            language: (navigator.languages && navigator.languages[0]) || navigator.language || 'unknown',
            languages: (navigator.languages || [navigator.language]).join(', '),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown',
            referrer,
            cores: navigator.hardwareConcurrency || null,
            memory: navigator.deviceMemory || null,
            cookies: navigator.cookieEnabled,
            dnt: navigator.doNotTrack === '1' || window.doNotTrack === '1',
            gpc: navigator.globalPrivacyControl === true
        };
    }

    // ---- fingerprint (FingerprintJS OSS, MIT, self-hosted) ----
    async function fingerprint() {
        window.__fpjs_d_m = true; // belt and braces: no usage ping
        if (!window.FingerprintJS) await loadScript(VENDOR_FP);
        const agent = await window.FingerprintJS.load({ monitoring: false });
        const result = await agent.get();
        const c = result.components || {};
        const val = (k) => (c[k] && c[k].error === undefined ? c[k].value : undefined);
        const hash = (v) => (v === undefined ? null : window.FingerprintJS.murmurX64Hash128(JSON.stringify(v)).slice(0, 8));
        // FingerprintJS reports a canvas it could not read as 'unsupported',
        // 'skipped' or 'unstable', and audio it could not read as a negative
        // status code. Those are not readings, so they get no hash.
        const cv = val('canvas');
        const canvasRead = !!cv && typeof cv === 'object' &&
            !['unsupported', 'skipped', 'unstable'].includes(cv.geometry) &&
            !['unsupported', 'skipped', 'unstable'].includes(cv.text);
        const au = val('audio');
        const audioRead = typeof au === 'number' && au > 0;
        const gl = val('webGlBasics');
        const fonts = val('fonts');
        return {
            id: result.visitorId,
            confidence: result.confidence ? result.confidence.score : null,
            canvas: canvasRead ? hash(cv) : null,
            audio: audioRead ? au : null,
            audioHash: audioRead ? hash(au) : null,
            gpu: gl && typeof gl === 'object' ? (gl.rendererUnmasked || gl.renderer || null) : null,
            fonts: Array.isArray(fonts) ? fonts.length : null,
            cores: val('hardwareConcurrency') || null,
            memory: val('deviceMemory') || null,
            sources: Object.keys(c).length
        };
    }

    // ---- WebRTC: does the browser hand out a local address? No servers used. ----
    async function webrtc() {
        if (typeof RTCPeerConnection !== 'function') return { state: 'unsupported', addresses: [] };
        const pc = new RTCPeerConnection({ iceServers: [] });
        const found = new Set();
        try {
            pc.createDataChannel('probe');
            pc.onicecandidate = (e) => {
                const cand = e.candidate && e.candidate.candidate;
                if (!cand) return;
                const parts = cand.split(' ');
                if (parts[4]) found.add(parts[4]);
            };
            await pc.setLocalDescription(await pc.createOffer());
            await new Promise((resolve) => {
                const t = setTimeout(resolve, 1500);
                pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); resolve(); } };
            });
        } catch (e) {
            return { state: 'blocked', addresses: [] };
        } finally {
            pc.close();
        }
        const addresses = Array.from(found);
        const real = addresses.filter((a) => !/\.local$/i.test(a));
        if (!addresses.length) return { state: 'blocked', addresses };
        return real.length ? { state: 'leaks', addresses: real } : { state: 'masked', addresses };
    }

    // ---- ad / tracker blocker: a bait element that filter lists hide ----
    function adblock() {
        return new Promise((resolve) => {
            const bait = document.createElement('div');
            bait.className = 'adsbox ad-banner textads banner-ads pub_300x250';
            bait.setAttribute('aria-hidden', 'true');
            bait.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;';
            bait.innerHTML = '&nbsp;';
            document.body.appendChild(bait);
            setTimeout(() => {
                const cs = getComputedStyle(bait);
                const hidden = bait.offsetHeight === 0 || cs.display === 'none' || cs.visibility === 'hidden';
                bait.remove();
                resolve(hidden);
            }, 120);
        });
    }

    window.__probes = { ipLookup, basics, fingerprint, webrtc, adblock, withTimeout };
})();
