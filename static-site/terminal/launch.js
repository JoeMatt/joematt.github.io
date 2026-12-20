// This small entry point is shared by the terminal and the page shortcuts.
const routes = [
    'matrix',
    'red',
    'blue',
    'pi',
    'gibson',
    'wargames',
    'jurassic',
    'manifesto',
    'geocities',
    'hacf',
    'base',
    'codec',
    'unix',
    'encom',
    'iddqd',
    'konami',
    'stack',
    'hollywood',
    'enterprise',
    'sandwich',
];
let pending;
export function launch(name) {
    if (!routes.includes(name)) return;
    if (pending) return pending;
    pending = import('./afterhours.js?v=4')
        .then((m) => m.show(name))
        .finally(() => {
            pending = null;
        });
    return pending;
}

export function shortcuts(host) {
    const open = (name) => launch(name)?.catch(() => host.write('> offline · retry the command'));
    const pi = document.createElement('button');
    pi.className = 'st-pi';
    pi.type = 'button';
    pi.textContent = 'π';
    pi.title = 'Control + Option + click · or hold';
    pi.setAttribute('aria-label', 'Secret archive. Hold, or press Enter.');
    let hold;
    pi.onpointerdown = (e) => {
        if (e.ctrlKey && e.altKey) {
            e.preventDefault();
            open('pi');
            return;
        }
        if (e.button === 0) hold = setTimeout(() => open('pi'), 600);
    };
    pi.onpointerup = pi.onpointerleave = pi.onpointercancel = () => clearTimeout(hold);
    pi.oncontextmenu = (e) => e.preventDefault();
    pi.onclick = (e) => {
        if (!e.detail || (e.ctrlKey && e.altKey)) open('pi');
        else host.write('> π · hold to decrypt');
    };
    document.body.append(pi);

    const sequence =
        'arrowup arrowup arrowdown arrowdown arrowleft arrowright arrowleft arrowright b a'.split(' ');
    let n = 0;
    const keys = (e) => {
        if (
            e.repeat ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey ||
            e.isComposing ||
            document.querySelector('dialog[open]') ||
            e.target.closest?.('input,textarea,select,[contenteditable]')
        ) {
            n = 0;
            return;
        }
        const k = e.key.toLowerCase();
        n = sequence[n] === k ? n + 1 : Number(k === sequence[0]);
        if (n === sequence.length) {
            n = 0;
            open('konami');
        }
    };
    document.addEventListener('keydown', keys);
    const name = new URLSearchParams(location.search).get('egg');
    if (routes.includes(name)) open(name);
    return () => {
        clearTimeout(hold);
        pi.remove();
        document.removeEventListener('keydown', keys);
    };
}
