// Loaded on first discovery only. All scene state dies with the dialog.
import { stack } from './stack.js?v=1';
import { landscape } from './landscape.js?v=2';
import { arcade, strategy } from './games.js?v=1';

const groups = {
    'Joe’s archives': { geocities: 'GeoCities · Mortal Kombat', manifesto: 'The Hacker’s Manifesto' },
    Games: { stack: 'Stack Panic', konami: 'Cache Dash', wargames: 'WarGames · Tic-tac-toe' },
    'Film & TV': {
        gibson: 'Hackers · Chip City',
        matrix: 'Matrix · Message',
        red: 'Matrix · Rain',
        blue: 'Matrix · Quiet channel',
        pi: 'The Net · π',
        encom: 'Vector Express',
        jurassic: 'Jurassic Park · Fences',
        unix: 'Jurassic Park · UNIX',
        hacf: 'Halt and Catch Fire',
    },
    'Terminal jokes': {
        base: 'All Your Base',
        codec: 'Codec · Radio silence',
        hollywood: 'Hollywood build',
        sandwich: 'Sudo sandwich',
        enterprise: 'Enterprise edition',
    },
};
let current,
    immortal = false;

function node(tag, cls, text) {
    const item = document.createElement(tag);
    item.className = cls;
    if (text != null) item.textContent = text;
    return item;
}
function btn(text, action, style = '') {
    const b = node('button', style, text);
    b.type = 'button';
    b.onclick = action;
    return b;
}

export async function show(first) {
    if (current) return;
    if (!document.querySelector('link[data-afterhours]')) {
        const css = node('link', '');
        css.rel = 'stylesheet';
        css.href = new URL('./afterhours.css?v=4', import.meta.url).href;
        css.dataset.afterhours = '';
        await new Promise((resolve, reject) => {
            css.onload = resolve;
            css.onerror = () => {
                css.remove();
                reject(new Error('Scene styles unavailable'));
            };
            document.head.append(css);
        });
    }
    const dialog = (current = node('dialog', 'ah'));
    dialog.setAttribute('aria-label', 'After hours · interactive portfolio');
    const top = node('header', 'ah-top');
    const menu = node('select', '');
    menu.setAttribute('aria-label', 'Choose a scene');
    for (const [label, scenes] of Object.entries(groups)) {
        const group = node('optgroup', '');
        group.label = label;
        for (const [id, title] of Object.entries(scenes)) group.append(new Option(title, id));
        menu.append(group);
    }
    const share = btn('Copy link', async () => {
        const url = new URL('/', location.origin);
        url.searchParams.set('egg', menu.value === 'konami' && immortal ? 'iddqd' : menu.value);
        try {
            await navigator.clipboard.writeText(url.href);
            share.textContent = 'Copied ✓';
        } catch {
            window.prompt('Copy this link', url.href);
        }
    });
    const crt = btn('CRT', () => {
        const enabled = dialog.classList.toggle('ah-crt');
        crt.setAttribute('aria-pressed', String(enabled));
    });
    dialog.classList.add('ah-crt');
    crt.setAttribute('aria-pressed', 'true');
    crt.title = 'Toggle scanlines in After Hours';
    const quit = () => dialog.close();
    top.append(
        node('span', 'ah-mark', 'JM / AFTER HOURS'),
        menu,
        crt,
        share,
        btn('Exit ×', quit, 'ah-exit'),
    );
    const stage = node('div', 'ah-stage');
    dialog.append(top, stage);
    document.body.append(dialog);
    let cleanup;
    dialog.onclose = () => {
        cleanup?.();
        dialog.remove();
        current = null;
        const url = new URL(location.href);
        if (url.searchParams.has('egg')) {
            url.searchParams.delete('egg');
            history.replaceState(history.state, '', url);
        }
    };
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.addEventListener('click', (e) => {
        e.stopPropagation();
        // Fragment links can stay in this document. Release both overlays
        // before the browser scrolls to the portfolio section.
        const link = e.target.closest('a[href]');
        if (
            link &&
            link.origin === location.origin &&
            link.hash &&
            !e.metaKey &&
            !e.ctrlKey &&
            !e.shiftKey &&
            !e.altKey
        ) {
            quit();
            document.querySelector('site-terminal')?.close();
        }
    });
    dialog.showModal();
    menu.onchange = () => go(menu.value);
    function go(id) {
        cleanup?.();
        if (id === 'iddqd') {
            immortal = !immortal;
            id = 'konami';
        }
        const controller = new AbortController();
        const { signal } = controller;
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const on = (el, type, fn) => el.addEventListener(type, fn, { signal });
        let frame,
            elapsed = 0;
        cleanup = () => {
            controller.abort();
            cancelAnimationFrame(frame);
        };
        function animate(draw, continuous = false) {
            let last;
            const tick = (now) => {
                if (signal.aborted) return;
                const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
                last = now;
                elapsed += dt;
                draw(elapsed, dt);
                if (continuous || !reduced) frame = requestAnimationFrame(tick);
            };
            tick(performance.now());
        }
        menu.value = id;
        const url = new URL(location.href);
        if (url.searchParams.has('egg')) {
            url.searchParams.set('egg', id === 'konami' && immortal ? 'iddqd' : id);
            history.replaceState(history.state, '', url);
        }
        share.textContent = 'Copy link';
        stage.replaceChildren();
        stage.dataset.scene = id;
        stage.scrollTop = 0;
        stage.tabIndex = -1;
        stage.focus({ preventScroll: true });
        const ctx = {
            id,
            stage,
            dialog,
            go,
            on,
            signal,
            animate,
            node,
            btn,
            reduced,
            immortal,
            quit,
        };
        if (id === 'manifesto') return wallet(ctx);
        if (id === 'geocities') return palace(ctx);
        if (id === 'gibson') return landscape(ctx);
        if (id === 'stack') return stack(ctx);
        if (id === 'konami') return arcade(ctx);
        if (id === 'wargames') return strategy(ctx);
        if (id === 'pi') return archive(ctx);
        if (['hacf', 'base', 'codec', 'unix'].includes(id)) return receiver(ctx);
        if (id === 'jurassic') return fence(ctx);
        if (id === 'enterprise' || id === 'sandwich') return receipt(ctx);
        return signalScreen(ctx);
    }
    go(first);
}

