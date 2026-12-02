/** „Маджонг“ (mahjong solitaire) logic: the layout, free tiles, matching, solvable deals, shuffle, undo, whole games. Run with `node tools/check/logic.mjs mahjong`. */
import { MahjongLogic } from '../../../src/game/mahjong/MahjongLogic';
import { LAYOUTS, layoutSpots } from '../../../src/game/mahjong/layouts';
import { canShuffle, createContext, hint, match, shuffle, stuck, undo } from '../../../src/game/mahjong/moves';
import { FACES, GROUPS, deal, freePairs, freeTiles, groupOf, isFree, matches, solvableDeal, spotsOf, type Tile } from '../../../src/game/mahjong/rules';
import type { MahjongEmitted } from '../../../src/game/mahjong/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

// ---- faces and layout
check('42 faces in 36 groups', FACES.length === 42 && GROUPS.length === 36 && new Set(FACES.map(groupOf)).size === 36);
check('flowers match flowers, seasons seasons', matches('f1', 'f4') && matches('s2', 's3') && !matches('f1', 's1') && !matches('d1', 'd2'));
for (const layout of LAYOUTS) {
    const spots = layoutSpots(layout.id);
    check(`${layout.name}: even number of tiles, all on different places`, spots.length % 2 === 0 && new Set(spots.map((s) => `${s.x},${s.y},${s.z}`)).size === spots.length, `${spots.length}`);
    check(`${layout.name}: every upper tile stands on tiles`, spots.filter((s) => s.z > 0).every((s) => spots.some((o) => o.z === s.z - 1 && Math.abs(o.x - s.x) < 2 && Math.abs(o.y - s.y) < 2)));
}
check('pyramid has 118 tiles', layoutSpots('pyramid').length === 118);

// ---- free tiles
{
    const row = spotsOf([{ rows: ['XXX'] }]);
    check('in a row only the ends are free', isFree(row[0], row) && !isFree(row[1], row) && isFree(row[2], row));
    const stack = spotsOf([{ rows: ['XX'] }, { rows: ['X'], dx: 1 }]);
    check('a tile half on two others covers both', !isFree(stack[0], stack) && !isFree(stack[1], stack) && isFree(stack[2], stack));
    const shifted = spotsOf([{ rows: ['X'] }, { rows: ['X'], dx: 2, dy: 1 }]);
    check('a tile beside on another layer does not block', isFree(shifted[0], shifted));
}

// ---- deals can be cleared
function solve(tiles: Tile[]): boolean {
    // greedy is not a proof, so play the solver order: pairs that the deal made are free in some order → depth-first with a cap
    let left = tiles;
    for (let guard = 0; guard < 200 && left.length; guard++) {
        const pairs = freePairs(left);
        if (!pairs.length) return false;
        // prefer a pair whose group has exactly two free tiles (never breaks a later pair)
        const [a, b] = pairs.sort((p, q) => freeTiles(left).filter((t) => matches(t.face, q[0].face)).length - freeTiles(left).filter((t) => matches(t.face, p[0].face)).length).pop()!;
        left = left.filter((t) => t !== a && t !== b);
    }
    return left.length === 0;
}
{
    const spots = layoutSpots('pyramid');
    let dealt = 0;
    let faced = true;
    for (let seed = 1; seed <= 40; seed++) {
        const random = seeded(seed * 7919);
        const pairs = Array.from({ length: spots.length / 2 }, (_, i) => [`p${i}`, `p${i}`] as [string, string]);
        const faces = solvableDeal(spots, pairs, random);
        if (!faces) continue;
        dealt++;
        // with unique pairs the removal order is forced to match the deal: clear it
        const tiles = spots.map((s, i) => ({ ...s, id: `t${i}`, face: faces[i] }));
        if (!solve(tiles)) faced = false;
        const real = deal(spots, random);
        const counts = new Map<string, number>();
        for (const t of real) counts.set(groupOf(t.face), (counts.get(groupOf(t.face)) ?? 0) + 1);
        if ([...counts.values()].some((n) => n % 2)) faced = false;
    }
    check('solvable deals are found (40 seeds)', dealt === 40, `${dealt}`);
    check('every deal with unique pairs can be cleared; real deals have even groups', faced);
}

