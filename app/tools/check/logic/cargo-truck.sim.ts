/** „Камион с товар“: the rules, a truck that stands still keeps its crates, and a driver who slows down on rough ground delivering most crates on every road. Run with `node tools/check/logic.mjs cargo-truck`. */
import { SPEED, groundAt, newRoad } from '../../../src/game/cargo-truck/drive';
import { createContext, crashed, delivered, lost, starsFor } from '../../../src/game/cargo-truck/moves';
import { TRACKS, type Track } from '../../../src/game/cargo-truck/tracks';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    let ctx = createContext({ crates: [3, 5] });
    check('a road starts with its crates', ctx.total === 3 && ctx.left === 3);
    ctx = lost(ctx).context;
    const won = delivered(ctx);
    check('delivered with one lost: two stars, the next road opens', won.events[0]?.type === 'won' && won.context.stars[0] === 2 && won.context.opened === 2);
    check('stars: all → 3, two lost → 2, more → 1', starsFor(5, 5) === 3 && starsFor(3, 5) === 2 && starsFor(2, 5) === 1);
    check('a crash fails the road', crashed(ctx, 'x').events[0]?.type === 'failed');
}

/** Drives a road: `speed(rough)` = the wanted speed for how rough the ground ahead is. */
function drive(track: Track, wanted: (rough: number) => number, seconds = 60) {
    const { truss, run } = newRoad(track);
    let result = null;
    let t = 0;
    for (; t < seconds && !result; t += 1 / 60) {
        const x = Math.max(...run.cargo.truck.body.map((n) => n.x));
        let rough = 0;
        for (let d = -40; d <= 90; d += 10) rough = Math.max(rough, Math.abs(groundAt(track, x + d - 10) - 2 * groundAt(track, x + d) + groundAt(track, x + d + 10)));
        run.throttle(wanted(rough) / SPEED);
        truss.step(1 / 60);
        result = run.update(1 / 60).result;
    }
    return { result, left: run.left, time: t };
}

{
    const { truss, run } = newRoad(TRACKS[5]);
    for (let i = 0; i < 60 * 3; i++) {
        truss.step(1 / 60);
        run.update(1 / 60);
    }
    check('standing still, the truck keeps every crate and does not move', run.left === TRACKS[5].crates && Math.abs(run.truckPose().x - 76) < 3, `x ${run.truckPose().x.toFixed(1)}`);
}

for (const [i, track] of TRACKS.entries()) {
    const careful = drive(track, (rough) => Math.max(30, Math.min(130, 130 - rough * 14)));
    check(`road ${i + 1} (${track.name}): a careful driver delivers`, careful.result === 'delivered' && careful.left >= track.crates - 2, `${careful.left} / ${track.crates} in ${careful.time.toFixed(1)} s`);
}
{
    const rushed = TRACKS.map((track) => drive(track, () => SPEED));
    const careful = TRACKS.map((track) => drive(track, (rough) => Math.max(30, Math.min(130, 130 - rough * 14))));
    const sum = (runs: { result: unknown; left: number }[]) => runs.reduce((s, r) => s + (r.result === 'delivered' ? r.left : 0), 0);
    check('full speed everywhere delivers fewer crates than driving carefully', sum(rushed) < sum(careful), `${sum(rushed)} vs ${sum(careful)}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
