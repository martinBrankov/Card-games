import { fresh, tick, type Battle } from '../../../src/game/tank-guard/moves';
import { TankLogic } from '../../../src/game/tank-guard/TankLogic';
function check(ok: boolean, label: string) {
    if (!ok) throw new Error(label);
    console.log('✓ ' + label);
}
const idle = { dir: -1, fire: false };
function hit(b: Battle, x: number, y: number, enemy = false) {
    return tick({ ...b, phase: 'active', shots: [{ x, y, enemy, dir: 0 }] }, 0.005, idle);
}
const start = fresh();
for (const [dir, [x, y]] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
].entries()) {
    const b = fresh();
    b.tiles.fill('.');
    Object.assign(b.hero, { x: 6, y: 7, dir });
    const shot = tick(b, 0.001, { dir: -1, fire: true }).shots[0];
    check(Math.hypot(shot.x - 6 - x * 0.671, shot.y - 7 - y * 0.671) < 1e-6, 'muzzle alignment ' + dir);
}
check(tick(start, 0.05, idle) === start, 'no attack before the first input');
const driver = { ...idle, relative: true };
const turned = tick(start, 0.04, { ...driver, turn: 1 });
check(turned.hero.dir === 1 && turned.hero.x === 4 && turned.hero.y === 14, 'turn in place');
const retreat = tick(turned, 0.05, { ...driver, dir: 2, fire: true });
check(retreat.hero.x < 4 && retreat.hero.dir === 1 && retreat.shots.every((s) => s.dir === 1), 'reverse while facing forward');
const blocked = tick(turned, 0.05, { ...driver, dir: 0 });
check(blocked.hero.x === 4, 'solid brick stops the tank in 3D');
const forward = tick(start, 0.06, { ...driver, dir: 0 });
check(forward.hero.y < 14 && forward.hero.x === 4, 'move forward in the corridor');
let switching = tick(forward, 0.06, { ...driver, turn: 3 });
for (let i = 0; i < 5; i++) switching = tick(switching, 0.06, idle);
check(
    switching.hero.x === 4 && switching.hero.y === 13 && switching.hero.dir === 3,
    'turning mid-step finishes the original tile',
);
const brick = hit(start, 1, 1);
check(brick.tiles[14] === 'b' && hit(brick, 1, 1).tiles[14] === '.' && start.tiles[14] === 'B', 'two hits breach a wall');
check(hit(start, 1, 4).tiles[53] === 'S', 'steel stops shots');
check(
    hit(start, 6, 14).phase === 'active' && hit(start, 6, 14, true).phase === 'lost',
    'only enemies can destroy the radio base',
);
check(
    hit(start, 4, 14, true).lives === 3 && hit({ ...start, shield: 0, lives: 1 }, 4, 14, true).phase === 'lost',
    'protection and last life',
);
const armor = hit(fresh(2), 11, 0);
check(armor.foes[1].hp === 1 && hit(armor, 11, 0).score === 200, 'heavy armor');
const bonus = hit({ ...start, bonus: { x: 4, y: 14 } }, 2, 2);
check(bonus.rapid === 8 && bonus.shield === 8 && !bonus.bonus, 'power-up');
const machine = new TankLogic();
machine.start(undefined);
machine.send({ type: 'frame', dt: 0.05, input: { dir: 0, fire: true } });
machine.send({ type: 'pause' });
check(machine.snapshot?.context.phase === 'pause', 'pause');
machine.send({ type: 'confirm' });
check(machine.snapshot?.context.phase === 'active', 'resume');
machine.send({ type: 'restart' });
check(machine.snapshot?.context.phase === 'ready', 'restart');
machine.destroy();
for (let level = 1; level <= 5; level++) {
    let b = fresh(level);
    check(b.tiles.length === 195 && b.tiles[188] === 'H', 'map ' + level);
    for (let i = 0; i < 1800 && b.phase !== 'lost' && b.phase !== 'clear'; i++) {
        b = tick(b, 0.04, { dir: Math.floor(i / 23) % 4, fire: true });
        for (const t of [b.hero, ...b.foes]) {
            const v = b.tiles[Math.round(t.y) * 13 + Math.round(t.x)];
            if (v !== '.' && v !== 'T') throw new Error('tank inside wall ' + level);
        }
    }
    check(b.phase === 'lost' || b.phase === 'clear', 'battle resolves on map ' + level);
}
check(hit({ ...start, left: 0, foes: [start.foes[0]] }, 1, 0).phase === 'clear', 'last enemy wins the wave');
