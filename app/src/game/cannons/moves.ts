/** „Канонада“ rules as pure steps: a battle from a seed, aiming, driving, a shot (the recoil shakes the aim), its blast (crater, damage, cannons settling), the next turn and its wind, the end. */
import { CANNON_X, DRIVE, FIELD, HEALTH, carve, damageOf, drive, groundAt, makeGround, shaken, standing, type Impact, type Player, type Shot } from './battlefield';
import { seeded } from '../base/random';
import type { CannonsContext, CannonsEmitted, CannonsMode } from './types';

export interface Step {
    context: CannonsContext;
    events: CannonsEmitted[];
}

export interface CannonsInput {
    mode?: CannonsMode;
    seed?: number;
}

/** The barrels at the start: up and towards the other cannon. */
const FIRST_AIM: [Shot, Shot] = [
    { angle: Math.PI / 4, power: 0.65 },
    { angle: (Math.PI * 3) / 4, power: 0.65 },
];

/** The wind of the `shot`-th turn of a battle: from its seed, in steps of a tenth of the strongest. */
export function windOf(seed: number, shot: number): number {
    const r = seeded((seed ^ Math.imul(shot + 1, 0x9e3779b1)) >>> 0)();
    return Math.round((r * 2 - 1) * 10) * (FIELD.wind / 10);
}

/** Георги plays the right cannon unless two people play. */
export const isBot = (ctx: CannonsContext): boolean => ctx.mode !== 'two' && ctx.turn === 1;

/** A new battle: the ground of the seed, both cannons whole, the left one first. */
export function startBattle(mode: CannonsMode, seed: number): Step {
    const ground = makeGround(seed);
    const cannons = CANNON_X.map((x) => standing(ground, x, HEALTH)) as CannonsContext['cannons'];
    const context: CannonsContext = { mode, seed, ground, cannons, aims: [FIRST_AIM[0], FIRST_AIM[1]], turn: 0, wind: windOf(seed, 0), moved: 0, shots: 0, botShots: 0, winner: null };
    return { context, events: [{ type: 'battle', mode }, { type: 'turn', turn: 0, wind: context.wind }] };
}

export function createContext(input: CannonsInput = {}): CannonsContext {
    return startBattle(input.mode ?? 'medium', input.seed ?? 1).context;
}

/** The player on turn turns the barrel. */
export function aim(ctx: CannonsContext, shot: Shot): Step {
    const aims = [...ctx.aims] as CannonsContext['aims'];
    aims[ctx.turn] = { angle: shot.angle, power: Math.max(FIELD.minPower, Math.min(1, shot.power)) };
    return { context: { ...ctx, aims }, events: [] };
}

/** The cannon on turn drives a step that way (what is left of the turn's drive, on its side; not up a wall). */
export function move(ctx: CannonsContext, dir: -1 | 1): Step {
    const left = DRIVE.turn - ctx.moved;
    const c = ctx.cannons[ctx.turn];
    const next = left > 0.5 ? drive(ctx.ground, c, ctx.turn, dir * Math.min(DRIVE.step, left)) : null;
    if (!next) return { context: ctx, events: [{ type: 'moved', turn: ctx.turn, blocked: true }] };
    const cannons = [...ctx.cannons] as CannonsContext['cannons'];
    cannons[ctx.turn] = next;
    return { context: { ...ctx, cannons, moved: ctx.moved + Math.abs(next.x - c.x) }, events: [{ type: 'moved', turn: ctx.turn, blocked: false }] };
}

/** The player on turn fires as aimed; the recoil knocks the aim off for the next time. */
export function fire(ctx: CannonsContext): Step {
    const shot = ctx.aims[ctx.turn];
    const aims = [...ctx.aims] as CannonsContext['aims'];
    aims[ctx.turn] = shaken(shot, seeded((ctx.seed ^ Math.imul(ctx.shots + 7, 0x85ebca6b)) >>> 0));
    const context = { ...ctx, aims, fired: shot, shots: ctx.shots + 1, botShots: ctx.botShots + (ctx.mode !== 'two' && ctx.turn === 1 ? 1 : 0) };
    return { context, events: [{ type: 'fired', turn: ctx.turn, shot }] };
}

/**
 * The shell came down: a crater and damage (nothing when it left the field), the cannons settle on the new
 * ground; the end when one (or both) is gone. A shell that hit a cannon blows its crater in the ground under it.
 */
export function landed(ctx: CannonsContext, impact: Impact): Step {
    const damage = damageOf(impact, ctx.cannons);
    const at = impact.hit === null ? impact.at : { x: impact.at.x, y: Math.max(impact.at.y, groundAt(ctx.ground, impact.at.x)) };
    const ground = impact.out ? ctx.ground : carve(ctx.ground, at);
    const cannons = ctx.cannons.map((c, p) => standing(ground, c.x, Math.max(0, c.health - damage[p]))) as CannonsContext['cannons'];
    const dead = cannons.map((c) => c.health <= 0);
    const winner: CannonsContext['winner'] = dead[0] && dead[1] ? 'draw' : dead[0] ? 1 : dead[1] ? 0 : null;
    const events: CannonsEmitted[] = [{ type: 'blast', impact, damage }];
    if (winner !== null) events.push({ type: 'over', winner });
    return { context: { ...ctx, ground, cannons, winner }, events };
}

/** The other player's turn, with a new wind. */
export function nextTurn(ctx: CannonsContext): Step {
    const turn: Player = ctx.turn === 0 ? 1 : 0;
    const wind = windOf(ctx.seed, ctx.shots);
    return { context: { ...ctx, turn, wind, moved: 0 }, events: [{ type: 'turn', turn, wind }] };
}
