import { deckCards, shuffle, type CardData, type DeckKind } from '../../components';

/** Pure baccarat (Punto Banco) math: points, drawing, winner, payouts. Money is in hundredths of a chip. */

export type BetSide = 'player' | 'banker' | 'tie';
export type Winner = BetSide;

export const BET_SIDES: readonly BetSide[] = ['player', 'banker', 'tie'];

export interface BaccaratRules {
    /** In whole chips. */
    startingChips: number;
    minBet: number;
    betStep: number;
    maxBet: number;
    decks: number;
    /** A new shuffled shoe is made before a deal when fewer cards are left. */
    reshuffleBelow: number;
    /** Pacing in ms. */
    dealDelay: number;
    resultDelay: number;
    clearDelay: number;
}

export const DEFAULT_RULES: BaccaratRules = {
    startingChips: 200,
    minBet: 10,
    betStep: 10,
    maxBet: 100,
    decks: 8,
    reshuffleBelow: 6,
    dealDelay: 650,
    resultDelay: 1400,
    clearDelay: 500,
};

/** Hundredths in a chip. */
export const CENTS = 100;

/** Net winnings per chip staked, as [numerator, denominator]: Player 1:1, Banker 0.95:1, Tie 8:1. */
export const NET_ODDS: Record<BetSide, readonly [number, number]> = { player: [1, 1], banker: [95, 100], tie: [8, 1] };

/** Baccarat is played with full 52-card decks. */
export const BACCARAT_DECK: DeckKind = 'full';

/** Ace 1, 2–9 as printed, 10/J/Q/K 0. */
export function cardValue(card: CardData): number {
    if (card.rank === 'A') return 1;
    if (card.rank === '10' || card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 0;
    return Number(card.rank);
}

/** The last digit of the sum. */
export function handTotal(cards: readonly CardData[]): number {
    return cards.reduce((sum, card) => sum + cardValue(card), 0) % 10;
}

/** A starting hand of 8 or 9 ends the drawing. */
export function isNatural(cards: readonly CardData[]): boolean {
    return cards.length === 2 && handTotal(cards) >= 8;
}

/** Player draws on 0–5, stands on 6–7. */
export function playerDraws(playerTotal: number): boolean {
    return playerTotal <= 5;
}

/** Banker's rule: `playerThird` is the value of the Player's third card, null when the Player stood. */
export function bankerDraws(bankerTotal: number, playerThird: number | null): boolean {
    if (playerThird === null) return bankerTotal <= 5;
    switch (bankerTotal) {
        case 0:
        case 1:
        case 2:
            return true;
        case 3:
            return playerThird !== 8;
        case 4:
            return playerThird >= 2 && playerThird <= 7;
        case 5:
            return playerThird >= 4 && playerThird <= 7;
        case 6:
            return playerThird === 6 || playerThird === 7;
        default:
            return false;
    }
}

export function decideWinner(playerTotal: number, bankerTotal: number): Winner {
    if (playerTotal === bankerTotal) return 'tie';
    return playerTotal > bankerTotal ? 'player' : 'banker';
}

/** What goes back for a stake (hundredths): stake + winnings; the whole stake on a tie for Player / Banker; 0 when lost. */
export function payoutFor(choice: BetSide, winner: Winner, stake: number): number {
    if (choice === winner) {
        const [num, den] = NET_ODDS[choice];
        return stake + Math.floor((stake * num) / den);
    }
    return winner === 'tie' ? stake : 0;
}

/** Largest allowed bet in whole chips (on the step, up to the limit and the balance); 0 when none is allowed. */
export function maxBetFor(balance: number, rules: BaccaratRules): number {
    const limit = Math.min(rules.maxBet, Math.floor(balance / CENTS));
    if (limit < rules.minBet) return 0;
    return rules.minBet + Math.floor((limit - rules.minBet) / rules.betStep) * rules.betStep;
}

export function isValidBet(amount: number, balance: number, rules: BaccaratRules): boolean {
    return Number.isInteger(amount) && (amount - rules.minBet) % rules.betStep === 0 && amount >= rules.minBet && amount <= maxBetFor(balance, rules);
}

/** `decks` full decks, shuffled. Cards are dealt from the end. */
export function newShoe(decks: number, random: () => number = Math.random): CardData[] {
    return shuffle(Array.from({ length: decks }, () => deckCards(BACCARAT_DECK)).flat(), random);
}
