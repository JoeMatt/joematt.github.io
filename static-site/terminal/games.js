// The shared dialog supplies the animation clock, cancellation and controls.
export function strategy({ stage, btn, node, go }) {
    const box = node('div', 'ah-console');
    const board = node('div', 'ah-board');
    const result = node('h2', '', 'Your move');
    const squares = Array(9).fill('');
    const lines = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6],
    ];
    function outcome() {
        for (const [a, b, c] of lines)
            if (squares[a] && squares[a] === squares[b] && squares[b] === squares[c]) return squares[a];
        return squares.includes('') ? null : 'draw';
    }
    function pick(turn) {
        const end = outcome();
        if (end) return { score: { O: 1, X: -1, draw: 0 }[end] };
        let best = -2,
            index;
        for (const i of [4, 0, 2, 6, 8, 1, 3, 5, 7]) {
            if (squares[i]) continue;
            squares[i] = turn;
            const { score } = pick(turn === 'O' ? 'X' : 'O');
            squares[i] = '';
            if (index === undefined || (turn === 'X' ? score < best : score > best)) {
                best = score;
                index = i;
            }
            if (best === (turn === 'O' ? 1 : -1)) break;
        }
        return { index, score: best };
    }
    function play(i) {
        squares[i] = 'X';
        if (!outcome()) squares[pick('O').index] = 'O';
        const end = outcome();
        result.textContent = end
            ? { O: 'Machine wins.', X: 'Unexpected victory!', draw: 'Stalemate. Peace holds.' }[end]
            : 'Your move';
        [...board.children].forEach((b, j) => {
            b.textContent = squares[j];
            b.disabled = !!squares[j] || !!end;
            b.setAttribute('aria-label', 'Square ' + (j + 1) + ' ' + (squares[j] || 'empty'));
        });
    }
    squares.forEach((_, i) => {
        const b = btn('', () => play(i));
        b.setAttribute('aria-label', 'Square ' + (i + 1));
        board.append(b);
    });
    result.setAttribute('aria-live', 'polite');
    box.append(
        node('small', '', 'GAME THEORY / HUMAN X   ·   MACHINE O'),
        result,
        board,
        btn('Reset', () => go('wargames')),
        btn('Negotiate a ceasefire →', () => go('sandwich')),
    );
    stage.append(box);
}

export function arcade({ stage, dialog, btn, node, go, immortal, on, animate }) {
    const box = node('div', 'ah-console ah-arcade');
    const c = node('canvas', '');
    c.width = 480;
    c.height = 320;
    c.setAttribute('aria-label', 'Collect ten cyan packets. Dodge red faults using left and right.');
    const g = c.getContext('2d');
    const title = node('small', '');
    const message = node('p', '', 'Collect 10 packets. Avoid faults. Use ← → or tap a lane.');
    message.setAttribute('aria-live', 'polite');
    let lane = 2,
        score = 0,
        hp = 3,
        playing = false,
        delay = 0,
        items = [];
    const start = btn('Start', () => {
        score = 0;
        hp = 3;
        lane = 2;
        delay = 0;
        items = [];
        playing = true;
        message.textContent = 'Cyan +1   /   Red −1 life';
        start.textContent = 'Restart';
    });
    const god = btn(immortal ? 'God mode on' : 'IDDQD', () => go('iddqd'));
    box.append(
        title,
        c,
        message,
        btn('←', () => move(-1)),
        start,
        btn('→', () => move(1)),
        god,
    );
    stage.append(box);
    function move(d) {
        lane = Math.max(0, Math.min(4, lane + d));
    }
    on(dialog, 'keydown', (e) => {
        if (e.target.tagName === 'SELECT') return;
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            move(e.key === 'ArrowRight' ? 1 : -1);
        }
    });
    on(c, 'pointerdown', (e) => {
        lane = Math.min(4, Math.floor((e.offsetX * 5) / c.clientWidth));
    });
    animate((t, dt) => {
        if (playing) {
            delay -= dt;
            if (delay <= 0) {
                items.push({ x: Math.floor(Math.random() * 5), y: -12, fault: Math.random() < 0.38 });
                delay = 0.64 - score * 0.022;
            }
            for (const item of items) {
                item.y += (135 + score * 8) * dt;
                if (item.x !== lane || item.y < 263 || item.y > 302) continue;
                if (item.fault) {
                    if (!immortal) hp--;
                } else score++;
                item.y = 340;
                if (!hp || score === 10) {
                    playing = false;
                    message.textContent = hp ? 'Cache filled. Try wargames.' : 'Cache miss. Try IDDQD.';
                    start.textContent = 'Play again';
                    break;
                }
            }
            items = items.filter((i) => i.y < 330);
        }
        const status =
            'CACHE DASH  /  ' + score + ' OF 10  /  ' + (immortal ? 'GOD MODE ∞' : '♥'.repeat(hp));
        if (title.textContent !== status) title.textContent = status;
        g.fillStyle = '#01060c';
        g.fillRect(0, 0, 480, 320);
        g.fillStyle = '#13394a';
        for (let x = 0; x <= 480; x += 96) g.fillRect(x, 0, 2, 320);
        for (let j = 0; j < 9; j++) g.fillRect(0, j * 40 + (playing ? (t * 80) % 40 : 0), 480, 1);
        for (const item of items) {
            g.fillStyle = item.fault ? '#ff5874' : '#56fed9';
            g.fillRect(item.x * 96 + 36, item.y - 12, 24, 24);
            g.fillStyle = '#01060c';
            g.fillRect(item.x * 96 + 41, item.y - 2, 14, 4);
            if (!item.fault) g.fillRect(item.x * 96 + 46, item.y - 7, 4, 14);
        }
        g.fillStyle = immortal ? '#ffe29c' : '#f1fff9';
        for (let i = 0; i < 4; i++) g.fillRect(lane * 96 + 44 - 8 * i, 268 + i * 8, 8 + i * 16, 8);
    }, true);
}
