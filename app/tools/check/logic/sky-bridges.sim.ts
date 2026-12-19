/**
 * „Небесни мостове“: the islands of many seeds (sizes, gaps, crystals), the rules in small scripted scenes (walking,
 * the deep edge, a bridge, a step up, digging, the beacon, sunset) and a bot that plays whole games: it walks the
 * islands with a path search, digs the crystals, gathers blocks and lays a bridge to each next island until it
 * lights the beacon. Every game must be won before sunset, at two frame lengths.
 */
import { aim, fresh, GOAL, step, targets } from '../../../src/game/sky-bridges/moves';
import { AIR, BEACON, CRYSTAL, idle, PLANK, type Input, type State, type Vec } from '../../../src/game/sky-bridges/types';
import { blockAt, generate, surface } from '../../../src/game/sky-bridges/world';

let failures = 0;
function check(ok: unknown, message: string): void {
    if (ok) return;
    failures++;
    console.log('  ✗ ' + message);
}

const B = (s: State, x: number, y: number, z: number) => blockAt(s.size, s.grid, x, y, z);
/** The view angle that looks along +x, −x, +z, −z. */
const LOOK = { px: Math.PI / 2, nx: -Math.PI / 2, pz: Math.PI, nz: 0 };
const turnTo = (s: State, view: number) => Math.atan2(Math.sin(view - s.view), Math.cos(view - s.view));

// ---- the islands ------------------------------------------------------------------------------------------------

for (let seed = 1; seed <= 200; seed++) {
    const world = generate(seed);
    const chain = world.islands.filter((i) => i.path);
    check(chain.length === 6 && world.islands.length === 8, `seed ${seed}: 6 islands on the way and 2 aside`);
    for (let i = 1; i < chain.length; i++) {
        const [a, b] = [chain[i - 1], chain[i]];
        const gap = b.x - b.r - (a.x + a.r);
        check(gap >= 3 && gap <= 7, `seed ${seed}: gap ${i} is ${gap}`);
        check(Math.abs(a.top - b.top) <= 1, `seed ${seed}: height step ${i}`);
        check(Math.abs(a.z - b.z) <= Math.min(a.r, b.r) - 2, `seed ${seed}: rows of islands ${i - 1} and ${i} overlap`);
    }
    let exposed = 0;
    for (const island of chain.slice(0, -1))
        for (let x = island.x - island.r; x <= island.x + island.r; x++)
            for (let z = island.z - island.r; z <= island.z + island.r; z++)
                if (blockAt(world.size, world.grid, x, island.top + 1, z) === CRYSTAL) exposed++;
    check(exposed >= GOAL, `seed ${seed}: ${exposed} crystals in sight on the way (goal ${GOAL})`);
    check(world.crystals >= GOAL + 6, `seed ${seed}: ${world.crystals} crystals in all`);
    check(blockAt(world.size, world.grid, world.beacon.x, world.beacon.y, world.beacon.z) === BEACON, `seed ${seed}: the beacon`);
    const { x, y, z } = world.spawn;
    check(blockAt(world.size, world.grid, Math.floor(x), y - 1, Math.floor(z)) !== AIR && blockAt(world.size, world.grid, Math.floor(x), y, Math.floor(z)) === AIR,
        `seed ${seed}: the start stands on ground`);
    const last = chain[chain.length - 1];
    check(last.x + last.r + 1 < world.size.w && world.islands.every((i) => i.z - i.r > 0 && i.z + i.r < world.size.d - 1), `seed ${seed}: inside the world`);
}
check(JSON.stringify(generate(7).islands) === JSON.stringify(generate(7).islands), 'the same seed, the same islands');
console.log('  ✓ islands of 200 seeds: gaps 3–7, steps of one block, crystals enough, beacon, start on ground');

// ---- small scenes -----------------------------------------------------------------------------------------------

/** A state on a flat platform of stone: 5 × 5 at height 10 around (20, 20), nothing else. */
function platform(): State {
    const s = fresh(1);
    const grid = new Uint8Array(s.grid.length);
    const set = (x: number, y: number, z: number, b: number) => (grid[(y * s.size.d + z) * s.size.w + x] = b);
    for (let x = 18; x <= 22; x++) for (let z = 18; z <= 22; z++) set(x, 10, z, 3);
    return { ...s, grid, x: 20.5, y: 11, z: 20.5, safe: { x: 20.5, y: 11, z: 20.5 }, beacon: { x: 0, y: 0, z: 0 }, notice: null };
}
const run = (s: State, input: Partial<Input>, seconds: number, dt = 1 / 60) => {
    for (let t = 0; t < seconds; t += dt) s = step(s, { ...idle(), ...input }, dt);
    return s;
};