function signalScreen({ id, stage, go, quit, animate, reduced, on }) {
    const c = node('canvas', 'ah-bg');
    const ctx = c.getContext('2d');
    const card = node('div', 'ah-transmission');
    const prompt = node('pre', '');
    prompt.setAttribute('aria-live', 'off');
    const actions = node('div', 'ah-actions');
    card.append(
        node('small', '', id === 'hollywood' ? 'STUDIO / TAKE 01' : 'INCOMING · 127.0.0.1'),
        prompt,
        actions,
    );
    stage.append(c, card);
    const blue = id === 'blue',
        grid = id === 'encom',
        film = id === 'hollywood';
    const lines = film
        ? [
              'Locating mainframe…',
              'Enhancing JPEG…',
              'Reversing the polarity…',
              'Rebasing reality…',
              'ACCESS GRANTED',
              'You were already logged in.',
          ]
        : grid
          ? ['Midnight express', 'NEXT STOP   /   SILICON BOROUGHS']
          : blue
            ? ['Build cancelled.', 'Go get some sleep, guest.']
            : [
                  'Wake up, guest.',
                  'Your build is still running.',
                  'Follow the white rabbit.',
                  'Knock, knock.',
              ];
    const message = lines.join('\n');
    const jump = (label, to, cls) => btn(label, () => go(to), cls);
    if (id === 'matrix')
        actions.append(
            jump('Red / source', 'red', 'hot'),
            jump('Blue / sleep', 'blue', 'cool'),
            jump('🐇', 'red', 'follow'),
        );
    else if (blue) actions.append(btn('Disconnect', quit), jump('One last train →', 'encom'));
    else
        actions.append(
            jump(
                grid ? 'Enter city →' : film ? 'Root access →' : 'Decode π →',
                grid ? 'gibson' : film ? 'sandwich' : 'pi',
            ),
        );
    if (id === 'red') {
        card.remove();
        const rabbit = jump('', 'pi', 'ah-rabbit');
        rabbit.append(node('span', '', '🐇'), '  /  π');
        rabbit.setAttribute('aria-label', 'Follow the white rabbit to the archive');
        stage.append(rabbit);
    }
    const glyphs =
        'swift func let var self git log MOVEM D0 D1 A7 MOVEQ RTS ADDQ vDSP Metal GPU 0101101010 カナマツミ';
    let cols = [],
        w,
        h;
    function fit() {
        w = c.width = stage.clientWidth;
        h = c.height = stage.clientHeight;
        cols = Array.from({ length: Math.ceil(w / 18) }, () => [
            Math.random() * (h + 500),
            60 + Math.random() * 108,
            (Math.random() * 100) | 0,
        ]);
    }
    fit();
    on(window, 'resize', fit);

    let source = glyphs;
    if (id === 'red' || id === 'matrix')
        Promise.all([
            fetch('/terminal/commands.js').then((r) => r.text()),
            fetch('/catalog/repositories.json').then((r) => r.json()),
        ])
            .then(([js, data]) => {
                source +=
                    ' ' +
                    data.projects.map((p) => p.name).join(' ') +
                    js.slice(0, 600).replace(/\s+/g, '');
            })
            .catch(() => {});
    let last = -1;
    function draw(t) {
        if (t - last < 0.04) return;
        last = t;
        if (!w || !h) fit();
        const part = message.slice(0, reduced ? message.length : Math.floor(t * (film ? 22 : 16)));
        if (part !== prompt.textContent) prompt.textContent = part;
        ctx.fillStyle = '#020509';
        ctx.fillRect(0, 0, w, h);
        if (grid || blue) {
            const sky = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.6);
            sky.addColorStop(0, '#020511');
            sky.addColorStop(1, blue ? '#09374e' : '#3e1855');
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, w, h * 0.6);
            ctx.fillStyle = blue ? '#86dcff' : '#ff806b';
            const r = Math.min(w, h) * 0.17;
            ctx.beginPath();
            ctx.arc(w / 2, h * 0.6 - r * 0.35, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#04091a';
            for (let y = h * 0.5; y < h * 0.61; y += 8) ctx.fillRect(0, y, w, 4);
            ctx.fillRect(0, h * 0.6, w, h * 0.4);
            ctx.strokeStyle = blue ? '#338fff' : '#18e6ff';
            ctx.beginPath();
            for (let x = -20; x <= 20; x++) {
                ctx.moveTo(w / 2 + x * 3, h * 0.6);
                ctx.lineTo(w / 2 + x * w * 0.12, h);
            }
            for (let j = 0; j < 20; j++) {
                const y = h * 0.6 + h * 0.4 * Math.pow(((j + t * 2) % 20) / 20, 3);
                ctx.moveTo(0, y);
                ctx.lineTo(w, y);
            }
            ctx.stroke();
            return;
        }
        ctx.font = '14px monospace';
        cols.forEach(([y, s, k], i) => {
            const head = Math.floor(((y + t * s) % (h + 500)) / 17);
            for (let j = 0; j < 25; j++) {
                ctx.fillStyle = j === 0 ? '#ddfff1' : film ? '#ffac52' : '#24ffa2';
                ctx.globalAlpha = (1 - j / 25) ** 2;
                ctx.fillText(
                    source[(head - j + k + source.length) % source.length],
                    i * 18,
                    (head - j) * 17,
                );
            }
        });
        ctx.globalAlpha = 1;
    }
    animate(draw);
    if (reduced)
        on(window, 'resize', () => {
            last = -1;
            draw(0);
        });
}

