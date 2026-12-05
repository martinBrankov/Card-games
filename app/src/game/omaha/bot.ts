import type { CardData } from '../../components';
import { legalMoves } from './moves';
import { categoryOf, evaluate, rankValue } from './rules';
import type { BetAction, OmahaContext } from './types';

/**
 * How good a bot's cards are, 0 – 1. Before the flop: a rule of thumb for the four cards (pairs, aces,
 * cards that work together, suits); after: the made hand, which in Omaha has to be strong to be worth much.
 */
export function strength(hole: readonly CardData[], board: readonly CardData[]): number {
    if (board.length < 3) {
        const values = hole.map(rankValue).sort((x, y) => y - x);
        const suitCounts = new Map<string, number>();
        for (const c of hole) suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
        const doubleSuited = [...suitCounts.values()].filter((n) => n >= 2).length >= 2;
        const suited = [...suitCounts.values()].some((n) => n >= 2);
        const pairs = values.filter((v, i) => i > 0 && v === values[i - 1]).length;
        const span = values[0] - values[3];
        let score = 0.2 + (values[0] + values[1]) / 28 * 0.2 + (values[0] === 14 ? 0.05 : 0);
        score += Math.min(pairs, 2) * 0.07 + (doubleSuited ? 0.08 : suited ? 0.04 : 0) + (span <= 4 ? 0.1 : span <= 6 ? 0.05 : 0);
        return Math.min(0.9, score);
    }
    const category = categoryOf(evaluate(hole, board));
    const table = { high: 0.1, pair: 0.3, twoPair: 0.5, trips: 0.66, straight: 0.8, flush: 0.86, fullHouse: 0.95, quads: 0.99, straightFlush: 1 } as const;
    return table[category];
}

/** The bot's move for `seat` (the context says it is its turn). Pure but for the injected `random`. */
export function chooseAction(c: OmahaContext, seat: number): BetAction {
    const m = legalMoves(c, seat);
    const s = strength(c.hole[seat], c.board);
    const pot = c.committed.reduce((a, b) => a + b, 0);
    const r = c.random();
    const step = c.rules.smallBlind;
    const raiseTo = (fraction: number): BetAction => {
        const size = Math.max(c.minRaise, Math.round((pot * fraction) / step) * step);
        return { type: 'raise', to: Math.min(m.maxRaiseTo, Math.max(m.minRaiseTo, c.currentBet + size)) };
    };

    if (m.toCall === 0) {
        if (m.canRaise && s > 0.6 && r < 0.7) return raiseTo(0.4 + s * 0.4);
        if (m.canRaise && s > 0.35 && r < 0.12) return raiseTo(0.5); // a bluff
        return { type: 'call' };
    }
    const odds = m.toCall / (pot + m.toCall);
    const cheap = m.toCall <= c.rules.bigBlind && c.board.length === 0;
    if (s > 0.8 && m.canRaise && r < 0.5) return raiseTo(0.7);
    if (s > odds + 0.12 || (cheap && s > 0.3)) return { type: 'call' };
    if (s > odds - 0.05 && r < 0.3) return { type: 'call' };
    return { type: 'fold' };
}