{
    let s = platform();
    s = run(s, {}, 0.5);
    check(s.y === 11 && s.ground, 'standing on the platform');
    s = run(s, { forward: 1 }, 3);
    check(s.x < 23.31 && s.x > 22.6 && s.y === 11, `the deep edge stops the walk (x ${s.x.toFixed(2)})`);
    const t = targets(s);
    check(t.place && t.place.x === 23 && t.place.y === 10, `the bridge cell is under the front (${JSON.stringify(t.place)})`);
    const blocks = s.blocks;
    s = run(s, { place: true }, 0.05);
    check(B(s, 23, 10, 20) === PLANK && s.blocks === blocks - 1 && s.edits === 1, 'a block placed at the bridge end');
    s = run(s, { forward: 1 }, 0.3);
    check(s.x > 23.4, 'walking onto the new block');

    // a step up: a block at the feet in front, then the walk climbs it
    s = { ...platform(), blocks: 3 };
    s = run(s, { place: true }, 0.05);
    check(B(s, 21, 11, 20) === PLANK, 'a step placed at the feet (the cell below is ground)');
    s = run(s, { forward: 1 }, 0.3);
    check(s.y === 12 && s.x > 21.2 && s.x < 22, `climbed one block (y ${s.y}, x ${s.x.toFixed(2)})`);

    // digging: the block in front, then under the front; a crystal counts
    s = platform();
    s.grid[(11 * s.size.d + 20) * s.size.w + 21] = CRYSTAL;
    const before = s.blocks;
    s = run(s, { dig: true }, 0.3);
    check(B(s, 21, 11, 20) === CRYSTAL && s.digging, 'a crystal takes longer than 0.3 s');
    s = run(s, { dig: true }, 0.3);
    check(B(s, 21, 11, 20) === AIR && s.crystals === 1 && s.blocks === before + 1 && s.notice === 'crystal', 'the crystal dug');
    s = run(s, { dig: true }, 0.5);
    check(B(s, 21, 10, 20) === AIR, 'then the ground in front, digging down');
    check(targets(s).dig === null, 'nothing more to dig that way');
    s = run(s, { dig: false, place: false, turn: Math.PI }, 1 / 60);
    check(aim(s.view).dx === -1, 'the camera turned: the buttons act the other way');

    // the beacon: not enough crystals, then enough
    let b = { ...platform(), beacon: { x: 21, y: 11, z: 20 } };
    b.grid[(11 * b.size.d + 20) * b.size.w + 21] = BEACON;
    b = run(b, {}, 0.1);
    check(b.phase === 'playing' && b.notice === 'need', 'the beacon asks for crystals');
    const below = targets(b).dig;
    check(below && below.y === 10, 'the beacon cannot be dug (the button digs the ground under it)');
    b = run({ ...b, crystals: GOAL }, {}, 0.05);
    check(b.phase === 'won' && b.lit && b.notice === 'lit', 'enough crystals: the beacon lights');
    check(step(b, { ...idle(), forward: 1 }, 0.1) === b, 'a won game does not change');

    // sunset
    const late = run({ ...platform(), time: 299.9 }, {}, 0.2);
    check(late.phase === 'lost' && late.notice === 'sunset' && late.time === late.limit, 'the sun sets at 300 s');

    // a fall into the clouds (the ground dug away under the player) starts again on firm ground
    let f = platform();
    f = run(f, { forward: 1 }, 3);
    f.grid.fill(0);
    f = run(f, {}, 2);
    check(f.falls === 1 && f.notice === 'fell', 'a fall into the clouds');
    console.log('  ✓ scenes: deep edge, bridge, step up, digging (crystal, down), aim, beacon, sunset, fall');
}

// ---- the bot ----------------------------------------------------------------------------------------------------

type Cell = [number, number, number];
const standable = (s: State, x: number, y: number, z: number) =>
    B(s, x, y, z) === AIR && B(s, x, y + 1, z) === AIR && B(s, x, y - 1, z) !== AIR;

