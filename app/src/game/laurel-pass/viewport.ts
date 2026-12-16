import { LAUREL_MAP, LAUREL_RULES, LAUREL_CAMP } from './config';

type Point = { x: number; y: number };

/** Corresponding points on the landscape painting (1672 × 941), in route order.
 * The simulation, including all distances and saves, stays in portrait map units. */
const road = [
    [111, 650],
    [191, 687],
    [286, 661],
    [341, 604],
    [379, 511],
    [411, 378],
    [464, 259],
    [511, 212],
    [579, 190],
    [637, 206],
    [678, 249],
    [702, 304],
    [728, 414],
    [766, 571],
    [797, 629],
    [834, 663],
    [862, 673],
    [888, 665],
    [917, 633],
    [941, 585],
    [962, 513],
    [1000, 357],
    [1026, 298],
    [1060, 258],
    [1094, 237],
    [1132, 227],
    [1185, 237],
    [1226, 266],
    [1255, 308],
    [1275, 356],
    [1299, 456],
    [1334, 552],
    [1416, 673],
    [1488, 731],
    [1541, 758],
];
const pads = [
    [242, 307],
    [543, 565],
    [574, 392],
    [848, 260],
    [856, 476],
    [986, 205],
    [1128, 500],
];
const targets = [...road, ...pads, [1232, 148]];
const landmarks = [...LAUREL_RULES.route, ...LAUREL_RULES.pads, LAUREL_CAMP].map(({ x, y }, i) => {
    const [u, v] = targets[i];
    return { x, y, du: u / 1672 - y / LAUREL_MAP.height, dv: v / 941 - (1 - x / LAUREL_MAP.width) };
});

/** A quarter turn followed by a smooth local correction for the painted bends.
 * Project off-road points too (builders, assaults and projectiles). */
function landscape({ x, y }: Point) {
    let u = 0,
        v = 0,
        sum = 0;
    for (const mark of landmarks) {
        const d = (x - mark.x) ** 2 + (y - mark.y) ** 2;
        const weight = 1 / Math.max(0.0001, d);
        u += weight * mark.du;
        v += weight * mark.dv;
        sum += weight;
    }
    return { x: y / LAUREL_MAP.height + u / sum, y: 1 - x / LAUREL_MAP.width + v / sum };
}

export function battlefield(width: number, height: number, wide: boolean) {
    // Fit scenery to both edges. A single scale keeps all characters and controls upright.
    const short = Math.min(width, height),
        long = Math.max(width, height);
    const scale = Math.min(short / 530, long / 990, Math.sqrt((width * height) / (600 * 1066)));
    const project = (point: Point) => {
        const p = wide ? landscape(point) : { x: point.x / LAUREL_MAP.width, y: point.y / LAUREL_MAP.height };
        return { x: (p.x * width) / scale, y: (p.y * height) / scale };
    };
    // Keep the area of a tower's reach proportional to the map area on any screen.
    const reachScale = Math.sqrt((width * height) / (LAUREL_MAP.width * LAUREL_MAP.height)) / scale;
    const reachPlane = (point: Point) => {
        const p = project(point);
        return { x: p.x / reachScale, y: p.y / reachScale };
    };
    return { width: width / scale, height: height / scale, scale, wide, project, reachPlane, reachScale };
}
