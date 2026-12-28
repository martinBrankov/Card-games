const maps = [
    [
        '.............',
        '.BB..B.B..BB.',
        '.BB..B.B..BB.',
        '....TT.TT....',
        '.S.B..S..B.S.',
        '...BB...BB...',
        '.T...BBB...T.',
        '.SB.T...T.BS.',
        '....T.S.T....',
        '.BB...B...BB.',
        '..B.B...B.B..',
        '.T....S.B..T.',
        '...B.B.......',
        '.BBB.BBB..BB.',
        '.....BHB.....',
    ],
    [
        '.............',
        '...S..B..S...',
        '.B...BBB...B.',
        '.B.T.....T.B.',
        '...TT.S.TT...',
        '.BS...B...SB.',
        '....B...B....',
        'BBB.B.T.B.BBB',
        '....S.T.S....',
        '.T....B....T.',
        '.T.BB...BB.T.',
        '...S..B..S...',
        '.B.........B.',
        '...T.BBB.T...',
        '.....BHB.....',
    ],
    [
        '.............',
        '.TT..B.B..TT.',
        '.TS..B.B..ST.',
        '....B...B....',
        'BB..B.S.B..BB',
        '...T.....T...',
        '.B.T.BBB.T.B.',
        '.B...BSB...B.',
        '..SS.....SS..',
        '.....T.T.....',
        '.BBB.T.T.BBB.',
        '...B.....B...',
        '.S...S.S...S.',
        '.....BBB.....',
        '.....BHB.....',
    ],
    [
        '.............',
        '.BB.S...S.BB.',
        '....S.T.S....',
        '.TT...T...TT.',
        '..B.BBBBB.B..',
        '..B.......B..',
        '....ST.TS....',
        '.BB..T.T..BB.',
        '..B.......B..',
        '....B.S.B....',
        '.SB.B...B.BS.',
        '....TT.TT....',
        '.BB.......BB.',
        '.....BBB.....',
        '..S..BHB..S..',
    ],
    [
        '.............',
        '.S.BB...BB.S.',
        '.....B.B.....',
        '.BB..S.S..BB.',
        '.TTT.....TTT.',
        '...B.BBB.B...',
        '.S...B.B...S.',
        '.B.B.....B.B.',
        '...S.TTT.S...',
        '.B...T.T...B.',
        '.B.B.....B.B.',
        '...B.S.S.B...',
        '.T.........T.',
        '.T.S.BBB.S.T.',
        '.....BHB.....',
    ],
];
export const dx = [0, 1, 0, -1],
    dy = [-1, 0, 1, 0];