/** Cells the player can walk between: same height, one up, or up to three down. */
function neighbours(s: State, [x, y, z]: Cell): Cell[] {
    const out: Cell[] = [];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (standable(s, nx, y, nz)) out.push([nx, y, nz]);
        else if (B(s, x, y + 2, z) === AIR && standable(s, nx, y + 1, nz)) out.push([nx, y + 1, nz]);
        else if (B(s, nx, y, nz) === AIR && B(s, nx, y + 1, nz) === AIR)
            for (let k = 1; k <= 3; k++) {
                if (standable(s, nx, y - k, nz)) {
                    out.push([nx, y - k, nz]);
                    break;
                }
                if (B(s, nx, y - k, nz) !== AIR) break;
            }
    }
    return out;
}

function path(s: State, goal: (c: Cell) => boolean): Cell[] | null {
    const start: Cell = [Math.floor(s.x), Math.floor(s.y + 1e-4), Math.floor(s.z)];
    const key = (c: Cell) => c.join(',');
    const from = new Map<string, Cell | null>([[key(start), null]]);
    const queue: Cell[] = [start];
    while (queue.length) {
        const c = queue.shift()!;
        if (goal(c)) {
            const out: Cell[] = [];
            for (let at: Cell | null = c; at; at = from.get(key(at)) ?? null) out.unshift(at);
            return out;
        }
        for (const n of neighbours(s, c)) if (!from.has(key(n))) {
            from.set(key(n), c);
            queue.push(n);
        }
    }
    return null;
}

class Bot {
    frames = 0;
    constructor(public s: State, private readonly dt: number) {}
    private tick(input: Partial<Input>) {
        this.s = step(this.s, { ...idle(), ...input }, this.dt);
        this.frames++;
        if (this.frames > 400 / this.dt) throw new Error('too long');
    }
    /** Walks a path of cells to its last one (its centre). */
    walk(cells: Cell[]) {
        for (const [x, , z] of cells.slice(1)) {
            for (let n = 0; ; n++) {
                if (this.s.phase !== 'playing') return;
                const dx = x + 0.5 - this.s.x;
                const dz = z + 0.5 - this.s.z;
                if (Math.abs(dx) < 0.12 && Math.abs(dz) < 0.12) break;
                if (n > 3 / this.dt) throw new Error(`stuck walking to ${x},${z} at ${this.s.x.toFixed(2)},${this.s.y},${this.s.z.toFixed(2)}`);
                const view = Math.atan2(dx, -dz);
                this.tick({ turn: turnTo(this.s, view), forward: Math.min(1, Math.hypot(dx, dz) * 4) });
            }
        }
    }
    go(goal: (c: Cell) => boolean, what: string) {
        const cells = path(this.s, goal);
        if (!cells) throw new Error('no way to ' + what);
        this.walk(cells);
    }
    face(view: number) {
        this.tick({ turn: turnTo(this.s, view) });
    }
    /** Digs one cell (the target must be it). */
    dig(at: Vec) {
        for (let n = 0; B(this.s, at.x, at.y, at.z) !== AIR; n++) {
            const t = targets(this.s).dig;
            if (!t || t.x !== at.x || t.y !== at.y || t.z !== at.z) throw new Error(`cannot aim at ${JSON.stringify(at)}`);
            if (n > 2 / this.dt) throw new Error('digging takes too long');
            this.tick({ dig: true });
        }
        this.tick({});
    }
}

const views: [number, number, number][] = [[1, 0, LOOK.px], [-1, 0, LOOK.nx], [0, 1, LOOK.pz], [0, -1, LOOK.nz]];

/** Digs the crystals standing on an island, from a cell beside each. */
function crystals(bot: Bot, island: { x: number; z: number; r: number; top: number }) {
    for (let x = island.x - island.r; x <= island.x + island.r; x++)
        for (let z = island.z - island.r; z <= island.z + island.r; z++) {
            const y = island.top + 1;
            if (B(bot.s, x, y, z) !== CRYSTAL || bot.s.crystals >= bot.s.goal) continue;
            const side = views.find(([dx, dz]) => path(bot.s, ([cx, cy, cz]) => cx === x - dx && cz === z - dz && cy === y));
            if (!side) continue;
            const [dx, dz, view] = side;
            bot.go(([cx, cy, cz]) => cx === x - dx && cz === z - dz && cy === y, 'a crystal');
            bot.face(view);
            bot.dig({ x, y, z });
        }
}

