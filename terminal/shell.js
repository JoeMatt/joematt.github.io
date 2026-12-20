// The open terminal: a dialog with an output log, a prompt, history and tab
// completion. Loaded only on first open.
import { commands, findCommand } from './commands.js?v=8';
import { createKarp } from './karp.js?v=1';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
}

function openDrawersAround(target) {
    for (let d = target && target.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
        if (d.id !== 'project-menu') d.open = true;
    }
}

export function createShell(host, ctx) {
    const panel = el('div', 'st-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Terminal');
    panel.setAttribute('data-clarity-mask', 'true'); // keep session replay tools from recording output
    panel.hidden = true;

    const bar = el('div', 'st-bar');
    const dots = el('span', 'st-dots');
    dots.setAttribute('aria-hidden', 'true');
    dots.append(el('span'), el('span'), el('span'));
    bar.append(dots, el('span', 'st-title', 'guest@joemattiello.dev: ~ (zsh)'));
    const closeBtn = el('button', 'st-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close terminal');
    bar.append(closeBtn);

    const output = el('div', 'st-output');
    output.setAttribute('role', 'log');
    output.setAttribute('aria-live', 'polite');
    output.tabIndex = -1;

    const chips = el('div', 'st-chips');
    ['help', 'projects', 'resume', 'github', 'scan'].forEach((c) => {
        const b = el('button', 'st-chip', c);
        b.type = 'button';
        b.addEventListener('click', () => { run(c); input.focus({ preventScroll: true }); });
        chips.append(b);
    });

    const form = el('form', 'st-form');
    const prompt = el('label', 'st-prompt', (ctx.config.prompt || 'guest@joemattiello.dev:~$'));
    prompt.htmlFor = 'st-input';
    const input = el('input', 'st-input');
    Object.assign(input, { id: 'st-input', type: 'text', autocomplete: 'off', spellcheck: false });
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('enterkeyhint', 'send');
    input.setAttribute('aria-label', 'Terminal input');
    form.append(prompt, input);

    panel.append(bar, output, chips, form);
    document.body.appendChild(panel);

    const history = [];
    let histIdx = 0;
    let returnFocus = null;
    let greeted = false;

    // Offer a clue only in an idle, empty terminal. Never take over a reading session.
    let idleTimer;
    const rabbit = el('button', 'st-chip', '🐇 Follow the rabbit');
    rabbit.type = 'button';
    rabbit.hidden = true;
    rabbit.onclick = () => { rabbit.hidden = true; run('wake'); };
    panel.insertBefore(rabbit, form);
    function resetIdle() {
        clearTimeout(idleTimer);
        rabbit.hidden = true;
        if (!panel.hidden && !input.value && !reduced.matches) {
            idleTimer = setTimeout(() => { rabbit.hidden = false; }, 45000);
        }
    }
    panel.addEventListener('input', resetIdle);
    panel.addEventListener('keydown', resetIdle);
    const t = {
        karp: createKarp(),
        get config() { return ctx.config; },
        history,
        reduced: () => reduced.matches,
        asset: ctx.asset,
        setCrt: ctx.setCrt,
        crtOn: ctx.crtOn,
        commands,
        print(...parts) {
            const line = el('div', 'st-out');
            parts.forEach((p) => line.append(p instanceof Node ? p : String(p)));
            output.append(line);
            output.scrollTop = output.scrollHeight;
            return line;
        },
        dim(text) { const s = el('span', 'st-dim', text); return s; },
        accent(text) { return el('span', 'st-accent', text); },
        pre(text) { const p = el('pre', 'st-pre', text); output.append(p); output.scrollTop = output.scrollHeight; return p; },
        link(text, href, newTab = true) {
            const a = el('a', 'st-link', text);
            a.href = href;
            if (newTab && !href.startsWith('/') && !href.startsWith('#') && !href.startsWith('mailto:')) {
                a.target = '_blank';
                a.rel = 'noopener';
            }
            return a;
        },
        clear() { output.textContent = ''; },
        close,
        goTo(target) {
            if (!target) return false;
            openDrawersAround(target);
            requestAnimationFrame(() => target.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' }));
            host.write(`> cd ~/${target.id}`);
            return true;
        },
        openUrl(url) {
            host.write(`> open ${url.replace(/^https?:\/\//, '')} (new tab)`);
            window.open(url, '_blank', 'noopener');
        },
        busy(on) { input.disabled = !!on; if (!on) input.focus({ preventScroll: true }); },
    };

    function echo(line) {
        const row = el('div', 'st-out st-echo');
        row.append(el('span', 'st-prompt-echo', prompt.textContent + ' '), line);
        output.append(row);
    }

    async function run(raw) {
        const line = raw.trim();
        panel.classList.remove('st-egg');
        echo(line);
        if (!line) return;
        history.push(line);
        if (history.length > 50) history.shift();
        histIdx = history.length;
        const [name, ...args] = line.split(/\s+/);
        const cmd = findCommand(name.toLowerCase(), args);
        if (!cmd) {
            t.print(`command not found: ${name}. Try `, t.accent('help'), '.');
            return;
        }
        try {
            if (cmd.hidden && cmd.name !== 'crt') panel.classList.add('st-egg');
            host.write('> ' + cmd.name);
            await cmd.run(args, t, line);
        } catch (err) {
            t.print(t.dim(`${name}: something went wrong`));
        }
        output.scrollTop = output.scrollHeight;
    }

    function complete() {
        const value = input.value;
        const parts = value.split(/\s+/);
        let options = [];
        if (parts.length <= 1) {
            options = commands.filter((c) => !c.hidden).map((c) => c.name);
        } else {
            const cmd = findCommand(parts[0].toLowerCase(), parts.slice(1));
            options = cmd && cmd.complete ? cmd.complete(t) : [];
        }
        const word = parts[parts.length - 1] || '';
        const matches = options.filter((o) => o.startsWith(word.toLowerCase()));
        if (matches.length === 1) {
            parts[parts.length - 1] = matches[0];
            input.value = parts.join(' ') + ' ';
        } else if (matches.length > 1) {
            echo(value);
            t.print(t.dim(matches.join('  ')));
            let prefix = matches[0];
            matches.forEach((m) => { while (!m.startsWith(prefix)) prefix = prefix.slice(0, -1); });
            parts[parts.length - 1] = prefix;
            input.value = parts.join(' ');
        }
    }

    // Keys typed in the panel stay in the panel, so page shortcuts don't fire.
    panel.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.ctrlKey && e.key.toLowerCase() === 'c' && t.karp.stop()) {
            e.preventDefault();
            t.print(t.dim('^C'));
            return;
        }
        if (e.target !== input) return;
        if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); complete(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (histIdx > 0) input.value = history[--histIdx]; }
        else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (histIdx < history.length - 1) input.value = history[++histIdx];
            else { histIdx = history.length; input.value = ''; }
        } else if (e.key.toLowerCase() === 'l' && e.ctrlKey) { e.preventDefault(); t.clear(); }
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const value = input.value;
        input.value = '';
        run(value);
    });
    closeBtn.addEventListener('click', close);
    panel.addEventListener('click', (e) => {
        if (e.target === output || e.target === panel) input.focus({ preventScroll: true });
    });

    // On phones the sheet rides above the on-screen keyboard.
    const vv = window.visualViewport;
    function fitViewport() {
        if (!vv || panel.hidden) return;
        const gap = Math.max(0, innerHeight - (vv.height + vv.offsetTop));
        panel.style.setProperty('--st-keyboard', `${gap}px`);
    }
    if (vv) { vv.addEventListener('resize', fitViewport); vv.addEventListener('scroll', fitViewport); }

    function open(from) {
        if (!panel.hidden) { input.focus({ preventScroll: true }); return; }
        returnFocus = from && from !== document.body ? from : null;
        panel.hidden = false;
        resetIdle();
        panel.classList.remove('is-in');
        // Fade and lift in; skipped under reduced motion. Closing is instant.
        if (reduced.matches) panel.classList.add('is-in');
        else requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('is-in')));
        host.button && host.button.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('st-open');
        fitViewport();
        if (!greeted) {
            greeted = true;
            t.print(t.dim('joemattiello.dev shell. Type '), t.accent('help'), t.dim(' for commands. Esc closes.'));
        }
        input.focus({ preventScroll: true });
    }

    function close() {
        if (panel.hidden) return;
        clearTimeout(idleTimer);
        t.karp.stop();
        panel.classList.remove('st-egg');
        panel.hidden = true;
        panel.classList.remove('is-in');
        host.button && host.button.setAttribute('aria-expanded', 'false');
        document.documentElement.classList.remove('st-open');
        const target = returnFocus && document.contains(returnFocus) ? returnFocus : host.button;
        target && target.focus({ preventScroll: true });
    }

    return { panel, open, close, isOpen: () => !panel.hidden, run };
}
