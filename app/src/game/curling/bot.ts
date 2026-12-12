/**
 * The bot's throw in „Кърлинг“: it tries throws (draws to spots in the house, guards, take-outs of the player's
 * stones) on a headless sheet, keeps the one whose result is worth most, then its hand strays a little (by level).
 */
import { LEVELS, nextRandom, value } from './rules';
import { HOUSE, SHEET, playOut, speedFor, type Stone, type Throw } from './sheet';

const MID = (SHEET.left + SHEET.right) / 2;

/** The throw whose straight line passes (x, y) – a start for draws and take-outs. */
function towards(x: number, y: number, speed: number, turn: number): Throw {
    return { angle: Math.atan2(x - MID, SHEET.hack - y), speed, turn };
}

export function botThrow(stones: Stone[], level: string, seed: number): { throw: Throw; seed: number } {
    const lv = LEVELS[level] ?? LEVELS.easy;
    let s = seed;
    const rand = () => {
        const r = nextRandom(s);
        s = r.seed;
        return r.value;
    };
    const tries: Throw[] = [];
    for (let k = 0; k < lv.tries; k++) {
        const turn = rand() < 0.5 ? -1 : 1;
        const kind = rand();
        const target = stones.filter((st) => st.team === 'player');
        if (kind < 0.25 && target.length) {
            const t = target[Math.floor(rand() * target.length)];
            tries.push(towards(t.x - turn * 4, t.y, speedFor(SHEET.hack - t.y) * (1.25 + rand() * 0.25), turn));
        } else if (kind < 0.35) {
            // a guard in front of the house
            const y = HOUSE.y + 90 + rand() * 50;
            tries.push(towards(MID + (rand() - 0.5) * 50, y, speedFor(SHEET.hack - y), turn));
        } else {
            // a draw into the house
            const x = HOUSE.x + (rand() - 0.5) * 70;
            const y = HOUSE.y + (rand() - 0.5) * 70;
            tries.push(towards(x - turn * 16, y, speedFor(SHEET.hack - y), turn));
        }
    }
    let best = tries[0];
    let bestValue = -Infinity;
    for (const t of tries) {
        const v = value(playOut(stones, 'bot', t), 'bot');
        if (v > bestValue) {
            bestValue = v;
            best = t;
        }
    }
    const thrown = { angle: best.angle + (rand() - 0.5) * 2 * lv.aimError, speed: best.speed + (rand() - 0.5) * 2 * lv.weightError, turn: best.turn };
    return { throw: thrown, seed: s };
}