// ---- moves
{
    const ctx = createContext({ random: seeded(3), now: 1000 });
    const [pair] = freePairs(ctx.tiles);
    check('a new game has pairs to take', !!pair && !stuck(ctx), `${freePairs(ctx.tiles).length} pairs`);
    const step = match(ctx, pair[0].id, pair[1].id, 61_000);
    check('match takes two tiles', step.context.tiles.length === ctx.tiles.length - 2 && step.events[0].type === 'matched');
    const blocked = ctx.tiles.find((t) => !isFree(t, ctx.tiles))!;
    const twin = ctx.tiles.find((t) => t !== blocked && matches(t.face, blocked.face))!;
    check('a blocked tile cannot be taken', match(ctx, blocked.id, twin.id).context === ctx);
    const back = undo(step.context);
    check('undo puts the pair back', back.context.tiles.length === ctx.tiles.length && back.context.taken.length === 0);
    const h = hint(ctx);
    check('hint shows a free pair', h.events[0].type === 'hint' && h.context.hints === 1);
    const mixed = shuffle(step.context, seeded(9));
    const groups = (tiles: Tile[]) => tiles.map((t) => groupOf(t.face)).sort().join();
    check('shuffle keeps places and the faces left', groups(mixed.context.tiles) === groups(step.context.tiles) && mixed.context.tiles.every((t, i) => t.x === step.context.tiles[i].x && t.z === step.context.tiles[i].z));
    const two = [{ id: 'a', x: 0, y: 0, z: 0, face: 'd1' }, { id: 'b', x: 2, y: 0, z: 0, face: 'd1' }];
    const won = match({ ...ctx, tiles: two }, 'a', 'b', ctx.startedAt + 95_000);
    const stacked = [{ id: 'a', x: 0, y: 0, z: 0, face: 'c2' }, { id: 'b', x: 0, y: 0, z: 1, face: 'c2' }];
    const dead = { ...ctx, tiles: stacked };
    check('two twins on each other: stuck, and shuffling cannot help', stuck(dead) && !canShuffle(dead, seeded(5)));
    const side = [{ id: 'a', x: 0, y: 0, z: 0, face: 'c2' }, { id: 'b', x: 2, y: 0, z: 0, face: 'c3' }, { id: 'c', x: 4, y: 0, z: 0, face: 'c2' }, { id: 'd', x: 6, y: 0, z: 0, face: 'c3' }];
    check('a row a-b-a-b is not stuck after shuffling', canShuffle({ ...ctx, tiles: side }, seeded(5)));
    check('the last pair wins', won.events.some((e) => e.type === 'won' && e.time === 95_000));
}

// ---- whole games through the machine: take pairs (as a player who looks one step ahead), shuffle when stuck
async function playGame(seed: number) {
    const random = seeded(seed);
    const logic = new MahjongLogic();
    const events: MahjongEmitted[] = [];
    for (const t of ['matched', 'won', 'stuck', 'shuffled', 'restored'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({});
    let deadEnds = 0;
    for (let guard = 0; guard < 3000; guard++) {
        await sleep(0);
        const s = logic.snapshot!;
        if (s.hasTag('won')) break;
        const last = [...events].reverse().find((e) => e.type === 'stuck');
        // a dead end (twins on each other): undo more pairs each time, then shuffle what is back on the table
        if (s.hasTag('stuck') && last?.type === 'stuck' && !last.canShuffle) {
            deadEnds++;
            for (let i = 0; i < deadEnds && logic.snapshot!.context.taken.length; i++) logic.send({ type: 'UNDO' });
            logic.send({ type: 'SHUFFLE' });
        } else if (s.hasTag('stuck')) logic.send({ type: 'SHUFFLE' });
        else {
            const pairs = freePairs(s.context.tiles);
            const [a, b] = pairs[Math.floor(random() * pairs.length)];
            logic.send({ type: 'MATCH', a: a.id, b: b.id });
        }
    }
    const s = logic.snapshot!;
    const count = (type: string) => events.filter((e) => e.type === type).length;
    check(`seed ${seed}: the table is cleared`, s.hasTag('won') && s.context.tiles.length === 0, `matched=${count('matched')} stuck=${count('stuck')} shuffles=${count('shuffled')} undos=${count('restored')}`);
    logic.send({ type: 'NEW_GAME' });
    check(`seed ${seed}: new game deals 118 again`, logic.snapshot!.context.tiles.length === 118 && logic.snapshot!.hasTag('playing'));
    logic.destroy();
}

(async () => {
    for (let seed = 1; seed <= 8; seed++) await playGame(seed * 104729);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
