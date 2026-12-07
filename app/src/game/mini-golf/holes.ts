/**
 * The nine holes of „Мини голф“ as data (px of the 300 × 480 field): the green (a polygon whose edges
 * are the wooden borders), the tee, the cup, par, and what is on it – sand (slows), water (+1 and back),
 * slopes (push the ball), round bumpers, blocks and a turning windmill.
 */

export interface Point {
    x: number;
    y: number;
}

export interface Hole {
    name: string;
    par: number;
    green: Point[];
    tee: Point;
    cup: Point;
    sand?: Point[][];
    water?: Point[][];
    slopes?: { area: Point[]; force: Point }[];
    bumpers?: { x: number; y: number; r: number }[];
    blocks?: { x: number; y: number; w: number; h: number; angle?: number }[];
    windmill?: { x: number; y: number; length: number; spin: number };
}

const rect = (x1: number, y1: number, x2: number, y2: number): Point[] => [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
];

export const HOLES: readonly Hole[] = [
    { name: 'Права линия', par: 2, green: rect(90, 40, 210, 440), tee: { x: 150, y: 400 }, cup: { x: 150, y: 90 } },
    {
        name: 'Завой',
        par: 3,
        green: [{ x: 40, y: 40 }, { x: 260, y: 40 }, { x: 260, y: 140 }, { x: 140, y: 140 }, { x: 140, y: 440 }, { x: 40, y: 440 }],
        tee: { x: 90, y: 400 },
        cup: { x: 220, y: 90 },
    },
    { name: 'Пясък', par: 3, green: rect(60, 40, 240, 440), tee: { x: 150, y: 400 }, cup: { x: 150, y: 90 }, sand: [rect(60, 190, 200, 260), [{ x: 150, y: 120 }, { x: 240, y: 120 }, { x: 240, y: 160 }, { x: 190, y: 170 }]] },
    {
        name: 'Бъмпери',
        par: 3,
        green: rect(50, 40, 250, 440),
        tee: { x: 150, y: 410 },
        cup: { x: 150, y: 80 },
        bumpers: [{ x: 105, y: 250, r: 14 }, { x: 195, y: 250, r: 14 }, { x: 150, y: 190, r: 16 }, { x: 150, y: 310, r: 14 }, { x: 95, y: 150, r: 12 }, { x: 205, y: 150, r: 12 }],
    },
    { name: 'Наклон', par: 3, green: rect(60, 40, 240, 440), tee: { x: 150, y: 410 }, cup: { x: 105, y: 85 }, slopes: [{ area: rect(60, 150, 240, 300), force: { x: 230, y: 0 } }] },
    { name: 'Езерце', par: 3, green: rect(40, 40, 260, 440), tee: { x: 150, y: 410 }, cup: { x: 150, y: 85 }, water: [rect(40, 215, 168, 285), rect(212, 215, 260, 285)] },
    {
        name: 'Вятърна мелница',
        par: 3,
        green: rect(70, 40, 230, 440),
        tee: { x: 150, y: 410 },
        cup: { x: 150, y: 85 },
        blocks: [{ x: 99, y: 240, w: 58, h: 30 }, { x: 201, y: 240, w: 58, h: 30 }],
        windmill: { x: 150, y: 240, length: 96, spin: 1.5 },
    },
    {
        name: 'Зигзаг',
        par: 4,
        green: [{ x: 40, y: 40 }, { x: 180, y: 40 }, { x: 180, y: 170 }, { x: 260, y: 170 }, { x: 260, y: 440 }, { x: 120, y: 440 }, { x: 120, y: 310 }, { x: 40, y: 310 }],
        tee: { x: 220, y: 405 },
        cup: { x: 80, y: 80 },
        bumpers: [{ x: 150, y: 240, r: 12 }],
    },
    {
        name: 'Финал',
        par: 4,
        green: rect(40, 40, 260, 440),
        tee: { x: 150, y: 410 },
        cup: { x: 150, y: 70 },
        sand: [rect(40, 140, 115, 215)],
        water: [rect(195, 110, 260, 195)],
        slopes: [{ area: rect(95, 95, 205, 140), force: { x: 0, y: 170 } }],
        bumpers: [{ x: 100, y: 300, r: 13 }, { x: 200, y: 300, r: 13 }, { x: 150, y: 245, r: 15 }],
    },
];

/** Whether p lies in the polygon (even–odd rule). */
export function inside(p: Point, poly: readonly Point[]): boolean {
    let yes = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) yes = !yes;
    }
    return yes;
}

/** The name of a hole's result: strokes against par. */
export function resultName(strokes: number, par: number): string {
    if (strokes === 1) return 'Хоул-ин-уан!';
    const d = strokes - par;
    return d <= -2 ? 'Игъл' : d === -1 ? 'Бърди' : d === 0 ? 'Пар' : d === 1 ? 'Боуги' : d === 2 ? 'Двоен боуги' : `+${d}`;
}

export const TOTAL_PAR = HOLES.reduce((s, h) => s + h.par, 0);
/** At most this many strokes on a hole. */
export const MAX_STROKES = 8;
