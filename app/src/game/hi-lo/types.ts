import type { CardData } from '../../components';
import type { Direction, Outcome } from './rules';

export interface HiLoContext {
    balance: number;
    bet: number;
    card: CardData | null;
    /** The pot of the run (0 = none). */
    pot: number;
    streak: number;
    /** The cards of the run, oldest first. */
    history: CardData[];
    best: number;
}

export type HiLoEvent = { type: 'START'; card: CardData } | { type: 'GUESS'; dir: Direction; next: CardData } | { type: 'CASH' } | { type: 'BET_STEP'; step: number } | { type: 'REFILL' };

export type HiLoEmitted =
    | { type: 'started'; card: CardData; pot: number; balance: number }
    | { type: 'guessed'; dir: Direction; next: CardData; outcome: Outcome; pot: number; streak: number }
    | { type: 'cashed'; pot: number; balance: number; streak: number }
    | { type: 'denied' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type HiLoPhase = 'idle' | 'playing' | 'broke';
