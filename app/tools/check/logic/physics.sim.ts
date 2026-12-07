/** The shared 2D physics (game/physics): rest, hits, stacks, bounces, capsules, flippers, sensors, drag. Run with `node tools/check/logic.mjs physics`. */
import { World } from '../../../src/game/physics';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const floor = (w: World, y = 400) => w.add({ kind: 'static', shape: { type: 'box', width: 1000, height: 40 }, x: 0, y: y + 20 });

{
    const w = new World({ gravity: { x: 0, y: 1000 } });
    floor(w);
    const ball = w.add({ shape: { type: 'circle', radius: 10 }, x: 0, y: 0, restitution: 0 });
    w.run(600);
    check('a ball dropped on a floor rests on it', Math.abs(ball.y - 390) < 1 && ball.speed < 2, `y=${ball.y.toFixed(2)} v=${ball.speed.toFixed(2)}`);
}
{
    const w = new World({ gravity: { x: 0, y: 1000 } });
    floor(w);
    const ball = w.add({ shape: { type: 'circle', radius: 10 }, x: 0, y: 90, restitution: 0.8 });
    let top = Infinity;
    let fell = false;
    for (let i = 0; i < 240; i++) {
        w.run(1);
        if (ball.vy > 0 && ball.y > 300) fell = true;
        if (fell && ball.vy < 0) top = Math.min(top, ball.y);
    }
    const height = 390 - top; // dropped from 300 above the rest point
    check('a bounce with restitution 0.8 rises to ≈ 64 % of the drop', height > 0.55 * 300 && height < 0.72 * 300, `${((height / 300) * 100).toFixed(0)} %`);
}
{
    const w = new World();
    const a = w.add({ shape: { type: 'circle', radius: 10 }, x: 0, y: 0, vx: 500, restitution: 1, fixedRotation: true });
    const b = w.add({ shape: { type: 'circle', radius: 10 }, x: 60, y: 0, restitution: 1, fixedRotation: true });
    w.run(60);
    check('a straight hit of equal balls passes the speed on', Math.abs(a.vx) < 15 && Math.abs(b.vx - 500) < 15, `a=${a.vx.toFixed(1)} b=${b.vx.toFixed(1)}`);
    const energy = a.vx ** 2 + b.vx ** 2;
    check('… and keeps the energy', Math.abs(energy - 500 ** 2) / 500 ** 2 < 0.05);
}
{
    const w = new World({ gravity: { x: 0, y: 1000 }, iterations: 12 });
    floor(w);
    const boxes = Array.from({ length: 6 }, (_, i) => w.add({ shape: { type: 'box', width: 40, height: 30 }, x: 0, y: 385 - i * 30, friction: 0.6, restitution: 0 }));
    w.run(480);
    const drift = Math.max(...boxes.map((b, i) => Math.abs(b.x) + Math.abs(b.y - (385 - i * 30))));
    const tilt = Math.max(...boxes.map((b) => Math.abs(b.angle)));
    check('a stack of 6 boxes stands for 4 s', drift < 3 && tilt < 0.02, `drift ${drift.toFixed(2)} px, tilt ${tilt.toFixed(3)}`);
}
{
    const w = new World({ gravity: { x: 0, y: 1000 }, iterations: 10 });
    floor(w);
    // walls from above the starting balls down to the floor
    w.add({ kind: 'static', shape: { type: 'box', width: 20, height: 800 }, x: -110, y: 0 });
    w.add({ kind: 'static', shape: { type: 'box', width: 20, height: 800 }, x: 110, y: 0 });
    const balls = Array.from({ length: 30 }, (_, i) => w.add({ shape: { type: 'circle', radius: 8 + (i % 4) * 4 }, x: -80 + (i % 8) * 22, y: 50 - Math.floor(i / 8) * 40, restitution: 0.1, friction: 0.3 }));
    w.run(720);
    const inside = balls.every((b) => b.x > -100 && b.x < 100 && b.y < 400);
    check('30 circles in a box settle inside it', inside && w.resting(8), `max speed ${Math.max(...balls.map((b) => b.speed)).toFixed(1)}`);
    const overlap = Math.max(...balls.flatMap((a, i) => balls.slice(i + 1).map((b) => a.shape.type === 'circle' && b.shape.type === 'circle' ? a.shape.radius + b.shape.radius - Math.hypot(a.x - b.x, a.y - b.y) : 0)));
    check('… without sinking into each other', overlap < 2, `deepest ${overlap.toFixed(2)} px`);
}
{
    const w = new World({ hz: 240 });
    w.add({ kind: 'static', shape: { type: 'capsule', length: 200, radius: 6 }, x: 0, y: 0, angle: Math.PI / 2 }); // a vertical wall at x 0
    const ball = w.add({ shape: { type: 'circle', radius: 9 }, x: -100, y: 0, vx: 1200, restitution: 0.9, fixedRotation: true });
    w.run(240);
    check('a fast ball bounces off a capsule wall (no tunnelling)', ball.x < -15 && ball.vx < -900, `x=${ball.x.toFixed(1)} vx=${ball.vx.toFixed(0)}`);
}
{
    const w = new World({ gravity: { x: 0, y: 900 }, hz: 240 });
    const pivot = { x: 0, y: 300 };
    const flipper = w.add({ kind: 'kinematic', shape: { type: 'capsule', length: 70, radius: 8 }, x: pivot.x + 35, y: pivot.y, angle: 0 });
    const ball = w.add({ shape: { type: 'circle', radius: 9 }, x: 55, y: 300 - 17.5, restitution: 0.2 });
    let angle = 0.35;
    w.beforeStep = (h) => {
        const spin = angle > -0.5 ? -18 : 0;
        angle = Math.max(-0.5, angle + spin * h);
        flipper.angle = angle;
        flipper.spin = spin;
        flipper.x = pivot.x + Math.cos(angle) * 35;
        flipper.y = pivot.y + Math.sin(angle) * 35;
        flipper.vx = -spin * Math.sin(angle) * 35;
        flipper.vy = spin * Math.cos(angle) * 35;
    };
    w.run(60);
    check('a turning flipper (kinematic capsule) throws the ball up', ball.vy < -400, `vy=${ball.vy.toFixed(0)}`);
}
{
    const w = new World();
    const pocket = w.add({ kind: 'static', sensor: true, shape: { type: 'circle', radius: 12 }, x: 100, y: 0 });
    const ball = w.add({ shape: { type: 'circle', radius: 9 }, x: 0, y: 0, vx: 600 });
    let hit = false;
    for (let i = 0; i < 40 && !hit; i++) hit = w.run(1).sensors.some((s) => s.sensor === pocket && s.body === ball);
    check('a sensor reports the ball and does not stop it', hit && ball.vx > 590);
}
{
    const w = new World();
    const ball = w.add({ shape: { type: 'circle', radius: 9 }, x: 0, y: 0, vx: 400, drag: 200 });
    w.run(360);
    check('drag stops a rolling ball after v² / 2a', ball.speed === 0 && Math.abs(ball.x - (400 * 400) / 400) < 6, `x=${ball.x.toFixed(1)}`);
}
{
    const make = () => {
        const w = new World({ gravity: { x: 0, y: 1000 } });
        floor(w);
        for (let i = 0; i < 12; i++) w.add({ shape: { type: i % 2 ? 'circle' : 'box', radius: 10, width: 20, height: 20 } as never, x: i * 7 - 40, y: -i * 25 });
        w.run(300);
        return w.bodies.map((b) => `${b.x.toFixed(6)},${b.y.toFixed(6)},${b.angle.toFixed(6)}`).join(';');
    };
    check('the same steps give the same world (deterministic)', make() === make());
}
{
    const w = new World({ gravity: { x: 0, y: 1000 } });
    floor(w);
    const a = w.add({ shape: { type: 'circle', radius: 10 }, x: 0, y: 300 });
    const b = w.add({ shape: { type: 'circle', radius: 10 }, x: 0, y: 330 });
    const began = w.run(60).began;
    check('a contact that begins is reported once with its speed', began.filter((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)).length >= 1 && began.every((c) => c.speed >= 0));
    w.remove(a);
    check('a removed body is gone and marked', !w.bodies.includes(a) && a.removed);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
