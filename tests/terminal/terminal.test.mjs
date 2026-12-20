import { JSDOM } from 'jsdom';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';

// Logic and wiring checks for <site-terminal> in jsdom (no real browser).
// Run: make test-terminal   (or: cd tests/terminal && npm install && node terminal.test.mjs)
const root = resolve(process.argv[2] || new URL('../../static-site', import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
    const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!path.startsWith(root) || !existsSync(path)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(readFileSync(path));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const html = readFileSync(join(root, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: BASE, resources: 'usable', pretendToBeVisual: true });
const w = dom.window;
const reduce = process.env.REDUCE === '1';
w.matchMedia = (q) => ({ matches: q.includes('reduce') ? reduce : q.includes('min-width: 900px') ? true : false, addEventListener() {} });
w.requestIdleCallback = (fn) => setTimeout(fn, 0);
const ioOptions = [];
w.IntersectionObserver = class { constructor(cb, o) { ioOptions.push(o); } observe() {} disconnect() {} };
w.HTMLElement.prototype.scrollIntoView = function () { scrolled.push(this.id); };
w.scrollTo = () => {};
const scrolled = [];
const opened = [];
w.open = (u) => opened.push(u);
const requests = [];
const realFetch = globalThis.fetch;
w.fetch = (u, o) => { requests.push(String(u)); return realFetch(new URL(u, BASE), o); };
for (const k of ['window', 'document', 'HTMLElement', 'customElements', 'matchMedia', 'requestIdleCallback', 'IntersectionObserver',
    'localStorage', 'sessionStorage', 'Node', 'location', 'navigator', 'screen', 'innerWidth', 'innerHeight', 'scrollY', 'requestAnimationFrame', 'Intl']) {
    try { Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true }); } catch (e) {}
}
globalThis.fetch = w.fetch;
globalThis.window.open = w.open;
Object.defineProperty(globalThis, 'devicePixelRatio', { value: 2, configurable: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await import(`file://${root}/terminal/terminal.js?v=1`);
await sleep(800);
const doc = w.document;
const term = doc.querySelector('site-terminal');
const log = doc.querySelector('.st-log');
assert.ok(log, 'passive log rendered');
assert.equal(log.getAttribute('aria-hidden'), 'true');
assert.ok(doc.querySelector('.st-button'), 'button rendered');
// Percent root margins resolve against width, so the band must be pixels from the height.
const inset = Math.round(w.innerHeight * 0.45);
assert.equal(ioOptions.at(-1)?.rootMargin, `-${inset}px 0px -${inset}px 0px`, 'section band uses height in px');
assert.deepEqual(requests, ['/terminal.config.json'], 'only the config was fetched');
await sleep(1500);

// Backtick in a text field must not open it; nor with a modifier.
const search = doc.getElementById('searchInput');
search.focus();
search.dispatchEvent(new w.KeyboardEvent('keydown', { key: '`', bubbles: true }));
doc.body.focus();
doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: '`', ctrlKey: true, bubbles: true }));
await sleep(100);
assert.ok(!doc.querySelector('.st-panel') || doc.querySelector('.st-panel').hidden, 'not opened from input or with modifier');

const focusBefore = doc.querySelector('.st-button');
focusBefore.focus();
doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: '`', bubbles: true }));
await sleep(300);
const panel = doc.querySelector('.st-panel');
assert.ok(panel && !panel.hidden, 'panel open');
assert.equal(doc.activeElement.id, 'st-input', 'focus in input');
assert.equal(panel.getAttribute('role'), 'dialog');
assert.equal(panel.querySelector('.st-output').getAttribute('role'), 'log');

