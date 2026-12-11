import type { CardData } from '../../components';
import type { Settlement } from './rules';

export interface CaribbeanContext {
    balance: number;
    ante: number;
    player: CardData[];
    dealer: CardData[];
    last: Settlement | null;
    rounds: number;
}

export type CaribbeanEvent = { type: 'DEAL'; deck: CardData[] } | { type: 'RAISE' } | { type: 'FOLD' } | { type: 'BET_STEP'; step: number } | { type: 'REFILL' };

export type CaribbeanEmitted =
    | { type: 'dealt'; player: CardData[]; dealer: CardData[]; balance: number }
    | { type: 'settled'; settlement: Settlement; raised: boolean; balance: number; ante: number }
    | { type: 'denied' }
    | { type: 'betChanged'; ante: number }
    | { type: 'broke' }
    | { type: 'refilled'; balance: number };

export type CaribbeanPhase = 'betting' | 'deciding' | 'broke';
