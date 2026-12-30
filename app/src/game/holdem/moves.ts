import type { CardData } from '../../components';
import { noneEmpty } from '../base/emptySeats';
import { SEATS, buildPots, categoryOf, evaluate, newDeck, payouts, type HoldemRules, type Street } from './rules';
import type { ActionKind, BetAction, HoldemContext, HoldemEmitted, Settlement, Step } from './types';

/** The rules of a hand as pure functions: each returns a new context and the events to show. */

const NEXT_STREET: Record<Street, Street | null> = { preflop: 'flop', flop: 'turn', turn: 'river', river: null };
const BOARD_CARDS: Record<Street, number> = { preflop: 0, flop: 3, turn: 1, river: 1 };

export function createContext(rules: HoldemRules, random: () => number, empty: boolean[] = noneEmpty(SEATS)): HoldemContext {
    return {
        rules,
        random,
        deck: [],
        hole: Array.from({ length: SEATS }, () => []),
        board: [],
        empty,
        stacks: empty.map((none) => (none ? 0 : rules.startingChips)),
        bets: Array(SEATS).fill(0),
        committed: Array(SEATS).fill(0),
        folded: Array(SEATS).fill(false),
        out: [...empty],
        acted: Array(SEATS).fill(false),
        dealer: SEATS - 1,
        toAct: null,
        currentBet: 0,
        minRaise: rules.bigBlind,
        street: 'preflop',
        hand: 0,
        last: Array(SEATS).fill(null),
    };
}

export const pot = (c: HoldemContext): number => c.committed.reduce((a, b) => a + b, 0);
export const unfolded = (c: HoldemContext): number[] => seatsOf().filter((s) => !c.folded[s]);
export const activeSeats = (c: HoldemContext): number[] => seatsOf().filter((s) => !c.out[s]);
const seatsOf = (): number[] => Array.from({ length: SEATS }, (_, s) => s);

/** The next seat clockwise from `from` that satisfies `ok`. */
function nextSeat(_c: HoldemContext, from: number, ok: (seat: number) => boolean): number | null {
    for (let i = 1; i <= SEATS; i++) {
        const seat = (from + i) % SEATS;
        if (ok(seat)) return seat;
    }
    return null;
}

/** Whoever can still bet: in the hand, not all in. */
const canBet = (c: HoldemContext, seat: number): boolean => !c.out[seat] && !c.folded[seat] && c.stacks[seat] > 0;

function copy(c: HoldemContext): HoldemContext {
    return {
        ...c,
        deck: [...c.deck],
        hole: c.hole.map((h) => [...h]),
        board: [...c.board],
        stacks: [...c.stacks],
        bets: [...c.bets],
        committed: [...c.committed],
        folded: [...c.folded],
        out: [...c.out],
        acted: [...c.acted],
        last: [...c.last],
    };
}

/** Puts chips in front of a seat (never more than it has). Returns what was really put in. */
function put(c: HoldemContext, seat: number, amount: number): number {
    const paid = Math.min(amount, c.stacks[seat]);
    c.stacks[seat] -= paid;
    c.bets[seat] += paid;
    c.committed[seat] += paid;
    return paid;
}

// ---------------------------------------------------------------- a new hand