type Point = { x: number; y: number };
type Tank = Point & {
    dir: number;
    travel: number;
    steps: number;
    hp: number;
    heavy: boolean;
    reload: number;
    flash: number;
    think: number;
};
type Shot = Point & { dir: number; enemy: boolean };
type Effect = Point & { age: number; points: number };
export type Controls = { relative?: boolean; turn?: number; dir: number; fire: boolean };
export type Battle = {
    tiles: string[];
    hero: Tank;
    foes: Tank[];
    shots: Shot[];
    effects: Effect[];
    bonus: Point | null;
    shield: number;
    rapid: number;
    lives: number;
    score: number;
    left: number;
    level: number;
    time: number;
    spawn: number;
    kills: number;
    seed: number;
    phase: 'ready' | 'active' | 'pause' | 'clear' | 'lost';
    sound: 'shot' | 'boom' | 'power' | 'hurt' | null;
};
const tank = (x: number, y: number, dir: number, heavy = false): Tank => ({
    x,
    y,
    dir,
    travel: dir,
    heavy,
    hp: heavy ? 2 : 1,
    steps: 0,
    reload: y === 0 ? 1 : 0,
    flash: 0,
    think: 0,
});
export function fresh(level = 1, score = 0, lives = 3): Battle {
    return {
        level,
        score,
        lives,
        tiles: maps[(level - 1) % maps.length].join('').split(''),
        hero: tank(4, 14, 0),
        foes: [tank(1, 0, 2), tank(11, 0, 2, level > 1)],
        shots: [],
        effects: [],
        bonus: null,
        shield: 3,
        rapid: 0,
        left: Math.min(18, 4 + level),
        time: 0,
        spawn: 3,
        kills: 0,
        seed: level * 839,
        phase: 'ready',
        sound: null,
    };
}
function random(b: Battle) {
    b.seed = (Math.imul(b.seed, 1664525) + 1013904223) >>> 0;
    return b.seed / 4294967296;
}
const near = (a: Point, b: Point, r: number) => Math.abs(a.x - b.x) < r && Math.abs(a.y - b.y) < r;
const tile = (b: Battle, x: number, y: number) => (x < 0 || y < 0 || x >= 13 || y >= 15 ? '#' : b.tiles[y * 13 + x]);
const free = (v: string) => v === '.' || v === 'T';
function vacant(b: Battle, x: number, y: number, self?: Tank) {
    if (!free(tile(b, x, y))) return false;
    return [b.hero, ...b.foes].every(
        (t) =>
            t === self ||
            (!near(t, { x, y }, 0.84) &&
                !(Math.round(t.x + dx[t.travel] * t.steps) === x && Math.round(t.y + dy[t.travel] * t.steps) === y)),
    );
}
// Pick a shortest route, including brick walls the attacker can breach.
function hunt(b: Battle, t: Tank) {
    const target = random(b) < 0.56 ? b.hero : { x: 6, y: 14 };
    const todo = [{ x: t.x, y: t.y, first: -1 }],
        seen = new Set([t.y * 13 + t.x]);
    const start = Math.floor(random(b) * 4);
    for (let i = 0; i < todo.length; i++) {
        const p = todo[i];
        if (near(p, target, 0.51)) return p.first;
        for (let j = 0; j < 4; j++) {
            const d = (j + start) % 4,
                x = p.x + dx[d],
                y = p.y + dy[d],
                k = y * 13 + x;
            if (seen.has(k) || ['#', 'S'].includes(tile(b, x, y))) continue;
            if (!i && b.foes.some((o) => o !== t && near(o, { x, y }, 0.85))) continue;
            todo.push({ x, y, first: i ? p.first : d });
            seen.add(k);
        }
    }
    return start;
}
// Distance from hull centre to the muzzle, in tiles (60% of the 1.1-tile sprite).
const MUZZLE = 0.66;
function drive(b: Battle, t: Tank, dt: number, input: Controls) {
    const enemy = t !== b.hero;
    t.think -= dt;
    t.reload -= dt;
    t.flash -= dt;
    if (!t.steps && (enemy ? t.think <= 0 : input.dir >= 0)) {
        if (enemy) t.think = 0.2;
        const d = enemy ? hunt(b, t) : input.dir;
        if (d >= 0 && (enemy || !input.relative)) t.dir = d;
        t.travel = !enemy && input.relative && d === 2 ? (t.dir + 2) % 4 : t.dir;
        if (vacant(b, t.x + dx[t.travel], t.y + dy[t.travel], t)) t.steps = 1;
    }
    if (t.steps) {
        const speed = enemy ? (t.heavy ? 1.05 : 1.55) + Math.min(1.35, b.level * 0.09) : 4.65;
        const delta = Math.min(t.steps, dt * speed);
        t.x += dx[t.travel] * delta;
        t.y += dy[t.travel] * delta;
        t.steps -= delta;
        if (!t.steps) {
            t.x = Math.round(t.x);
            t.y = Math.round(t.y);
        }
    }
    if (t.reload <= 0 && (enemy || input.fire)) {
        t.reload = enemy ? Math.max(0.82, 1.8 - b.level * 0.075) + random(b) * 0.65 : b.rapid > 0 ? 0.16 : 0.31;
        b.shots.push({ dir: t.dir, enemy, x: t.x + dx[t.dir] * MUZZLE, y: t.y + dy[t.dir] * MUZZLE });
        if (!enemy) b.sound = 'shot';
    }
}
function blast(b: Battle, p: Point, points = 0) {
    b.effects.push({ x: p.x, y: p.y, age: 0, points });
    b.score += points;
    if (points) b.sound = 'boom';
}
function impact(b: Battle, s: Shot) {
    const x = Math.round(s.x),
        y = Math.round(s.y),
        k = y * 13 + x,
        v = tile(b, x, y);
    if (!free(v)) {
        if (v === 'B' || v === 'b') b.tiles[k] = v === 'B' ? 'b' : '.';
        if (v === 'H' && s.enemy) {
            b.phase = 'lost';
            b.tiles[k] = '.';
        }
        if (v !== '#') blast(b, s);
        return true;
    }
    if (s.enemy) {
        if (!near(s, b.hero, 0.45)) return false;
        blast(b, s);
        if (b.shield <= 0) {
            b.sound = 'hurt';
            if (--b.lives === 0) b.phase = 'lost';
            else {
                const x = [4, 8, 3, 9, 1, 11, 0, 12].find((x) => vacant(b, x, 14, b.hero));
                if (x !== undefined) b.hero = tank(x, 14, 0);
                b.shield = 3;
            }
        }
        return true;
    }
    const foe = b.foes.find((t) => near(s, t, 0.47));
    if (!foe) return false;
    foe.flash = 0.15;
    if (--foe.hp === 0) {
        b.foes.splice(b.foes.indexOf(foe), 1);
        blast(b, foe, foe.heavy ? 200 : 100);
        if (++b.kills % 3 === 0) b.bonus = { x: Math.round(foe.x), y: Math.round(foe.y) };
    } else blast(b, s);
    return true;
}
function step(b: Battle, dt: number, input: Controls) {
    b.rapid = Math.max(0, b.rapid - dt);
    b.time += dt;
    b.spawn -= dt;
    b.shield = Math.max(0, b.shield - dt);
    if (b.left && b.spawn <= 0 && b.foes.length < Math.min(6, 3 + Math.floor(b.level / 2))) {
        const x = [6, 1, 11].find((x) => vacant(b, x, 0));
        if (x !== undefined) {
            b.foes.push(tank(x, 0, 2, b.left % 3 === 0));
            b.left--;
            b.spawn = 2.3;
        }
    }
    drive(b, b.hero, dt, input);
    for (const enemy of b.foes) drive(b, enemy, dt, input);
    if (b.bonus && near(b.hero, b.bonus, 0.55)) {
        b.bonus = null;
        b.shield = 8;
        b.rapid = 8;
        b.sound = 'power';
    }
    const gone = new Set<Shot>();
    for (const s of b.shots) {
        if (gone.has(s)) continue;
        const speed = s.enemy ? 6 : 11;
        s.x += dt * dx[s.dir] * speed;
        s.y += dt * dy[s.dir] * speed;
        const counter = b.shots.find((o) => !gone.has(o) && o.enemy !== s.enemy && near(o, s, 0.245));
        if (counter) {
            gone.add(s);
            gone.add(counter);
            blast(b, s);
        } else if (impact(b, s)) gone.add(s);
        if (b.phase === 'lost') break;
    }
    b.shots = b.shots.filter((s) => !gone.has(s));
    b.effects = b.effects.filter((e) => (e.age += dt) < 0.55);
    if (b.phase === 'active' && !b.foes.length && !b.left) b.phase = 'clear';
}
export function tick(current: Battle, dt: number, input: Controls): Battle {
    if (current.phase === 'ready' && !input.fire && input.dir < 0 && !input.turn) return current;
    if (current.phase !== 'active' && current.phase !== 'ready') return current;
    const b: Battle = {
        ...current,
        phase: 'active',
        sound: null,
        tiles: current.tiles.slice(),
        hero: { ...current.hero },
        foes: current.foes.map((t) => ({ ...t })),
        shots: current.shots.map((s) => ({ ...s })),
        effects: current.effects.map((e) => ({ ...e })),
    };
    if (input.relative && input.turn) b.hero.dir = (b.hero.dir + input.turn + 4) % 4;
    // Keep even opposing projectiles inside their collision radius between samples.
    for (let left = Math.min(dt, 0.08); left > 0 && b.phase === 'active'; left -= 0.01) step(b, Math.min(0.01, left), input);
    return b;
}