const out = panel.querySelector('.st-output');
const shell = term.shell;
async function run(cmd) {
    const before = out.children.length;
    await shell.run(cmd);
    return [...out.children].slice(before).map((n) => n.textContent).join('\n');
}
let r;
r = await run('help'); assert.match(r, /projects/); assert.doesNotMatch(r, /sudo/);
r = await run('help --all'); assert.match(r, /sudo/); assert.match(r, /scan/);
r = await run('help cd'); assert.match(r, /jump to a section/);
r = await run('ls'); assert.match(r, /experience\//);
await run('cd experience'); await sleep(50); assert.ok(scrolled.includes('experience'));
assert.ok(doc.getElementById('drawer-experience').open, 'drawer opened');
r = await run('cd nowhere'); assert.match(r, /no such section/);
r = await run('projects'); assert.match(r, /icube/); assert.match(r, /sidestore/);
await run('open icube'); await sleep(50); assert.ok(scrolled.includes('project-icube'));
await run('open sidestore'); assert.ok(opened.includes('https://sidestore.io'));
r = await run('resume'); assert.match(r, /swift run/);
await run('github'); assert.ok(opened.includes('https://github.com/JoeMatt'));
await run('github Provenance'); assert.ok(opened.includes('https://github.com/JoeMatt/Provenance'));
r = await run('contact'); assert.match(r, /email/);
r = await run('hire'); assert.match(r, /consulting/);
r = await run('whoami'); assert.match(r, /Mattiello/);
r = await run('history'); assert.match(r, /whoami/);
r = await run('frobnicate'); assert.match(r, /command not found: frobnicate\. Try help\./);
await run('crt'); assert.ok(doc.querySelector('.st-crt')); assert.equal(w.localStorage.getItem('st-crt'), '1');
await run('crt off'); assert.ok(!doc.querySelector('.st-crt')); assert.equal(w.localStorage.getItem('st-crt'), null);
r = await run('sudo reboot'); assert.match(r, /\/dev\/null/);
r = await run('rm -rf /'); assert.match(r, /Just kidding/);
r = await run('jaguar'); assert.match(r, /DO THE MATH/);
r = await run('fortune'); assert.ok(r.length > 15);
assert.ok(panel.classList.contains('st-egg'));
await run('help');
assert.ok(!panel.classList.contains('st-egg'));
const reqBefore = requests.length;
r = await run('scan');
assert.match(r, /PLAYFUL SCAN/); assert.match(r, /Nothing was sent or saved/);
assert.doesNotMatch(r, /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, 'no IP');
r = await run('nmap localhost'); assert.match(r, /PLAYFUL SCAN/);
r = await run('nmap example.com'); assert.match(r, /command not found/);
assert.equal(requests.length, reqBefore, 'scan made no network requests');

// Tab completion and history.
const input = doc.getElementById('st-input');
input.value = 'proj';
input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
assert.equal(input.value, 'projects ');
input.value = 'cd exp';
input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
assert.equal(input.value, 'cd experience ');
input.value = '';
input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
assert.equal(input.value, 'nmap example.com');

// Page shortcuts don't fire while typing in the panel.
let leaked = false;
doc.addEventListener('keydown', () => { leaked = true; }, { once: true });
input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
assert.equal(leaked, false, 'keys stay in the panel');

// Simulate the media lifecycle, including repeated playing events after buffering.
const clips = [];
let hold = false, fail = false, pauses = 0;
w.Audio = class {
    async play() {
        if (fail) throw new Error('blocked');
        clips.push(this.src);
        this.onplaying();
        this.onplaying?.();
        if (!hold) this.onended();
    }
    pause() { pauses++; }
};
assert.match(await run('help --all'), /karp/);
assert.doesNotMatch(await run('help'), /karp/);
for (const bad of ['--count', '--count 0', '-n 1.5', '--count 101', '--count 2 extra']) {
    assert.match(await run('karp ' + bad), /Usage/);
}
assert.equal(clips.length, 0);
assert.match(await run('karp'), /Ontology\./);
r = await run('karp --count 59');
assert.equal(r.match(/Ontology\./g).length, 59);
assert.match(r, /Enterprise transformation complete/);
for (let i = 0; i < clips.length; i += 6) {
    assert.equal(new Set(clips.slice(i, i + 6)).size, 6);
}
assert.ok(clips.every((file, i) => file !== clips[i - 1] && existsSync(join(root, file))));
hold = true;
const sequence = run('karp -n 5');
input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
assert.doesNotMatch(await sequence, /complete/);
const second = run('karp');
await run('karp stop');
await second;
const third = run('karp');
shell.close();
await third;
assert.equal(pauses, 3);
shell.open(focusBefore);
hold = false;
fail = true;
assert.match(await run('karp'), /unavailable/);
fail = false;
assert.match(await run('karp'), /complete/);
assert.ok(clips.every((file, i) => file !== clips[i - 1]));
r = await run('clear'); assert.equal(out.children.length, 0);
input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
assert.ok(panel.hidden, 'Esc closes');
assert.equal(doc.activeElement, focusBefore, 'focus returned');
await term.open(); assert.ok(!panel.hidden); await run('exit'); assert.ok(panel.hidden, 'exit closes');
console.log('ALL OK', reduce ? '(reduced motion)' : '');
server.close();
process.exit(0);
