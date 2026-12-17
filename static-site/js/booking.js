// Cal.com booking for joemattiello.dev.
//
// Every booking CTA is a plain link to its Cal.com page, so it works with no
// JavaScript at all. This file upgrades any <a data-book-link="user/event"> into
// an inline scheduler inside #book-panel.
//
// The attribute is deliberately not Cal's own data-cal-link: embed.js listens
// for clicks on [data-cal-link] and opens its modal, which would stack a second
// scheduler on top of this one.
//
// Cal's embed script is third-party, so nothing is fetched until the visitor
// shows intent (hover, focus, touch or click). If the script or its frame is
// blocked (CSP, content blocker, offline), the link keeps working as a link.
// The shared shell (/js/shell.js) calls this each time the page is shown,
// with a signal that fires when the visitor navigates away.
(window.__pages || (window.__pages = {})).booking = function (signal) {
    'use strict';

    var CAL_ORIGIN = 'https://app.cal.com';
    var EMBED_SRC = CAL_ORIGIN + '/embed/embed.js';

    var links = document.querySelectorAll('a[data-book-link]');
    var panel = document.getElementById('book-panel');
    if (!links.length || !panel) return;

    var mount = panel.querySelector('[data-book-mount]');
    var title = panel.querySelector('[data-book-title]');
    var status = panel.querySelector('[data-book-status]');
    var fallback = panel.querySelector('[data-book-fallback]');
    var closeBtn = panel.querySelector('[data-book-close]');

    var state = 'idle';   // idle -> loading -> ready | blocked
    var embeds = {};      // calLink -> { el, ns }
    var active = null;    // the <a> whose scheduler is open

    function track(name, params) {
        if (typeof window.gtag === 'function') window.gtag('event', name, params);
    }

    function namespaceFor(calLink) {
        return calLink.split('/').pop().replace(/[^a-z0-9]/gi, '') || 'book';
    }

    function setStatus(text) {
        status.textContent = text;
    }

    function closePanel() {
        panel.hidden = true;
        active = null;
    }

    // The embed can't run here. Stop intercepting clicks, and if a visitor is
    // already waiting on the panel, send them to the booking page itself.
    function block() {
        if (state === 'blocked') return;
        state = 'blocked';
        var waiting = active;
        closePanel();
        if (waiting) {
            track('booking_open', { booking_type: namespaceFor(waiting.getAttribute('data-book-link')), method: 'link' });
            window.location.assign(waiting.href);
        }
    }

    // Cal.com's standard loader: it queues calls until embed.js arrives and
    // appends the script on the first Cal() call.
    function installLoader() {
        (function (C, A, L) {
            var p = function (a, ar) { a.q.push(ar); };
            var d = C.document;
            C.Cal = C.Cal || function () {
                var cal = C.Cal;
                var ar = arguments;
                if (!cal.loaded) {
                    cal.ns = {};
                    cal.q = cal.q || [];
                    d.head.appendChild(d.createElement('script')).src = A;
                    cal.loaded = true;
                }
                if (ar[0] === L) {
                    var api = function () { p(api, arguments); };
                    var namespace = ar[1];
                    api.q = api.q || [];
                    if (typeof namespace === 'string') {
                        cal.ns[namespace] = cal.ns[namespace] || api;
                        p(cal.ns[namespace], ar);
                        p(cal, ['initNamespace', namespace]);
                    } else {
                        p(cal, ar);
                    }
                    return;
                }
                p(cal, ar);
            };
        })(window, EMBED_SRC, 'init');
    }

    // Start fetching embed.js. Safe to call many times.
    function warm(calLink) {
        if (state === 'blocked') return;
        var ns = namespaceFor(calLink);
        if (state === 'idle') {
            state = 'loading';
            installLoader();
        }
        if (!window.Cal.ns || !window.Cal.ns[ns]) {
            window.Cal('init', ns, { origin: CAL_ORIGIN });
        }
        var script = document.head.querySelector('script[src="' + EMBED_SRC + '"]');
        if (script && !script.hasAttribute('data-book-watched')) {
            script.setAttribute('data-book-watched', '');
            script.addEventListener('load', function () {
                if (state === 'loading') state = 'ready';
            });
            script.addEventListener('error', block);
        }
    }

    function show(calLink) {
        var ns = namespaceFor(calLink);
        var embed = embeds[calLink];
        if (!embed) {
            var el = document.createElement('div');
            el.className = 'book-embed';
            mount.appendChild(el);
            embed = embeds[calLink] = { el: el, ns: ns };

            var cal = window.Cal.ns[ns];
            cal('ui', {
                theme: 'dark',
                hideEventTypeDetails: false,
                layout: 'month_view',
                cssVarsPerTheme: { dark: { 'cal-brand': '#00e599', 'cal-brand-text': '#06070b' } }
            });
            cal('on', { action: 'linkReady', callback: function () { setStatus(''); } });
            cal('on', { action: 'linkFailed', callback: block });
            cal('on', {
                action: 'bookingSuccessfulV2',
                callback: function () { track('generate_lead', { booking_type: ns }); }
            });
            cal('inline', {
                elementOrSelector: el,
                calLink: calLink,
                config: { layout: 'month_view', theme: 'dark' }
            });
            setStatus('Loading the calendar…');
        } else {
            setStatus('');
        }
        Object.keys(embeds).forEach(function (key) {
            embeds[key].el.hidden = key !== calLink;
        });
    }

    function open(link) {
        var calLink = link.getAttribute('data-book-link');
        active = link;
        title.textContent = link.getAttribute('data-book-label') || 'Pick a time';
        fallback.href = link.href;
        panel.hidden = false;
        warm(calLink);
        show(calLink);
        panel.scrollIntoView();
        title.focus({ preventScroll: true });
        track('booking_open', { booking_type: namespaceFor(calLink), method: 'inline' });
    }

    // A CSP that allows the script but not the frame fails silently, so watch
    // for the violation and fall back to the link.
    document.addEventListener('securitypolicyviolation', function (e) {
        var uri = e.blockedURI || '';
        if (uri.indexOf(CAL_ORIGIN) === 0 || uri.indexOf('https://cal.com') === 0) block();
    }, { signal: signal });

    Array.prototype.forEach.call(links, function (link) {
        var calLink = link.getAttribute('data-book-link');
        var onIntent = function () { warm(calLink); };
        link.addEventListener('pointerenter', onIntent, { once: true });
        link.addEventListener('focus', onIntent, { once: true });
        link.addEventListener('touchstart', onIntent, { once: true, passive: true });

        link.addEventListener('click', function (e) {
            // Leave new-tab clicks alone, and leave everything alone once blocked.
            if (state === 'blocked' || e.defaultPrevented || e.button !== 0 ||
                e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            open(link);
        });
    });

    closeBtn.addEventListener('click', function () {
        var opener = active;
        closePanel();
        if (opener) opener.focus();
    });
};
