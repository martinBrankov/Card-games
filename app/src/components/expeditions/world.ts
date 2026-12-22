/** Per mission: what to reach (`total`), the time limit (s), the top speed, the HUD colour. The names are the game's. */
export const missions = {
    dragon: [3, 135, 13, 0xffbb4e],
    dino: [5, 140, 10, 0xc3ee69],
    shark: [8, 105, 12, 0x55efea],
    island: [6, 120, 8, 0xffdb79],
    pirate: [4, 125, 10, 0xffce65],
    kingdom: [6, 130, 9, 0xffcb70],
    jeep: [8, 70, 12, 0xffb84f],
    eagle: [3, 135, 13, 0x95f6e1],
    city: [3, 135, 9, 0x91f6ca],
    space: [5, 155, 15, 0x75eeff],
    west: [3, 140, 13, 0xffc882],
    lion: [5, 140, 11, 0xffda74],
} as const;
export type Mode = keyof typeof missions;
/** The pirate route shows the current leg. Other expeditions count completed objectives. */
export function missionCount(s: State) {
    return Math.min(missions[s.mode][0], s.score + Number(s.mode === 'pirate'));
}

export type Point = { x: number; z: number };
/** The task on screen and the word of the action button (the game works them out: `game/expeditions/objectives.ts`). */
export type Objective = readonly [task: string, action: string];
/** What the view draws: the simulation's state and the current task. */
export type ExpeditionFrame = State & { objective: Objective };
export type Piece = Point & { kind: string; yaw: number; done: boolean; homeX: number; homeZ: number; speed: number };
export type Input = { forward: number; side: number; turn: number; act: boolean; align: boolean; lift: number };
export const neutral = (): Input => ({ forward: 0, side: 0, turn: 0, act: false, align: false, lift: 0 });
export type State = Point & {
    mode: Mode;
    time: number;
    phase: 'ready' | 'playing' | 'pause' | 'won' | 'lost';
    yaw: number;
    view: number;
    speed: number;
    altitude: number;
    stride: number;
    hp: number;
    score: number;
    stock: number;
    carried: number;
    goal: number;
    items: Piece[];
    danger: Piece[];
    charge: number;
    cooldown: number;
    burst: number;
    flash: number;
    notice: string;
    until: number;
    stamina: number;
    action: boolean;
};
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
export const delta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z);
export const flying = (m: Mode) => m === 'eagle' || m === 'dragon' || m === 'shark' || m === 'space';
export const land = (m: Mode, x: number, z: number) => {
    if (['space', 'pirate', 'eagle', 'city', 'kingdom'].includes(m)) return 0;
    const r = Math.hypot(x, z);
    if (m === 'island') return Math.min(0.25, (56 - r) * 0.18);
    return (m === 'jeep' ? 1.8 : m === 'dragon' ? 2 : 0.62) * (Math.sin(x * 0.115) * Math.cos(z * 0.077) + 0.53 * Math.sin(z * 0.145 + x * 0.04));
};
export const route = [
    [0, 37],
    [-2, 17],
    [14, 2],
    [26, -20],
    [5, -38],
    [-21, -33],
    [-37, -11],
    [-29, 17],
    [-12, 35],
];
export function roadDistance(x: number, z: number) {
    let best = Infinity;
    for (let i = 1; i < route.length; i++) {
        const [px, pz] = route[i - 1],
            dx = route[i][0] - px,
            dz = route[i][1] - pz;
        const t = clamp(((x - px) * dx + (z - pz) * dz) / (dx * dx + dz * dz), 0, 1);
        best = Math.min(best, Math.hypot(x - px - t * dx, z - pz - t * dz));
    }
    return best;
}
export function reach(s: State) {
    switch (s.mode) {
        case 'dragon':
            return 10;
        case 'space':
            return 8;
        case 'pirate':
        case 'eagle':
            return 5.5;
        case 'west':
            return 5;
        case 'jeep':
            return 4;
        case 'lion':
            return s.score % 2 || s.score === 4 ? 5 : 3.4;
        default:
            return 3.6;
    }
}
