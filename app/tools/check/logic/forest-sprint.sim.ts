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
const nuts = tick(run('nut'), 0.65);
check(nuts.nuts === 1 && score(nuts) === 11, 'score');
const heart = tick({ ...run('heart'), hearts: 1 }, 0.65);
check(heart.hearts === 2 && heart.nuts === 0 && !heart.objects.some((o) => o.kind === 'heart' && o.at === 4), 'a heart gives a life');
check(tick({ ...run('heart'), hearts: 5 }, 0.65).hearts === 5, 'never more than five');
const paused = act(nuts, 'pause');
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
const solid = (p: Prop) => p.kind !== 'nut' && p.kind !== 'heart';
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
