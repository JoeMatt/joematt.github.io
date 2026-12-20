// Keep the shuffle bag across commands and terminal reopenings. No audio
// requests until the user submits karp, and reuse the player on mobile.
export function createKarp() {
    const clips = Array.from({ length: 6 }, (_, i) => 'ontology-' + String(i + 1).padStart(2, '0') + '.wav');
    let bag = [], last, audio, active;

    function nextClip() {
        if (!bag.length) bag = clips.slice();
        const choices = bag.filter(file => file !== last);
        return choices[Math.floor(Math.random() * choices.length)];
    }

    function stop() {
        if (!active) return false;
        active();
        return true;
    }

    async function run(args, t) {
        if (args.length === 1 && args[0] === 'stop') {
            if (stop()) t.print(t.dim('Stopped.'));
            return;
        }
        const count = args.length ? Number(args[1]) : 1;
        if (args.length && (args.length !== 2 || !['--count', '-n'].includes(args[0]) ||
            !/^[1-9]\d*$/.test(args[1]) || count > 100)) {
            return t.print('Usage: karp [--count 1-100] or karp stop');
        }
        stop();
        audio ||= new window.Audio();
        t.print(t.dim('> Initializing ontology...'));
        if (count > 1) t.print(t.dim('Ctrl+C or karp stop to interrupt'));
        for (let i = 0; i < count; i++) {
            const clip = nextClip();
            const result = await new Promise(resolve => {
                function finish(status) {
                    if (active !== cancel) return;
                    active = null;
                    audio.onplaying = audio.onended = audio.onerror = null;
                    if (status !== 'ended') audio.pause();
                    resolve(status);
                }
                const cancel = () => finish('stopped');
                active = cancel;
                audio.onplaying = () => {
                    audio.onplaying = null;
                    last = clip;
                    bag.splice(bag.indexOf(clip), 1);
                    t.print(t.accent('> '), 'Ontology.');
                };
                audio.onended = () => finish('ended');
                audio.onerror = () => finish('error');
                audio.src = '/terminal/karp/' + clip;
                audio.play().catch(() => finish('error'));
            });
            if (result === 'stopped') return;
            if (result === 'error') return t.print('Audio unavailable. Try karp again.');
        }
        t.print(t.accent('✓ Enterprise transformation complete.'));
    }

    return { run, stop };
}
