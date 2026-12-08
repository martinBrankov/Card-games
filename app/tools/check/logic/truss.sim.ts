/** The structure simulation of the building games (`src/game/truss`): lengths hold, forces match statics, wheels roll and climb, ropes only pull, a torn beam hangs. Run with `node tools/check/logic.mjs truss`. */
import { Truss, addVehicle, drive, tilt, vehiclePose } from '../../../src/game/truss';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const G = 600;

{
    // a chain of five links hanging from an anchor: the lengths hold, it comes to rest straight down
    const t = new Truss({ gravity: { x: 0, y: G }, damping: 3 });
    let prev = t.addNode({ x: 100, y: 50, fixed: true });
    const links = [];
    for (let i = 1; i <= 5; i++) {
        const node = t.addNode({ x: 100 + i * 20, y: 50, mass: 1 });
        links.push(t.addLink(prev, node));
        prev = node;
    }
    t.run(60 * 6);
    const worst = Math.max(...links.map((l) => Math.abs(l.length - l.rest) / l.rest));
    check('a hanging chain keeps its lengths (< 0.5 %)', worst < 0.005, `${(worst * 100).toFixed(3)} %`);
    check('…and hangs straight down at rest', Math.abs(prev.x - 100) < 2 && Math.abs(prev.y - 150) < 2, `end at ${prev.x.toFixed(1)}, ${prev.y.toFixed(1)}`);
    const top = links[0].force;
    check('the top link carries the weight of the five nodes (5 × g)', Math.abs(top - 5 * G) / (5 * G) < 0.05, `${top.toFixed(0)} vs ${5 * G}`);
}

{
    // a weight hung from two anchors by links at 45°: each pulls W / √2
    const t = new Truss({ gravity: { x: 0, y: G } });
    const left = t.addNode({ x: 0, y: 0, fixed: true });
    const right = t.addNode({ x: 200, y: 0, fixed: true });
    const weight = t.addNode({ x: 100, y: 100, mass: 10 });
    const a = t.addLink(left, weight);
    const b = t.addLink(right, weight);
    t.run(60 * 3);
    const want = (10 * G) / Math.SQRT2;
    check('two links at 45° each pull W/√2', Math.abs(a.force - want) / want < 0.03 && Math.abs(b.force - want) / want < 0.03, `${a.force.toFixed(0)}, ${b.force.toFixed(0)} vs ${want.toFixed(0)}`);
    // a strut from below instead pushes
    const t2 = new Truss({ gravity: { x: 0, y: G } });
    const foot = t2.addNode({ x: 100, y: 200, fixed: true });
    const side = t2.addNode({ x: 0, y: 100, fixed: true });
    const top = t2.addNode({ x: 100, y: 100, mass: 4 });
    const strut = t2.addLink(foot, top);
    t2.addLink(side, top);
    t2.run(60 * 3);
    check('a strut under a weight pushes (force < 0)', strut.force < 0 && Math.abs(-strut.force - 4 * G) / (4 * G) < 0.05, `${strut.force.toFixed(0)}`);
    strut.crush = 1000;
    strut.strength = 99999;
    t2.run(1);
    check('stress = push / crush', Math.abs(strut.stress - (4 * G) / 1000) < 0.2, strut.stress.toFixed(2));
}

{
    // a rope only pulls: slack, it carries nothing
    const t = new Truss({ gravity: { x: 0, y: G } });
    const anchor = t.addNode({ x: 0, y: 0, fixed: true });
    const ball = t.addNode({ x: 0, y: 50, mass: 1 });
    const rope = t.addLink(anchor, ball, { rest: 100, cable: true });
    t.run(10);
    check('a slack rope carries nothing and lets the weight fall', rope.force === 0 && ball.y > 50);
    t.run(60 * 4);
    check('…until it is taut (then it holds it at its length)', Math.abs(ball.y - 100) < 1.5 && rope.force > 0, `y ${ball.y.toFixed(1)}`);
}

const TRUCK = { length: 56, height: 20, wheelRadius: 8, axles: [8, 48], drop: 2, mass: 12, wheelMass: 1, spring: 0.0005 };
const flat = (t: Truss) => (t.ground = [{ a: { x: -1000, y: 300 }, b: { x: 3000, y: 300 } }]);

