import type { Side } from './rules';

export type EstatesResult = 'won' | 'lost' | 'draw';

export interface EstatesContext {
    level: string;
    money: Record<Side, number>;
    at: Record<Side, number>;
    owners: (Side | null)[];
    houses: number[];
    turn: Side;
    /** Who began: a round ends when the turn comes back to them. */
    first: Side;
    /** roll: before the dice; buy: on a free town, deciding. */
    phase: 'roll' | 'buy';
    dice: [number, number] | null;
    /** Taxes and customs paid in, paid out at the fair. */
    pot: number;
    round: number;
    /** The order of the „Късмет“ cards still to come. */
    deck: number[];
    result: EstatesResult | null;
    reason: 'bankrupt' | 'rounds' | null;
    botDelay: number;
    random: () => number;
}

export type EstatesEvent =
    | { type: 'ROLL'; dice: [number, number] }
    | { type: 'BUY' }
    | { type: 'SKIP' }
    | { type: 'BUILD'; space: number }
    | { type: 'NEW_GAME'; level: string };

export type EstatesEmitted =
    | { type: 'started'; level: string }
    | { type: 'rolled'; side: Side; dice: [number, number]; from: number; to: number }
    | { type: 'passedStart'; side: Side; amount: number }
    | { type: 'offer'; side: Side; space: number; price: number }
    | { type: 'bought'; side: Side; space: number; price: number }
    | { type: 'paid'; side: Side; to: Side | 'bank' | 'pot'; amount: number; why: 'rent' | 'tax' | 'customs' | 'card'; space: number }
    | { type: 'collected'; side: Side; amount: number; why: 'fair' | 'card' }
    | { type: 'card'; side: Side; card: number; to: number }
    | { type: 'built'; side: Side; space: number; houses: number }
    | { type: 'sold'; side: Side; space: number; house: boolean }
    | { type: 'turnOver'; side: Side; round: number }
    | { type: 'over'; result: EstatesResult; reason: 'bankrupt' | 'rounds' }
    | { type: 'denied' };

export type EstatesPhase = 'playerRoll' | 'playerBuy' | 'botTurn' | 'over';
