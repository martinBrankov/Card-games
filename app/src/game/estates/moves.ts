/** „Игра с имоти“ as pure steps: building, a roll and where it lands, buying, paying (selling when short), the end. */
import { CARDS, CUSTOMS, MAX_HOUSES, PASS_START, ROUNDS, SPACES, START_MONEY, TAX, canBuild, groupOf, houseCost, otherSide, rentOf, worth, type Side } from './rules';
import type { EstatesContext, EstatesEmitted } from './types';

export interface Step {
    context: EstatesContext;
    events: EstatesEmitted[];
}

export interface EstatesInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
}

const COUNT = SPACES.length;

function shuffled(random: () => number): number[] {
    const deck = CARDS.map((_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

export function createContext(input: EstatesInput = {}): EstatesContext {
    const random = input.random ?? Math.random;
    return {
        level: input.level ?? 'medium',
        money: { player: START_MONEY, bot: START_MONEY },
        at: { player: 0, bot: 0 },
        owners: SPACES.map(() => null),
        houses: SPACES.map(() => 0),
        turn: 'player',
        first: 'player',
        phase: 'roll',
        dice: null,
        pot: 0,
        round: 1,
        deck: shuffled(random),
        result: null,
        reason: null,
        botDelay: input.botDelay ?? 900,
        random,
    };
}

export function newGame(ctx: EstatesContext, level: string): Step {
    return { context: createContext({ level, botDelay: ctx.botDelay, random: ctx.random }), events: [{ type: 'started', level }] };
}

/** The game is over: a bankrupt side loses, or after the rounds the richer wins. */
function finish(ctx: EstatesContext, reason: 'bankrupt' | 'rounds', loser: Side | null): Step {
    let result: EstatesContext['result'];
    if (loser) result = loser === 'bot' ? 'won' : 'lost';
    else {
        const p = worth(ctx.money.player, 'player', ctx.owners, ctx.houses);
        const b = worth(ctx.money.bot, 'bot', ctx.owners, ctx.houses);
        result = p > b ? 'won' : p < b ? 'lost' : 'draw';
    }
    return { context: { ...ctx, result, reason }, events: [{ type: 'over', result, reason }] };
}

/** The turn passes; after Георги's turn a new round starts (the last one ends the game). */
function endTurn(ctx: EstatesContext, events: EstatesEmitted[]): Step {
    if (ctx.result) return { context: ctx, events };
    const turn = otherSide(ctx.turn);
    const round = turn === ctx.first ? ctx.round + 1 : ctx.round;
    const next = { ...ctx, turn, round, phase: 'roll' as const };
    events.push({ type: 'turnOver', side: ctx.turn, round });
    if (round > ROUNDS) {
        const over = finish({ ...next, round: ROUNDS }, 'rounds', null);
        return { context: over.context, events: [...events, ...over.events] };
    }
    return { context: next, events };
}

/**
 * `side` pays `amount`; short of money it sells houses (half their cost), then towns (half their price),
 * dearest first; still short, it pays all it has and is bankrupt.
 */
function pay(ctx: EstatesContext, side: Side, amount: number, to: Side | 'bank' | 'pot', why: 'rent' | 'tax' | 'customs' | 'card', space: number, events: EstatesEmitted[]): EstatesContext {
    let c = { ...ctx, money: { ...ctx.money }, owners: [...ctx.owners], houses: [...ctx.houses] };
    const mine = () => c.owners.flatMap((o, i) => (o === side ? [i] : [])).sort((a, b) => (SPACES[b].price ?? 0) - (SPACES[a].price ?? 0));
    while (c.money[side] < amount) {
        const withHouse = mine().find((i) => c.houses[i] > 0);
        if (withHouse !== undefined) {
            c.houses[withHouse]--;
            c.money[side] += houseCost(withHouse) / 2;
            events.push({ type: 'sold', side, space: withHouse, house: true });
            continue;
        }
        const town = mine()[0];
        if (town === undefined) break;
        c.owners[town] = null;
        c.money[side] += Math.floor((SPACES[town].price ?? 0) / 2);
        events.push({ type: 'sold', side, space: town, house: false });
    }
    const paid = Math.min(amount, c.money[side]);
    c.money[side] -= paid;
    if (to === 'pot') c.pot += paid;
    else if (to !== 'bank') c.money[to] += paid;
    events.push({ type: 'paid', side, to, amount: paid, why, space });
    if (paid < amount) {
        const over = finish(c, 'bankrupt', side);
        events.push(...over.events);
        c = over.context;
    }
    return c;
}

/** `side` arrives on `space`: buy offer, rent, a card, a tax, the fair's pot. */
function land(ctx: EstatesContext, side: Side, space: number, events: EstatesEmitted[], depth = 0): Step {
    const s = SPACES[space];
    let c = ctx;
    switch (s.kind) {
        case 'town': {
            const owner = c.owners[space];
            if (!owner) {
                if (c.money[side] >= (s.price ?? 0)) {
                    events.push({ type: 'offer', side, space, price: s.price ?? 0 });
                    return { context: { ...c, phase: 'buy' }, events };
                }
                break;
            }
            if (owner !== side) c = pay(c, side, rentOf(space, c.owners, c.houses), owner, 'rent', space, events);
            break;
        }
        case 'tax':
            c = pay(c, side, TAX, 'pot', 'tax', space, events);
            break;
        case 'customs':
            c = pay(c, side, CUSTOMS, 'pot', 'customs', space, events);
            break;
        case 'fair':
            if (c.pot > 0) {
                events.push({ type: 'collected', side, amount: c.pot, why: 'fair' });
                c = { ...c, money: { ...c.money, [side]: c.money[side] + c.pot }, pot: 0 };
            }
            break;
        case 'chance':
            if (depth < 2) return drawCard(c, side, events, depth);
            break;
        default:
            break;
    }
    return c.result ? { context: c, events } : endTurn(c, events);
}

/** A „Късмет“ card: money, a bill per house, a trip, a step back, a gift from the other. */
function drawCard(ctx: EstatesContext, side: Side, events: EstatesEmitted[], depth: number): Step {
    const deck = ctx.deck.length ? ctx.deck : shuffled(ctx.random);
    const [index, ...rest] = deck;
    const card = CARDS[index];
    let c: EstatesContext = { ...ctx, deck: rest.length ? rest : shuffled(ctx.random) };
    const from = c.at[side];
    let to = from;
    if (card.kind === 'goto') to = card.space;
    if (card.kind === 'back') to = (from - card.steps + COUNT) % COUNT;
    events.push({ type: 'card', side, card: index, to });
    switch (card.kind) {
        case 'money':
            if (card.amount >= 0) {
                c = { ...c, money: { ...c.money, [side]: c.money[side] + card.amount } };
                events.push({ type: 'collected', side, amount: card.amount, why: 'card' });
            } else c = pay(c, side, -card.amount, 'bank', 'card', from, events);
            break;
        case 'perHouse': {
            const houses = c.owners.reduce((n, o, i) => n + (o === side ? c.houses[i] : 0), 0);
            if (houses) c = pay(c, side, -card.amount * houses, 'bank', 'card', from, events);
            break;
        }
        case 'fromOther': {
            const other = otherSide(side);
            c = pay(c, other, card.amount, side, 'card', from, events);
            break;
        }
        case 'goto':
        case 'back': {
            let money = c.money[side];
            if (card.kind === 'goto' && to < from) {
                money += PASS_START;
                events.push({ type: 'passedStart', side, amount: PASS_START });
            }
            c = { ...c, at: { ...c.at, [side]: to }, money: { ...c.money, [side]: money } };
            return land(c, side, to, events, depth + 1);
        }
    }
    return c.result ? { context: c, events } : endTurn(c, events);
}

export function mayRoll(ctx: EstatesContext, side: Side): boolean {
    return !ctx.result && ctx.turn === side && ctx.phase === 'roll';
}

/** `side` rolls (the game gives the dice), goes round, passes the start, lands. */
export function roll(ctx: EstatesContext, side: Side, dice: [number, number]): Step {
    const fair = dice.length === 2 && dice.every((d) => Number.isInteger(d) && d >= 1 && d <= 6);
    if (!fair || !mayRoll(ctx, side)) return { context: ctx, events: [{ type: 'denied' }] };
    const from = ctx.at[side];
    const steps = dice[0] + dice[1];
    const to = (from + steps) % COUNT;
    const events: EstatesEmitted[] = [{ type: 'rolled', side, dice, from, to }];
    let money = ctx.money[side];
    if (from + steps >= COUNT) {
        money += PASS_START;
        events.push({ type: 'passedStart', side, amount: PASS_START });
    }
    const c = { ...ctx, dice, at: { ...ctx.at, [side]: to }, money: { ...ctx.money, [side]: money } };
    return land(c, side, to, events);
}

export function mayBuy(ctx: EstatesContext, side: Side): boolean {
    const space = ctx.at[side];
    return !ctx.result && ctx.turn === side && ctx.phase === 'buy' && !ctx.owners[space] && ctx.money[side] >= (SPACES[space].price ?? 0);
}

export function buy(ctx: EstatesContext, side: Side): Step {
    if (!mayBuy(ctx, side)) return { context: ctx, events: [{ type: 'denied' }] };
    const space = ctx.at[side];
    const price = SPACES[space].price ?? 0;
    const owners = [...ctx.owners];
    owners[space] = side;
    const c = { ...ctx, owners, money: { ...ctx.money, [side]: ctx.money[side] - price } };
    return endTurn(c, [{ type: 'bought', side, space, price }]);
}

export function skip(ctx: EstatesContext, side: Side): Step {
    if (ctx.result || ctx.turn !== side || ctx.phase !== 'buy') return { context: ctx, events: [{ type: 'denied' }] };
    return endTurn(ctx, []);
}

export function mayBuild(ctx: EstatesContext, side: Side, space: number): boolean {
    return !ctx.result && ctx.turn === side && ctx.phase === 'roll' && canBuild(space, side, ctx.owners, ctx.houses) && ctx.money[side] >= houseCost(space);
}

/** A house on a town of a whole pair (before the roll). */
export function build(ctx: EstatesContext, side: Side, space: number): Step {
    if (!mayBuild(ctx, side, space)) return { context: ctx, events: [{ type: 'denied' }] };
    const houses = [...ctx.houses];
    houses[space]++;
    const c = { ...ctx, houses, money: { ...ctx.money, [side]: ctx.money[side] - houseCost(space) } };
    return { context: c, events: [{ type: 'built', side, space, houses: houses[space] }] };
}

/** Money Георги keeps back by level before buying / building. */
const RESERVE: Readonly<Record<string, number>> = { easy: 300, medium: 150, hard: 60 };

/** Whether Георги buys the town he stands on. */
export function botWantsToBuy(ctx: EstatesContext): boolean {
    const space = ctx.at.bot;
    const price = SPACES[space].price ?? 0;
    const left = ctx.money.bot - price;
    if (left < 0) return false;
    if (ctx.level === 'easy') return ctx.random() < 0.6 && left >= RESERVE.easy;
    const pair = groupOf(SPACES[space].group ?? 0).filter((i) => i !== space);
    const completes = pair.every((i) => ctx.owners[i] === 'bot');
    const blocks = pair.some((i) => ctx.owners[i] === 'player');
    if (ctx.level === 'hard' && (completes || blocks)) return true;
    return left >= (RESERVE[ctx.level] ?? RESERVE.medium);
}

/** Георги's whole turn: houses where it pays, the roll (his dice from the context), and the buying. */
export function botTurn(ctx: EstatesContext): Step {
    const events: EstatesEmitted[] = [];
    let c = ctx;
    if (c.level !== 'easy' || c.random() < 0.5) {
        const reserve = (RESERVE[c.level] ?? RESERVE.medium) + 100;
        for (let guard = 0; guard < 12; guard++) {
            const spot = c.owners
                .flatMap((o, i) => (o === 'bot' && mayBuild(c, 'bot', i) && c.money.bot - houseCost(i) >= reserve ? [i] : []))
                .sort((a, b) => (SPACES[b].price ?? 0) - (SPACES[a].price ?? 0))[0];
            if (spot === undefined || c.houses[spot] >= MAX_HOUSES) break;
            const step = build(c, 'bot', spot);
            c = step.context;
            events.push(...step.events);
        }
    }
    const die = () => 1 + Math.floor(c.random() * 6);
    const rolled = roll(c, 'bot', [die(), die()]);
    c = rolled.context;
    events.push(...rolled.events);
    if (!c.result && c.phase === 'buy' && c.turn === 'bot') {
        const step = botWantsToBuy(c) ? buy(c, 'bot') : skip(c, 'bot');
        c = step.context;
        events.push(...step.events);
    }
    return { context: c, events };
}