/** Seats with no chips drop out; the button moves; cards and blinds are dealt. */
export function startHand(context: HoldemContext): Step {
    const c = copy(context);
    const events: HoldemEmitted[] = [];
    c.out = c.out.map((out, s) => out || c.stacks[s] <= 0);
    c.hand += 1;
    c.dealer = nextSeat(c, c.dealer, (s) => !c.out[s]) ?? 0;
    c.deck = newDeck(c.random);
    c.hole = Array.from({ length: SEATS }, () => []);
    c.board = [];
    c.bets = Array(SEATS).fill(0);
    c.committed = Array(SEATS).fill(0);
    c.folded = c.out.map((o) => o);
    c.acted = Array(SEATS).fill(false);
    c.last = Array(SEATS).fill(null);
    c.street = 'preflop';
    c.minRaise = c.rules.bigBlind;
    events.push({ type: 'shuffled', deck: [...c.deck] }, { type: 'handStarted', hand: c.hand, dealer: c.dealer });

    // two cards each, one at a time, starting left of the button
    let order = 0;
    for (let round = 0; round < 2; round++) {
        let seat = c.dealer;
        for (let i = 0; i < activeSeats(c).length; i++) {
            seat = nextSeat(c, seat, (s) => !c.out[s])!;
            const card = c.deck.pop()!;
            c.hole[seat].push(card);
            events.push({ type: 'dealt', to: seat, card, order: order++ });
        }
    }

    // blinds: with two players the button is the small blind
    const headsUp = activeSeats(c).length === 2;
    const small = headsUp ? c.dealer : nextSeat(c, c.dealer, (s) => !c.out[s])!;
    const big = nextSeat(c, small, (s) => !c.out[s])!;
    events.push({ type: 'action', seat: small, kind: 'smallBlind', amount: put(c, small, c.rules.smallBlind) });
    events.push({ type: 'action', seat: big, kind: 'bigBlind', amount: put(c, big, c.rules.bigBlind) });
    c.last[small] = 'smallBlind';
    c.last[big] = 'bigBlind';
    c.currentBet = c.rules.bigBlind;
    c.toAct = firstToAct(c, big);
    return { context: c, events };
}

/** The next seat after `from` that still has to speak (can bet and has not matched the bet / acted). */
function firstToAct(c: HoldemContext, from: number): number | null {
    const bettors = seatsOf().filter((s) => canBet(c, s));
    // only one seat can bet and it already matches: nothing to decide
    if (bettors.length === 1 && c.bets[bettors[0]] >= c.currentBet && unfolded(c).length > 1 && bettors.length < unfolded(c).length) return null;
    if (bettors.length === 0) return null;
    return nextSeat(c, from, (s) => canBet(c, s) && (!c.acted[s] || c.bets[s] < c.currentBet));
}

// ---------------------------------------------------------------- betting

export interface LegalMoves {
    /** Chips to put in to call (0 = check). */
    toCall: number;
    canRaise: boolean;
    /** Raise-to totals (this street) of the smallest and the largest raise (all in). */
    minRaiseTo: number;
    maxRaiseTo: number;
}

export function legalMoves(c: HoldemContext, seat: number): LegalMoves {
    const stack = c.stacks[seat];
    const toCall = Math.min(Math.max(0, c.currentBet - c.bets[seat]), stack);
    const maxRaiseTo = c.bets[seat] + stack;
    const minRaiseTo = Math.min(maxRaiseTo, c.currentBet + c.minRaise);
    return { toCall, canRaise: maxRaiseTo > c.currentBet && stack > toCall, minRaiseTo, maxRaiseTo };
}

/** Is `action` allowed for `seat` now? */
export function isLegal(c: HoldemContext, seat: number, action: BetAction): boolean {
    if (c.toAct !== seat) return false;
    if (action.type !== 'raise') return true;
    const m = legalMoves(c, seat);
    return m.canRaise && Number.isInteger(action.to) && action.to >= m.minRaiseTo && action.to <= m.maxRaiseTo;
}

