// A memory allocator with a gravity problem. Four clears buy one garbage collection.
const WIDTH = 9,
    HEIGHT = 15;
const shapes = [
    '##',
    '###',
    '##/#.',
    '.#./###/.#.',
    '###/#.#',
    '#../#../###',
    '##./.##/..#',
    '#',
    '##/##',
];
const palette = [
    '#58dac8',
    '#eaa4ff',
    '#ffa564',
    '#ff6081',
    '#7eaaff',
    '#fff28e',
    '#97ef82',
    '#ffffff',
    '#88dcff',
];
const empty = () => Array(WIDTH).fill(0);

export function createStack(random = Math.random) {
    const state = {
        board: Array.from({ length: HEIGHT }, empty),
        score: 0,
        rows: 0,
        charge: 0,
        over: false,
    };
    let bag = [];
    function pick() {
        if (!bag.length) bag = shapes.map((_, i) => i);
        return bag.splice(Math.floor(random() * bag.length), 1)[0];
    }
    function fits(cells, x, y) {
        return cells.every(([a, b]) => state.board[y + b]?.[x + a] === 0);
    }
    function spawn() {
        state.kind = state.next;
        state.next = pick();
        const pattern = shapes[state.kind].split('/');
        state.cells = pattern.flatMap((row, y) =>
            [...row].flatMap((v, x) => (v === '#' ? [[x, y]] : [])),
        );
        state.x = Math.floor((WIDTH - pattern[0].length) / 2);
        state.y = 0;
        state.over = !fits(state.cells, state.x, 0);
    }
    function land() {
        for (const [a, b] of state.cells) state.board[state.y + b][state.x + a] = state.kind + 1;
        state.board = state.board.filter((row) => row.includes(0));
        const count = HEIGHT - state.board.length;
        state.score += 10 + count * count * 100;
        state.rows += count;
        state.charge = Math.min(4, state.charge + count);
        while (state.board.length < HEIGHT) state.board.unshift(empty());
        spawn();
    }
    function floor() {
        let y = state.y;
        while (fits(state.cells, state.x, y + 1)) y++;
        return y;
    }
    function canPurge() {
        // Each settled cell will descend one row. Keep the charge under an overhang.
        return (
            state.charge === 4 &&
            state.cells.every(([x, y]) => !state.board[state.y + y - 1]?.[state.x + x])
        );
    }
    function act(key) {
        if (state.over) return;
        if (key === 'drop') {
            state.y = floor();
            land();
        }
        if (key === 'down') {
            if (fits(state.cells, state.x, state.y + 1)) state.y++;
            else land();
        }
        if (key === 'left' || key === 'right') {
            const x = state.x + (key === 'left' ? -1 : 1);
            if (fits(state.cells, x, state.y)) state.x = x;
        }
        if (key === 'rotate') {
            const maxY = Math.max(...state.cells.map((c) => c[1]));
            const rotated = state.cells.map(([x, y]) => [maxY - y, x]);
            for (const dx of [0, -1, 1, -2, 2]) {
                if (!fits(rotated, state.x + dx, state.y)) continue;
                state.cells = rotated;
                state.x += dx;
                break;
            }
        }
        if (key === 'purge' && canPurge()) {
            state.board.pop();
            state.board.unshift(empty());
            state.charge = 0;
        }
    }
    state.next = pick();
    spawn();
    return { state, act, floor, canPurge };
}

