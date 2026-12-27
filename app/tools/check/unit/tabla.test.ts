/** Tabla on the board: one tap moves a checker with several dice, step by step (the rules are in logic/tabla.sim.ts). */
import './dom';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { reachFrom, type Reach } from '../../../src/game/tabla/moves';
import type { TablaLogic } from '../../../src/game/tabla/TablaLogic';
import type { BackgammonBoard, BoardSpot } from '../../../src/components';
import { sleep, startGame, until } from './app';

/** Longer than the pause between two steps. */
const STEP_MS = 450;

interface Parts {
    logic: TablaLogic;
    onSpot(spot: BoardSpot): void;
    onAction(id: string): void;
}

/** A game where it is the player's move with 6 and 5, and a checker that goes on with both dice. */
async function playersMove(t: TestContext) {
    const random = Math.random;
    let throws = 0;
    Math.random = () => (throws++ % 2 ? 0.7 : 0.9);
    const { game } = await startGame('tabla');
    t.after(() => game.destroy());
    const tabla = game as unknown as Parts;
    const is = (tag: 'playerRoll' | 'playerMove') => tabla.logic.snapshot?.hasTag(tag) ?? false;
    await until(() => is('playerRoll') || is('playerMove'), 30_000);
    if (is('playerRoll')) tabla.onAction('ROLL');
    Math.random = random;
    const context = () => tabla.logic.snapshot!.context;
    let from = 0;
    let far: Reach | undefined;
    for (from = 24; from > 0 && !far; from--) far = reachFrom(context(), from).find((r) => r.steps.length === 2);
    assert.ok(is('playerMove') && far, 'no checker goes on with both dice');
    return { game, tabla, context, far, start: from + 1 };
}

test('tabla: a place of both dice is played in two steps, with one tap', async (t) => {
    const { tabla, context, far, start } = await playersMove(t);
    tabla.onSpot(start);
    tabla.onSpot(far.to as number);
    assert.equal(context().done.length, 1, 'the first step at once');
    await sleep(STEP_MS);
    assert.deepEqual(context().done.map((s) => s.to), far.steps.map((s) => s.to));
});

test('tabla: „↶“ and leaving stop the steps that were not played yet', async (t) => {
    const { game, tabla, context, far, start } = await playersMove(t);
    tabla.onSpot(start);
    tabla.onSpot(far.to as number);
    tabla.onAction('UNDO');
    // the same checker again with one die, to where the second step would go on from
    tabla.onSpot(start);
    tabla.onSpot(far.steps[0].to as number);
    await sleep(STEP_MS);
    assert.equal(context().done.length, 1, 'the second step of the move that was taken back was played');
    tabla.onAction('UNDO');
    tabla.onSpot(start);
    tabla.onSpot(far.to as number);
    game.destroy();
    await sleep(STEP_MS); // a step on a destroyed board would throw here
});

test('tabla: checkers on all four outer points clear the wooden joints after resizing', async (t) => {
    const { game } = await startGame('tabla');
    t.after(() => game.destroy());
    const { board } = (game as unknown as { parts: { board: BackgammonBoard } }).parts;
    const points = Array(26).fill(0);
    for (const point of [1, 12, 13, 24]) points[point] = 1;
    board.commands.emit('setPosition', { points, bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } });
    for (const width of [398, 488, 738]) {
        board.commands.emit('setWidth', width);
        const pieces = board.getChildByLabel('checkers')!.children;
        assert.equal(pieces.length, 4);
        for (const piece of pieces) {
            assert.ok(piece.x - piece.width / 2 >= width * 91 / 1440);
            assert.ok(piece.x + piece.width / 2 <= width * 1386 / 1440);
            assert.ok(piece.y - piece.height / 2 >= board.layoutHeight * 59 / 1092 - 0.01);
            assert.ok(piece.y + piece.height / 2 <= board.layoutHeight * 1027 / 1092 + 0.01);
        }
    }
});
