import { TextPlate } from '../../components';
import type { PuzzleKit } from '../puzzle-kit/PuzzleKit';

/**
 * What the games for small children share (Двойки, Форми, Балони): the three ages as levels, the gold
 * star of the counter plate and the time a „Браво!“ stays before the next round starts by itself.
 */

/** The levels of every children's game: the age it is for. */
export const KIDS_LEVELS: Record<string, string> = { easy: 'Малки · 3+', medium: 'Средни · 4+', hard: 'Големи · 5+' };

/** The star picture (shared, `gold/games/kids/star`). */
export const KIDS_STAR = 'kidsStar';

/** How long the „Браво!“ banner stays before a new round comes by itself, ms. */
export const NEXT_ROUND_MS = 2600;

type Create = <T>(type: new (...args: never[]) => T, settings: object) => T;

/** A plate with the gold star and a number (rounds won) – no reading needed. */
export function starPlate(create: Create, kit: PuzzleKit, star: string | null, width = 110): TextPlate {
    return create(TextPlate, {
        width,
        height: 44,
        texts: { text: '0' },
        color: kit.gold.cream,
        fontScale: 0.5,
        align: star ? 'left' : 'center',
        assets: { background: kit.gold.namePlate(), icon: star },
    });
}

/** „★ ★ ☆“ for a banner's big line: `stars` of three. */
export function starLine(stars: number): string {
    return [...'★'.repeat(stars), ...'☆'.repeat(Math.max(0, 3 - stars))].join(' ');
}
