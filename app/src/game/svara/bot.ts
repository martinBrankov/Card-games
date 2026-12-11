import type { CardData } from '../../components';
import { evaluateHand } from './rules';
import type { BetKind, BetOption } from './types';

/** The bots' choices. They see their own three cards and the options the rules give them; luck comes from `random`. */

type Class = 'strong' | 'medium' | 'weak';

/** 27 points or more is strong, 20 or more medium. */
function classify(hand: readonly CardData[]): Class {
    const { points } = evaluateHand(hand);
    return points >= 27 ? 'strong' : points >= 20 ? 'medium' : 'weak';
}

/** Which kind of bet to make from the offered options. */
export function botBet(hand: readonly CardData[], options: readonly BetOption[], random: () => number): BetKind {
    const has = (kind: BetKind) => options.some((o) => o.kind === kind);
    const strength = classify(hand);
    if (has('check')) {
        const betChance = { strong: 0.9, medium: 0.4, weak: 0.12 }[strength];
        return has('bet') && random() < betChance ? 'bet' : 'check';
    }
    if (strength === 'strong') return has('raise') && random() < 0.55 ? 'raise' : 'call';
    if (strength === 'medium') return has('raise') && random() < 0.12 ? 'raise' : random() < 0.8 ? 'call' : 'fold';
    return random() < 0.18 ? 'call' : 'fold';
}
