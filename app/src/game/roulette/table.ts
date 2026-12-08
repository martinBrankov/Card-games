/** „Рулетка“: where the spots are on the betting table (px), for the `BetTable`. Pure. */
import type { BetSpot } from '../../components';
import { RED } from './rules';

export const TABLE = { width: 380, height: 168, pad: 8, zero: 26, number: 25, column: 38, row: 32, band: 28 };

const RED_FILL = 0xa8202a;
const BLACK_FILL = 0x141414;
const GREEN_FILL = 0x1a7a3a;

/**
 * The classic layout on its side, for a phone: the zero on the left, the numbers in three rows (3 6 9 … 36
 * on top, 1 4 7 … 34 at the bottom) and twelve columns, „2:1“ at the end of each row, the dozens under
 * them, and the six even-money bets at the bottom.
 */
export function tableSpots(texts: { dozens: string[]; low: string; high: string; even: string; odd: string; red: string; black: string; column: string }): BetSpot[] {
    const { pad, zero, number, column, row, band } = TABLE;
    const left = pad + zero;
    const spots: BetSpot[] = [{ id: 'n0', x: pad, y: pad, width: zero, height: row * 3, label: '0', color: GREEN_FILL }];
    for (let c = 0; c < 12; c++) {
        for (let r = 0; r < 3; r++) {
            const n = c * 3 + (3 - r);
            spots.push({ id: `n${n}`, x: left + c * number, y: pad + r * row, width: number, height: row, label: String(n), color: RED.has(n) ? RED_FILL : BLACK_FILL });
        }
    }
    for (let r = 0; r < 3; r++) spots.push({ id: `col${3 - r}`, x: left + 12 * number, y: pad + r * row, width: column, height: row, label: texts.column, textSize: 11 });
    const dozensY = pad + row * 3;
    texts.dozens.forEach((label, d) => spots.push({ id: `doz${d + 1}`, x: left + d * 4 * number, y: dozensY, width: 4 * number, height: band, label, textSize: 12 }));
    const bottom = dozensY + band;
    const outside: [string, string, number | null][] = [
        ['low', texts.low, null],
        ['even', texts.even, null],
        ['red', texts.red, RED_FILL],
        ['black', texts.black, BLACK_FILL],
        ['odd', texts.odd, null],
        ['high', texts.high, null],
    ];
    outside.forEach(([id, label, color], k) => spots.push({ id, x: left + k * 2 * number, y: bottom, width: 2 * number, height: band, label, color, textSize: 11 }));
    return spots;
}
