import type { CardData } from '../../components';
import { evaluateHand, rankValue } from './rules';
import type { BetKind, BetOption } from './types';

/** The bots' choices. They see their own hand and the options the rules give them, nothing else; luck comes from `random`. */

type Class = 'strong' | 'medium' | 'weak';

/** Two pair or better, or a pair of tens or higher, is strong; any other pair is medium. */
function classify(hand: readonly CardData[]): Class {
    const score = evaluateHand(hand);
    if (score.strength >= 2) return 'strong';
    if (score.category === 'pair') return score.tiebreak[0] >= 10 ? 'strong' : 'medium';
    return 'weak';
}

/** Which kind of bet to make from the offered options. */
export function botBet(hand: readonly CardData[], options: readonly BetOption[], random: () => number): BetKind {
    const has = (kind: BetKind) => options.some((o) => o.kind === kind);
    const strength = classify(hand);
    if (has('check')) {
        const betChance = { strong: 0.9, medium: 0.35, weak: 0.1 }[strength];
        return has('bet') && random() < betChance ? 'bet' : 'check';
    }
    if (strength === 'strong') return has('raise') && random() < 0.5 ? 'raise' : 'call';
    if (strength === 'medium') return 'call';
    return random() < 0.2 ? 'call' : 'fold';
}

/** True when four of the five cards lie in a window of five consecutive ranks (the ace counts high or low). */
function fourToStraight(values: readonly number[]): boolean {
    const low = values.map((v) => (v === 14 ? 1 : v));
    return [values, low].some((vs) => {
        const unique = [...new Set(vs)].sort((a, b) => a - b);
        return unique.length === 4 && unique[3] - unique[0] <= 4;
    });
}

/** Indexes of the cards to swap (at most `maxDraw`): keep what makes the hand, draw to a flush or straight, else keep the two highest. */
export function botDiscard(hand: readonly CardData[], maxDraw = 3): number[] {
    const score = evaluateHand(hand);
    const all = hand.map((_, i) => i);
    if (score.strength >= 4) return []; // straight or better
    const value = (i: number) => rankValue(hand[i]);

    if (score.strength >= 1) {
        // keep every card that is part of a pair / three; swap the rest
        const counts = new Map<number, number>();
        for (const i of all) counts.set(value(i), (counts.get(value(i)) ?? 0) + 1);
        return all.filter((i) => counts.get(value(i)) === 1).slice(0, maxDraw);
    }
    for (const suit of new Set(hand.map((c) => c.suit))) {
        const off = all.filter((i) => hand[i].suit !== suit);
        if (off.length === 1) return off;
    }
    for (const skip of all) {
        const rest = all.filter((i) => i !== skip);
        if (fourToStraight(rest.map(value))) return [skip];
    }
    return [...all].sort((a, b) => value(a) - value(b)).slice(0, 3).slice(0, maxDraw);
}
