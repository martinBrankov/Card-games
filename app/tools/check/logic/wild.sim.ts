import { fresh, pause, tick } from '../../../src/game/wild/moves';
import { camps, idle, radius } from '../../../src/components/wild/valley';
function check(ok: boolean, label: string) {
    if (!ok) throw new Error(label);
}
const origin = fresh();
const paused = pause(origin);
check(tick(paused, 0.1) === paused && pause(paused).phase === 'roam', 'pause');
let s = origin;
for (let i = 0; i < 420; i++) s = tick(s, 1 / 60, { ...idle(), hunt: true });
check(s.kills[0] >= 1 && origin.kills[0] === 0 && origin.animals[0].z === 32, 'pursuit, immutable tick');
for (let i = s.kills[0]; i < 2; i++) {
    s.animals[1] = { ...s.animals[1], x: s.animals[0].x + 1, z: s.animals[0].z, rest: 0, hp: 100 };
    s.animals[0].bite = 0;
    s = tick(s, 0.04, { ...idle(), hunt: true });
}
check(s.animals.filter((a) => a.team === 0).length === 2, 'second hunt recruits exactly one companion');
for (const i of [0, 3, 4]) {
    Object.assign(s.animals[0], camps[i]);
    s.howl = 0;
    s = tick(s, 0.04, { ...idle(), call: true });
    check(s.owner[i] === 0, 'new claim');
}
check(s.phase === 'won' && pause(s).phase === 'free', 'win then explore');
s = fresh();
Object.assign(s.animals[0], camps[1]);
s = tick(s, 0.04, { ...idle(), call: true });
check(s.owner[1] === 1, 'cannot claim a guarded camp');
for (let i = 0; i < 300; i++) s = tick(s, 0.05);
check(s.phase === 'lost' && pause(s).animals[0].hp === 100, 'defeat and restart');
s = fresh();
for (let i = 0; i < 1700; i++) s = tick(s, 0.05);
check(s.owner[3] === 1 || s.owner[4] === 2, 'rival wolves compete for land');
check(
    s.animals.every((a) => Math.hypot(a.x, a.z) <= radius + 0.001),
    'world bounds',
);
console.log('✓ pursuit, pack recruitment, defended lands, rival expansion, win, loss, pause and restart');
