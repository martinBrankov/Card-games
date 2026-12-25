import { COURSE, GEMS, PADS } from '../../../src/game/super-rabbit/level';
import { fresh, hold, pause, press, tick, type Run } from '../../../src/game/super-rabbit/moves';
import { RabbitLogic } from '../../../src/game/super-rabbit/RabbitLogic';

function check(ok: boolean, label: string) {
    if (!ok) throw new Error(label);
}
const alone = (s: Run): Run => ({ ...s, foes: s.foes.map((f) => ({ ...f, beaten: true })) });
const right = { dir: 1, hit: false };
const still = { dir: 0, hit: false };
const run = (s: Run, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) s = tick(s, 1 / 60);
    return s;
};

const walked = run(hold(alone(fresh()), right), 1);
check(walked.x > 450 && walked.carrots === 3 && walked.h === 0, 'walks and picks carrots');
check(run(hold(walked, still), 1).vx < 1, 'stops');
const jumped = tick(press(fresh(), 'jump'), 0.2);
check(jumped.h > 100 && jumped.jumps === 1, 'jumps');
check(tick(press(jumped, 'jump'), 0.05).jumps === 1, 'no second jump in the air');
check(run(jumped, 1).standing === 0, 'lands');

const under = { ...alone(fresh()), x: PADS[0].x };
const up = run(press(under, 'jump'), 1.2);
check(up.standing === PADS[0].h, 'lands on the ledge above');
check(run(press(up, 'drop'), 1).standing === 0, 'drops through the ledge');
check(tick({ ...up, h: 400, standing: null }, 0.09).h < 400 && run({ ...up, h: 400, vy: -3000, standing: null }, 0.5).standing === PADS[0].h, 'a fast fall does not skip the ledge');

const meet = (s: Run, change: Partial<Run> = {}) => ({ ...s, x: 640, ...change });
const hurt = tick(meet(fresh()), 0.02);
check(hurt.hearts === 2 && hurt.safe > 1, 'an enemy hurts');
check(run(hurt, 0.5).hearts === 2, 'once, then it is safe for a while');
check(tick(meet(fresh(), { hearts: 1 }), 0.02).phase === 'lost', 'the last heart ends the run');
const struck = tick(press(meet(fresh()), 'hit'), 0.02);
check(struck.kills === 1 && struck.hearts === 3, 'a hit beats an enemy');
const stomped = run(meet(fresh(), { h: 130, vy: -100, standing: null }), 0.25);
check(stomped.kills === 1 && stomped.hearts === 3 && stomped.vy > 0, 'a jump on its head too');

const heart = fresh().items.find((i) => i.kind === 'heart')!;
const at = { ...alone(fresh()), x: heart.x, h: heart.h - 40, standing: null };
check(tick(at, 0.01).hearts === 3 && !tick(at, 0.01).items.find((i) => i.kind === 'heart')!.taken, 'a heart waits while all three are full');
check(tick({ ...at, hearts: 1 }, 0.01).hearts === 2, 'a heart heals');

const paused = pause(walked);
check(tick(paused, 1) === paused && press(paused, 'jump') === paused && pause(paused).phase === 'playing' && !paused.held.dir, 'pause');

// Every ledge can be reached from the ground or another one: a jump rises 186 points and carries about 340.
const reached = new Set<number>();
for (let grew = true; grew; ) {
    grew = false;
    PADS.forEach((p, i) => {
        if (reached.has(i)) return;
        const near = p.h < 175 || PADS.some((q, j) => reached.has(j) && p.h - q.h < 175 && Math.abs(p.x - q.x) - (p.w + q.w) * 0.47 < 180);
        if (near) grew = !!reached.add(i);
    });
}
check(reached.size === PADS.length, 'ledges out of reach: ' + PADS.map((_, i) => i).filter((i) => !reached.has(i)));
check(fresh().items.filter((i) => i.kind === 'gem').length === GEMS, 'crystals');

/** Runs to the gate at 60, 20 and 11 frames a second, hitting all the way. */
for (const fps of [60, 20, 11.2]) {
    let s = hold(fresh(), { dir: 1, hit: true });
    for (let t = 0; t < 60 && s.phase === 'playing'; t += 1 / fps) s = tick(s, 1 / fps);
    check(s.phase === 'won' && s.x >= COURSE.end - 18, `the gate at ${fps} fps: ${s.phase} at ${Math.round(s.x)}`);
}
const game = new RabbitLogic();
game.start(undefined);
game.send({ type: 'hold', held: right });
game.send({ type: 'frame', dt: 0.5 });
check(game.snapshot!.context.x > COURSE.start + 100, 'the machine runs');
game.send({ type: 'restart' });
check(game.snapshot!.context.x === COURSE.start && game.snapshot!.context.items.every((i) => !i.taken), 'restart');
game.destroy();
console.log('✓ walk, jump, ledges, enemies, hearts, pause, every ledge in reach, the gate at three frame rates');
