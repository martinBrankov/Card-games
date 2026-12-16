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

/** One tile in local coordinates, from -0.5 to +0.5 on each axis. */
export function tile(g: Brush, palette: string[], empty: boolean, highlight: 'hint' | 'hit' | null) {
    const [light, mid, dark, rim] = palette;
    if (empty) {
        round(g, -0.478, -0.473, 0.956, 0.946, 0.14, rim);
        round(g, -0.46, -0.46, 0.92, 0.92, 0.13, gradient(g, -0.46, 0.92, ['#06091fc9', '#101c3d89']));
        round(g, -0.045, -0.045, 0.09, 0.09, 0.045, mid);
        return;
    }
    round(g, -0.489, -0.487, 0.978, 0.974, 0.15, rim);
    round(g, -0.482, -0.488, 0.964, 0.934, 0.15, gradient(g, -0.49, 0.94, ['#fffce7', light, dark]));
    round(g, -0.455, -0.45, 0.91, 0.869, 0.13, gradient(g, -0.45, 0.92, [light, mid, dark]));
    if (highlight) {
        round(g, -0.456, -0.453, 0.912, 0.91, 0.14, highlight === 'hint' ? '#fffcec' : '#f2234e');
        g.lineWidth = 0.05;
        g.strokeStyle = highlight === 'hint' ? '#5dffbd' : '#fff';
        g.stroke();
    }
}

export function arrow(g: Brush, direction: number, lit: boolean) {
    g.save();
    g.rotate(direction * HALF_PI);
    g.beginPath();
    g.moveTo(-0.3, -0.082);
    g.lineTo(0.035, -0.082);
    g.lineTo(0.035, -0.223);
    g.lineTo(0.31, 0);
    g.lineTo(0.035, 0.223);
    g.lineTo(0.035, 0.082);
    g.lineTo(-0.3, 0.082);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 0.062;
    g.strokeStyle = '#ffffff73';
    g.stroke();
    g.fillStyle = g.strokeStyle = lit ? '#fff' : '#11193f';
    g.lineWidth = 0.042;
    g.stroke();
    g.fill();
    g.restore();
}
