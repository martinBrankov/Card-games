import type { CardData } from '../../components';
import { declarationPoints, type Declaration } from './declarations';
import { TEAMS, isSuitContract, otherTeam, teamOf, trickPoints, type Contract, type Seat, type Team } from './rules';

/** Scoring one hand of Belot. Pure functions. */

export interface ScoringRules {
    lastTrickBonus: number;
    capotBonus: number;
    belotPoints: number;
}

export type HandOutcome = 'made' | 'inside' | 'hanging' | 'doubledWon' | 'doubledLost';

export interface HandScore {
    contract: Contract;
    /** Raw points per team. */
    cards: Record<Team, number>;
    declarations: Record<Team, number>;
    belot: Record<Team, number>;
    capot: Team | null;
    total: Record<Team, number>;
    outcome: HandOutcome;
    /** Raw points each team gets after the inside / hanging / double rules (with any hanging points from before). */
    awarded: Record<Team, number>;
    /** Added to the match. */
    gamePoints: Record<Team, number>;
    /** Raw points left hanging for the next hand. */
    hangingOut: number;
}

export interface HandRecord {
    contract: Contract;
    /** Cards each team took. */
    won: Record<Team, CardData[]>;
    tricks: Record<Team, number>;
    lastTrick: Team;
    declarations: Record<Seat, Declaration[]>;
    /** One entry per Belot announced. */
    belots: Seat[];
    /** Raw points hanging from the previous hand. */
    hangingIn: number;
}

const perTeam = (value: (team: Team) => number): Record<Team, number> => ({ us: value('us'), them: value('them') });

/**
 * - cards (+ last trick) count double in No trumps; announcements only in a suit or All trumps;
 * - the bidding team must have more than the other team, otherwise it is “inside” and the other team
 *   takes everything (Belot stays with its owner); equal → its points hang until the next hand;
 * - after контра / ре-контра the team with more points takes everything × 2 / × 4.
 */
export function scoreHand(record: HandRecord, rules: ScoringRules): HandScore {
    const { contract } = record;
    const noTrumps = contract.bid === 'NT';
    const cards = perTeam((t) => (trickPoints(record.won[t], contract) + (record.lastTrick === t ? rules.lastTrickBonus : 0)) * (noTrumps ? 2 : 1));
    const declarations = noTrumps ? perTeam(() => 0) : declarationPoints(record.declarations);
    const belot = perTeam((t) => (noTrumps ? 0 : record.belots.filter((seat) => teamOf(seat) === t).length * rules.belotPoints));
    const capot = TEAMS.find((t) => record.tricks[otherTeam(t)] === 0) ?? null;
    const total = perTeam((t) => cards[t] + declarations[t] + belot[t] + (capot === t ? rules.capotBonus : 0));

    const bidders = teamOf(contract.bidder);
    const defenders = otherTeam(bidders);
    const all = total.us + total.them;
    let awarded = perTeam(() => 0);
    let outcome: HandOutcome;
    let hangingOut = 0;

    if (contract.multiplier > 1) {
        const winner = total[bidders] > total[defenders] ? bidders : defenders;
        awarded[winner] = all * contract.multiplier;
        outcome = winner === bidders ? 'doubledWon' : 'doubledLost';
    } else if (total[bidders] > total[defenders]) {
        awarded = { ...total };
        outcome = 'made';
    } else if (total[bidders] < total[defenders]) {
        awarded[bidders] = belot[bidders];
        awarded[defenders] = all - belot[bidders];
        outcome = 'inside';
    } else {
        awarded[defenders] = total[defenders];
        hangingOut = total[bidders];
        outcome = 'hanging';
    }

    if (record.hangingIn) awarded[awarded.us > awarded.them ? 'us' : 'them'] += record.hangingIn;
    const gamePoints = perTeam((t) => toGamePoints(awarded[t], contract));
    return { contract, cards, declarations, belot, capot, total, outcome, awarded, gamePoints, hangingOut };
}

/** Raw points → game points: round up from 6 (suit), 5 (No trumps), 4 (All trumps). */
export function toGamePoints(raw: number, contract: Contract): number {
    const roundUpFrom = isSuitContract(contract) ? 6 : contract.bid === 'NT' ? 5 : 4;
    return Math.floor((raw + 10 - roundUpFrom) / 10);
}
