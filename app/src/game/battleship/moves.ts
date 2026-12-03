import { chooseShot, cellsOf } from './bot';
import { FLEET, allSunk, canPlace, emptyShots, fire, randomFleet, sunkShips, validFleet, type Placement } from './rules';
import type { BattleshipContext, BattleshipEmitted, BattleshipRules } from './types';

/** Every change to a game as a pure function: context in → next context + announcements out. */
export interface Step {
    context: BattleshipContext;
    events: BattleshipEmitted[];
}

export interface BattleshipInput {
    rules?: Partial<BattleshipRules>;
    random?: () => number;
}

export const DEFAULT_BATTLESHIP_RULES: BattleshipRules = { botDelay: 700 };

const unchanged = (context: BattleshipContext): Step => ({ context, events: [] });

/** A fresh game, in the placing stage. */
export function createContext(input: BattleshipInput = {}): BattleshipContext {
    const random = input.random ?? Math.random;
    return {
        rules: { ...DEFAULT_BATTLESHIP_RULES, ...input.rules },
        random,
        placements: FLEET.map(() => null),
        selected: 0,
        horizontal: true,
        botShips: randomFleet(random),
        shotsAtBot: emptyShots(),
        shotsAtPlayer: emptyShots(),
        target: null,
        winner: null,
    };
}

/** New game: clears shots, aim, the pending bot turn (the machine leaves it) and the winner; Georgi gets a new fleet. */
export const newGame = (ctx: BattleshipContext): Step => ({ context: createContext({ rules: ctx.rules, random: ctx.random }), events: [] });

export function selectShip(ctx: BattleshipContext, slot: number): Step {
    return slot >= 0 && slot < FLEET.length ? { context: { ...ctx, selected: slot }, events: [] } : unchanged(ctx);
}

export const rotate = (ctx: BattleshipContext): Step => ({ context: { ...ctx, horizontal: !ctx.horizontal }, events: [] });

/** First slot after `from` (wrapping) that is not placed yet, or `from`. */
function nextFree(placements: (Placement | null)[], from: number): number {
    for (let i = 1; i <= placements.length; i++) {
        const slot = (from + i) % placements.length;
        if (placements[slot] === null) return slot;
    }
    return from;
}

/** Put the selected ship with its first cell on `cell`. A wrong place (outside, on or next to another ship) changes nothing. */
export function placeShip(ctx: BattleshipContext, cell: number): Step {
    const size = FLEET[ctx.selected];
    const ship: Placement = { size, row: Math.floor(cell / 10), col: cell % 10, horizontal: ctx.horizontal };
    const others = ctx.placements.flatMap((p, i) => (p && i !== ctx.selected ? [p] : []));
    if (!Number.isInteger(cell) || cell < 0 || cell >= 100 || !canPlace(others, ship)) return { context: ctx, events: [{ type: 'placed', ok: false }] };
    const placements = ctx.placements.map((p, i) => (i === ctx.selected ? ship : p));
    return { context: { ...ctx, placements, selected: nextFree(placements, ctx.selected) }, events: [{ type: 'placed', ok: true }] };
}

/** The whole fleet at random places. */
export function randomizeFleet(ctx: BattleshipContext): Step {
    return { context: { ...ctx, placements: randomFleet(ctx.random), selected: 0 }, events: [{ type: 'placed', ok: true }] };
}

export const fleetReady = (ctx: BattleshipContext) => validFleet(ctx.placements);

/** Where the aim may go: a cell not fired at yet. */
export const canTarget = (ctx: BattleshipContext, cell: number) => Number.isInteger(cell) && cell >= 0 && cell < 100 && ctx.shotsAtBot[cell] === null;

export const setTarget = (ctx: BattleshipContext, cell: number): Step => (canTarget(ctx, cell) ? { context: { ...ctx, target: cell }, events: [] } : unchanged(ctx));

/** The player's shot at the aim; the turn then passes (the machine moves on). Without an aim, or at a fired cell, nothing happens. */
export function playerFires(ctx: BattleshipContext): Step {
    if (ctx.target === null) return unchanged(ctx);
    const shot = fire(ctx.botShips, ctx.shotsAtBot, ctx.target);
    if (!shot) return unchanged(ctx);
    const won = allSunk(ctx.botShips, shot.shots);
    const events: BattleshipEmitted[] = [{ type: 'shot', by: 'player', cell: ctx.target, result: shot.result }];
    if (won) events.push({ type: 'gameOver', winner: 'player' });
    return { context: { ...ctx, shotsAtBot: shot.shots, target: null, winner: won ? 'player' : null }, events };
}

/** Georgi's shot, chosen from his own shots and the ships he has sunk; never a cell fired at before. */
export function botFires(ctx: BattleshipContext): Step {
    const ships = ctx.placements as Placement[];
    const cell = chooseShot(ctx.shotsAtPlayer, cellsOf(ships, sunkShips(ships, ctx.shotsAtPlayer)), ctx.random);
    const shot = cell < 0 ? null : fire(ships, ctx.shotsAtPlayer, cell);
    if (!shot) return unchanged(ctx);
    const won = allSunk(ships, shot.shots);
    const events: BattleshipEmitted[] = [{ type: 'shot', by: 'bot', cell, result: shot.result }];
    if (won) events.push({ type: 'gameOver', winner: 'bot' });
    return { context: { ...ctx, shotsAtPlayer: shot.shots, winner: won ? 'bot' : null }, events };
}
