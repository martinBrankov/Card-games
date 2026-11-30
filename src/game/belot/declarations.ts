import type { CardData, Rank, Suit } from '../../components';
import { BELOT_RANKS, teamOf, type Seat, type Team } from './rules';

/** Announcements (анонси): sequences of one suit and four of a kind. Pure functions. */

export type DeclarationKind = 'tierce' | 'quarte' | 'quint' | 'carre';

export interface Declaration {
    kind: DeclarationKind;
    points: number;
    /** Cards in a row (3 – 8); 4 for a carré. */
    length: number;
    /** Highest rank, natural order (7 = 0 … A = 7). */
    top: number;
    suit: Suit | null;
    rank: Rank | null;
}

/** Carrés: 7s and 8s don't count. */
const CARRE_POINTS: Partial<Record<Rank, number>> = { J: 200, '9': 150, A: 100, '10': 100, K: 100, Q: 100 };
const SEQUENCE_POINTS = [0, 0, 0, 20, 50, 100];

/** Carrés first; their cards can't also be in a sequence. */
export function findDeclarations(hand: readonly CardData[]): Declaration[] {
    const carres = (Object.keys(CARRE_POINTS) as Rank[])
        .filter((rank) => hand.filter((c) => c.rank === rank).length === 4)
        .map((rank): Declaration => ({ kind: 'carre', points: CARRE_POINTS[rank]!, length: 4, top: BELOT_RANKS.indexOf(rank), suit: null, rank }));
    const used = new Set(carres.map((c) => c.rank));
    const free = hand.filter((c) => !used.has(c.rank));
    return [...carres, ...sequences(free)];
}

function sequences(cards: readonly CardData[]): Declaration[] {
    const found: Declaration[] = [];
    for (const suit of ['C', 'D', 'H', 'S'] as Suit[]) {
        const ranks = cards
            .filter((c) => c.suit === suit)
            .map((c) => BELOT_RANKS.indexOf(c.rank))
            .sort((a, b) => a - b);
        let run: number[] = [];
        for (const r of [...ranks, Infinity]) {
            if (run.length && r === run[run.length - 1] + 1) {
                run.push(r);
                continue;
            }
            if (run.length >= 3) found.push(sequence(suit, run));
            run = [r];
        }
    }
    return found;
}

function sequence(suit: Suit, run: number[]): Declaration {
    const length = run.length;
    const kind: DeclarationKind = length >= 5 ? 'quint' : length === 4 ? 'quarte' : 'tierce';
    return { kind, points: SEQUENCE_POINTS[Math.min(length, 5)], length, top: run[run.length - 1], suit, rank: null };
}

/**
 * Points each team gets for its announcements:
 * - sequences: only the team with the best sequence (longer, then higher) scores its sequences; equal best → none;
 * - carrés: always count.
 */
export function declarationPoints(declarations: Record<Seat, Declaration[]>): Record<Team, number> {
    const points: Record<Team, number> = { us: 0, them: 0 };
    const best: Record<Team, Declaration | null> = { us: null, them: null };
    for (const [seat, list] of Object.entries(declarations) as [Seat, Declaration[]][]) {
        const team = teamOf(seat);
        for (const d of list) {
            if (d.kind === 'carre') points[team] += d.points;
            else if (!best[team] || compareSequences(d, best[team]!) > 0) best[team] = d;
        }
    }
    const order = best.us && best.them ? compareSequences(best.us, best.them) : best.us ? 1 : best.them ? -1 : 0;
    if (order === 0) return points;
    const winner: Team = order > 0 ? 'us' : 'them';
    for (const [seat, list] of Object.entries(declarations) as [Seat, Declaration[]][]) {
        if (teamOf(seat) === winner) points[winner] += list.filter((d) => d.kind !== 'carre').reduce((sum, d) => sum + d.points, 0);
    }
    return points;
}

function compareSequences(a: Declaration, b: Declaration): number {
    return a.length - b.length || a.top - b.top;
}