function archive({ stage, go }) {
    const file = node('article', 'ah-file');
    file.append(
        node('small', '', 'π / RECORD  314159    •    PUBLIC COPY'),
        node('h2', '', 'Mattiello, Joseph'),
        node('p', '', 'Engineering lead    /    Mobile architecture    /    New York'),
    );
    for (const [code, label, section] of [
        ['01', 'Personnel history', 'experience'],
        ['02', 'Active projects', 'projects'],
        ['03', 'Patents and press', 'press'],
        ['04', 'Open source', 'opensource'],
    ]) {
        const a = node('a', '', code + '    ' + label + '   ↗');
        a.href = '/#' + section;
        a.dataset.noRoute = '';
        file.append(a);
    }
    const trace = node(
        'p',
        'ah-signal',
        'DEVICE   /   ' +
            Intl.DateTimeFormat().resolvedOptions().timeZone +
            '   /   ' +
            innerWidth +
            '×' +
            innerHeight,
    );
    const network = node('p', 'ah-signal', '');
    file.setAttribute('data-clarity-mask', 'true');
    if (window.__probes)
        window.__probes
            .ipLookup()
            .then((result) => {
                network.textContent = [result.country, result.edge && 'EDGE ' + result.edge, result.tls]
                    .filter(Boolean)
                    .join('   /   ');
            })
            .catch(() => {});
    file.append(
        trace,
        network,
        btn(
            'Delete identity',
            () => {
                file.classList.add('ah-wiped');
                file.replaceChildren(
                    node('small', '', 'SIMULATION / NO DATA CHANGED'),
                    node('h2', '', 'Record missing ▌'),
                    btn('Restore record', () => go('pi')),
                    btn('Enter the city →', () => go('gibson')),
                );
            },
            'hot',
        ),
        btn('Open city →', () => go('gibson')),
    );
    stage.append(file);
}

