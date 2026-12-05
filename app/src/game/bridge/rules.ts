import { deckCards, shuffle, type CardData, type Rank, type Suit } from '../../components';

/**
 * Pure Bridge math: seats, bidding validation, legal cards, tricks and the duplicate score of one board.
 * No state, no timing. (The Belot model supplies the generic ideas: deck, seat order, tricks; the Bridge rules are here.)
 */

// ---------------------------------------------------------------- seats and sides

/** Clockwise: the deal, the bidding and the play all go north → east → south → west. */
export type Seat = 'north' | 'east' | 'south' | 'west';
export const SEATS: readonly Seat[] = ['north', 'east', 'south', 'west'];

/** `ns` = north + south (you and your partner), `ew` = east + west. */
export type Side = 'ns' | 'ew';

export const sideOf = (seat: Seat): Side => (seat === 'north' || seat === 'south' ? 'ns' : 'ew');
export const otherSide = (side: Side): Side => (side === 'ns' ? 'ew' : 'ns');
export const nextSeat = (seat: Seat, steps = 1): Seat => SEATS[(SEATS.indexOf(seat) + steps) % 4];
export const partnerOf = (seat: Seat): Seat => nextSeat(seat, 2);
/** The four seats starting with `first`, in play order. */
export const seatsFrom = (first: Seat): Seat[] => SEATS.map((_, i) => nextSeat(first, i));

// ---------------------------------------------------------------- the deal: dealer and vulnerability (the 16-board cycle)

export type Vulnerability = 'none' | 'ns' | 'ew' | 'both';

/** Duplicate bridge, boards 1–16 (then it repeats). */
const VULNERABILITY_CYCLE: readonly Vulnerability[] = ['none', 'ns', 'ew', 'both', 'ns', 'ew', 'both', 'none', 'ew', 'both', 'none', 'ns', 'both', 'none', 'ns', 'ew'];

/** Board numbers start at 1; the first dealer is north and moves one seat clockwise each board. */
export const dealerOfBoard = (board: number): Seat => SEATS[(board - 1) % 4];
export const vulnerabilityOfBoard = (board: number): Vulnerability => VULNERABILITY_CYCLE[(board - 1) % 16];
export const isVulnerable = (vul: Vulnerability, side: Side): boolean => vul === 'both' || vul === side;

// ---------------------------------------------------------------- cards

export const BRIDGE_RANKS: readonly Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const rankValue = (card: CardData): number => BRIDGE_RANKS.indexOf(card.rank);

/** Bridge is played with the full 52 cards. */
export function newBridgeDeck(random: () => number = Math.random): CardData[] {
    return shuffle(deckCards('full'), random);
}

export const sameCard = (a: CardData, b: CardData): boolean => a.rank === b.rank && a.suit === b.suit;

export function without(cards: readonly CardData[], card: CardData): CardData[] {
    const i = cards.findIndex((c) => sameCard(c, card));
    return i === -1 ? [...cards] : [...cards.slice(0, i), ...cards.slice(i + 1)];
}

// ---------------------------------------------------------------- bidding

/** Low → high: ♣ < ♦ < ♥ < ♠ < no trumps. */
export type Strain = Suit | 'NT';
export const STRAINS: readonly Strain[] = ['C', 'D', 'H', 'S', 'NT'];
export const LEVELS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

export type Call = { type: 'pass' } | { type: 'bid'; level: number; strain: Strain } | { type: 'double' } | { type: 'redouble' };

export interface CallRecord {
    seat: Seat;
    call: Call;
}

export interface Contract {
    level: number;
    strain: Strain;
    /** The first of the winning side who named this strain. */
    declarer: Seat;
    doubled: 0 | 1 | 2;
}

export const PASS: Call = { type: 'pass' };
export const bidCall = (level: number, strain: Strain): Call => ({ type: 'bid', level, strain });
export const bidRank = (level: number, strain: Strain): number => (level - 1) * 5 + STRAINS.indexOf(strain);

export function callText(call: Call): string {
    return call.type === 'bid' ? `${call.level}${call.strain}` : call.type;
}

/** Who calls next: the dealer opens, then clockwise. */
export const callerAfter = (dealer: Seat, calls: readonly CallRecord[]): Seat => nextSeat(dealer, calls.length);

/** The last real bid (and who made it), skipping passes / doubles. */
export function lastBid(calls: readonly CallRecord[]): (CallRecord & { call: { type: 'bid'; level: number; strain: Strain } }) | null {
    for (let i = calls.length - 1; i >= 0; i--) {
        const c = calls[i];
        if (c.call.type === 'bid') return c as CallRecord & { call: { type: 'bid'; level: number; strain: Strain } };
    }
    return null;
}

