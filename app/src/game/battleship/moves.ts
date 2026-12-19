import { chooseShot, cellsOf } from './bot';
import { FLEET, SIZE, allSunk, canPlace, emptyShots, fire, randomFleet, sunkShips, validFleet, type Placement } from './rules';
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
        incoming: null,
        winner: null,
    };
}

/** New game: clears shots, aim, the pending bot turn (the machine leaves it) and the winner; Georgi gets a new fleet. */
export const newGame = (ctx: BattleshipContext): Step => ({ context: createContext({ rules: ctx.rules, random: ctx.random }), events: [] });

export function selectShip(ctx: BattleshipContext, slot: number): Step {
    return slot >= 0 && slot < FLEET.length ? { context: { ...ctx, selected: slot }, events: [] } : unchanged(ctx);
}

/** „Завърти“: turns the selected ship on the board when it is placed, otherwise the next one to place. */
export function rotate(ctx: BattleshipContext): Step {
    return ctx.placements[ctx.selected] ? rotateShip(ctx, ctx.selected) : { context: { ...ctx, horizontal: !ctx.horizontal }, events: [] };
}

/** The other ships of the fleet (all but `slot`). */
const othersThan = (ctx: BattleshipContext, slot: number) => ctx.placements.flatMap((p, i) => (p && i !== slot ? [p] : []));

// Keep an invalid arrangement editable. Only START requires a valid fleet.
function putShip(ctx: BattleshipContext, slot: number, ship: Placement): Step {
    const row = Math.max(0, Math.min(ship.row, SIZE - (ship.horizontal ? 1 : ship.size)));
    const col = Math.max(0, Math.min(ship.col, SIZE - (ship.horizontal ? ship.size : 1)));
    const draft = { ...ship, row, col };
    const placements = ctx.placements.map((p, i) => (i === slot ? draft : p));
    return { context: { ...ctx, placements, selected: slot }, events: [{ type: 'placed', ok: canPlace(othersThan(ctx, slot), draft) }] };
}

/** May the placed ship in `slot` move so it starts on (`row`, `col`)? (Same orientation; for the green / red shadow while dragging.) */
export function canMove(ctx: BattleshipContext, slot: number, row: number, col: number): boolean {
    const ship = ctx.placements[slot];
    return Boolean(ship) && canPlace(othersThan(ctx, slot), { ...ship!, row, col });
}

/** Drag and drop: the placed ship in `slot` now starts on (`row`, `col`). Conflicts remain visible until moved. */
export function moveShip(ctx: BattleshipContext, slot: number, row: number, col: number): Step {
    const ship = ctx.placements[slot];
    return ship && Number.isInteger(row) && Number.isInteger(col) ? putShip(ctx, slot, { ...ship, row, col }) : unchanged(ctx);
}

export function rotateShip(ctx: BattleshipContext, slot: number): Step {
    const ship = ctx.placements[slot];
    if (!ship) return unchanged(ctx);
    // For even lengths use the same central cell in both directions to avoid drift.
    const pivot = Math.floor(ship.size / 2);
    const offset = ship.horizontal ? pivot : -pivot;
    return putShip(ctx, slot, { ...ship, horizontal: !ship.horizontal, row: ship.row - offset, col: ship.col + offset });
}

/** First slot after `from` (wrapping) that is not placed yet, or `from`. */
function nextFree(placements: (Placement | null)[], from: number): number {
    for (let i = 1; i <= placements.length; i++) {
        const slot = (from + i) % placements.length;
        if (placements[slot] === null) return slot;
    }
    return from;
}

/** Put the selected ship with its first cell on `cell`. A wrong place (outside or overlapping another ship) changes nothing. */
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

/** Choose once, before the flight. Only the shot history and known wrecks inform the aim. */
export function botTarget(ctx: BattleshipContext): number {
    const ships = ctx.placements as Placement[];
    return chooseShot(ctx.shotsAtPlayer, cellsOf(ships, sunkShips(ships, ctx.shotsAtPlayer)), ctx.random);
}

export function botFires(ctx: BattleshipContext): Step {
    const ships = ctx.placements as Placement[];
    const cell = ctx.incoming ?? botTarget(ctx);
    const shot = cell < 0 ? null : fire(ships, ctx.shotsAtPlayer, cell);
    if (!shot) return unchanged(ctx);
    const won = allSunk(ships, shot.shots);
    const events: BattleshipEmitted[] = [{ type: 'shot', by: 'bot', cell, result: shot.result }];
    if (won) events.push({ type: 'gameOver', winner: 'bot' });
    return { context: { ...ctx, incoming: null, shotsAtPlayer: shot.shots, winner: won ? 'bot' : null }, events };
}
