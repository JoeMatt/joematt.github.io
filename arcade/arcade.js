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
    [
        '240p',
        '240p Test Suite',
        'Atari Jaguar',
        '240p.j64',
        'Choose Test Patterns with A, then try Color Bars. Turn CRT off for a clean view. Browser timing differs from real hardware.',
    ],
    [
        'waves',
        'Waves',
        'Atari Jaguar',
        'waves.cof',
        'Press A to switch Gouraud shading on and off as the waves roll past.',
    ],
    [
        'ball',
        'Jag Ball',
        'Atari Jaguar',
        'ball.j64',
        'Press up or down, then A, B or C to change the rotation of the sphere. Option resets the demo. Keyboard 0 stops rotation.',
    ],
    [
        '2048',
        '2048',
        'Atari Jaguar',
        'jag2048.jag',
        'Press A to start. Slide matching tiles together with the D-pad to reach 2048. Reset starts over.',
    ],
    [
        'ghostgrid',
        'Ghostgrid',
        'Atari Jaguar',
        'ghostgrid.j64',
        'Press A to pick a mission. Reach the green pad unseen. Hold A to run, B to crouch or tap C to distract a guard.',
    ],
    [
        'maw',
        'MAW',
        'Atari Jaguar',
        'maw.jag',
        'Press A to launch. Turn the tunnel left or right to thread the green gap in each electric gate.',
    ],
    [
        'wirewing',
        'Wirewing',
        'Atari Jaguar',
        'wirewing.jag',
        'Press A to fly. Bank left or right and fly through beacons before fuel runs out. Down climbs, up dives.',
    ],
    [
        'hero',
        'Jaguar Hero',
        'Atari Jaguar',
        'hero.jag',
        'Turn Sound on. Choose a song with ↑ or ↓ and press A. Hit the notes with keys 1–5 or the five lanes on the pad (← ↑ → B A).',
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
const taps = new Uint8Array(16);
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
    KeyC: 1,
    Enter: 3,
    ShiftLeft: 2,
    ShiftRight: 2,
};
const jaguar = () => selected[2] === 'Atari Jaguar';
const coreName = () => (jaguar() ? 'Virtual Jaguar' : selected[2] === 'NES' ? 'QuickNES' : 'Gambatte');
const keys = document.querySelector('.keys');
const defaultKeys = keys.innerHTML;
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
            [2, 1],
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
    // Drop missed Jaguar frames instead of blocking input on slower devices.
    if (jaguar() && budget >= 2) budget = 1;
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
// Jaguar snapshots are 2.5 MiB each. Store binary data outside the small
// localStorage quota, preserving the original NES and Game Boy slots.
async function snapshot(key, bytes) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('jm.arcade', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('slots');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction('slots', bytes ? 'readwrite' : 'readonly');
            const slots = tx.objectStore('slots');
            const request = bytes ? slots.put(bytes, key) : slots.get(key);
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error);
        });
    } finally {
        db.close();
    }
}
function controls() {
    for (const id of ['pause', 'reset', 'save']) $(id).disabled = !core;
    $('load').disabled = true;
    if (core && jaguar()) {
        const active = core;
        snapshot(storageKey())
            .then((bytes) => {
                if (active === core && bytes) $('load').disabled = false;
            })
            .catch(() => {});
        return;
    }
    try {
        $('load').disabled = !core || !localStorage.getItem(storageKey());
    } catch {}
}
function choose(game) {
    $('notice').textContent = '';
    selected = game;
    core = null;
    pause(true);
    controls();
    $('guide').textContent = game[4];
    $('core').textContent = coreName();
    document.body.classList.toggle('jaguar', jaguar());
    document.querySelector('[data-key="1"]').hidden = !jaguar();
    document.querySelector('[data-key="2"]').textContent = jaguar() ? 'Pause' : 'Select';
    document.querySelector('[data-key="3"]').textContent = jaguar() ? 'Option' : 'Start';
    keys.innerHTML = jaguar()
        ? 'Arrows · Move &nbsp; X / Z / C · A / B / C<br>Enter · Option &nbsp; Shift · Pause &nbsp; P · Freeze'
        : defaultKeys;
    for (const [i, b] of [...shelf.children].entries())
        b.setAttribute('aria-pressed', String(game === games[i]));
    if (game[3] instanceof File) return;
    const preview = new Image();
    preview.onload = () => {
        if (selected !== game || core) return;
        canvas.width = preview.width;
        canvas.height = preview.height;
        ctx.drawImage(preview, 0, 0);
    };
    preview.src = game[0] + '.png';
}
for (const game of games) {
    const b = document.createElement('button');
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
// Keep extensions, core imports and save keys independent of the local filename.
async function readLocal(file) {
    const ext = /\.(j64|rom|jag|cof|nes|gbc?)$/i.exec(file.name)?.[1].toLowerCase();
    if (!ext) throw Error('Choose an uncompressed Jaguar, NES or Game Boy file.');
    if (!file.size || file.size > 8 * 1024 * 1024) throw Error('Choose a nonempty file up to 8 MiB.');
    const data = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(data.buffer);
    const invalid = () => {
        throw Error('Invalid cartridge header or size.');
    };
    if (data.length < 64) invalid();
    let label = 'Atari Jaguar';
    if (ext === 'nes') {
        label = 'NES';
        const minSize = 16 + (data[6] & 4 ? 512 : 0) + data[4] * 16384 + data[5] * 8192;
        if (view.getUint32(0) !== 0x4e45531a || !data[4] || minSize > data.length) invalid();
    } else if (ext === 'gb' || ext === 'gbc') {
        if (data.length < 32768 || data.length % 16384) invalid();
        let check = 0;
        for (let i = 0x134; i <= 0x14c; i++) check = (check - data[i] - 1) & 255;
        if (check !== data[0x14d]) invalid();
        label = data[0x143] & 128 ? 'Game Boy Color' : 'Game Boy';
    } else if (ext === 'cof' || ext === 'jag') {
        if (![0x0150, 0x601a, 0x601b].includes(view.getUint16(0))) invalid();
    } else {
        if (data.length < 8192 || data.length > 6 * 1024 * 1024) invalid();
        const entry = view.getUint32(0x404);
        if (entry < 0x800000 || entry >= 0x800000 + data.length || entry % 2) invalid();
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    const key = 'local-' + Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('');
    return { game: [key, file.name, label, file, 'Local · ' + label + ' / ' + file.name], data };
}
async function boot(file) {
    if (busy) return;
    busy = true;
    $('notice').textContent = '';
    for (const b of [$('play'), $('insert'), $('reset'), ...shelf.children]) b.disabled = true;
    status('Loading');
    try {
        const local = file ? await readLocal(file) : null;
        const game = local?.game ?? selected;
        const system = game[2] === 'Atari Jaguar' ? 'j64' : game[2] === 'NES' ? 'nes' : 'gb';
        let wasm = false;
        try {
            await WebAssembly.compile(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0));
            wasm = true;
        } catch {}
        if (!wasm && system === 'j64') {
            status('Needs WASM');
            if (file) throw Error('Jaguar requires WebAssembly.');
            return;
        }
        const [m, data] = await Promise.all([
            import('./cores/' + system + (wasm ? '' : '-compat') + '.js').then((mod) => mod.default()),
            local
                ? local.data
                : fetch('./roms/' + game[3]).then(async (res) => {
                      if (!res.ok) throw Error('Cartridge missing');
                      return new Uint8Array(await res.arrayBuffer());
                  }),
        ]);
        const addr = m._malloc(data.length);
        if (!addr) throw Error('Insufficient memory');
        m.HEAPU8.set(data, addr);
        if (!m._boot(addr, data.length)) throw Error('Core rejected cartridge');
        const nextSlot = m._malloc(m._capacity());
        if (!nextSlot) throw Error('Insufficient memory');
        // Commit the switch only after the new core accepts the cartridge.
        if (local) {
            choose(game);
            history.replaceState(null, '', location.pathname + location.search);
            $('screen').scrollIntoView({ block: 'nearest' });
        }
        slot = nextSlot;
        core = m;
        $('core').textContent = coreName() + (wasm ? ' / WASM' : ' / JS');
        controls();
        pause(document.hidden);
    } catch (error) {
        if (file) {
            $('notice').textContent = error.message || 'Unable to load cartridge.';
            status(core ? (paused ? 'Paused' : 'Playing') : 'Standby');
            $('screen').scrollIntoView({ block: 'nearest' });
        } else {
            console.error(error);
            status('Retry play');
        }
    } finally {
        busy = false;
        $('play').disabled = $('insert').disabled = false;
        $('reset').disabled = !core;
        for (const b of shelf.children) b.disabled = false;
    }
}
function start() {
    if (busy) return;
    if (core) pause(false);
    else boot();
}
$('play').onclick = start;
$('pause').onclick = () => pause(!paused);
$('reset').onclick = () => boot(selected[3] instanceof File ? selected[3] : null);
$('insert').onclick = () => $('file').click();
$('file').onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) boot(file);
};
window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    document.body.classList.toggle('dropping', !busy);
});
window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) document.body.classList.remove('dropping');
});
window.addEventListener('drop', (e) => {
    document.body.classList.remove('dropping');
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (busy) return;
    const files = e.dataTransfer.files;
    if (files.length === 1) boot(files[0]);
    else {
        $('notice').textContent = 'Drop one cartridge at a time.';
        $('screen').scrollIntoView({ block: 'nearest' });
    }
});
$('save').onclick = async () => {
    const active = core;
    try {
        const n = core._capacity();
        if (!core._save(slot, n)) throw Error();
        const bytes = core.HEAPU8.subarray(slot, slot + n);
        if (jaguar()) {
            await snapshot(storageKey(), bytes.slice());
            if (active !== core) return;
            $('load').disabled = false;
        } else {
            let binary = '';
            for (const byte of bytes) binary += String.fromCharCode(byte);
            localStorage.setItem(storageKey(), btoa(binary));
            controls();
        }
        status('Saved');
    } catch {
        if (active === core) status('Save failed');
    }
};
$('load').onclick = async () => {
    const active = core;
    try {
        const bytes = jaguar()
            ? await snapshot(storageKey())
            : Uint8Array.from(atob(localStorage.getItem(storageKey())), (s) => s.charCodeAt(0));
        if (active !== core) return;
        if (bytes.length !== core._capacity()) throw Error();
        core.HEAPU8.set(bytes, slot);
        if (!core._restore(slot, bytes.length)) throw Error();
        pause(false);
        status('Restored');
    } catch {
        if (active === core) status('Load failed');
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
    if (jaguar() && !paused && /^Digit[0-6]$/.test(e.code)) {
        if (!e.repeat) press(e.code, 9 + Number(e.code.at(-1)));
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