/** The last call that is not a pass. */
function lastActive(calls: readonly CallRecord[]): CallRecord | null {
    for (let i = calls.length - 1; i >= 0; i--) if (calls[i].call.type !== 'pass') return calls[i];
    return null;
}

/** Why a call is refused, or null when it is legal. */
export function callError(dealer: Seat, calls: readonly CallRecord[], seat: Seat, call: Call): string | null {
    if (biddingOver(calls)) return 'bidding is over';
    if (callerAfter(dealer, calls) !== seat) return 'not your turn';
    const last = lastActive(calls);
    if (call.type === 'pass') return null;
    if (call.type === 'bid') {
        if (!LEVELS.includes(call.level) || !STRAINS.includes(call.strain)) return 'no such bid';
        const bid = lastBid(calls);
        return bid && bidRank(call.level, call.strain) <= bidRank(bid.call.level, bid.call.strain) ? 'bid too low' : null;
    }
    if (call.type === 'double') {
        return last && last.call.type === 'bid' && sideOf(last.seat) !== sideOf(seat) ? null : 'nothing to double';
    }
    return last && last.call.type === 'double' && sideOf(last.seat) !== sideOf(seat) ? null : 'nothing to redouble';
}

export const isLegalCall = (dealer: Seat, calls: readonly CallRecord[], seat: Seat, call: Call): boolean => callError(dealer, calls, seat, call) === null;

/** Every call `seat` may make now (all 35 bids that are high enough, pass, double, redouble). */
export function legalCalls(dealer: Seat, calls: readonly CallRecord[], seat: Seat): Call[] {
    const all: Call[] = [PASS, { type: 'double' }, { type: 'redouble' }];
    for (const level of LEVELS) for (const strain of STRAINS) all.push(bidCall(level, strain));
    return all.filter((c) => isLegalCall(dealer, calls, seat, c));
}

/** Four passes at the start, or a bid followed by three passes. */
export function biddingOver(calls: readonly CallRecord[]): boolean {
    if (calls.length < 4) return false;
    if (!lastBid(calls)) return true;
    return calls.slice(-3).every((c) => c.call.type === 'pass');
}

export const passedOut = (calls: readonly CallRecord[]): boolean => biddingOver(calls) && !lastBid(calls);

/** The final contract of a finished bidding (null when everybody passed). */
export function contractOf(calls: readonly CallRecord[]): Contract | null {
    const bid = lastBid(calls);
    if (!bid) return null;
    const side = sideOf(bid.seat);
    const declarer = calls.find((c) => c.call.type === 'bid' && sideOf(c.seat) === side && c.call.strain === bid.call.strain)!.seat;
    const after = calls.slice(calls.indexOf(bid) + 1);
    const doubled = after.some((c) => c.call.type === 'redouble') ? 2 : after.some((c) => c.call.type === 'double') ? 1 : 0;
    return { level: bid.call.level, strain: bid.call.strain, declarer, doubled };
}

export const dummyOf = (contract: Contract): Seat => partnerOf(contract.declarer);
/** The player on the declarer's left makes the opening lead. */
export const openingLeader = (contract: Contract): Seat => nextSeat(contract.declarer);
/** Whose hand a seat's cards are chosen from: the declarer plays the dummy's cards too. */
export const controllerOf = (contract: Contract, seat: Seat): Seat => (seat === dummyOf(contract) ? contract.declarer : seat);

// ---------------------------------------------------------------- tricks

export interface Play {
    seat: Seat;
    card: CardData;
}

const trumpOf = (contract: Contract): Suit | null => (contract.strain === 'NT' ? null : contract.strain);

/** Does `card` beat `best` (the card winning so far)? Trumps beat everything, otherwise only a higher card of the led suit. */
export function beats(card: CardData, best: CardData, trump: Suit | null): boolean {
    if (card.suit === best.suit) return rankValue(card) > rankValue(best);
    return trump !== null && card.suit === trump;
}

/** Who is winning the trick so far. */
export function winningPlay(trick: readonly Play[], contract: Contract): Play {
    const trump = trumpOf(contract);
    return trick.reduce((best, play) => (beats(play.card, best.card, trump) ? play : best));
}

/** Follow the led suit if you can; otherwise any card. */
export function legalCards(hand: readonly CardData[], trick: readonly Play[]): CardData[] {
    if (!trick.length) return [...hand];
    const sameSuit = hand.filter((c) => c.suit === trick[0].card.suit);
    return sameSuit.length ? sameSuit : [...hand];
}

