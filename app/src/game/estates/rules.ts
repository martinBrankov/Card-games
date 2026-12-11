/**
 * „Игра с имоти“ (an original property-trading race for two) as pure data and functions: 24 spaces round a
 * square – a start, 16 towns in 8 pairs, two „Късмет“ cards, two taxes, a rest, a fair that pays out the
 * pot, customs. Rents grow with the whole pair and with houses (up to 3).
 */

export type Side = 'player' | 'bot';
export const otherSide = (side: Side): Side => (side === 'player' ? 'bot' : 'player');

export type SpaceKind = 'start' | 'town' | 'chance' | 'tax' | 'rest' | 'fair' | 'customs';

export interface Space {
    kind: SpaceKind;
    /** A town's pair (0–7). */
    group?: number;
    price?: number;
}

/** The track, from the start onwards (the names are in the game's config). */
export const SPACES: readonly Space[] = [
    { kind: 'start' },
    { kind: 'town', group: 0, price: 60 },
    { kind: 'chance' },
    { kind: 'town', group: 0, price: 60 },
    { kind: 'town', group: 1, price: 100 },
    { kind: 'tax' },
    { kind: 'rest' },
    { kind: 'town', group: 1, price: 120 },
    { kind: 'town', group: 2, price: 140 },
    { kind: 'town', group: 2, price: 160 },
    { kind: 'chance' },
    { kind: 'town', group: 3, price: 180 },
    { kind: 'fair' },
    { kind: 'town', group: 3, price: 200 },
    { kind: 'town', group: 4, price: 220 },
    { kind: 'town', group: 4, price: 240 },
    { kind: 'tax' },
    { kind: 'town', group: 5, price: 260 },
    { kind: 'customs' },
    { kind: 'town', group: 5, price: 280 },
    { kind: 'town', group: 6, price: 300 },
    { kind: 'town', group: 6, price: 320 },
    { kind: 'town', group: 7, price: 350 },
    { kind: 'town', group: 7, price: 400 },
];

export const START_MONEY = 1500;
export const PASS_START = 200;
export const TAX = 100;
export const CUSTOMS = 50;
export const MAX_HOUSES = 3;
/** Rounds (a turn each) after which the richer one wins. */
export const ROUNDS = 30;
/** Rent × the base for 1, 2, 3 houses. */
const HOUSE_RENT = [5, 15, 35];

export const groupOf = (group: number) => SPACES.flatMap((s, i) => (s.kind === 'town' && s.group === group ? [i] : []));
export const houseCost = (space: number) => Math.round((SPACES[space].price ?? 0) / 20) * 10;

/** The rent of a town: a tenth of its price, double with the whole pair, much more with houses. */
export function rentOf(space: number, owners: readonly (Side | null)[], houses: readonly number[]): number {
    const s = SPACES[space];
    const owner = owners[space];
    if (s.kind !== 'town' || !owner) return 0;
    const base = Math.round((s.price ?? 0) / 10);
    if (houses[space] > 0) return base * HOUSE_RENT[Math.min(houses[space], MAX_HOUSES) - 1];
    return groupOf(s.group ?? 0).every((i) => owners[i] === owner) ? base * 2 : base;
}

/** A town `side` may build on: the whole pair is its own, fewer than 3 houses, built evenly (fewest first). */
export function canBuild(space: number, side: Side, owners: readonly (Side | null)[], houses: readonly number[]): boolean {
    const s = SPACES[space];
    if (s.kind !== 'town' || owners[space] !== side || houses[space] >= MAX_HOUSES) return false;
    const pair = groupOf(s.group ?? 0);
    return pair.every((i) => owners[i] === side) && pair.every((i) => houses[i] >= houses[space]);
}

/** „Късмет“: what each card does (the texts are in the game's config). */
export type Card =
    | { kind: 'money'; amount: number }
    | { kind: 'perHouse'; amount: number }
    | { kind: 'goto'; space: number }
    | { kind: 'back'; steps: number }
    | { kind: 'fromOther'; amount: number };

export const CARDS: readonly Card[] = [
    { kind: 'money', amount: 150 },
    { kind: 'money', amount: -60 },
    { kind: 'perHouse', amount: -40 },
    { kind: 'goto', space: 0 },
    { kind: 'back', steps: 3 },
    { kind: 'fromOther', amount: 50 },
    { kind: 'money', amount: 80 },
    { kind: 'money', amount: -90 },
    { kind: 'goto', space: 12 },
    { kind: 'money', amount: 50 },
];

/** What `side` owns, at the price it cost: money, towns, houses. */
export function worth(money: number, side: Side, owners: readonly (Side | null)[], houses: readonly number[]): number {
    let total = money;
    owners.forEach((o, i) => {
        if (o === side) total += (SPACES[i].price ?? 0) + houses[i] * houseCost(i);
    });
    return total;
}
