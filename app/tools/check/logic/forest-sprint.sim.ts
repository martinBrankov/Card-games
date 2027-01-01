import { slidePose } from '../../../src/components/slidePose';
import { fresh, act, tick, score, type Run, type Prop } from '../../../src/game/forest-sprint/moves';
import { SprintLogic } from '../../../src/game/forest-sprint/SprintLogic';
function check(ok: boolean, label: string) {
    if (!ok) throw new Error(label);
}
const run = (kind: Prop['kind']): Run => ({ ...act(fresh(1), 'start'), next: 200, objects: [{ at: 4, lane: 0, height: 0.8, kind }] });
check(tick(run('rock'), 0.6).hearts === 2, 'damage only once');
check(tick(act(run('rock'), 'left'), 0.6).hearts === 3, 'dodge');
check(tick(act(run('log'), 'up'), 0.6).hearts === 3, 'jump');
check(tick(act(run('gate'), 'down'), 0.6).hearts === 3, 'slide');
check(tick(act(run('gate'), 'up'), 0.6).hearts === 2, 'gate blocks jumping');
const sliding = act(run('gate'), 'down');
const depth = (s: Run) => slidePose(s.time - s.slideSince, s.slide);
const low = tick(sliding, .25);
check(depth(sliding) === 0 && depth(tick(sliding, .05)) > 0 && depth(low) === 1, 'enter slide');
check(depth(act(low, 'down')) === 1 && depth(act(low, 'up')) === 0, 'extend or jump out');
check(depth(tick(low, .46)) < 1 && depth(tick(low, .55)) === 0, 'rise from slide');
const coins = tick(run('coin'), 0.65);
check(coins.coins === 1 && score(coins) === 11, 'score');
const heart = tick({ ...run('heart'), hearts: 1 }, 0.65);
check(heart.hearts === 2 && heart.coins === 0 && !heart.objects.some((o) => o.kind === 'heart' && o.at === 4), 'a heart gives a life');
check(tick({ ...run('heart'), hearts: 5 }, 0.65).hearts === 5, 'never more than five');
const paused = act(coins, 'pause');
check(tick(paused, 5) === paused && act(paused, 'pause').phase === 'running', 'pause');
check(tick({ ...run('rock'), hearts: 1 }, 0.6).phase === 'over', 'end');
const game = new SprintLogic();
game.start({ seed: 1 });
game.send({ type: 'input', action: 'start' });
game.send({ type: 'frame', dt: 1 });
check(game.snapshot!.context.distance >= 10, 'start');
game.send({ type: 'restart' });
check(game.snapshot!.context.phase === 'ready' && game.snapshot!.context.distance === 0, 'restart');
game.destroy();
const solid = (p: Prop) => p.kind !== 'coin' && p.kind !== 'heart';
let hearts = 0;
for (let seed = 1; seed <= 25; seed++) {
    let c = act(fresh(seed), 'start');
    for (let i = 0; i < 2000; i++) {
        const next = c.objects.find((p) => solid(p) && p.at > c.distance - 0.8);
        if (next) {
            const blocked = c.objects.filter((p) => solid(p) && p.at === next.at).map((p) => p.lane);
            const free = [-1, 0, 1].find((l) => !blocked.includes(l));
            check(free !== undefined, 'free lane');
            if (free !== c.lane) c = act(c, free! < c.lane ? 'left' : 'right');
        }
        c = tick(c, 0.1);
    }
    check(c.distance > 3500 && c.hearts >= 3 && c.objects.length < 65, 'long run ' + seed);
    hearts += c.hearts;
}
check(hearts > 100, 'hearts are found on the way');
console.log('✓ 25 long runs, jump, slide, dodge, pickups, pause and restart');

// Take the ramp without jumping, then check the three ways off the deck.
function until(s: Run, at: number) {
    while (s.phase === 'running' && s.distance < at) s = tick(s, 1 / 60);
    check(s.phase === 'running', 'reached ' + at);
    return s;
}
const ramp = until(act(fresh(1), 'right'), 44);
check(ramp.floor >= 1.5 && ramp.floor < 1.6 && !ramp.y, 'runs up ramp');
const deck = until(ramp, 54);
check(deck.floor === 3 && !deck.y && deck.coins > ramp.coins, 'collects coins upstairs');
const air = tick(act(deck, 'up'), 0.3);
check(air.floor === 3 && air.y > 1, 'jump from bridge');
check(!tick(air, 0.6).y && tick(air, 0.6).floor === 3, 'land on bridge');
const falling = tick(act(deck, 'left'), 0.16);
check(falling.floor === 0 && falling.y > 2 && falling.cameraFloor > 2, 'fall from side without snapping');
const below = tick(falling, 0.6);
check(!below.y && !below.cameraFloor, 'land on ground');
check(tick(act(below, 'right'), 0.3).floor === 0, 'cannot walk through bridge wall');
const exit = until(deck, 87);
check(exit.floor === 0 && exit.y === 0 && exit.coins === 18 && exit.hearts === 3, 'follow all coins back down');
const second = until({ ...act(fresh(2), 'left'), distance: 152, objects: [], next: 170 }, 172);
check(second.floor === 3, 'next ramp on left');
console.log('✓ both ramps, jumping on deck, dismount, coins and camera');