/** Gathers blocks by digging the ground beside the cells of the island (one hole per side, then the next cell). */
function gather(bot: Bot, island: { x: number; z: number; r: number; top: number }, need: number) {
    for (let x = island.x - 2; x <= island.x + 2 && bot.s.blocks < need; x += 2)
        for (let z = island.z - 2; z <= island.z + 2 && bot.s.blocks < need; z += 2) {
            const at = path(bot.s, ([cx, cy, cz]) => cx === x && cz === z && cy === island.top + 1);
            if (!at) continue;
            bot.walk(at);
            for (const [, , view] of views) {
                if (bot.s.blocks >= need) break;
                bot.face(view);
                const t = targets(bot.s).dig;
                if (t && t.y < Math.floor(bot.s.y + 1e-4) + 2) bot.dig(t);
            }
        }
    if (bot.s.blocks < need) throw new Error(`only ${bot.s.blocks} blocks of ${need}`);
}

/** A bridge along +x to the next island, in a row both islands share. */
function bridge(bot: Bot, from: { x: number; z: number; r: number; top: number }, to: { x: number; z: number; r: number; top: number }) {
    const rows: { z: number; start: number; end: number; y: number }[] = [];
    for (let z = Math.max(from.z - from.r, to.z - to.r); z <= Math.min(from.z + from.r, to.z + to.r); z++) {
        let start = -1;
        for (let x = from.x + from.r + 1; x >= from.x; x--) if (standable(bot.s, x, from.top + 1, z)) { start = x; break; }
        let end = -1;
        for (let x = to.x - to.r - 1; x <= to.x; x++) if (surface(bot.s.size, bot.s.grid, x, z) === to.top) { end = x; break; }
        if (start >= 0 && end >= 0 && path(bot.s, ([cx, cy, cz]) => cx === start && cz === z && cy === from.top + 1)) rows.push({ z, start, end, y: from.top + 1 });
    }
    rows.sort((a, b) => a.end - a.start - (b.end - b.start) || Math.abs(a.z - from.z) - Math.abs(b.z - from.z));
    const row = rows[0];
    if (!row) throw new Error('no row for a bridge');
    gather(bot, from, row.end - row.start + 1);
    bot.go(([cx, cy, cz]) => cx === row.start && cz === row.z && cy === row.y, 'the bridge start');
    bot.face(LOOK.px);
    for (let n = 0; Math.floor(bot.s.x) < row.end || !bot.s.ground; n++) {
        if (n > 20 / bot['dt']) throw new Error(`stuck on the bridge at ${bot.s.x.toFixed(2)}`);
        const place = targets(bot.s).place;
        const deep = place && place.y === Math.floor(bot.s.y + 1e-4) - 1 && [1, 2, 3].every((k) => B(bot.s, place.x, place.y - k, place.z) === AIR);
        bot['tick']({ forward: 1, place: !!deep, turn: turnTo(bot.s, LOOK.px) });
    }
}

let games = 0;
for (const dt of [1 / 60, 0.05])
    for (let seed = 1; seed <= 12; seed++) {
        const bot = new Bot(fresh(seed), dt);
        const chain = bot.s.islands.filter((i) => i.path);
        try {
            for (let i = 0; i < chain.length - 1; i++) {
                crystals(bot, chain[i]);
                bridge(bot, chain[i], chain[i + 1]);
            }
            const b = bot.s.beacon;
            bot.go(([x, , z]) => Math.abs(x - b.x) + Math.abs(z - b.z) === 1, 'the beacon');
            for (let n = 0; bot.s.phase === 'playing' && n < 60; n++) bot['tick']({});
        } catch (error) {
            check(false, `seed ${seed} (dt ${dt.toFixed(3)}): ${(error as Error).message}`);
            continue;
        }
        const s = bot.s;
        check(s.phase === 'won' && s.lit, `seed ${seed} (dt ${dt.toFixed(3)}): ${s.phase}, ${s.crystals} crystals, ${s.time.toFixed(0)} s`);
        check(s.falls === 0 && s.time < s.limit * 0.8, `seed ${seed}: no falls, done in ${s.time.toFixed(0)} s`);
        games++;
    }
console.log(`  ✓ bot: ${games} games won (12 seeds × 2 frame lengths): crystals, blocks, bridges, the beacon`);

if (failures) {
    console.log(`✗ sky-bridges: ${failures} failed`);
    process.exit(1);
}
console.log('✓ sky-bridges');
