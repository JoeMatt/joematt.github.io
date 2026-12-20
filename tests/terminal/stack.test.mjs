import assert from 'node:assert/strict';
import { createStack } from '../../static-site/terminal/stack.js';

const { state, act, floor } = createStack(() => 0);
assert.equal(floor(), 14);
act('purge');
assert.equal(state.charge, 0);
state.board[14].fill(1);
state.board[14].fill(0, 3, 5);
act('drop');
assert.equal(state.rows, 1);
assert.equal(state.score, 110);
assert.equal(state.charge, 1);
act('rotate');
assert.equal(floor(), 12);
for (let i = 0; i < 10; i++) act('left');
assert.equal(state.x, 0);
for (const row of state.board.slice(-3)) {
    row.fill(1);
    row[0] = 0;
}
act('drop');
assert.equal(state.rows, 4);
assert.equal(state.charge, 4);
state.board[14][1] = 1;
act('purge');
assert.equal(state.charge, 0);
assert.ok(state.board.every((row) => row.every((cell) => cell === 0)));
for (let i = 0; i < 30; i++) act('drop');
assert.ok(state.over);
const score = state.score;
act('drop');
assert.equal(state.score, score);
// Slide underneath a settled block. A purge must never push it into the active piece.
const under = createStack(() => 0);
under.state.charge = 4;
under.state.board[13][2] = 2;
for (let i = 0; i < 14; i++) under.act('down');
under.act('left');
assert.equal(under.canPurge(), false);
under.act('purge');
assert.equal(under.state.charge, 4);
assert.equal(under.state.board[13][2], 2);
under.act('right');
under.act('purge');
assert.equal(under.state.charge, 0);
assert.equal(under.state.board[14][2], 2);
console.log('Stack Panic ALL OK');
