/** „Начертай пътя“: the pages' data, a reference drawing that gets the ball into the cup on every page within its ink, and pages that need a line. Run with `node tools/check/logic.mjs draw-path`. */
import { Roll, addPiece, newPage, release, type RollResult } from '../../../src/game/draw-path/course';
import { LEVELS, type DrawLevel } from '../../../src/game/draw-path/levels';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

type Line = [number, number][];

const inkOf = (lines: Line[]) => lines.reduce((sum, line) => sum + line.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - line[i][0], y - line[i][1]), 0), 0);

/** Draws the lines, lets the ball go; how it ended and where the ball was. */
export function roll(level: DrawLevel, lines: Line[]): { result: RollResult; x: number; y: number; time: number } {
    const page = newPage(level);
    for (const line of lines) for (let i = 1; i < line.length; i++) addPiece(page.world, { x: line[i - 1][0], y: line[i - 1][1] }, { x: line[i][0], y: line[i][1] });
    release(page, level);
    const watch = new Roll(page);
    let time = 0;
    for (let i = 0; i < 60 * 16; i++) {
        const events = page.world.step(1 / 60);
        time += 1 / 60;
        const result = watch.update(1 / 60, events.sensors);
        if (result) return { result, x: page.ball.x, y: page.ball.y, time };
    }
    return { result: null, x: page.ball.x, y: page.ball.y, time };
}

const GOOD: Line[][] = [
    [[[79, 111], [160, 183]]],
    [[[272, 146], [192, 169]]],
    [[[84, 107], [168, 142]]],
    [[[296, 255], [55, 253]]],
    [[[90, 105], [215, 160]]],
    [[[153, 392], [266, 276]]],
    [[[2, 200], [100, 272]]],
    [[[77, 160], [227, 189]]],
];

for (const [i, level] of LEVELS.entries()) {
    const lines = GOOD[i];
    const ink = inkOf(lines);
    const r = roll(level, lines);
    check(`page ${i + 1} (${level.name}): the reference drawing gets the ball into the cup`, r.result === 'cup', `${r.result} at ${r.x.toFixed(0)},${r.y.toFixed(0)} in ${r.time.toFixed(1)} s`);
    check(`…with ${Math.round(ink)} of ${level.ink} px of ink (≤ 65 %)`, ink <= level.ink * 0.65, `${Math.round((ink / level.ink) * 100)} %`);
    const bare = roll(level, []);
    check(`…and without a line it does not get there`, bare.result !== 'cup', `${bare.result}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
