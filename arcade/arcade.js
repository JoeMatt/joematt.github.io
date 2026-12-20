const games = [
    [
        'falling',
        'Falling NES',
        'NES',
        'falling.nes',
        'Choose a sky with ↑ or ↓ and press Start. Steer your skydiver between the platforms.',
    ],
    [
        'tobu',
        'Tobu Tobu Girl',
        'Game Boy',
        'tobu.gb',
        'Press Start after the opening. Bounce up the clouds to catch your balloon-bound cat.',
    ],
    [
        'flooder',
        'Flooder',
        'Game Boy Color',
        'flooder.gb',
        'Press Start. Pick a color with the D-pad and press A to flood the board in 25 moves.',
    ],
    [
        'postbot',
        'PostBot',
        'Game Boy',
        'PostBot.gb',
        'Press Start. Guide the little postal robot through each grid with the D-pad.',
    ],
];
const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas'),
    ctx = canvas.getContext('2d', { alpha: false });
const pad = [...document.querySelectorAll('[data-key]')];
const shelf = $('shelf');
let selected,
    core,
    paused = true,
    busy = false,
    previous = 0,
    budget = 0,
    animation = 0;
let audio,
    gain,
    until = 0,
    slot;
const pressed = new Map();
// Some cartridges poll less often than once per frame. Latch brief button
// taps independently so a quick Start or A press survives the polling gap.
const taps = new Uint8Array(9);
function press(source, key) {
    pressed.set(source, key);
    taps[key] = key >= 4 && key <= 7 ? 2 : 6;
}
canvas.tabIndex = -1;
const keymap = {
    ArrowUp: 4,
    ArrowDown: 5,
    ArrowLeft: 6,
    ArrowRight: 7,
    KeyZ: 0,
    KeyX: 8,
    Enter: 3,
    ShiftLeft: 2,
    ShiftRight: 2,
};
const storageKey = () => 'jm.arcade.v1.' + selected[0];
function status(text) {
    $('status').textContent = text;
}
function toggle(button) {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    return on;
}
$('crt').onclick = () => toggle($('crt'));
$('full').onclick = () => {
    const big = document.body.classList.toggle('big');
    $('full').setAttribute('aria-label', big ? 'Shrink cabinet' : 'Expand cabinet');
    $('full').textContent = big ? '×' : '⛶';
    document.querySelector('section').inert = big;
    document.querySelector('header').inert = big;
};
$('sound').onclick = () => {
    if (toggle($('sound'))) {
        try {
            if (!audio) {
                audio = new AudioContext();
                gain = audio.createGain();
                gain.gain.value = 0.4;
                gain.connect(audio.destination);
            }
            audio.resume();
            gain.gain.value = 0.4;
        } catch {
            toggle($('sound'));
            status('Audio unavailable');
        }
    } else if (gain) gain.gain.value = 0;
};
function output(count) {
    if (
        !count ||
        !audio ||
        audio.state !== 'running' ||
        !gain.gain.value ||
        until > audio.currentTime + 0.12
    )
        return;
    const buffer = audio.createBuffer(2, count, core._rate());
    const start = core._audio() / 2;
    for (let c = 0; c < 2; c++) {
        const channel = buffer.getChannelData(c);
        for (let i = 0; i < count; i++) channel[i] = core.HEAP16[start + i * 2 + c] / 32768;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    if (until < audio.currentTime) until = audio.currentTime + 0.035;
    source.start(until);
    until += buffer.duration;
}
function gamepads() {
    try {
        return navigator.getGamepads?.() || [];
    } catch {
        return [];
    }
}
function buttons() {
    let mask = 0;
    for (let k = 0; k < taps.length; k++) if (taps[k]) mask |= 1 << k;
    for (const k of pressed.values()) mask |= 1 << k;
    const controller = Array.from(gamepads()).find((p) => p?.mapping === 'standard');
    if (controller) {
        for (const [i, k] of [
            [12, 4],
            [13, 5],
            [14, 6],
            [15, 7],
            [0, 8],
            [1, 0],
            [8, 2],
            [9, 3],
        ]) {
            if (controller.buttons[i]?.pressed) mask |= 1 << k;
        }
        const [x, y] = controller.axes;
        if (Math.abs(x) > 0.5) mask |= 1 << (x < 0 ? 6 : 7);
        if (Math.abs(y) > 0.5) mask |= 1 << (y < 0 ? 4 : 5);
    }
    return mask;
}
function tick(now) {
    if (paused) return;
    const mask = buttons();
    for (const button of pad) button.classList.toggle('active', !!(mask & (1 << button.dataset.key)));
    budget += (Math.min(80, now - previous) * core._fps()) / 1000;
    previous = now;
    if (budget >= 1) {
        while (budget >= 1) {
            for (let k = 0; k < taps.length; k++) if (taps[k]) taps[k]--;
            output(core._frame(mask));
            budget--;
        }
        const w = core._cols(),
            h = core._rows();
        if (w && h) {
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            const pixels = new Uint8ClampedArray(core.HEAPU8.buffer, core._image(), w * h * 4);
            ctx.putImageData(new ImageData(pixels, w), 0, 0);
        }
    }
    animation = requestAnimationFrame(tick);
}
function pause(stop) {
    paused = stop;
    pressed.clear();
    taps.fill(0);
    for (const b of pad) b.classList.remove('active');
    cancelAnimationFrame(animation);
    document.body.classList.toggle('running', !stop);
    $('pause').textContent = stop && core ? 'Resume' : 'Pause';
    $('play').hidden = !stop;
    $('play').textContent = core ? '▶ Resume' : '▶ Play';
    status(core ? (stop ? 'Paused' : 'Playing') : 'Standby');
    if (!stop) {
        canvas.focus({ preventScroll: true });
        previous = performance.now();
        budget = 1;
        animation = requestAnimationFrame(tick);
    }
}
function controls() {
    for (const id of ['pause', 'reset', 'save']) $(id).disabled = !core;
    $('load').disabled = true;
    try {
        $('load').disabled = !core || !localStorage.getItem(storageKey());
    } catch {}
}
function choose(game) {
    if (busy) return;
    selected = game;
    core = null;
    pause(true);
    controls();
    $('guide').textContent = game[4];
    $('core').textContent = game[2] === 'NES' ? 'QuickNES' : 'Gambatte';
    for (const [i, b] of [...shelf.children].entries())
        b.setAttribute('aria-pressed', String(game === games[i]));
    const preview = new Image();
    preview.onload = () => {
        if (selected !== game || core) return;
        canvas.width = preview.width;
        canvas.height = preview.height;
        ctx.drawImage(preview, 0, 0);
    };
    preview.src = game[0] + '.png';
}
for (const [i, game] of games.entries()) {
    const b = document.createElement('button');
    b.dataset.n = String(i + 1).padStart(2, '0');
    b.innerHTML =
        '<img alt="" src="' +
        game[0] +
        '.png"><span><strong>' +
        game[1] +
        '</strong><small>' +
        game[2] +
        '</small></span>';
    b.onclick = () => {
        if (game === selected && core) {
            pause(false);
            return;
        }
        choose(game);
        history.replaceState(null, '', '#' + game[0]);
        start();
    };
    shelf.append(b);
}
async function start() {
    if (busy) return;
    if (core) {
        pause(false);
        return;
    }
    busy = true;
    $('play').disabled = true;
    for (const b of shelf.children) b.disabled = true;
    status('Loading');
    try {
        const system = selected[3].split('.')[1];
        let wasm = false;
        try {
            await WebAssembly.compile(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0));
            wasm = true;
        } catch {}
        const [m, res] = await Promise.all([
            import('./cores/' + system + (wasm ? '' : '-compat') + '.js').then((mod) => mod.default()),
            fetch('./roms/' + selected[3]),
        ]);
        if (!res.ok) throw Error('Cartridge missing');
        const data = new Uint8Array(await res.arrayBuffer()),
            addr = m._malloc(data.length);
        m.HEAPU8.set(data, addr);
        if (!m._boot(addr, data.length)) throw Error('Core rejected cartridge');
        slot = m._malloc(m._capacity());
        core = m;
        $('core').textContent =
            (system === 'gb' ? 'Gambatte' : 'QuickNES') + (wasm ? ' / WASM' : ' / JS');
        controls();
        pause(document.hidden);
    } catch (error) {
        console.error(error);
        status('Retry play');
    } finally {
        busy = false;
        $('play').disabled = false;
        for (const b of shelf.children) b.disabled = false;
    }
}
$('play').onclick = start;
$('pause').onclick = () => pause(!paused);
$('reset').onclick = () => {
    choose(selected);
    start();
};
$('save').onclick = () => {
    try {
        const n = core._capacity();
        if (!core._save(slot, n)) throw Error();
        const bytes = core.HEAPU8.subarray(slot, slot + n);
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        localStorage.setItem(storageKey(), btoa(binary));
        controls();
        status('Saved');
    } catch {
        status('Save failed');
    }
};
$('load').onclick = () => {
    try {
        const bytes = atob(localStorage.getItem(storageKey()));
        if (bytes.length !== core._capacity()) throw Error();
        core.HEAPU8.set(
            Uint8Array.from(bytes, (s) => s.charCodeAt(0)),
            slot,
        );
        if (!core._restore(slot, bytes.length)) throw Error();
        pause(false);
        status('Restored');
    } catch {
        status('Load failed');
    }
};
for (const b of pad) {
    b.onpointerdown = (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        press(e.pointerId, Number(b.dataset.key));
    };
    b.onlostpointercapture = b.onpointerup = b.onpointercancel = (e) => pressed.delete(e.pointerId);
}
window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' && document.body.classList.contains('big')) {
        $('full').click();
        return;
    }
    if (e.code === 'KeyP' && core && !e.repeat) {
        pause(!paused);
        return;
    }
    if (!(e.code in keymap) || paused) return;
    if (e.code === 'Enter' && e.target.matches('button:focus-visible,summary,a')) return;
    e.preventDefault();
    if (!e.repeat) press(e.code, keymap[e.code]);
});
window.addEventListener('keyup', (e) => pressed.delete(e.code));
window.addEventListener('blur', () => {
    if (!paused) pause(true);
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) pause(true);
});
choose(games.find((g) => location.hash === '#' + g[0]) || games[0]);
