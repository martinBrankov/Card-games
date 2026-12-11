import type { CardData } from '../../components';
import type { HandKind } from './rules';

export interface VideoPokerContext {
    balance: number;
    bet: number;
    deck: CardData[];
    hand: CardData[];
    /** What the dealt / final hand makes. */
    kind: HandKind;
    lastWin: number | null;
    hands: number;
}

export type VideoPokerEvent = { type: 'DEAL'; deck: CardData[] } | { type: 'DRAW'; held: number[] } | { type: 'BET_STEP'; step: number } | { type: 'REFILL' };

export type VideoPokerEmitted =
    | { type: 'dealt'; hand: CardData[]; kind: HandKind; balance: number }
    | { type: 'drawn'; hand: CardData[]; held: number[]; kind: HandKind; win: number; balance: number }
    | { type: 'denied' }
    | { type: 'betChanged'; bet: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type VideoPokerPhase = 'betting' | 'holding' | 'broke';
