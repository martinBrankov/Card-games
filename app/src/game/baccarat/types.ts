import type { CardData } from '../../components';
import type { BaccaratRules, BetSide, Winner } from './rules';

/** Where a card goes. */
export type Seat = 'player' | 'banker';

/** Everything the baccarat machine remembers. Money is in hundredths of a chip (integers). */
export interface BaccaratContext {
    rules: BaccaratRules;
    shuffle: (decks: number) => CardData[];
    /** Cards left to deal; the last one is on top. */
    shoe: CardData[];
    player: CardData[];
    banker: CardData[];
    /** Balance in hundredths of a chip. */
    balance: number;
    /** The chosen category (null = nothing chosen yet). */
    choice: BetSide | null;
    /** The stake in whole chips. */
    bet: number;
    /** The stake held for the current round, in hundredths (0 between rounds). */
    staked: number;
    winner: Winner | null;
    /** What went back to the player, in hundredths (stake + winnings, 0 when lost). */
    payout: number;
}

/** What the logic announces, so the game can show it. */
export type BaccaratEmitted =
    | { type: 'shuffled'; shoe: CardData[] }
    | { type: 'betPlaced'; amount: number; balance: number }
    | { type: 'cardDealt'; to: Seat; card: CardData }
    | { type: 'roundSettled'; winner: Winner; choice: BetSide; playerTotal: number; bankerTotal: number; bet: number; payout: number; net: number; balance: number }
    | { type: 'tableCleared' }
    | { type: 'bankrupt' }
    | { type: 'newGame'; balance: number };

/** The result of a rule: the new context and what to announce. */
export interface Step {
    context: BaccaratContext;
    events: BaccaratEmitted[];
}
