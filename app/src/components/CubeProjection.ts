type Vector = [number, number, number];
type Point = { x: number; y: number };
type Face = { face: number; u: Point; v: Point; origin: Point; depth: number };
const X: Vector = [1, 0, 0], Y: Vector = [0, 1, 0], Z: Vector = [0, 0, 1];
const NX: Vector = [-1, 0, 0], NY: Vector = [0, -1, 0], NZ: Vector = [0, 0, -1];
const AXES = [[Z, X, Y], [X, NZ, Y], [NY, X, Z], [NZ, NX, Y], [NX, Z, Y], [Y, X, NZ]];
export const HALF_PI = Math.PI / 2;
export const HOME = { yaw: -0.68, pitch: 0.51 };

/** Orthographic projections of the visible faces. Same basis for drawing, flight and hit tests. */
export function project(yaw: number, pitch: number, width: number, height: number, cx: number, cy: number, n: number): Face[] {
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch);
    const side = Math.min(width / (Math.abs(a) + Math.abs(b)), height / (c + Math.abs(d) * (Math.abs(a) + Math.abs(b))));
    const rotate = ([x, y, z]: Vector) => {
        const depth = a * z - b * x;
        return { x: (a * x + b * z) * side / n, y: (c * y + d * depth) * side / n, z: c * depth - d * y };
    };
    return AXES.map(([normal, right, down], face) => {
        const m = rotate(normal), u = rotate(right), v = rotate(down);
        const origin = { x: cx + (m.x - u.x - v.x) * n / 2, y: cy + (m.y - u.y - v.y) * n / 2 };
        return { face, origin, u, v, depth: m.z };
    }).filter(f => f.depth > 0.0001).sort((a, b) => b.depth - a.depth);
}

/** Invert the projected plane and reject the hidden half and out-of-bounds cells. */
export function pick(faces: Face[], n: number, point: Point): number {
    for (const { face, origin, u, v, depth } of faces) {
        if (depth < 0.09) continue;
        const x = point.x - origin.x, y = point.y - origin.y;
        const det = u.x * v.y - u.y * v.x;
        const col = Math.floor((x * v.y - y * v.x) / det), row = Math.floor((y * u.x - x * u.y) / det);
        if (col >= 0 && col < n && row >= 0 && row < n) return (face * n + row) * n + col;
    }
    return -1;
}

export const PALETTES = [
    ['#ffcc6a', '#ff8526', '#f34b09', '#a42a06'],
    ['#88fff6', '#15e0d9', '#06aabe', '#016586'],
    ['#fff999', '#ffe22d', '#ffaf00', '#bc6500'],
    ['#ebbfff', '#bc86ff', '#8444ed', '#502aa9'],
    ['#ceff93', '#86ee62', '#3ec45b', '#137045'],
    ['#ffbad3', '#ff70a5', '#f33376', '#a00656'],
];

type Brush = CanvasRenderingContext2D;
export function round(g: Brush, x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = color;
    g.fill();
}

export function gradient(g: Brush, y: number, height: number, colors: string[]) {
    const paint = g.createLinearGradient(0, y, 0, y + height);
    colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
    return paint;
}

/** A continuous surface with shallow grid lines under the paths. */
export function grid(g: Brush, palette: string[], n: number) {
    const [light, mid, dark, rim] = palette;
    round(g, -0.015, -0.015, n + 0.03, n + 0.03, 0.13, '#141934');
    round(g, 0.028, 0.028, n - 0.056, n - 0.056, 0.12, rim);
    round(g, 0.04, 0.04, n - 0.08, n - 0.15, 0.11, gradient(g, 0, n, [light, mid, dark]));
    g.beginPath();
    for (let i = 1; i < n; i++) {
        g.moveTo(i, 0.05);
        g.lineTo(i, n - 0.1);
        g.moveTo(0.05, i);
        g.lineTo(n - 0.05, i);
    }
    g.strokeStyle = '#24254d40';
    g.lineWidth = 0.044;
    g.stroke();
    g.save();
    g.translate(0.037, 0.037);
    g.strokeStyle = '#ffffff52';
    g.lineWidth = 0.03;
    g.stroke();
    g.restore();
}

/** The polyline is measured in cells. Negative indices extend the head in
 * its exit direction. Cutting the other end at length - offset makes the
 * tail pass through every bend in order, even during a partial step. */
export function drawPath(g: Brush, path: readonly number[], n: number, offset: number, color: string) {
    const x = (i: number) => path[i] % n + 0.5;
    const y = (i: number) => Math.floor(path[i] / n) % n + 0.5;
    const dx = x(0) - x(1), dy = y(0) - y(1);
    const hx = x(0) + offset * dx, hy = y(0) + offset * dy;
    const end = path.length - 1 - offset;
    const last = Math.floor(end);
    g.save();
    g.beginPath();
    g.moveTo(hx - dx * 0.13, hy - dy * 0.13);
    for (let i = 1; i <= last; i++) g.lineTo(x(i), y(i));
    if (end < 0) g.lineTo(x(0) - end * dx, y(0) - end * dy);
    else if (end > last) {
        const f = end - last;
        g.lineTo(x(last) * (1 - f) + x(last + 1) * f, y(last) * (1 - f) + y(last + 1) * f);
    }
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 0.325;
    g.strokeStyle = '#ffffff80';
    g.stroke();
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 0.265;
    g.stroke();
    g.translate(hx, hy);
    g.rotate(Math.atan2(dy, dx));
    g.beginPath();
    g.moveTo(0.39, 0);
    g.lineTo(-0.25, -0.36);
    g.lineTo(-0.25, 0.36);
    g.closePath();
    g.lineWidth = 0.06;
    g.fill();
    g.stroke();
    g.restore();
}