function fence({ stage, go }) {
    const box = node('div', 'ah-console');
    const state = node('h2', '', 'Perimeter offline');
    const locks = [1, 0, 1, 1, 0];
    const row = node('div', 'ah-actions');
    const next = btn('Power the grid →', () => go('encom'));
    box.append(
        node('small', '', 'ISLAND CONTROL / AUXILIARY POWER'),
        state,
        node(
            'pre',
            '',
            '       __\n   ___/o \\__\n  /  _   ___/   ACCESS DENIED\n /__/ \\_/       someone ate the cable.',
        ),
        row,
        node('p', '', 'Light every relay. A switch flips its neighbors too.'),
        btn('Island UNIX →', () => go('unix')),
        next,
    );
    stage.append(box);
    const update = () => {
        const ok = locks.every(Boolean);
        next.hidden = !ok;
        state.textContent = ok ? 'Perimeter online' : 'Perimeter offline';
        [...row.children].forEach((b, i) => {
            b.textContent = i + 1 + (locks[i] ? ' ●' : ' ○');
            b.setAttribute('aria-pressed', !!locks[i]);
            b.disabled = ok;
        });
    };
    locks.forEach((_, i) =>
        row.append(
            btn('', () => {
                for (let j = Math.max(0, i - 1); j <= Math.min(4, i + 1); j++) locks[j] ^= 1;
                update();
            }),
        ),
    );
    update();
}

function receipt({ id, stage, go }) {
    const enterprise = id === 'enterprise';
    const card = node('article', 'ah-ticket');
    card.append(
        node('small', '', 'JM SYSTEMS   /   ' + (enterprise ? 'QUOTE 000006' : 'ORDER 000001')),
        node('h2', '', enterprise ? 'Ontology Pro' : 'Root privileges granted'),
        node(
            'pre',
            '',
            enterprise
                ? '01  Ontology           $0.00\n05  More ontology       $0.00\n01  Deployment    $42,000,000\n\nTOTAL             LET’S TALK'
                : '       ____________\n      /___________/|\n      ~~~~~~~~~~~~ |\n      ============/\n\n1 × sudo club     /dev/null\nExtra permissions on the side.',
        ),
        node(
            'p',
            '',
            enterprise
                ? 'Fictional quote. Requires three committees and a second ontology.'
                : 'Your sandwich is ready.',
        ),
        btn(enterprise ? 'Request a demo →' : 'Launch arcade →', () =>
            go(enterprise ? 'hollywood' : 'konami'),
        ),
    );
    stage.append(card);
}