// ---------------------------------------------------------------- score (duplicate bridge, one board, from the declarer's view)

export type ScoreLineKind = 'contract' | 'insult' | 'partScore' | 'game' | 'smallSlam' | 'grandSlam' | 'overtricks' | 'undertricks';

export interface ScoreLine {
    kind: ScoreLineKind;
    points: number;
}

export interface BoardScore {
    contract: Contract | null;
    declarerSide: Side | null;
    vulnerable: boolean;
    /** Tricks the declarer's side took, and the tricks it needed (level + 6). */
    tricks: number;
    target: number;
    made: boolean;
    /** Over- (+) or undertricks (−). */
    difference: number;
    lines: ScoreLine[];
    /** Points of the declarer's side (negative when the contract failed). */
    declarerPoints: number;
    /** Signed from North–South's point of view (the number shown to the player). */
    ns: number;
}

const MINOR: readonly Strain[] = ['C', 'D'];
const trickValue = (strain: Strain): number => (MINOR.includes(strain) ? 20 : 30);

/** Points for the contracted tricks before doubling: 20 / 30 per trick, no trumps 40 + 30. */
export function contractTrickPoints(contract: Contract): number {
    return contract.strain === 'NT' ? 40 + 30 * (contract.level - 1) : trickValue(contract.strain) * contract.level;
}

/** Points the defenders get for undertricks (positive number). */
export function undertrickPenalty(down: number, doubled: 0 | 1 | 2, vulnerable: boolean): number {
    if (doubled === 0) return down * (vulnerable ? 100 : 50);
    let total = 0;
    for (let i = 1; i <= down; i++) {
        if (vulnerable) total += i === 1 ? 200 : 300;
        else total += i === 1 ? 100 : i <= 3 ? 200 : 300;
    }
    return total * (doubled === 2 ? 2 : 1);
}

/** The duplicate score of a board: `declarerTricks` = tricks taken by the declaring side. */
export function scoreBoard(contract: Contract | null, declarerTricks: number, vul: Vulnerability): BoardScore {
    if (!contract) {
        return { contract: null, declarerSide: null, vulnerable: false, tricks: 0, target: 0, made: false, difference: 0, lines: [], declarerPoints: 0, ns: 0 };
    }
    const side = sideOf(contract.declarer);
    const vulnerable = isVulnerable(vul, side);
    const target = contract.level + 6;
    const difference = declarerTricks - target;
    const made = difference >= 0;
    const lines: ScoreLine[] = [];
    const mult = contract.doubled === 0 ? 1 : contract.doubled === 1 ? 2 : 4;
    let points: number;

    if (made) {
        const base = contractTrickPoints(contract) * mult;
        lines.push({ kind: 'contract', points: base });
        if (contract.doubled) lines.push({ kind: 'insult', points: contract.doubled === 1 ? 50 : 100 });
        lines.push(base >= 100 ? { kind: 'game', points: vulnerable ? 500 : 300 } : { kind: 'partScore', points: 50 });
        if (contract.level === 6) lines.push({ kind: 'smallSlam', points: vulnerable ? 750 : 500 });
        if (contract.level === 7) lines.push({ kind: 'grandSlam', points: vulnerable ? 1500 : 1000 });
        if (difference > 0) {
            const each = contract.doubled === 0 ? trickValue(contract.strain) : (vulnerable ? 200 : 100) * (contract.doubled === 2 ? 2 : 1);
            lines.push({ kind: 'overtricks', points: each * difference });
        }
        points = lines.reduce((sum, l) => sum + l.points, 0);
    } else {
        const penalty = undertrickPenalty(-difference, contract.doubled, vulnerable);
        lines.push({ kind: 'undertricks', points: penalty });
        points = -penalty;
    }
    return { contract, declarerSide: side, vulnerable, tricks: declarerTricks, target, made, difference, lines, declarerPoints: points, ns: side === 'ns' ? points : -points };
}

// ---------------------------------------------------------------- hand evaluation (used by the bots)

const HCP: Partial<Record<Rank, number>> = { A: 4, K: 3, Q: 2, J: 1 };
export const highCardPoints = (hand: readonly CardData[]): number => hand.reduce((s, c) => s + (HCP[c.rank] ?? 0), 0);
export const suitLength = (hand: readonly CardData[], suit: Suit): number => hand.filter((c) => c.suit === suit).length;
