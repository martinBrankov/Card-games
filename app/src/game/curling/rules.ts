/**
 * Rules of „Кърлинг“: four ends, four stones a side an end, thrown in turns – the side without the hammer (the
 * last stone) first. After an end the side with the stone nearest the button scores one for each of its stones
 * in the house nearer than the other side's nearest; the side that scored throws first next end (a blank end
 * keeps the hammer). Level = how good the bot is.
 */
import { HOUSE, STONE_R, type Stone, type Team } from './sheet';

export const ENDS = 4;
export const STONES = 4;

export interface Level {
    /** The bot tries this many throws and its hand strays by this much (radians, px/s). */
    tries: number;
    aimError: number;
    weightError: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { tries: 6, aimError: 0.03, weightError: 22 },
    medium: { tries: 16, aimError: 0.015, weightError: 10 },
    hard: { tries: 48, aimError: 0.006, weightError: 4 },
};

const distance = (s: Stone) => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
/** A stone counts when it touches the house. */
export const inHouse = (s: Stone): boolean => distance(s) <= HOUSE.rings[0] + STONE_R;

/** The end's score: who scores and how many (none on a blank end). */
export function scoreEnd(stones: Stone[]): { team: Team | null; points: number } {
    const counted = stones.filter(inHouse).sort((a, b) => distance(a) - distance(b));
    if (!counted.length) return { team: null, points: 0 };
    const team = counted[0].team;
    const theirs = counted.find((s) => s.team !== team);
    const limit = theirs ? distance(theirs) : Infinity;
    return { team, points: counted.filter((s) => s.team === team && distance(s) < limit).length };
}

/** How good a position is for `team` (the bot's choice): its stones near the button, the other side's far. */
export function value(stones: Stone[], team: Team): number {
    const end = scoreEnd(stones);
    let v = end.team === team ? end.points * 100 : end.team ? -end.points * 100 : 0;
    for (const s of stones) {
        if (!inHouse(s)) continue;
        const near = HOUSE.rings[0] + STONE_R - distance(s);
        v += (s.team === team ? 1 : -1) * near * 0.5;
    }
    // stones short of the house in front of it guard
    for (const s of stones) if (s.team === team && !inHouse(s) && Math.abs(s.x - HOUSE.x) < 40 && s.y > HOUSE.y + 70 && s.y < HOUSE.y + 160) v += 8;
    return v;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
