/** Shared coordinates for the simulation, radar and renderer. One world unit is a metre. */
export const radius = 110;
export const colors = ['#ffda82', '#ff775a', '#ad99ff', '#fff9da'];
export const camps = [
    { x: 0, z: 7, name: 'Слънчевата поляна' },
    { x: -57, z: -45, name: 'Боровият рид' },
    { x: 61, z: -31, name: 'Белите скали' },
    { x: -48, z: 56, name: 'Тихата гора' },
    { x: 43, z: 63, name: 'Брезовият хълм' },
];
export const names = ['Сребърните', 'Жарава', 'Сенките'];
export type Point = { x: number; z: number };
export type Animal = Point & {
    kind: 'wolf' | 'stag' | 'hare';
    team: number;
    yaw: number;
    speed: number;
    stride: number;
    rest: number;
    bite: number;
    hurt: number;
    hp: number;
};
export type Valley = {
    animals: Animal[];
    owner: number[];
    kills: number[];
    time: number;
    yaw: number;
    pitch: number;
    stamina: number;
    howl: number;
    goal: number[];
    message: string;
    until: number;
    phase: 'roam' | 'pause' | 'won' | 'lost' | 'free';
    resume: 'roam' | 'free';
};
export type Controls = { right: number; forward: number; turn: number; tilt: number; run: boolean; hunt: boolean; call: boolean };
export const idle = (): Controls => ({ right: 0, forward: 0, turn: 0, tilt: 0, run: false, hunt: false, call: false });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
export const delta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export function random(seed: number) {
    return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export const stream = (z: number) => 21 + 10 * Math.sin(z * 0.073) + z * 0.17;
export const forest = (x: number, z: number) => Math.sin(x * 0.067 + z * 0.043) + Math.cos(z * 0.083 - x * 0.02) > 0.35;
export function height(x: number, z: number) {
    const d = Math.abs(x - stream(z));
    const hills =
        1.65 +
        1.3 * Math.sin(x * 0.069) * Math.cos(z * 0.054) +
        0.78 * Math.sin(z * 0.09 + x * 0.045) +
        0.19 * Math.cos(x * 0.24 + z * 0.17) +
        0.13 * Math.sin(z * 0.31 - x * 0.06);
    return -0.48 + (hills + 0.62) * Math.min(1, Math.max(0, d - 2) / 8);
}
const rand = random(918);
export const props: (Point & { size: number; type: 'pine' | 'birch' | 'rock'; r: number })[] = [];
function plant(x: number, z: number, size: number, type: (typeof props)[number]['type']) {
    props.push({ x, z, size, type, r: size * (type === 'rock' ? 0.74 : 0.036) });
}
plant(-4.65, 24, 8.2, 'pine');
plant(5.35, 22, 8, 'pine');
plant(-6.4, 17, 7, 'birch');
plant(3.9, 27, 1.3, 'rock');
plant(-3.35, 29, 0.96, 'rock');
for (let i = 0; i < 2450; i++) {
    const x = rand() * 260 - 130,
        z = rand() * 260 - 130;
    if (Math.abs(x - stream(z)) < 4 || (Math.abs(x) < 9 && z > -12 && z < 44) || camps.some((c) => distance(c, { x, z }) < 7)) continue;
    const rock = rand() < 0.15;
    if (!rock && !forest(x, z) && rand() < 0.92) continue;
    plant(x, z, rock ? 0.55 + rand() * 2.2 : 4 + rand() * 8, rock ? 'rock' : rand() < 0.18 ? 'birch' : 'pine');
}
/** Spatial buckets keep collision cost independent of the total forest size. */
const buckets = new Map<number, typeof props>();
const key = (x: number, z: number) => Math.floor(x / 8) * 100 + Math.floor(z / 8);
for (const p of props) {
    for (let x = -8; x <= 8; x += 8)
        for (let z = -8; z <= 8; z += 8) {
            const k = key(p.x + x, p.z + z);
            if (!buckets.has(k)) buckets.set(k, []);
            buckets.get(k)!.push(p);
        }
}
export const nearby = (p: Point) => buckets.get(key(p.x, p.z)) ?? [];
