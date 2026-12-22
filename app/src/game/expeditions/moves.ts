import {
    bearing,
    clamp,
    delta,
    distance,
    flying,
    missions,
    reach,
    roadDistance,
    route,
    type Input,
    type Mode,
    type Piece,
    type State,
} from '../../components/expeditions/world';
const piece = (kind: string, x: number, z: number): Piece => ({ kind, x, z, homeX: x, homeZ: z, yaw: -1.1, speed: 0, done: false });
const base = [
    [0, 15],
    [24, 3],
    [-20, -12],
    [10, -34],
    [-29, 24],
    [38, -14],
    [-8, -40],
    [37, 25],
    [-38, -15],
    [13, -7],
    [-24, -30],
    [3, 0],
];
export function fresh(mode: Mode): State {
    const items: Piece[] = [],
        danger: Piece[] = [];
    function set(kind: string, n: number) {
        for (let i = 0; i < n; i++) items.push(piece(kind, base[i][0], base[i][1]));
    }
    function foes(kind: string, n: number) {
        for (let i = 0; i < n; i++) danger.push(piece(kind, [-9, 15, 8, -33, 30, -15, 29, -5][i], [4, -22, 27, 17, 18, -32, -12, -12][i]));
    }
    switch (mode) {
        case 'dragon':
            set('fort', 3);
            foes('wyvern', 2);
            break;
        case 'dino':
            set('raptor', 5);
            foes('rex', 1);
            break;
        case 'shark':
            set('fish', 12);
            foes('jelly', 7);
            break;
        case 'island':
            set('logs', 5);
            items[1].kind = items[3].kind = 'ore';
            items.push(piece('camp', -9, 31));
            break;
        case 'pirate':
            set('chest', 3);
            items.push(piece('dock', -13, 32));
            foes('corsair', 2);
            break;
        case 'kingdom':
            set('plot', 5);
            items.push(piece('keep', -13, 32));
            foes('raider', 2);
            break;
        case 'jeep':
            for (const [x, z] of route.slice(1)) items.push(piece('gate', x, z));
            break;
        case 'eagle':
            set('fish', 3);
            items.push(piece('nest', -8, 32));
            break;
        case 'city':
            set('guest', 3);
            items.push(piece('shelter', -9, 30));
            foes('ghoul', 6);
            break;
        case 'space':
            set('planet', 4);
            items.push(piece('station', -18, 33));
            foes('asteroid', 8);
            break;
        case 'west':
            set('mustang', 3);
            items.push(piece('corral', -11, 34));
            break;
        case 'lion':
            set('gazelle', 2);
            items.splice(1, 0, piece('hill', -19, 9));
            items.push(piece('hill', 14, -28), piece('rival', -23, -30));
            break;
    }
    return {
        mode,
        x: 0,
        z: 37,
        time: 0,
        phase: 'ready',
        items,
        danger,
        goal: 0,
        score: 0,
        carried: -1,
        hp: 100,
        stock: mode === 'kingdom' ? 4 : 0,
        view: 0,
        yaw: 0,
        speed: 0,
        altitude: mode === 'dragon' ? 8 : mode === 'eagle' ? 6 : mode === 'space' ? 4 : mode === 'shark' ? 2.7 : 0,
        stride: 0,
        charge: 0,
        cooldown: 0,
        burst: 0,
        flash: 0,
        notice: '',
        until: 0,
        stamina: 100,
        action: false,
    };
}
export function pause(s: State): State {
    if (s.phase === 'won' || s.phase === 'lost') return fresh(s.mode);
    return { ...s, phase: s.phase === 'pause' ? 'playing' : 'pause' };
}
function announce(s: State, msg: string) {
    s.notice = msg;
    s.until = s.time + 1.6;
}
function damage(s: State, n: number) {
    if (s.flash > 0) return;
    s.hp = Math.max(0, s.hp - n);
    s.flash = 1.15;
}
function choose(s: State) {
    const { mode, items, score } = s;
    if (mode === 'jeep' || mode === 'lion') return Math.min(score, items.length - 1);
    if (mode === 'dino' && score === 4) return items.length - 1;
    if (s.carried >= 0) return items.length - 1;
    let best = Infinity,
        idx = s.goal;
    const home = ['island', 'kingdom', 'pirate', 'eagle', 'west', 'city', 'space'].includes(mode);
    const n = items.length - (home ? 1 : 0);
    for (let i = 0; i < n; i++) {
        const a = items[i];
        if (a.done) continue;
        const d = distance(s, a) - (s.goal === i ? 1.8 : 0);
        if (d < best) {
            best = d;
            idx = i;
        }
    }
    return best === Infinity ? items.length - 1 : idx;
}
function approach(a: Piece, angle: number, speed: number, dt: number) {
    a.yaw += delta(angle - a.yaw) * Math.min(1, dt * 6);
    a.speed = speed;
    a.x += Math.sin(a.yaw) * speed * dt;
    a.z -= Math.cos(a.yaw) * speed * dt;
}
function roam(s: State, dt: number) {
    s.items.forEach((a, i) => {
        if (a.done) return;
        if (i === s.carried) {
            if (s.mode === 'eagle') {
                a.x = s.x;
                a.z = s.z;
                return;
            }
            const d = distance(a, s);
            approach(a, bearing(a, s), d > 2 ? Math.min(d * 2.7, s.mode === 'west' ? 8.5 : 9.5) : 0, dt);
            if (s.mode === 'west' && d > 15) {
                s.carried = -1;
                announce(s, 'Конят избяга · движи се ходом');
            }
            return;
        }
        if (!['raptor', 'fish', 'gazelle', 'mustang'].includes(a.kind)) return;
        const flee = distance(s, a) < 10;
        const heading =
            Math.hypot(a.x, a.z) > 43 ? Math.atan2(-a.x, a.z) : flee ? bearing(s, a) + 0.42 * Math.sin(s.time + i) : s.time * 0.48 + 1.6 * i;
        approach(a, heading, flee ? (s.mode === 'shark' ? 7 : s.mode === 'eagle' ? 2 : 4.7) : 1, dt);
    });
    for (const [i, d] of s.danger.entries()) {
        const r = distance(d, s),
            m = s.mode;
        if (m === 'space' || m === 'shark') {
            d.x = d.homeX + 4 * Math.sin(s.time * 0.65 + i);
            d.z = d.homeZ + 4 * Math.cos(s.time * 0.65 + i);
        } else if (d.kind === 'rex' && s.score >= 4) continue;
        else if (m === 'kingdom' && s.score >= 3) approach(d, bearing(s, d), r < 14 ? 4 : 0, dt);
        else approach(d, r < 21 ? bearing(d, s) : s.time * 0.58 + i, r < 21 ? (m === 'city' ? 2.2 : m === 'dragon' ? 5 : 3.2) : 1.6, dt);
        if (distance(s, d) < (m === 'space' ? 2.5 : 2.1)) {
            damage(s, m === 'city' ? 16 : 12);
            d.x = d.homeX;
            d.z = d.homeZ;
        }
    }
}
function interact(s: State, dt: number) {
    const m = s.mode,
        a = s.items[s.goal],
        near = distance(s, a) <= reach(s);
    const active = s.action || m === 'jeep' || m === 'city' || (m === 'west' && s.carried >= 0);
    if (!near || !active) {
        s.charge = 0;
        return;
    }
    if (m === 'kingdom' && a.kind === 'plot' && s.stock < 3) {
        announce(s, 'Събираш данъци…');
        return;
    }
    if ((m === 'space' || m === 'pirate') && s.speed > 2) {
        s.charge = 0;
        return;
    }
    if (m === 'eagle' && s.carried < 0 && s.altitude > 1.8) return;
    const duration =
        m === 'dragon'
            ? 1.4
            : m === 'space'
              ? 1.8
              : m === 'kingdom' || m === 'pirate'
                ? 1
                : m === 'west' && s.carried < 0
                  ? 0.65
                  : m === 'island'
                    ? 0.43
                    : 0.02;
    s.charge = Math.min(1, s.charge + dt / duration);
    if (s.charge < 1) return;
    s.charge = 0;
    s.burst = 0.5;
    if (['eagle', 'west', 'city'].includes(m)) {
        if (s.carried < 0) {
            s.carried = s.goal;
            announce(s, m === 'eagle' ? 'Улов! Към гнездото' : m === 'city' ? 'Следва те · към базата' : 'Към ранчото · задръж Ходом');
            return;
        }
        if ((m === 'west' || m === 'city') && distance(a, s.items[s.carried]) > 8) return;
        s.items[s.carried].done = true;
        s.carried = -1;
        s.score++;
        announce(s, m === 'eagle' ? 'Орлетата са нахранени' : m === 'west' ? 'Конят е в ранчото' : 'Спасен човек');
    } else {
        a.done = true;
        s.score++;
        switch (m) {
            case 'dragon':
                s.hp = Math.min(100, s.hp + 16);
                announce(s, 'Крепостта е твоя · растеш!');
                break;
            case 'dino':
                if (s.score === 4) {
                    const d = s.danger[0];
                    s.items.push(piece('rex', d.x, d.z));
                    d.done = true;
                }
                announce(s, 'Порасна!');
                break;
            case 'shark':
                s.hp = Math.min(100, s.hp + (s.time < s.until + 1 ? 18 : 8));
                announce(s, 'Улов +1');
                break;
            case 'island':
                if (a.kind === 'logs') s.stock++;
                announce(s, 'Материали +1');
                break;
            case 'kingdom':
                if (a.kind === 'plot') s.stock -= 3;
                announce(s, 'Нова сграда · расте доходът');
                break;
            case 'lion':
                announce(s, a.kind === 'hill' ? 'Лъвица се присъедини' : 'Храна за прайда');
                break;
            default:
                announce(s, m === 'jeep' ? 'Врата ' + s.score : m === 'pirate' ? 'Съкровище на борда' : 'Планетата е сканирана');
        }
    }
    if (s.score >= missions[m][0]) s.phase = 'won';
}
/** A simulation step owns its piece arrays. Rendering never moves game objects. */
export function step(prev: State, input: Input, dt: number): State {
    if (prev.phase === 'won' || prev.phase === 'lost' || prev.phase === 'pause') return prev;
    if (prev.phase === 'ready' && !Object.values(input).some(Boolean)) return prev;
    const s: State = { ...prev, phase: 'playing', items: prev.items.map((a) => ({ ...a })), danger: prev.danger.map((a) => ({ ...a })) };
    const m = s.mode;
    dt = clamp(dt, 0, 0.09);
    s.time += dt;
    s.action = input.act;
    s.burst = Math.max(0, s.burst - dt);
    s.cooldown = Math.max(0, s.cooldown - dt);
    s.flash = Math.max(0, s.flash - dt);
    const goal = s.items[s.goal];
    if (input.align) s.view = bearing(s, goal);
    s.view = delta(s.view + input.turn);
    const power = Math.min(1, Math.hypot(input.forward, input.side));
    let dir = power ? s.view + Math.atan2(input.side, input.forward) : s.yaw;
    const autoAim = input.act && distance(s, goal) < reach(s) * 1.3;
    if (autoAim && !power) dir = bearing(s, goal);
    s.yaw = delta(s.yaw + delta(dir - s.yaw) * Math.min(1, dt * (m === 'jeep' || m === 'pirate' ? 5 : 12)));
    let speed = missions[m][2] * power;
    if (m === 'kingdom') s.stock = Math.min(20, s.stock + dt * (0.52 + s.score * 0.24));
    if (m === 'shark') s.hp -= dt * 0.92;
    if (m === 'jeep' && roadDistance(s.x, s.z) > 4.4) speed *= 0.54;
    if (m === 'jeep' || m === 'shark') {
        const boost = s.action && s.stamina > 0;
        s.stamina = clamp(s.stamina + dt * (boost ? -29 : 16), 0, 100);
        if (boost) speed *= 1.68;
    }
    if (m === 'west' && s.carried >= 0 && s.action) speed *= 0.51;
    if ((m === 'space' || m === 'pirate') && autoAim && distance(s, goal) <= reach(s)) speed = 0;
    if (m === 'dragon' && autoAim) speed *= distance(s, goal) < 7 ? 0 : 0.28;
    if (m === 'city' && s.action && s.cooldown <= 0) {
        s.cooldown = 3;
        s.burst = 0.61;
        for (const d of s.danger)
            if (distance(s, d) < 11) {
                const a = bearing(s, d);
                d.x += Math.sin(a) * 9;
                d.z -= Math.cos(a) * 9;
            }
    }
    s.speed += (speed - s.speed) * Math.min(1, dt * (m === 'jeep' || m === 'pirate' ? 4 : 10));
    if (flying(m)) {
        if (m === 'eagle') s.altitude += ((s.action && s.carried < 0 ? 1 : 6) - s.altitude) * Math.min(1, dt * 5);
        else s.altitude = clamp(s.altitude + input.lift * dt * 6, m === 'dragon' ? 4 : 1, m === 'shark' ? 8 : 15);
    }
    const travel = s.speed * dt;
    s.stride += travel;
    s.x += Math.sin(s.yaw) * travel;
    s.z -= Math.cos(s.yaw) * travel;
    const r = Math.max(1, Math.hypot(s.x, s.z) / (m === 'island' ? 52 : 60));
    s.x /= r;
    s.z /= r;
    roam(s, dt);
    const i = choose(s);
    if (i !== s.goal) s.charge = 0;
    s.goal = i;
    interact(s, dt);
    s.goal = choose(s);
    if (s.phase !== 'won' && (s.time >= missions[m][1] || s.hp <= 0)) s.phase = 'lost';
    return s;
}
