/** Tabla logic: rules checks and whole matches (the player moves at random, takes / drops doubles at random). Run with `node tools/check/logic.mjs tabla`. */
import { TablaLogic } from '../../../src/game/tabla/TablaLogic';
import { createContext, endTurn, movesNow, reachFrom, step } from '../../../src/game/tabla/moves';
import { applyStep, diceToPlay, initialPosition, legalPlays, nextSteps, singleMoves, winner, winKind, type Position, type Variant, type Side, type Step } from '../../../src/game/tabla/rules';
import type { TablaEmitted } from '../../../src/game/tabla/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const empty = (): Position => ({ points: Array(26).fill(0), bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } });

// ---- rules
{
    const tapa = initialPosition('tapa');
    check('Tapa starts at opposite ends', tapa.points[24] === 15 && tapa.points[1] === -15);
    const p = { ...tapa, points: empty().points };
    p.points[10] = 1;
    p.points[8] = -1;
    p.points[6] = -1;
    const pin = applyStep(p,'w',singleMoves(p,'w',2)[0]);
    check('pin instead of hit', pin.pinned?.[8] === -1 && pin.bar.b === 0 && !singleMoves(pin,'b',2).length);
    const free = applyStep(pin,'w',singleMoves(pin,'w',1)[0]);
    check('last checker releases pin', free.points[8] === -1 && !free.pinned?.[8]);
    const d = initialPosition('dilbara');
    check('Dilbara uses opposite corners', d.points[24] === 15 && d.points[12] === -15);
    const block = { ...d, points: empty().points };
    block.points[1] = -1;
    block.points[23] = 1;
    check('black crosses 1 to 24 and cannot hit', singleMoves(block,'b',1)[0].to === 24 && !singleMoves(block,'b',2).length);
    block.points[1] = 0;
    block.points[13] = -1;
    check('black bears off at 13', singleMoves(block,'b',1)[0].to === 'off');
    const ctx = createContext({rules:{variant:'dilbara'}});
    const rolled = { ...ctx, dice: [2,2] as [number,number], done: legalPlays(d,'w',[2,2,2,2])[0] };
    const again = endTurn({...rolled, rolls:4}).context;
    check('ascending doubles only after three rolls', endTurn({...rolled,rolls:3}).context.turn === 'b' && again.turn === 'w' && again.dice?.join() === '3,3');
    check('partial double ends series', endTurn({...rolled, rolls:4, done:rolled.done.slice(1)}).context.turn === 'b');
}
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

// ---- where a picked checker goes (the marks of the board)
{
    const at = (dice: [number, number]) => ({ ...createContext({ random: () => 0.5 }), dice });
    const show = (r: ReturnType<typeof reachFrom>) => r.map((x) => `${x.to}${x.open ? '' : '!'}:${x.dice.join('+')}`).sort().join(' ');
    const opening = at([3, 5]);
    check('3-5 from 13: each die and both together', show(reachFrom(opening, 13)) === '10:3 5:3+5 8:5', show(reachFrom(opening, 13)));
    const back = reachFrom(opening, 24);
    check('3-5 from 24: 19 is held by 5 black (red, not playable), 21 and on to 16 open', show(back) === '16:3+5 19!:5 21:3', show(back));
    check('the red place has no steps', back.find((r) => r.to === 19)!.steps.length === 0);
    for (const dice of [[5, 2], [2, 5]] as [number, number][]) {
        const start = at(dice);
        const marks = reachFrom(start, 24);
        check('only 2 starts, 17 blocked: red 2+5', show(marks) === '17!:2+5 19!:5 22:2' && marks.find(r => r.to === 17)?.steps.length === 0, show(marks));
        start.position.points[17] = 0;
        check('only 2 starts, 17 open: playable 2+5', show(reachFrom(start, 24)) === '17:2+5 19!:5 22:2');
        start.position.points[22] = -2;
        check('neither die starts: no sum', show(reachFrom(start, 24)) === '19!:5 22!:2');
    }
    const moved = step(opening, 13, 10).context;
    check('after one die only the other one is shown', show(reachFrom(moved, 8)) === '3:5' && show(reachFrom(moved, 10)) === '5:5', `${show(reachFrom(moved, 8))} | ${show(reachFrom(moved, 10))}`);
    const doubles = at([2, 2]);
    check('a double: 2, 2+2, three and four times', show(reachFrom(doubles, 13)) === '11:2 5:2+2+2+2 7:2+2+2 9:2+2', show(reachFrom(doubles, 13)));
    const both = reachFrom(opening, 13).find((r) => r.to === 5)!;
    let c = opening;
    for (const s of both.steps) c = step(c, s.from, s.to).context;
    check('the steps of 3+5 play the whole roll', c.done.length === 2 && c.position.points[5] === 1 && c.position.points[13] === 4);
}

// ---- every offered step can be finished, and every legal first step is offered (any order of the dice)
{
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let stuck = 0, missing = 0, positions = 0;
    let pos = initialPosition();
    for (let turn = 0; turn < 400; turn++) {
        const side: Side = turn % 2 ? 'b' : 'w';
        const dice = diceToPlay([1 + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 6)]);
        const plays = legalPlays(pos, side, dice);
        const most = plays[0].length;
        const firsts = nextSteps(pos, side, dice, []);
        for (const play of plays) if (play.length && !firsts.some((s) => s.from === play[0].from && s.to === play[0].to)) missing++;
        // walk random offered steps: there is always a next one until the roll is played
        const done: Step[] = [];
        let p = pos;
        while (done.length < most) {
            const next = nextSteps(pos, side, dice, done);
            if (!next.length) { stuck++; break; }
            const s = next[Math.floor(rnd() * next.length)];
            done.push(s);
            p = applyStep(p, side, s);
        }
        positions++;
        pos = p.off.w + p.off.b > 20 ? initialPosition() : p;
    }
    check(`offered steps always finish the roll and include every legal first step (${positions} rolls)`, stuck === 0 && missing === 0, `stuck ${stuck}, missing ${missing}`);
}

// ---- whole matches
async function playMatch(seed: number, variant: Variant = 'classic') {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const logic = new TablaLogic();
    const events: TablaEmitted[] = [];
    for (const t of ['gameOver', 'matchOver', 'doubled', 'taken', 'moved'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { variant, target: variant === 'classic' ? 5 : 1, doubling: variant === 'classic', botDelay: 0, stepDelay: 0 }, random });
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
    await playMatch(71, 'tapa');
    await playMatch(72, 'dilbara');
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
