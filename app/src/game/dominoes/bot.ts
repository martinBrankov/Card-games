/** Георги at „Домино“: a move from his hand, by level. Pure. */
import { endsOf, isDouble, legalMoves, pips, place, tileOf, type End, type Placed, type Tile } from './rules';

export interface BotView {
    hand: readonly Tile[];
    line: readonly Placed[];
    /** Numbers the player could not match lately (he drew or passed on them). */
    playerLacks: readonly number[];
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length) % list.length];

/**
 * easy: any legal tile; medium: the heaviest (fewer points left if the round is lost); hard: weight,
 * doubles early, ends he can follow himself and ends the player lacks.
 */
export function botMove(view: BotView, level: string, random: () => number): { id: string; end: End } | null {
    const moves = legalMoves(view.hand, view.line);
    if (!moves.length) return null;
    if (level === 'easy') return pick(moves, random);
    const value = (m: { id: string; end: End }) => {
        const tile = tileOf(m.id);
        let v = pips(tile);
        if (level !== 'hard') return v;
        if (isDouble(tile)) v += 3;
        const ends = endsOf(place(view.line, tile, m.end)) ?? [0, 0];
        const rest = view.hand.filter((t) => !(t.a === tile.a && t.b === tile.b));
        for (const n of new Set(ends)) {
            v += 2 * rest.filter((t) => t.a === n || t.b === n).length;
            if (view.playerLacks.includes(n)) v += 5;
        }
        return v;
    };
    const best = Math.max(...moves.map(value));
    return pick(
        moves.filter((m) => value(m) === best),
        random,
    );
}
