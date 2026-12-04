import type { CardData } from '../../components';
import { legalMoves } from './moves';
import { categoryOf, evaluate, rankValue } from './rules';
import type { BetAction, HoldemContext } from './types';

/** How good a bot's cards are, 0 – 1. Before the flop: a rule-of-thumb for the two cards; after: the made hand. */
export function strength(hole: readonly CardData[], board: readonly CardData[]): number {
    if (board.length === 0) {
        const [a, b] = hole.map(rankValue).sort((x, y) => y - x);
        const suited = hole[0].suit === hole[1].suit ? 0.06 : 0;
        if (a === b) return 0.5 + (a / 14) * 0.45;
        const connected = a - b <= 2 ? 0.05 : a - b <= 4 ? 0.02 : 0;
        return (a / 14) * 0.4 + (b / 14) * 0.25 + suited + connected;
    }
    const all = [...hole, ...board];
    const category = categoryOf(evaluate(all));
    const table = { high: 0.18, pair: 0.42, twoPair: 0.7, trips: 0.78, straight: 0.86, flush: 0.9, fullHouse: 0.96, quads: 0.99, straightFlush: 1 } as const;
    let value: number = table[category];
    // the board alone already makes this hand: the bot's own cards add nothing
    if (board.length >= 5 && category === categoryOf(evaluate(board))) value *= 0.6;
    // a pair that is not above the board is weak
    if (category === 'pair') {
        const top = Math.max(...board.map(rankValue));
        if (Math.max(...hole.map(rankValue)) < top && hole[0].rank !== hole[1].rank) value = 0.3;
    }
    return value;
}

/** The bot's move for `seat` (the context says it is its turn). Pure but for the injected `random`. */
export function chooseAction(c: HoldemContext, seat: number): BetAction {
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
