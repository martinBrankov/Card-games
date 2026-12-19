/**
 * „Снукър“ against Георги: the balls, their values, the ball „on“ and what a shot means. Pure.
 *
 * Balls are numbers: 0 = the cue ball, 1–15 = the reds (a frame uses the first `reds` of them), 16–21 = the
 * colours yellow, green, brown, blue, pink, black (2–7 points).
 */
import type { CueShotResult } from '../cue-kit/table';

export type Player = 'player' | 'bot';
export type Colour = 'yellow' | 'green' | 'brown' | 'blue' | 'pink' | 'black';
/** What must be hit first and potted: a red, any colour (after a red; the one hit first counts as nominated), or one colour (the clearance). */
export type On = 'red' | 'colour' | Colour;
export type FoulReason = 'inOff' | 'noHit' | 'wrongFirst' | 'wrongPot';
export type ShotResult = CueShotResult;

export const COLOURS: readonly Colour[] = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];
export const VALUE: Record<Colour, number> = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };
export const COLOUR_ID: Record<Colour, number> = { yellow: 16, green: 17, brown: 18, blue: 19, pink: 20, black: 21 };
export const MAX_REDS = 15;
/** The smallest penalty for a foul. */
export const MIN_PENALTY = 4;

/** A frame's settings by menu level: how many reds and how well Георги plays. */
export const LEVELS: Record<string, { reds: number; bot: 'easy' | 'medium' | 'hard' }> = {
    easy: { reds: 6, bot: 'easy' },
    medium: { reds: 6, bot: 'medium' },
    hard: { reds: 6, bot: 'hard' },
    full: { reds: 15, bot: 'medium' },
};

export const levelOf = (level: string) => LEVELS[level] ?? LEVELS.medium;
export const other = (p: Player): Player => (p === 'player' ? 'bot' : 'player');
export const isRed = (ball: number): boolean => ball >= 1 && ball <= MAX_REDS;
export const colourOf = (ball: number): Colour | null => COLOURS[ball - COLOUR_ID.yellow] ?? null;
export const valueOf = (ball: number): number => (isRed(ball) ? 1 : (colourOf(ball) ? VALUE[colourOf(ball) as Colour] : 0));
export const redIds = (count: number): number[] => Array.from({ length: Math.min(MAX_REDS, count) }, (_, i) => i + 1);

/** The lowest colour still on the table (the next one in the clearance), or null. */
export function lowestColour(onTable: readonly number[]): Colour | null {
    return COLOURS.find((c) => onTable.includes(COLOUR_ID[c])) ?? null;
}

/** Whether `ball` is on, for a shot whose ball on is `on` (`nominated` = the colour hit first when any colour may be played). */
export function isOn(ball: number, on: On, nominated: Colour | null): boolean {
    if (on === 'red') return isRed(ball);
    if (on === 'colour') return nominated !== null && colourOf(ball) === nominated;
    return colourOf(ball) === on;
}

/** What a shot is worth: a foul and its penalty (to the other player), or the points of the balls on that fell. */
export interface Verdict {
    foul: FoulReason | null;
    penalty: number;
    points: number;
    /** With any colour on: the colour hit first. */
    nominated: Colour | null;
}

/** Judges a shot played with `on` as the ball on. */
export function judge(on: On, result: ShotResult): Verdict {
    const first = result.firstHit;
    const firstColour = first === null ? null : colourOf(first);
    const nominated = on === 'colour' ? firstColour : null;
    let foul: FoulReason | null = null;
    if (result.scratch) foul = 'inOff';
    else if (first === null) foul = 'noHit';
    else if (!isOn(first, on, nominated)) foul = 'wrongFirst';
    else if (result.pocketed.some((ball) => !isOn(ball, on, nominated))) foul = 'wrongPot';
    if (foul) {
        const onValue = on === 'red' ? 1 : on === 'colour' ? (nominated ? VALUE[nominated] : 0) : VALUE[on];
        const penalty = Math.max(MIN_PENALTY, onValue, first === null ? 0 : valueOf(first), ...result.pocketed.map(valueOf));
        return { foul, penalty, points: 0, nominated };
    }
    const points = result.pocketed.reduce((sum, ball) => sum + valueOf(ball), 0);
    return { foul: null, penalty: 0, points, nominated };
}

/** Points still on the table for a player on `on`: each red with a black after it, then the colours. */
export function remaining(onTable: readonly number[], on: On): number {
    const reds = onTable.filter(isRed).length;
    const colours = COLOURS.filter((c) => onTable.includes(COLOUR_ID[c])).reduce((sum, c) => sum + VALUE[c], 0);
    // a red potted already, its colour still to come
    const pending = on === 'colour' ? VALUE.black : 0;
    return reds * (1 + VALUE.black) + pending + colours;
}
