import {
    camps,
    clamp,
    delta,
    distance,
    nearby,
    radius,
    random,
    stream,
    idle,
    type Animal,
    type Controls,
    type Point,
    type Valley,
} from '../../components/wild/valley';
import { WILD_TEXTS } from './config';

const news = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

function animal(kind: Animal['kind'], x: number, z: number, yaw: number, team = 3): Animal {
    return { kind, x, z, team, yaw, speed: 0, stride: 0, hp: 100, bite: 0, hurt: 0, rest: 0 };
}
export function fresh(): Valley {
    const rand = random(253);
    const animals = [animal('wolf', 0, 32, -2.34, 0), animal('stag', -2.95, 16, 1.15), animal('hare', 2.8, 21, -1.2)];
    for (const team of [1, 2]) {
        const c = camps[team];
        for (const dx of [-2, 2]) animals.push(animal('wolf', c.x + dx, c.z, Math.PI, team));
    }
    for (let i = 0; i < 32; i++) {
        const angle = rand() * 6.28,
            r = 28 + rand() * 70;
        const x = Math.sin(angle) * r,
            z = Math.cos(angle) * r;
        if (Math.abs(x) < 10 && z > 0) continue;
        animals.push(animal(i % 2 ? 'hare' : 'stag', x, z, angle));
    }
    return {
        animals,
        time: 0,
        yaw: 0,
        pitch: 0,
        stamina: 100,
        howl: 0,
        kills: [0, 0, 0],
        owner: [3, 1, 2, 3, 3],
        goal: [-1, 3, 4],
        phase: 'roam',
        resume: 'roam',
        message: '',
        until: 0,
    };
}
export function pause(s: Valley): Valley {
    if (s.phase === 'lost') return fresh();
    if (s.phase === 'won') return { ...s, phase: 'free', resume: 'free' };
    if (s.phase === 'pause') return { ...s, phase: s.resume };
    return { ...s, resume: s.phase, phase: 'pause' };
}
const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z);
function message(s: Valley, text: string) {
    s.message = text;
    s.until = s.time + 2.8;
}
/** Steer a pursuit round the near side of a trunk without taking over manual movement. */
function steer(a: Animal, goal: Point) {
    const yaw = angle(a, goal);
    let offset = 0;
    for (const obj of nearby(a)) {
        const dx = obj.x - a.x,
            dz = obj.z - a.z;
        const along = dx * Math.sin(yaw) - dz * Math.cos(yaw);
        const across = dx * Math.cos(yaw) + dz * Math.sin(yaw);
        const r = obj.r + 0.55;
        if (along < 0 || along > r + 1.4 || Math.abs(across) > r || along > distance(a, goal)) continue;
        const avoid = (across < 0 ? 1 : -1) * Math.atan2(r - Math.abs(across), Math.max(0.15, along - r));
        if (Math.abs(avoid) > Math.abs(offset)) offset = avoid;
    }
    return yaw + offset;
}
function move(a: Animal, yaw: number, speed: number, dt: number) {
    a.yaw += delta(yaw - a.yaw) * Math.min(1, dt * 13);
    a.speed += (speed - a.speed) * Math.min(1, dt * 10);
    const step = dt * a.speed * (Math.abs(stream(a.z) - a.x) < 4 ? 0.74 : 1);
    a.stride += step * (a.kind === 'hare' ? 4 : 2.25);
    a.x += step * Math.sin(a.yaw);
    a.z -= step * Math.cos(a.yaw);
    for (const p of nearby(a)) {
        const d = distance(p, a),
            r = p.r + (a.kind === 'hare' ? 0.14 : 0.39);
        if (d >= r) continue;
        const dir = d ? angle(p, a) : 0;
        a.x = p.x + Math.sin(dir) * r;
        a.z = p.z - Math.cos(dir) * r;
        if (a.kind !== 'wolf') a.yaw += 0.4;
    }
    const ratio = Math.max(1, Math.hypot(a.x, a.z) / radius);
    a.x /= ratio;
    a.z /= ratio;
}
function nearest(s: Valley, a: Animal, range: number, accept: (v: Animal) => boolean) {
    let found: Animal | undefined;
    for (const v of s.animals) {
        if (v === a || v.rest || !accept(v)) continue;
        const d = distance(a, v);
        if (d < range) {
            found = v;
            range = d;
        }
    }
    return found;
}
function strike(s: Valley, a: Animal, target?: Animal) {
    if (a.bite) return;
    a.bite = a.team === 0 ? 0.59 : 1.4;
    if (!target || target.rest) return;
    a.yaw = angle(a, target);
    target.hurt = 0.32;
    target.hp -= target.kind !== 'wolf' ? 100 : a === s.animals[0] ? 52 : 14;
    if (target.hp > 0) return;
    if (target === s.animals[0]) {
        s.phase = 'lost';
        return;
    }
    target.rest = target.kind === 'wolf' ? 24 : 30;
    if (target.kind === 'wolf') {
        if (!a.team) message(s, news(WILD_TEXTS.retreat, { pack: WILD_TEXTS.packs[target.team] }));
        return;
    }
    s.kills[a.team]++;
    a.hp = Math.min(100, a.hp + 35);
    if (!a.team) {
        s.stamina = 100;
        message(s, (target.kind === 'stag' ? 'Елен' : 'Заек') + '  ·  Успешен лов');
        if (s.kills[0] === 2) {
            s.animals.push(animal('wolf', a.x + 2, a.z + 2, a.yaw, 0));
            message(s, 'Към теб се присъедини вълк');
        }
    }
}
function player(s: Valley, k: Controls, dt: number) {
    const a = s.animals[0];
    s.yaw = delta(s.yaw + k.turn);
    s.pitch = clamp(s.pitch + k.tilt, -0.24, 0.65);
    const speed = Math.min(1, Math.hypot(k.right, k.forward));
    let yaw = speed ? s.yaw + Math.atan2(k.right, k.forward) : a.yaw;
    const run = !!speed && k.run && s.stamina > 1;
    s.stamina = clamp(s.stamina + dt * (run ? -9 : speed ? 6 : 14), 0, 100);
    if (a.hurt === 0 && !run) a.hp = Math.min(100, a.hp + dt * 1.2);
    if (k.call && !s.howl) {
        s.howl = 3;
        const i = camps.findIndex((c) => distance(c, a) < 9);
        if (i < 0) message(s, 'Приближи се до ромб на картата');
        else if (s.owner[i] === 0) message(s, 'Това е твоя територия');
        else if (nearest(s, a, 9, (v) => v.kind === 'wolf' && v.team !== 0)) message(s, 'Първо прогони съперниците');
        else {
            s.owner[i] = 0;
            message(s, news(WILD_TEXTS.yours, { land: WILD_TEXTS.camps[i] }));
        }
    }
    const target = k.hunt && (nearest(s, a, 10, (v) => v.kind === 'wolf' && v.team !== 0) ?? nearest(s, a, 24, (v) => v.team !== 0));
    if (target) {
        yaw = steer(a, target);
        s.yaw += delta(angle(a, target) - s.yaw) * Math.min(1, dt * 4);
    }
    const chase = target && distance(a, target) > 2.5;
    move(a, yaw, chase ? 10 : target ? 0 : speed * (run ? 11 : 6), dt);
    if (k.hunt && (!target || distance(a, target) < 3)) strike(s, a, target || undefined);
    if (Math.hypot(a.x, a.z) > radius - 0.5 && s.time > s.until) message(s, 'Край на долината  ·  Обърни се');
}
function wildlife(s: Valley, a: Animal, i: number, dt: number) {
    const threat = nearest(s, a, 10, (v) => v.kind === 'wolf');
    let yaw = threat ? angle(threat, a) + 0.36 * Math.sin(s.time * 2 + i) : a.yaw + 0.35 * dt;
    if (Math.hypot(a.x, a.z) > radius - 5) yaw = angle(a, { x: 0, z: 0 });
    move(a, yaw, threat ? (a.kind === 'hare' ? 6.1 : 7.6) : Math.sin(s.time * 0.5 + i) < -0.5 ? 0.75 : 0, dt);
}
/** Each rival pair takes a circuit through the five landmarks and defends its claim. */
function pack(s: Valley, a: Animal, i: number, dt: number) {
    const team = a.team,
        leader = s.animals[0];
    const rival = nearest(s, a, 13, (v) => v.kind === 'wolf' && v.team !== team);
    const quarry = rival ?? (team ? nearest(s, a, 7, (v) => v.kind !== 'wolf') : undefined);
    const c = camps[s.goal[team]];
    const delay = team && s.time < 20;
    const home = delay ? camps[team] : (c ?? leader);
    const goal = quarry ?? { x: home.x + (i % 2 ? -2 : 2), z: home.z + (team ? 0 : 1.8) };
    const d = distance(a, goal);
    move(a, steer(a, goal), d < 1.45 ? 0 : quarry ? 8.3 : team ? 2.7 : Math.min(12, d * 2), dt);
    if (quarry && d < 2.3) strike(s, a, quarry);
    if (team && !delay && !rival && distance(a, c) < 5) {
        const index = s.goal[team];
        if (s.owner[index] === 0) message(s, news(WILD_TEXTS.took, { pack: WILD_TEXTS.packs[team], land: WILD_TEXTS.camps[index] }));
        s.owner[index] = team;
        s.goal[team] = (index + (team === 1 ? 2 : 3)) % camps.length;
    }
}
export function tick(before: Valley, dt: number, keys: Controls = idle()): Valley {
    if (before.phase !== 'roam' && before.phase !== 'free') return before;
    const s = { ...before, animals: before.animals.map((a) => ({ ...a })), kills: [...before.kills], owner: [...before.owner], goal: [...before.goal] };
    s.time += dt;
    s.howl = Math.max(0, s.howl - dt);
    s.animals.forEach((a, i) => {
        a.bite = Math.max(0, a.bite - dt);
        a.hurt = Math.max(0, a.hurt - dt);
        if (a.rest) {
            a.rest = Math.max(0, a.rest - dt);
            if (!a.rest) {
                const c = a.team === 0 ? s.animals[0] : camps[a.kind === 'wolf' ? a.team : i % 5];
                Object.assign(a, animal(a.kind, c.x + Math.sin(i) * 9, c.z + Math.cos(i) * 9, i, a.team));
            }
        } else if (!i) player(s, keys, dt);
        else if (a.kind !== 'wolf') wildlife(s, a, i, dt);
        else pack(s, a, i, dt);
    });
    if (s.phase === 'roam' && s.owner.filter((v) => !v).length >= 3 && s.kills[0] >= 2) s.phase = 'won';
    return s;
}
