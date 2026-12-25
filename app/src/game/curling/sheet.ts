/**
 * The curling sheet seen from above, in the shared physics `World` (no gravity): the ice slows a stone by a steady
 * drag, its turn makes it curl (more as it slows), sweeping in front of it lowers both; stones knock each other.
 * Stones past the back line, off the sides or short of the hog line are out. Also the bot's throw: it tries many
 * throws in a headless sheet and keeps the best (by level).
 */
import { World, type Body } from '../physics';

export const FIELD = { width: 360, height: 600 };
export const SHEET = { left: 80, right: 280, back: 52, hog: 270, hack: 560 };
export const HOUSE = { x: 180, y: 130, rings: [60, 40, 20, 6] };
export const STONE_R = 11;
/** The ice's drag, px/s²; sweeping keeps this share of it. */
export const DRAG = 52;
export const SWEPT = 0.7;
/** The curl's push at a crawl, px/s², and the speed above which it fades out. */
export const CURL = 22;
const CURL_FADE = 260;

export type Team = 'player' | 'bot';

export interface Stone {
    x: number;
    y: number;
    team: Team;
}

export interface Throw {
    /** Radians from straight up (+ to the right), px/s, the turn (−1 curls left, 1 right). */
    angle: number;
    speed: number;
    turn: number;
}

/** A stone on its way at a table of the server: when it left the hand (ms) and at which frames the sweeping began and stopped. */
export interface Moving {
    throw: Throw;
    sweeps: { on: boolean; frame: number }[];
    at: number;
}

export interface SheetBodies {
    world: World;
    /** The stones in play (the thrown one last). */
    stones: { body: Body; team: Team }[];
}

const stoneBody = (world: World, x: number, y: number, team: Team) =>
    world.add({ shape: { type: 'circle', radius: STONE_R }, x, y, density: 3, restitution: 0.85, friction: 0.05, fixedRotation: true, tag: team });

/** A sheet with the stones in play and the new stone at the hack. */
export function buildSheet(stones: Stone[]): SheetBodies {
    const world = new World({ hz: 240, iterations: 10 });
    return { world, stones: stones.map((s) => ({ body: stoneBody(world, s.x, s.y, s.team), team: s.team })) };
}

/** Puts a thrown stone on the ice with its speed and sets the ice's forces (drag, curl, sweeping). */
export function deliver(sheet: SheetBodies, team: Team, t: Throw, sweeping: () => boolean = () => false): Body {
    const body = stoneBody(sheet.world, (SHEET.left + SHEET.right) / 2, SHEET.hack, team);
    body.setVelocity(Math.sin(t.angle) * t.speed, -Math.cos(t.angle) * t.speed);
    sheet.stones.push({ body, team });
    sheet.world.forces = (b, h) => {
        const v = Math.hypot(b.vx, b.vy);
        if (v < 0.5) {
            b.setVelocity(0, 0);
            return;
        }
        const swept = b === body && sweeping();
        const drag = DRAG * (swept ? SWEPT : 1) * h;
        const k = Math.max(0, v - drag) / v;
        let vx = b.vx * k;
        let vy = b.vy * k;
        // the thrown stone curls sideways to its way, more as it slows (less when swept)
        if (b === body) {
            const curl = CURL * t.turn * Math.max(0, 1 - v / CURL_FADE) * (swept ? 0.5 : 1) * h;
            // sideways to its way: (−vy, vx) / v points right of a stone going up
            const px = -b.vy / v;
            const py = b.vx / v;
            vx += px * curl;
            vy += py * curl;
        }
        b.setVelocity(vx, vy);
    };
    return body;
}

/** Everything is still. */
export const still = (sheet: SheetBodies): boolean => sheet.stones.every((s) => Math.hypot(s.body.vx, s.body.vy) < 1);

/** A stone that left play: past the back line, touching a side, or (at rest) short of the hog line. */
export function out(body: Body, atRest: boolean): boolean {
    return body.y < SHEET.back - STONE_R || body.x < SHEET.left + STONE_R * 0.2 || body.x > SHEET.right - STONE_R * 0.2 || body.y > FIELD.height + 20 || (atRest && body.y > SHEET.hog);
}

/** Takes out of the world the stones that left play; returns those still in it. */
export function sweepOut(sheet: SheetBodies, atRest: boolean): Body[] {
    const gone: Body[] = [];
    sheet.stones = sheet.stones.filter((s) => {
        if (!out(s.body, atRest)) return true;
        sheet.world.remove(s.body);
        gone.push(s.body);
        return false;
    });
    return gone;
}

/** Plays a throw out to rest without drawing: the stones in play after it. */
export function playOut(stones: Stone[], team: Team, t: Throw): Stone[] {
    const sheet = buildSheet(stones);
    deliver(sheet, team, t);
    for (let k = 0; k < 240 * 14; k++) {
        sheet.world.run(1);
        if (k % 24 === 0) sweepOut(sheet, false);
        if (k > 60 && still(sheet)) break;
    }
    sweepOut(sheet, true);
    return sheet.stones.map((s) => ({ x: s.body.x, y: s.body.y, team: s.team }));
}

/** Where a stone thrown straight at this speed would stop on empty ice (the weight guide), px up from the hack. */
export const glide = (speed: number): number => (speed * speed) / (2 * DRAG);

/** The speed that stops a stone `distance` px up the ice. */
export const speedFor = (distance: number): number => Math.sqrt(2 * DRAG * distance);

/** The frames a stone is played in at a table of the server: the same on every screen and there. */
export const SHEET_FRAMES = 60;
const LONGEST_S = 25;

/** Plays a throw to its end with its sweeping: the stones after it and how long it takes, s. */
export function runThrow(stones: Stone[], team: Team, moving: Pick<Moving, 'throw' | 'sweeps'>): { stones: Stone[]; seconds: number } {
    const sheet = buildSheet(stones);
    const sweeps = [...moving.sweeps];
    let sweeping = false;
    deliver(sheet, team, moving.throw, () => sweeping);
    let frame = 0;
    for (; frame < SHEET_FRAMES * LONGEST_S; frame++) {
        while (sweeps.length && sweeps[0].frame <= frame) sweeping = sweeps.shift()!.on;
        sheet.world.run(sheet.world.hz / SHEET_FRAMES);
        sweepOut(sheet, false);
        if ((frame + 1) / SHEET_FRAMES > 0.4 && still(sheet)) break;
    }
    sweepOut(sheet, true);
    return { stones: sheet.stones.map((s) => ({ x: s.body.x, y: s.body.y, team: s.team })), seconds: (frame + 1) / SHEET_FRAMES };
}
