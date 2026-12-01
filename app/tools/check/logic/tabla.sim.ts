/** Tabla logic: rules checks and whole matches (the player moves at random, takes / drops doubles at random). Run with `node tools/check/logic.mjs tabla`. */
import { TablaLogic } from '../../../src/game/tabla/TablaLogic';
import { movesNow } from '../../../src/game/tabla/moves';
import { applyStep, initialPosition, legalPlays, singleMoves, winKind, type Position, type Side } from '../../../src/game/tabla/rules';
import type { TablaEmitted } from '../../../src/game/tabla/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const empty = (): Position => ({ points: Array(26).fill(0), bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } });

// ---- rules
check('opening 3-1: 16 plays', legalPlays(initialPosition(), 'w', [3, 1]).length === 16);
{
    const p = empty();
    p.bar.w = 1;
    p.points[22] = -2; // 3 blocked
    check('on the bar: must enter first', singleMoves(p, 'w', 3).length === 0 && singleMoves(p, 'w', 1).every((s) => s.from === 'bar'));
}
{
    const p = empty();
    p.points[24] = 1;
    p.points[20] = -1;
    const hit = singleMoves(p, 'w', 4).find((s) => s.to === 20);
    check('hitting a lone checker', !!hit?.hit && applyStep(p, 'w', hit!).bar.b === 1);
}
{
    const p = empty();
    p.points[3] = 1;
    p.points[5] = 1;
    p.off.w = 13;
    check('bear off: bigger die only from the farthest', singleMoves(p, 'w', 6).map((s) => s.from).join() === '5');
}
{
    const p = empty();
    p.points[13] = 1; // 6 then 5 (7 → 2) or 5 then 6 (8 → 2): 2 is blocked, so only one die – the 6
    p.points[2] = -2;
    check('one die only: the bigger one', legalPlays(p, 'w', [6, 5]).every((play) => play.length === 1 && play[0].die === 6));
}
{
    const p = empty();
    p.off.w = 15;
    p.points[22] = -15;
    check('марс ×3 when the loser is still in the winner’s home / on the bar', winKind(p, 'w') === 2 && winKind({ ...p, points: (() => { const q = Array(26).fill(0); q[3] = -15; return q; })() }, 'w') === 3);
}

// ---- whole matches
async function playMatch(seed: number) {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const logic = new TablaLogic();
    const events: TablaEmitted[] = [];
    for (const t of ['gameOver', 'matchOver', 'doubled', 'taken', 'moved'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { botDelay: 0, stepDelay: 0 }, random });
    for (let guard = 0; guard < 20000; guard++) {
        await sleep(0);
        const s = logic.snapshot!;
        if (s.hasTag('matchOver')) break;
        if (s.hasTag('gameOver')) logic.send({ type: 'NEXT_GAME' });
        else if (s.hasTag('playerAnswer')) logic.send({ type: random() < 0.7 ? 'TAKE' : 'DROP' });
        else if (s.hasTag('playerRoll')) logic.send({ type: random() < 0.03 ? 'DOUBLE' : 'ROLL' });
        else if (s.hasTag('playerMove')) {
            const moves = movesNow(s.context);
            if (moves.length) {
                const m = moves[Math.floor(random() * moves.length)];
                logic.send({ type: 'STEP', from: m.from, to: m.to });
            } else logic.send({ type: 'COMMIT' });
        }
    }
    const s = logic.snapshot!;
    const games = events.filter((e) => e.type === 'gameOver') as Extract<TablaEmitted, { type: 'gameOver' }>[];
    const match = events.find((e) => e.type === 'matchOver') as Extract<TablaEmitted, { type: 'matchOver' }> | undefined;
    const counted = games.reduce((a, g) => ({ ...a, [g.result.winner]: a[g.result.winner] + g.result.points }), { w: 0, b: 0 } as Record<Side, number>);
    check(`seed ${seed}: match finished`, !!match && s.hasTag('matchOver'), `games=${games.length} score=${JSON.stringify(s.context.score)} kinds=${games.map((g) => g.result.kind + (g.result.dropped ? 'd' : '') + '×' + g.result.points / g.result.kind).join(' ')} doubles=${events.filter((e) => e.type === 'doubled').length}`);
    check(`seed ${seed}: score adds up`, counted.w === s.context.score.w && counted.b === s.context.score.b);
    logic.destroy();
}

(async () => {
    for (let seed = 1; seed <= 6; seed++) await playMatch(seed * 7919);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
