import { RANKS, SUITS, type CardData } from '../../components';

/** Pure blackjack math: card values, outcomes, payouts. No state, no timing. */

export type Seat = 'player' | 'dealer';

export type Outcome =
    | 'blackjack' // player 21 with two cards, pays extra
    | 'win'
    | 'dealerBust'
    | 'push' // tie, bet returned
    | 'lose'
    | 'bust' // player over 21
    | 'dealerBlackjack';

export interface BlackjackRules {
    startingChips: number;
    minBet: number;
    maxBet: number;
    betStep: number;
    decks: number;
    /** Shuffle a new shoe before a round when fewer cards are left. */
    reshuffleBelow: number;
    /** The dealer draws until reaching this total. */
    dealerStandsOn: number;
    /** Blackjack pays bet × this on top of the bet (1.5 = 3 to 2). */
    blackjackPays: number;
    /** Pacing in ms. */
    dealDelay: number;
    dealerDelay: number;
    resultDelay: number;
    clearDelay: number;
}

export const DEFAULT_RULES: BlackjackRules = {
    startingChips: 1000,
    minBet: 10,
    maxBet: 500,
    betStep: 10,
    decks: 1,
    reshuffleBelow: 15,
    dealerStandsOn: 17,
    blackjackPays: 1.5,
    dealDelay: 380,
    dealerDelay: 650,
    resultDelay: 1400,
    clearDelay: 700,
};

export interface HandValue {
    total: number;
    /** An ace still counts as 11. */
    soft: boolean;
}

const WINNING_OUTCOMES: readonly Outcome[] = ['blackjack', 'win', 'dealerBust'];

/** 2–10 by number, J/Q/K = 10, A = 11 (reduced to 1 by `handValue` when needed). */
export function cardPoints(card: CardData): number {
    if (card.rank === 'A') return 11;
    if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 10;
    return Number(card.rank);
}

export function handValue(cards: readonly CardData[]): HandValue {
    let total = 0;
    let softAces = 0;
    for (const card of cards) {
        total += cardPoints(card);
        if (card.rank === 'A') softAces++;
    }
    while (total > 21 && softAces > 0) {
        total -= 10;
        softAces--;
    }
    return { total, soft: softAces > 0 };
}

export function isBust(cards: readonly CardData[]): boolean {
    return handValue(cards).total > 21;
}

export function isBlackjack(cards: readonly CardData[]): boolean {
    return cards.length === 2 && handValue(cards).total === 21;
}

export function isWin(outcome: Outcome): boolean {
    return WINNING_OUTCOMES.includes(outcome);
}

/** `decks` full decks, shuffled (Fisher–Yates). Cards are dealt from the end. */
export function newShoe(decks: number, random: () => number = Math.random): CardData[] {
    const shoe: CardData[] = [];
    for (let d = 0; d < decks; d++) for (const suit of SUITS) for (const rank of RANKS) shoe.push({ rank, suit });
    for (let i = shoe.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
    }
    return shoe;
}

export function decideOutcome(player: readonly CardData[], dealer: readonly CardData[]): Outcome {
    if (isBust(player)) return 'bust';
    const playerNatural = isBlackjack(player);
    const dealerNatural = isBlackjack(dealer);
    if (playerNatural && dealerNatural) return 'push';
    if (playerNatural) return 'blackjack';
    if (dealerNatural) return 'dealerBlackjack';
    if (isBust(dealer)) return 'dealerBust';
    const difference = handValue(player).total - handValue(dealer).total;
    if (difference > 0) return 'win';
    return difference === 0 ? 'push' : 'lose';
}

/** What goes back to the player: stake + winnings (0 when lost). */
export function payoutFor(outcome: Outcome, bet: number, rules: BlackjackRules): number {
    switch (outcome) {
        case 'blackjack':
            return bet + Math.floor(bet * rules.blackjackPays);
        case 'win':
        case 'dealerBust':
            return bet * 2;
        case 'push':
            return bet;
        default:
            return 0;
    }
}

/** Largest bet the player may place now. */
export function maxBetFor(balance: number, rules: BlackjackRules): number {
    return Math.min(rules.maxBet, balance);
}

export function isValidBet(amount: number, balance: number, rules: BlackjackRules): boolean {
    const onStep = (amount - rules.minBet) % rules.betStep === 0;
    return onStep && amount >= rules.minBet && amount <= maxBetFor(balance, rules);
}
