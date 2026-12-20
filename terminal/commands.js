import { launch } from './launch.js?v=3';

async function enter(t, name) {
    t.karp.stop();
    await launch(name);
}

// Command registry. Each command: name, aliases, summary, hidden, run(args, t, line), complete(t).
const sectionLabels = (t) => (t.config.sections || []).map((s) => s.label);
const projectSlugs = (t) => (t.config.projects || []).map((p) => p.slug);
const pad = (s, n) => (s.length >= n ? s + ' ' : s + ' '.repeat(n - s.length));

function sectionFor(t, name) {
    const q = (name || '').toLowerCase().replace(/^~\//, '').replace(/\/$/, '');
    return (t.config.sections || []).find((x) => x.label === q || x.id === q) || null;
}
function findSection(t, name) {
    const s = sectionFor(t, name);
    return s ? document.getElementById(s.id) : null;
}
// Sections live on the home page. From any other page, go there first.
function goHome(hash) {
    const href = '/' + (hash ? '#' + hash : '');
    if (window.__site && window.__site.navigate) window.__site.navigate(href);
    else location.assign(href);
}

export const commands = [
    {
        name: 'help',
        summary: 'list commands; help <cmd> for detail',
        complete: (t) => t.commands.filter((c) => !c.hidden).map((c) => c.name).concat('--all'),
        run(args, t) {
            const all = args[0] === '--all';
            if (args[0] && !all) {
                const c = findCommand(args[0].toLowerCase(), []);
                if (!c) return t.print(`help: no such command: ${args[0]}`);
                t.print(t.accent(c.name), ` ${c.summary}`);
                if (c.aliases) t.print(t.dim(`aliases: ${c.aliases.join(', ')}`));
                return;
            }
            t.commands.filter((c) => all || !c.hidden).forEach((c) => {
                t.print(t.accent(pad(c.name, 10)), c.hidden ? t.dim(c.summary) : c.summary);
            });
            if (!all) t.print(t.dim('there may be more. help --all'));
        },
    },
    { name: 'clear', summary: 'clear the screen (or Ctrl+L)', run: (a, t) => t.clear() },
    {
        name: 'ls',
        summary: 'list page sections',
        run(args, t) {
            const here = sectionLabels(t).filter((l) => findSection(t, l));
            const labels = here.length ? here : sectionLabels(t);
            t.print(labels.map((l) => l + '/').join('  '));
            t.print(t.dim(here.length ? 'cd <section> to jump there' : 'cd <section> to jump there on the home page'));
        },
    },
    {
        name: 'cd',
        summary: 'jump to a section: cd experience',
        complete: sectionLabels,
        run(args, t) {
            const name = args[0];
            if (!name || name === '~' || name === '..' || name === '/') {
                if (location.pathname !== '/') { t.close(); goHome(); return; }
                window.scrollTo({ top: 0, behavior: t.reduced() ? 'auto' : 'smooth' });
                return;
            }
            if (t.goTo(findSection(t, name))) return;
            const s = sectionFor(t, name);
            if (s && location.pathname !== '/') { t.close(); goHome(s.id); return; }
            t.print(`cd: no such section: ${name}. Try `, t.accent('ls'));
        },
    },
    {
        name: 'projects',
        summary: 'list projects; open <project> to visit one',
        run(args, t) {
            const list = t.config.projects || [];
            const w = Math.max(...list.map((p) => p.slug.length), 4) + 2;
            list.forEach((p) => t.print(t.accent(pad(p.slug, w)), p.line));
            t.print(t.dim('open <project> to go to its card or site'));
        },
    },
    {
        name: 'open',
        summary: 'open <project>: its card on this page, or its site',
        complete: projectSlugs,
        run(args, t) {
            const q = (args[0] || '').toLowerCase();
            const p = (t.config.projects || []).find((x) => x.slug === q || x.name.toLowerCase() === q);
            if (!p) return t.print(`open: no such project: ${args[0] || ''}. Try `, t.accent('projects'));
            const card = p.cardId && document.getElementById(p.cardId);
            if (card) {
                t.goTo(card);
                t.print(`${p.name}: `, t.link(p.url.replace(/^https?:\/\//, ''), p.url));
            } else {
                t.print(`opening ${p.name} in a new tab`);
                t.openUrl(p.url);
            }
        },
    },
    {
        name: 'resume',
        summary: 'a short resume, plus the ncurses version',
        run(args, t) {
            const r = t.config.resume || {};
            (r.lines || []).forEach((l) => t.print(l));
            if (r.clone) { t.print(''); t.print(t.dim('# the full thing runs in your terminal:')); t.pre(r.clone); }
            if (r.pdf) t.print('PDF: ', t.link('releases', r.pdf));
        },
    },
    {
        name: 'github',
        summary: 'open GitHub; github <repo> opens a repo',
        run(args, t) {
            const links = t.config.links || {};
            const base = links.github || 'https://github.com/JoeMatt';
            const repo = (args[0] || '').replace(/[^\w.-]/g, '');
            const url = repo ? `https://github.com/${links.githubUser || 'JoeMatt'}/${repo}` : base;
            t.print('opening ', t.link(url.replace('https://', ''), url));
            t.openUrl(url);
        },
    },
    {
        name: 'contact',
        summary: 'how to reach Joe',
        run(args, t) {
            const l = t.config.links || {};
            if (l.email) t.print('email    ', t.link(l.email, `mailto:${l.email}`));
            if (l.linkedin) t.print('linkedin ', t.link('in/joemattiello', l.linkedin));
            if (l.github) t.print('github   ', t.link(l.github.replace('https://', ''), l.github));
        },
    },
    {
        name: 'hire',
        summary: 'consulting · $450 working session or custom quote',
        run(args, t) {
            const l = t.config.links || {};
            t.print('Consulting offer: ', t.link('/consulting/', l.consulting || '/consulting/', false));
            if (l.email) t.print('Or write: ', t.link(l.email, `mailto:${l.email}`));
        },
    },
    { name: 'arcade', hidden: true, summary: 'play homebrew cartridges', run() { location.assign('/arcade/'); } },
    { name: 'whoami', summary: 'who is this', run: (a, t) => (t.config.whoami || []).forEach((l) => t.print(l)) },
    {
        name: 'history',
        summary: 'commands you typed',
        run(args, t) { t.history.forEach((h, i) => t.print(t.dim(String(i + 1).padStart(3) + '  '), h)); },
    },
    { name: 'exit', aliases: ['quit', 'logout'], summary: 'close the terminal', run: (a, t) => t.close() },

    // Easter eggs, listed only by help --all.
    ...[
        ['matrix', 'follow the signal · --red / --blue', ['wake']],
        ['pi', 'open the personnel archive', ['π']],
        ['gibson', 'fly through the project directory', ['zero']],
        ['wargames', 'play the prediction engine'],
        ['jurassic', 'restore perimeter power'],
        ['manifesto', 'unfold a wallet copy of The Hacker’s Manifesto', ['wallet','hacker']],
        ['geocities', 'visit my first homepage, remixed', ['palette','psp','mk']],
        ['hacf', 'halt and catch fire', ['halt']],
        ['base', 'convert a transmission', ['all','allyourbase','allurbase']],
        ['codec', 'tune the radio', ['snake','mgs']],
        ['unix', 'find the magic word', ['magic','ah','its',"it's"]],
        ['encom', 'enter the vector grid'],
        ['iddqd', 'toggle invulnerability in the arcade'],
        ['stack', 'Stack Panic · pack memory blocks and purge rows', ['tetris']],
        ['konami', 'boot the arcade'],
        ['hollywood', 'simulate a very expensive progress bar'],
    ].map(([name, summary, aliases]) => ({
        name, summary, aliases, hidden: true,
        complete: () => name === 'matrix' ? ['--red', '--blue'] : [],
        run(args, t, line) {
            if (/^hacker\b/i.test(line) && !/^hacker(?:'s)? manifesto$/i.test(line)) return t.print('Try hacker manifesto');
            if (['all','its',"it's",'ah','halt'].includes(line.split(/\s/)[0].toLowerCase())
                && !/^(all (ur|your) base( are belong to us)?|halt and catch fire|it'?s a unix system|ah ah ah)$/i.test(line)) return t.print('Signal lost. Try help --all.');
            if (name === 'matrix' && args.length) {
                if (args.length !== 1 || !['--red', '--blue'].includes(args[0])) return t.print('matrix [--red | --blue]');
                return enter(t, args[0].slice(2));
            }
            if (line.toLowerCase().startsWith('zero') && args.join(' ').toLowerCase() !== 'cool') return t.print('Try zero cool');
            return enter(t, name);
        },
    })),
    { name: 'hack', hidden: true, summary: 'hack the planet', run(args,t) {
        return args.join(' ').toLowerCase() === 'the planet' ? enter(t, 'gibson') : t.print('Try hack the planet');
    } },
    {
        name: 'karp',
        hidden: true,
        summary: 'play a random “ontology” clip by Alex Karp. karp --count N (1–100), karp stop',
        complete: () => ['--count', 'stop', '--enterprise'],
        run: (args, t) => args.join(' ') === '--enterprise' ? enter(t, 'enterprise') : t.karp.run(args, t),
    },
    {
        name: 'crt',
        hidden: true,
        summary: 'toggle a CRT filter (remembered)',
        complete: () => ['on', 'off'],
        run(args, t) {
            const on = args[0] === 'on' ? true : args[0] === 'off' ? false : !t.crtOn();
            t.setCrt(on);
            t.print(on ? 'CRT on. Degauss with `crt off`.' : 'CRT off.');
        },
    },
    {
        name: 'scan',
        aliases: ['nmap'],
        hidden: true,
        summary: 'what your browser tells every website',
        async run(args, t) {
            const mod = await import(t.asset('./scan.js'));
            await mod.runScan(t);
        },
    },
    {
        name: 'sudo',
        hidden: true,
        summary: 'try it',
        run: (a, t) => a.join(' ').toLowerCase() === 'make me a sandwich' ? enter(t, 'sandwich') : t.print('Nice try. This incident will be reported to /dev/null.'),
    },
    {
        name: 'rm',
        hidden: true,
        summary: 'rm -rf /',
        async run(args, t, line) {
            if (!/-\w*r\w*f|-\w*f\w*r/.test(line)) return t.print('rm: nothing here is yours to delete.');
            const bar = t.print('');
            const steps = t.reduced() ? [20] : [1, 4, 7, 10, 13, 16, 19, 20];
            t.busy(true);
            for (const n of steps) {
                bar.textContent = `deleting / [${'#'.repeat(n)}${'.'.repeat(20 - n)}] ${n * 5}%`;
                if (!t.reduced()) await new Promise((r) => setTimeout(r, 140));
            }
            t.busy(false);
            t.print('Just kidding.');
        },
    },
    {
        name: 'jaguar',
        hidden: true,
        summary: 'Do the Math',
        run(args, t) {
            t.pre('  ATARI JAGUAR\n  64-BIT\n  DO THE MATH.');
            t.print('Play it in your browser: ', t.link('Virtual Jaguar', 'https://virtualjaguar.org/app.html'));
        },
    },
    {
        name: 'fortune',
        hidden: true,
        summary: 'a random line',
        run(args, t) {
            const f = t.config.fortunes || [];
            t.print(f.length ? f[Math.floor(Math.random() * f.length)] : 'Reply hazy, try again.');
        },
    },
];

export function findCommand(name, args) {
    if (name === 'nmap' && args[0] && args[0] !== 'localhost' && args[0] !== '127.0.0.1') return null;
    return commands.find((c) => c.name === name || (c.aliases && c.aliases.includes(name)));
}
