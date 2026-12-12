/** „Кърлинг“: the ice (glide, curl both ways, take-outs, out of play), end scoring, the hammer, the bot's search, and whole games. Run with `node tools/check/logic.mjs curling`. */
import { createContext, thrown } from '../../../src/game/curling/moves';
import { botThrow } from '../../../src/game/curling/bot';
import { LEVELS, scoreEnd, inHouse } from '../../../src/game/curling/rules';
import { HOUSE, SHEET, STONE_R, glide, playOut, speedFor, type Stone } from '../../../src/game/curling/sheet';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const MID = (SHEET.left + SHEET.right) / 2;

{
    const v = speedFor(SHEET.hack - HOUSE.y);
    const straight = playOut([], 'player', { angle: 0, speed: v, turn: 0 });
    check('a straight draw weight stops on the button', straight.length === 1 && Math.hypot(straight[0].x - HOUSE.x, straight[0].y - HOUSE.y) < 8, straight.map((s) => `${Math.round(s.x)},${Math.round(s.y)}`).join());
    check('glide and speedFor agree', Math.abs(glide(v) - (SHEET.hack - HOUSE.y)) < 1e-6);
    const right = playOut([], 'player', { angle: 0, speed: v, turn: 1 })[0];
    const left = playOut([], 'player', { angle: 0, speed: v, turn: -1 })[0];
    check('the turn curls it right or left', right.x > MID + 5 && left.x < MID - 5, `${Math.round(right.x - MID)} / ${Math.round(left.x - MID)} px`);
    check('too light: short of the hog line, out', playOut([], 'player', { angle: 0, speed: speedFor(SHEET.hack - SHEET.hog - 30), turn: 0 }).length === 0);
    check('too heavy: through the back, out', playOut([], 'player', { angle: 0, speed: v * 1.5, turn: 0 }).length === 0);
    const guard: Stone[] = [{ x: HOUSE.x, y: HOUSE.y, team: 'bot' }];
    const hit = playOut(guard, 'player', { angle: 0, speed: v * 1.4, turn: 0 });
    check('a heavy stone takes out a stone on the button', !hit.some((s) => s.team === 'bot' && inHouse(s)), hit.map((s) => `${s.team}@${Math.round(s.x)},${Math.round(s.y)}`).join(' '));
}
{
    const at = (d: number, team: 'player' | 'bot', side = 1): Stone => ({ x: HOUSE.x + side * d, y: HOUSE.y, team });
    check('two nearer than theirs score two', JSON.stringify(scoreEnd([at(5, 'player'), at(20, 'player', -1), at(30, 'bot'), at(50, 'player')])) === JSON.stringify({ team: 'player', points: 2 }));
    check('nobody in the house: a blank end', scoreEnd([{ x: HOUSE.x, y: HOUSE.y + 120, team: 'bot' }]).team === null);
    check('a stone touching the edge of the house counts', inHouse(at(HOUSE.rings[0] + STONE_R - 1, 'bot')));
    // the flow: four stones each, then the end; the side that scored throws first next
    let c = { ...createContext({ seed: 3 }) };
    for (let k = 0; k < 7; k++) c = thrown(c, [], true).context;
    check('turns alternate, the player first in end 1', c.thrown.player === 4 && c.thrown.bot === 3 && c.turn === 'bot');
    const s = thrown(c, [at(5, 'bot')], true);
    c = s.context;
    check('the end is scored and the scorer throws first next end', s.events.some((e) => e.type === 'end' && e.team === 'bot' && e.points === 1) && c.end === 1 && c.turn === 'bot' && c.hammer === 'player' && c.stones.length === 0);
}
{
    const t0 = Date.now();
    const b = botThrow([{ x: HOUSE.x + 4, y: HOUSE.y + 6, team: 'player' }], 'hard', 7);
    const after = playOut([{ x: HOUSE.x + 4, y: HOUSE.y + 6, team: 'player' }], 'bot', b.throw);
    const end = scoreEnd(after);
    check('the hard bot answers a stone on the button (it scores or the end is blank)', end.team !== 'player', `${end.team} ${end.points}, ${Date.now() - t0} ms`);
}
for (const level of Object.keys(LEVELS)) {
    // whole games: the player draws to the button (allowing for the curl) with a shaky hand, the bot plays its throws
    let c = createContext({ level, seed: 11 + level.length });
    c = { ...c };
    let seed = 99;
    const t0 = Date.now();
    for (let k = 0; k < 80 && !c.winner; k++) {
        let throwIt;
        if (c.turn === 'bot') throwIt = { stones: playOut(c.stones, 'bot', c.plan ?? botThrow(c.stones, level, c.seed).throw) };
        else {
            seed = (seed * 16807) % 2147483647;
            const r = seed / 2147483647;
            const v = speedFor(SHEET.hack - HOUSE.y) + (r - 0.5) * 24;
            const turn = r < 0.5 ? -1 : 1;
            // aims off the button by the curl it has learnt (about 41 px), with a shaky hand
            const angle = Math.atan2(-turn * 41, SHEET.hack - HOUSE.y) + (r - 0.5) * 0.03;
            throwIt = { stones: playOut(c.stones, 'player', { angle, speed: v, turn }) };
        }
        c = thrown(c, throwIt.stones).context;
    }
    const p = c.ends.reduce((a, e) => a + e[0], 0);
    const b = c.ends.reduce((a, e) => a + e[1], 0);
    check(`${level}: a whole game with the bot ends`, c.winner !== null && c.ends.length >= 4, `${c.winner} ${p} : ${b} in ${c.ends.length} ends, ${Math.round((Date.now() - t0) / 1000)} s`);
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
