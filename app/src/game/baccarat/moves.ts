import type { CardData } from '../../components';
import { CENTS, DEFAULT_RULES, bankerDraws, cardValue, decideWinner, handTotal, isNatural, isValidBet, payoutFor, playerDraws, type BaccaratRules, type BetSide } from './rules';
import type { BaccaratContext, Seat, Step } from './types';

/** The rules of a round as pure functions: each returns a `Step` (new context + what to announce), or reads the context. */

export interface BaccaratInput {
    rules?: Partial<BaccaratRules>;
    /** Makes a shuffled shoe. Tests pass a stacked one. */
    shuffle?: (decks: number) => CardData[];
}

export function createContext(input: BaccaratInput, defaultShuffle: (decks: number) => CardData[]): BaccaratContext {
    const rules = { ...DEFAULT_RULES, ...input.rules };
    return {
        rules,
        shuffle: input.shuffle ?? defaultShuffle,
        shoe: [],
        player: [],
        banker: [],
        balance: rules.startingChips * CENTS,
        choice: null,
        bet: rules.minBet,
        staked: 0,
        winner: null,
        payout: 0,
    };
}

/** Who gets the next card, or null when the round is dealt. Order: Player, Banker, Player, Banker, then the third-card rules. */
export function nextToDraw(ctx: BaccaratContext): Seat | null {
    const { player, banker } = ctx;
    const dealt = player.length + banker.length;
    if (dealt < 4) return dealt % 2 === 0 ? 'player' : 'banker';
    if (isNatural(player) || isNatural(banker)) return null;
    if (player.length === 2) {
        if (playerDraws(handTotal(player))) return 'player';
        return bankerDraws(handTotal(banker), null) ? 'banker' : null;
    }
    if (banker.length === 2) return bankerDraws(handTotal(banker), cardValue(player[2])) ? 'banker' : null;
    return null;
}

export function canDeal(ctx: BaccaratContext): boolean {
    return ctx.choice !== null && isValidBet(ctx.bet, ctx.balance, ctx.rules);
}

export function isBroke(ctx: BaccaratContext): boolean {
    return ctx.balance < ctx.rules.minBet * CENTS;
}

export function setBet(ctx: BaccaratContext, amount: number): BaccaratContext {
    return isValidBet(amount, ctx.balance, ctx.rules) ? { ...ctx, bet: amount } : ctx;
}

export function setChoice(ctx: BaccaratContext, choice: BetSide): BaccaratContext {
    return { ...ctx, choice };
}

/** A new shoe now (announced). */
export function shuffleShoe(ctx: BaccaratContext): Step {
    const shoe = ctx.shuffle(ctx.rules.decks);
    return { context: { ...ctx, shoe }, events: [{ type: 'shuffled', shoe }] };
}

/** Before a deal: a new shoe when fewer than `reshuffleBelow` cards are left. */
export function prepareShoe(ctx: BaccaratContext): Step {
    return ctx.shoe.length < ctx.rules.reshuffleBelow ? shuffleShoe(ctx) : { context: ctx, events: [] };
}

/** The stake leaves the balance, once. */
export function placeBet(ctx: BaccaratContext): Step {
    const staked = ctx.bet * CENTS;
    const balance = ctx.balance - staked;
    return { context: { ...ctx, balance, staked }, events: [{ type: 'betPlaced', amount: ctx.bet, balance }] };
}

/** Top card of the shoe to whoever is next (a fresh shoe if it ran out mid-round). */
export function drawCard(ctx: BaccaratContext): Step {
    const to = nextToDraw(ctx);
    if (!to) return { context: ctx, events: [] };
    const events: Step['events'] = [];
    let shoe = ctx.shoe;
    if (shoe.length === 0) {
        shoe = ctx.shuffle(ctx.rules.decks);
        events.push({ type: 'shuffled', shoe });
    }
    const card = shoe[shoe.length - 1];
    const hands = to === 'player' ? { player: [...ctx.player, card] } : { banker: [...ctx.banker, card] };
    events.push({ type: 'cardDealt', to, card });
    return { context: { ...ctx, ...hands, shoe: shoe.slice(0, -1) }, events };
}

/** The winner, the payout back to the balance. The stake is not held any more. */
export function settleRound(ctx: BaccaratContext): Step {
    const choice = ctx.choice as BetSide;
    const playerTotal = handTotal(ctx.player);
    const bankerTotal = handTotal(ctx.banker);
    const winner = decideWinner(playerTotal, bankerTotal);
    const payout = payoutFor(choice, winner, ctx.staked);
    const balance = ctx.balance + payout;
    return {
        context: { ...ctx, winner, payout, balance, staked: 0 },
        events: [{ type: 'roundSettled', winner, choice, playerTotal, bankerTotal, bet: ctx.bet, payout, net: payout - ctx.bet * CENTS, balance }],
    };
}

/** Cards, result and choice go; the balance stays; the bet starts at the minimum. */
export function clearTable(ctx: BaccaratContext): Step {
    return {
        context: { ...ctx, player: [], banker: [], winner: null, payout: 0, staked: 0, choice: null, bet: ctx.rules.minBet },
        events: [{ type: 'tableCleared' }],
    };
}

/** Full starting balance and a new shoe is made by the machine after this. */
export function resetGame(ctx: BaccaratContext): Step {
    const balance = ctx.rules.startingChips * CENTS;
    return { context: { ...ctx, balance }, events: [{ type: 'newGame', balance }] };
}