export function stack({ stage, dialog, node, btn, on, animate }) {
    const box = node('div', 'ah-stack');
    const board = node('canvas', '');
    board.width = 432;
    board.height = 720;
    board.setAttribute(
        'aria-label',
        'Memory grid. Arrows move or rotate, space drops, G purges, P pauses.',
    );
    const g = board.getContext('2d');
    const side = node('div', 'ah-stack-side');
    const score = node('strong', '');
    const rows = node('small', '');
    const next = node('pre', '');
    const status = node('div', '');
    status.setAttribute('role', 'status');
    let game = createStack(),
        paused = true,
        started = false,
        clock = 0;
    const toggle = btn('Start', () => {
        if (game.state.over) {
            game = createStack();
            clock = 0;
            paused = true;
        }
        paused = !paused;
        started = true;
        render();
    });
    const purge = btn('Purge', () => input('purge'));
    side.append(
        node('small', '', 'HEAP / 09'),
        node('h2', '', 'Stack Panic'),
        score,
        rows,
        node('small', '', 'NEXT'),
        next,
        status,
        toggle,
        purge,
        node('p', '', 'Fill rows to free memory. Clear four to purge the bottom row.'),
        node('p', '', '← → move · ↑ rotate · ↓ step · Space drop · P pause · G purge'),
    );
    const controls = node('div', 'ah-stack-keys');
    for (const [key, label] of [
        ['left', '←'],
        ['rotate', '↻'],
        ['right', '→'],
        ['down', '↓'],
        ['drop', 'Drop'],
    ]) {
        const b = btn(label, () => input(key));
        b.setAttribute('aria-label', key);
        controls.append(b);
    }
    box.append(board, side, controls);
    stage.append(box);
    function input(key) {
        if (paused || game.state.over) return;
        game.act(key);
        if (key === 'drop' || key === 'down') clock = 0;
        render();
    }
    on(dialog, 'keydown', (e) => {
        if (e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
        const key = {
            ArrowLeft: 'left',
            ArrowRight: 'right',
            ArrowUp: 'rotate',
            ArrowDown: 'down',
            ' ': 'drop',
            g: 'purge',
            p: 'pause',
        }[e.key];
        if (!key) return;
        if (key === 'drop' && (paused || game.state.over || e.target.closest('.ah-top'))) return;
        e.preventDefault();
        if (e.repeat && !['left', 'right', 'down'].includes(key)) return;
        if (key === 'pause') toggle.click();
        else input(key);
    });
    on(document, 'visibilitychange', () => {
        if (document.hidden && !paused && !game.state.over) toggle.click();
    });
    function render() {
        const s = game.state;
        function tile(x, y, k, ghost = false) {
            const color = palette[k];
            g.fillStyle = color + (ghost ? '22' : '');
            g.fillRect(x * 48 + 2, y * 48 + 2, 44, 44);
            g.strokeStyle = ghost ? color : '#071425';
            g.lineWidth = 2;
            g.strokeRect(x * 48 + 6, y * 48 + 6, 36, 36);
            if (!ghost) {
                g.fillStyle = '#081129';
                g.fillRect(x * 48 + 12, y * 48 + 12, 6, 6);
            }
        }
        g.fillStyle = '#06141d';
        g.fillRect(0, 0, 432, 720);
        s.board.forEach((row, y) =>
            row.forEach((val, x) => {
                g.fillStyle = '#26515a';
                g.fillRect(x * 48 + 23, y * 48 + 23, 3, 3);
                if (val) tile(x, y, val - 1);
            }),
        );
        if (!s.over) {
            const floor = game.floor();
            for (const [x, y] of s.cells) tile(s.x + x, floor + y, s.kind, true);
            for (const [x, y] of s.cells) tile(s.x + x, s.y + y, s.kind);
        }
        score.textContent = String(s.score).padStart(6, '0');
        rows.textContent = s.rows + ' ROWS   /   ' + s.charge + ' OF 4';
        next.style.color = palette[s.next];
        next.textContent = shapes[s.next]
            .replaceAll('/', '\n')
            .replaceAll('#', '■ ')
            .replaceAll('.', '  ');
        const label = s.over ? 'Out of memory' : !started ? 'Ready' : paused ? 'Paused' : 'Running';
        if (status.textContent !== label) status.textContent = label;
        toggle.textContent = s.over ? 'Reboot' : !started ? 'Start' : paused ? 'Resume' : 'Pause';
        purge.disabled = paused || s.over || !game.canPurge();
    }
    render();
    animate((_, dt) => {
        if (paused || game.state.over) return;
        clock += dt;
        if (clock >= Math.max(0.16, 0.84 - game.state.rows * 0.035)) input('down');
    }, true);
}
