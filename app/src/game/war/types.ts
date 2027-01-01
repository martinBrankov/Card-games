import type { CardData } from '../../components';
import type { Side, WarRules } from './rules';

/** Why a game ended. */
export type EndReason = 'empty' | 'shortage' | 'bothShort' | 'limit';

export interface WarResult {
    /** null = a draw. */
    winner: Side | null;
    reason: EndReason;
}

export type Counts = Record<Side, number>;

/** What the machine remembers. Decks: index 0 is the top card; won cards go to the bottom. */
export interface WarContext {
    rules: WarRules;
    /** Makes a shuffled deck. Tests pass a stacked one. */
    shuffle: () => CardData[];
    /** Test hook: fixed decks instead of dealing from `shuffle`. */
    queues: Record<Side, CardData[]> | null;
    decks: Record<Side, CardData[]>;
    /** The cards in play, in the order they were played (the previous winner leads each pair). */
    stake: CardData[];
    /** null for an ordinary pair, otherwise hidden pairs still to play before the war reveal. */
    downLeft: number | null;
    /** The face-up cards of the current comparison. */
    table: Record<Side, CardData | null>;
    comparisons: number;
    /** Turns won by each side. */
    score: Counts;
    wars: number;
    /** What the last judgement found. */
    verdict: 'none' | 'win' | 'tie' | 'over';
    /** Winner of the last decided comparison, who leads the next pair; after the deal the one who starts. */
    winner: Side | null;
    result: WarResult | null;
}

export type WarPhase = 'ready' | 'tie' | 'busy' | 'over';

export type WarEvent = { type: 'FLIP' } | { type: 'WAR' } | { type: 'NEW_GAME' };

/** Announcements of the logic; the game turns them into component commands. */
export type WarEmitted =
    | { type: 'dealt'; counts: Counts }
    | { type: 'placed'; side: Side; card: CardData; faceDown: boolean; stake: number; counts: Counts }
    | { type: 'revealed'; kind: 'turn' | 'war'; cards: Record<Side, CardData>; hidden: number; stake: number; comparisons: number; counts: Counts }
    | { type: 'tie'; stake: number; rank: string; comparisons: number; counts: Counts }
    | { type: 'collected'; winner: Side; won: number; counts: Counts; score: Counts; wars: number; comparisons: number }
    | { type: 'ended'; result: WarResult; counts: Counts; stake: number; comparisons: number };
