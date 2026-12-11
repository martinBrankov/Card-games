import type { CardData } from '../../components';
import type { Choice, MacaoRules, Seat, Table } from './rules';

export interface MacaoContext {
    rules: MacaoRules;
    shuffle: (cards: CardData[]) => CardData[];
    round: number;
    table: Table;
    /** Rounds won by each seat. */
    wins: Record<Seat, number>;
}

/** What the player can do. */
export type MacaoEvent = { type: 'PLAY'; card: CardData; choice?: Choice } | { type: 'DRAW' } | { type: 'PASS' } | { type: 'NEXT_ROUND' };

/** What the logic announces. */
export type MacaoEmitted =
    | { type: 'dealt'; round: number }
    | { type: 'played'; seat: Seat; card: CardData; choice: Choice; left: number }
    | { type: 'drew'; seat: Seat; count: number; stood: boolean; attack: number }
    | { type: 'passed'; seat: Seat }
    | { type: 'won'; seat: Seat; wins: Record<Seat, number> };

export type MacaoPhase = 'playing' | 'roundOver';