/** One betting move; then the next seat to act (or null when the street's betting is over). */
export function act(context: HoldemContext, seat: number, action: BetAction): Step {
    if (!isLegal(context, seat, action)) return { context, events: [] };
    const c = copy(context);
    const events: HoldemEmitted[] = [];
    c.acted[seat] = true;

    if (action.type === 'fold') {
        c.folded[seat] = true;
        c.last[seat] = 'fold';
        events.push({ type: 'action', seat, kind: 'fold', amount: c.bets[seat] });
    } else if (action.type === 'call') {
        const paid = put(c, seat, c.currentBet - c.bets[seat]);
        const kind: ActionKind = c.stacks[seat] === 0 && paid > 0 ? 'allIn' : paid === 0 ? 'check' : 'call';
        c.last[seat] = kind;
        events.push({ type: 'action', seat, kind, amount: c.bets[seat] });
    } else {
        const size = action.to - c.currentBet;
        put(c, seat, action.to - c.bets[seat]);
        if (size >= c.minRaise) c.minRaise = size;
        c.currentBet = action.to;
        // a raise gives everybody else another turn
        c.acted = c.acted.map((_, s) => s === seat);
        const kind: ActionKind = c.stacks[seat] === 0 ? 'allIn' : 'raise';
        c.last[seat] = kind;
        events.push({ type: 'action', seat, kind, amount: c.bets[seat] });
    }

    c.toAct = unfolded(c).length <= 1 ? null : firstToAct(c, seat);
    return { context: c, events };
}

// ---------------------------------------------------------------- streets

/** Bets go to the pot and the next street's cards are dealt. */
export function nextStreet(context: HoldemContext): Step {
    const next = NEXT_STREET[context.street];
    if (!next) return { context, events: [] };
    const c = copy(context);
    const events: HoldemEmitted[] = [{ type: 'betsCollected', pot: pot(c) }];
    c.bets = Array(SEATS).fill(0);
    c.acted = Array(SEATS).fill(false);
    c.currentBet = 0;
    c.minRaise = c.rules.bigBlind;
    c.last = c.last.map((l) => (l === 'fold' ? l : null));
    c.street = next;
    c.deck.pop(); // burn
    for (let i = 0; i < BOARD_CARDS[next]; i++) {
        const card = c.deck.pop()!;
        c.board.push(card);
        events.push({ type: 'dealt', to: 'board', card, order: i });
    }
    c.toAct = firstToAct(c, c.dealer);
    return { context: c, events };
}

// ---------------------------------------------------------------- the end of a hand

export const HAND_NAMES: Record<string, string> = {
    high: 'Старша карта',
    pair: 'Чифт',
    twoPair: 'Две двойки',
    trips: 'Тройка',
    straight: 'Стрейт',
    flush: 'Флъш',
    fullHouse: 'Фул',
    quads: 'Каре',
    straightFlush: 'Стрейт флъш',
};

/** Scores of every seat still in the hand (best five of hole + board). */
export function scoresOf(c: HoldemContext): number[] {
    return seatsOf().map((s) => (c.folded[s] ? -1 : evaluate([...c.hole[s], ...c.board])));
}

/** The pot goes to the winner(s): at a showdown by hand, otherwise to the last seat standing. */
export function settle(context: HoldemContext): Step {
    const c = copy(context);
    const events: HoldemEmitted[] = [];
    const left = unfolded(c);
    const showdown = left.length > 1;
    const scores = showdown ? scoresOf(c) : seatsOf().map((s) => (s === left[0] ? 1 : -1));
    if (showdown) events.push({ type: 'showdown', seats: left });
    const won = payouts(buildPots(c.committed, c.folded), scores, c.dealer);
    const winners: Settlement[] = [];
    won.forEach((amount, seat) => {
        if (amount <= 0) return;
        c.stacks[seat] += amount;
        winners.push({ seat, amount, hand: showdown ? HAND_NAMES[categoryOf(scores[seat])] : null });
    });
    c.bets = Array(SEATS).fill(0);
    c.committed = Array(SEATS).fill(0);
    c.toAct = null;
    events.push({ type: 'settled', winners, showdown, stacks: [...c.stacks] });
    return { context: c, events };
}

/** The game is over when the player is broke or every bot is. */
export function gameResult(c: HoldemContext): 'won' | 'lost' | null {
    if (c.rules.lastOneWins && c.stacks.filter((s) => s > 0).length > 1) return null;
    if (c.stacks[0] <= 0) return 'lost';
    if (c.stacks.slice(1).every((s) => s <= 0)) return 'won';
    return null;
}

export type { CardData };