// Fictional machines only. These controls never execute a shell command.
function receiver({ id, stage, go, animate, reduced }) {
    const box = node('div', 'ah-console ah-station');
    const title = node('h2', '');
    const display = node('pre', '');
    const line = node('p', '');
    line.setAttribute('role', 'status');
    const row = node('div', 'ah-actions');
    const channel = node('small', '', 'JM / SHORTWAVE     •     ' + id.toUpperCase());
    box.append(channel, title, display, line, row);
    stage.append(box);
    function action(label, fn) {
        row.append(btn(label, fn));
    }
    if (id === 'unix') {
        title.textContent = 'It’s a UNIX system!';
        display.textContent = '/island\n ├─ fences/\n ├─ kitchen/\n └─ visitors/raptors.log';
        line.textContent = 'Mount the backup volume. Mind your manners.';
        action('mount', () => {
            line.textContent = 'Ah ah ah! You didn’t say the magic word.';
        });
        action('sudo mount', () => {
            line.textContent = 'Even root has to ask nicely.';
        });
        action('please', () => {
            line.textContent = 'Mounted /backup. One fence controller found.';
            row.replaceChildren();
            action('Restore power →', () => go('jurassic'));
        });
    } else if (id === 'base') {
        title.textContent = 'ALL UR BASE';
        const phrase = 'ALL YOUR BASE ARE BELONG TO US';
        let step = 0;
        function decode() {
            const radix = [2, 8, 16][step];
            display.textContent = radix
                ? phrase
                      .match(/.{1,5}/g)
                      .map((s) =>
                          [...s].map((c) => c.charCodeAt(0).toString(radix).toUpperCase()).join(' '),
                      )
                      .join('\n')
                : phrase;
            line.textContent = radix
                ? 'Identify the number base to decode packet ' + (step + 1) + ' / 3.'
                : 'Transmission complete. Someone set up us the build.';
            if (!radix) {
                row.replaceChildren();
                action('Route to city →', () => go('gibson'));
            }
        }
        for (const n of [8, 16, 2])
            action('Base ' + n, () => {
                if (n === [2, 8, 16][step]) {
                    step++;
                    decode();
                } else line.textContent = 'Wrong channel. Count the distinct digits.';
            });
        decode();
    } else if (id === 'codec') {
        title.textContent = 'Signal lost';
        const dial = node('input', '');
        dial.type = 'range';
        dial.min = 14080;
        dial.max = 14100;
        dial.value = 14080;
        dial.setAttribute('aria-label', 'Radio frequency');
        const messages = {
            14085: 'HQ: The box is perfect camouflage. Stop committing it to Git.',
            14096: 'OPS: Check the back of the cartridge. The build number is there.',
        };
        function tune() {
            const n = Number(dial.value);
            title.textContent = (n / 100).toFixed(2) + ' MHz';
            display.textContent = Array.from({ length: 5 }, (_, y) =>
                Array.from({ length: 29 }, (_, x) =>
                    Math.round(2 + 2 * Math.sin(x * 0.55 + n)) === y
                        ? '█'
                        : messages[n]
                          ? '·'
                          : (x * y + n) % 3
                            ? ' '
                            : '░',
                ).join(''),
            ).join('\n');
            line.textContent = messages[n] || 'Carrier lost. Try 140.85 or 140.96 MHz.';
        }
        dial.oninput = tune;
        box.insertBefore(dial, line);
        tune();
        action('Call back', () => {
            dial.value = 14085;
            tune();
        });
        action('Emergency channel', () => {
            dial.value = 14096;
            tune();
        });
    } else {
        box.style.setProperty('--tone', '#ffab66');
        let level = 1;
        const bars = ' .:-=+*#%@';
        function draw(t) {
            display.textContent = Array.from({ length: 8 }, (_, y) =>
                Array.from({ length: 30 }, (_, x) => {
                    const heat =
                        ((y + 1) * level) / 4 + Math.sin(x * 0.5 + t * 4) + Math.sin(x * 2 - y + t * 6);
                    return bars[Math.max(0, Math.min(9, Math.floor(heat)))];
                }).join(''),
            ).join('\n');
        }
        function update() {
            title.textContent = level === 4 ? 'HALT AND CATCH FIRE' : level * 8 + ' MHz';
            line.textContent =
                level === 4
                    ? 'CPU halted. Your warranty left the chat.'
                    : 'Push the clock. The fan is on backorder.';
            row.replaceChildren();
            if (level < 4)
                action('Overclock', () => {
                    level++;
                    update();
                });
            action('Cold boot', () => {
                level = 1;
                update();
            });
            draw(0);
        }
        update();
        if (!reduced) {
            let last = -1;
            animate((t) => {
                if (t - last > 0.1) {
                    last = t;
                    draw(t);
                }
            });
        }
    }
}