{
    const t = new Truss({ gravity: { x: 0, y: G } });
    flat(t);
    const truck = addVehicle(t, TRUCK, 100, 300, 1);
    t.run(60 * 2);
    const sink = Math.max(...truck.wheels.map((w) => w.y + w.radius - 300));
    check('a truck stands on the ground (wheels not sunk > 1 px), level, still', sink < 1 && tilt(truck) < 0.02 && t.resting(3), `sink ${sink.toFixed(2)}, tilt ${tilt(truck).toFixed(3)}, fastest ${Math.max(...t.nodes.map((n) => n.speed)).toFixed(2)}`);
    const x0 = vehiclePose(truck).x;
    drive(truck, 80);
    t.run(60 * 3);
    const speed = (vehiclePose(truck).x - x0) / 3;
    check('driven at 80 px/s it goes ≈ 80 px/s (after starting)', speed > 65 && speed < 82, `${speed.toFixed(1)} px/s`);
    check('…and its wheels turn forward', truck.wheels.every((w) => w.angle > 15), truck.wheels.map((w) => w.angle.toFixed(1)).join(' '));
    drive(truck, 0);
    t.run(60);
    check('the brake stops it', Math.abs(truck.body[0].vx) < 2, truck.body[0].vx.toFixed(2));
}

{
    // up a 20° slope it climbs; free on it, it rolls back down
    const t = new Truss({ gravity: { x: 0, y: G } });
    const slope = Math.tan((20 * Math.PI) / 180);
    t.ground = [
        { a: { x: -400, y: 300 }, b: { x: 200, y: 300 } },
        { a: { x: 200, y: 300 }, b: { x: 1200, y: 300 - 1000 * slope } },
    ];
    const truck = addVehicle(t, TRUCK, 100, 300, 1);
    drive(truck, 80);
    t.run(60 * 5);
    const p = vehiclePose(truck);
    check('a truck climbs a 20° slope', p.x > 400 && p.y < 300 - 60, `at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    drive(truck, null);
    const x1 = p.x;
    t.run(60 * 2);
    check('rolling freely it rolls back down', vehiclePose(truck).x < x1 - 20, vehiclePose(truck).x.toFixed(0));
}

{
    // a road of two solid links across a gap, held up by a triangle: the truck drives over and the deck holds
    const t = new Truss({ gravity: { x: 0, y: G } });
    t.ground = [
        { a: { x: -400, y: 300 }, b: { x: 100, y: 300 } },
        { a: { x: 100, y: 300 }, b: { x: 100, y: 600 } },
        { a: { x: 220, y: 600 }, b: { x: 220, y: 300 } },
        { a: { x: 220, y: 300 }, b: { x: 900, y: 300 } },
    ];
    const l = t.addNode({ x: 100, y: 300, fixed: true });
    const r = t.addNode({ x: 220, y: 300, fixed: true });
    const m = t.addNode({ x: 160, y: 300, mass: 2 });
    const under = t.addNode({ x: 160, y: 340, mass: 1 });
    const lowL = t.addNode({ x: 100, y: 340, fixed: true });
    const lowR = t.addNode({ x: 220, y: 340, fixed: true });
    const road = [t.addLink(l, m, { solid: true, thickness: 6 }), t.addLink(m, r, { solid: true, thickness: 6 })];
    for (const [a, b] of [[l, under], [under, r], [m, under], [lowL, under], [under, lowR]] as const) t.addLink(a, b);
    const truck = addVehicle(t, TRUCK, 0, 297, 1);
    drive(truck, 70);
    let lowest = 0;
    let carried = 0;
    for (let i = 0; i < 60 * 6; i++) {
        t.run(1);
        const p = vehiclePose(truck);
        if (p.x > 110 && p.x < 210) lowest = Math.max(lowest, p.y);
        carried = Math.max(carried, ...road.map((link) => Math.abs(link.force)));
    }
    const p = vehiclePose(truck);
    check('a truck drives across a braced two-link deck', p.x > 260 && p.y < 300, `at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    // on the deck (its top 3 px above the ground) the body's centre rests at 300 − 3 − 8 − 2 − 10 = 277
    check('…the deck sags < 4 px under it', lowest - 277 < 4, `lowest body y ${lowest.toFixed(1)}`);
    check('…and the deck carried it (road links pushed / pulled)', carried > 1000, carried.toFixed(0));
    // tear the middle strut: it hangs from one node, carries nothing
    const strut = t.links.find((link) => link.a === m && link.b === under)!;
    const loose = t.detach(strut);
    t.run(30);
    check('a torn link gets a node of its own and carries nothing', strut.broken && strut.force === 0 && (strut.a === loose || strut.b === loose));
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