function wallet({ stage, go }) {
    const pocket = node('div', 'ah-wallet');
    const slip = node('article', 'ah-paper');
    const essay = node('a', '', 'Unfold the full manifesto at Phrack ↗');
    essay.href = 'https://phrack.org/issues/7/hackers-manifesto';
    essay.target = '_blank';
    essay.rel = 'noopener noreferrer';
    slip.append(
        node('small', '', '== PHRACK INC. =='),
        node('div', 'ah-issue', 'Volume One, Issue 7, Phile 3 of 10'),
        node('h2', '', 'The Conscience of a Hacker'),
        node('div', 'ah-byline', '+++The Mentor+++'),
        node('div', 'ah-byline', 'January 8, 1986'),
        node('blockquote', '', '“Yes, I am a criminal. My crime is that of curiosity.”'),
        essay,
    );
    pocket.append(
        slip,
        node('p', '', 'I used to carry a copy of The Hacker’s Manifesto in my wallet. No joke.'),
        btn('JM / My first website →', () => go('geocities')),
    );
    stage.append(pocket);
}

function palace({ stage, go }) {
    const page = node('article', 'ah-palace');
    const editor = node('div', 'ah-editor');
    const sprite = node('canvas', '');
    // Original 21-column sprite, indexed like a palette editor.
    const art = [
        '         55555',
        '        5444415',
        '       544222215',
        '      5541111115',
        '      5114434315',
        '       51122215',
        '     5555122215',
        '  55522221111555',
        ' 52111554444222455',
        ' 555 54442212224415',
        '    544412111215415',
        '    522515222515225',
        '   5115511441515115',
        '   5335512222155335',
        '   555 52211225 555',
        '      5421551225',
        '     54215  51225',
        '     5225    5125',
        '     5115    5115',
        '    51115    51115',
        '   555555    555555',
    ];
    const sets = [
        ['Ember', '#771b53', '#fc4545', '#ffef93', '#ff9662'],
        ['Glacier', '#223366', '#2685ff', '#ccffff', '#37e8ff'],
        ['Orchid', '#62127e', '#be5cf9', '#ffeeff', '#ff87de'],
        ['Phosphor', '#166744', '#61d55c', '#faffc1', '#91ffba'],
    ];
    sprite.width = 21;
    sprite.height = art.length;
    const g = sprite.getContext('2d');
    const tools = node('div', '');
    const label = node('strong', '');
    const colors = node('div', 'ah-swatches');
    const script = node('p', '');
    const options = node('div', 'ah-actions');
    const title = node('h3', 'geo-story');
    const intros = [
        'The last spot in the tournament is blank. Ember burns a name into the paper. The letters spell YOUR name. Sign the bracket or swap places with your reflection?',
        'Glacier freezes the arena floor. Under the ice, your reflection is pounding on the glass. It holds a contract with your signature missing. Sign or swap?',
        'Orchid has written two endings. In one you win. In the other, your reflection gets to go home. Sign the first ending or swap it for the second?',
        'Phosphor fades into the green glow of the monitor. Your reflection stays on the screen after you pull the plug. Sign its challenge or swap places?',
    ];
    let chosen = 0;
    const branches = [
        '',
        'You sign. The ink runs up your arm and the arena dissolves into a grid of pixels. You’ve won the right to edit the rules.',
        'Your reflection wins. It steps through the glass, takes your place and leaves you in charge of the other side.',
    ];
    function story(index) {
        title.textContent =
            sets[chosen][0] + ' / ' + ['The Empty Slot', 'The Signature', 'Through the Glass'][index];
        script.textContent = index ? branches[index] : intros[chosen];
        options.replaceChildren();
        if (index === 0)
            options.append(
                btn('Sign', () => story(1)),
                btn('Swap', () => story(2)),
            );
        else options.append(btn('Try another ending', () => story(0)));
    }
    function paint(i) {
        chosen = i;
        story(0);
        const palette = sets[i];
        label.textContent = palette[0] + '.pal';
        for (const [y, row] of art.entries())
            for (const [x, v] of [...row].entries()) {
                if (v === ' ') continue;
                g.fillStyle = v === '5' ? '#080320' : palette[Number(v)];
                g.fillRect(x, y, 1, 1);
            }
        sprite.setAttribute('aria-label', palette[0] + ' fighter');
        [...colors.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    }
    sets.forEach(([name, , color], i) => {
        const b = btn('', () => paint(i));
        b.setAttribute('aria-label', name);
        b.title = name;
        b.style.backgroundColor = color;
        colors.append(b);
    });
    tools.append(node('small', '', 'Paint Shop Pro'), label, colors);
    editor.append(sprite, tools);
    const banner = node('div', 'geo-banner');
    banner.append(
        node('div', 'geo-kicker', '★ ★ ★   JOE’S   ★ ★ ★'),
        node('h2', '', 'MORTAL KOMBAT'),
        node('div', 'geo-sub', 'F A N   F I C T I O N'),
    );
    const news = node('div', 'geo-news');
    news.append(
        node('b', '', 'NEW!'),
        node('span', '', 'Four palette swaps!! Pick a color to change the story.'),
    );
    const desk = node('div', 'geo-desk');
    const paintbox = node('div', 'geo-box');
    paintbox.append(node('div', 'geo-heading', '★ My Kustom Fighters ★'), editor);
    const fiction = node('div', 'geo-box');
    fiction.append(node('div', 'geo-heading', '★ Alternate Endings ★'), title, script, options);
    desk.append(paintbox, fiction);

    const book = node('form', 'geo-book');
    const handle = node('input', '');
    handle.placeholder = 'Your screen name';
    handle.maxLength = 24;
    handle.required = true;
    handle.setAttribute('aria-label', 'Screen name');
    const sign = node('button', '', 'Sign my guestbook');
    sign.type = 'submit';
    const entry = node('div', '', 'Guestbook entries stay in this tab.');
    entry.setAttribute('role', 'status');
    book.append(handle, sign, entry);
    book.onsubmit = (e) => {
        e.preventDefault();
        if (!handle.value.trim()) return;
        entry.textContent =
            'Thanks for stopping by, ' +
            handle.value.trim() +
            '! Your pick was ' +
            sets[chosen][0] +
            '.';
        handle.value = '';
    };
    const ring = node('div', 'geo-ring');
    ring.append(
        btn('« Prev', () => paint((chosen + sets.length - 1) % sets.length)),
        node('b', '', 'MK Fan Fiction WebRing'),
        btn('Next »', () => paint((chosen + 1) % sets.length)),
    );
    const footer = node('div', 'geo-footer');
    footer.append(
        node('span', 'geo-construction', 'UNDER CONSTRUCTION'),
        node('span', 'geo-counter', '0 0 0 0 6 4'),
        node('span', 'geo-badge', 'BEST AT 800 × 600'),
    );
    page.append(
        node('div', 'geo-bar', 'GeoCities  /  TimesSquare  /  Arcade  /  joe  /  index.html'),
        banner,
        news,
        desk,
        ring,
        book,
        footer,
        node(
            'p',
            'geo-note',
            'A recreation of my first site. I used Paint Shop Pro to swap fighter palettes and wrote my own Mortal Kombat endings. These stories and sprites are new.',
        ),
        btn('← The Hacker’s Manifesto', () => go('manifesto')),
    );
    stage.append(page);
    paint(0);
}
