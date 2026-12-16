import { AXES, DX, DY, faceOfCell, heading, type Vector } from './CubeSurface';
type Point = { x: number; y: number };
type Face = { face: number; u: Point; v: Point; origin: Point; depth: number };
export const HALF_PI = Math.PI / 2;
export const HOME = { yaw: -0.68, pitch: 0.51 };

/** Orthographic projections of the visible faces. Same basis for drawing, flight and hit tests. */
export function project(yaw: number, pitch: number, width: number, height: number, cx: number, cy: number, n: number): Face[] {
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch);
    // Fit every rotation at one scale. Yaw spans at most a face diagonal
    // horizontally, and pitch can bring the full space diagonal upright.
    const side = Math.min(width / Math.SQRT2, height / Math.sqrt(3));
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

/** The one open face. A double border and a contrasting label stay on
 * this surface when the cube rotates. */
export function exitMark(g: Brush, n: number, label: string, active: boolean, yaw: number) {
    g.save();
    g.scale(n, n);
    g.strokeStyle = active ? '#fff' : '#934d08';
    g.lineWidth = 0.015;
    g.beginPath();
    g.roundRect(0.035, 0.035, 0.93, 0.93, 0.06);
    g.stroke();
    g.lineWidth = 0.012;
    g.setLineDash([0.053, 0.028]);
    g.strokeStyle = '#fffcea';
    g.beginPath();
    g.roundRect(0.064, 0.064, 0.872, 0.872, 0.04);
    g.stroke();
    g.setLineDash([]);
    g.translate(0.5, 0.5);
    for (let i = 0; i < 4; i++) {
        g.rotate(HALF_PI);
        for (const y of [-0.38, -0.31]) {
            g.beginPath();
            g.moveTo(-0.066, y);
            g.lineTo(0, y + 0.045);
            g.lineTo(0.066, y);
            g.strokeStyle = '#864005';
            g.lineWidth = 0.023;
            g.lineJoin = 'round';
            g.stroke();
        }
    }
    g.rotate(yaw);
    round(g, -0.286, -0.124, 0.572, 0.26, 0.065, '#b36b00');
    round(g, -0.286, -0.136, 0.572, 0.25, 0.065, '#171c42');
    g.scale(0.001, 0.001);
    g.font = '900 145px Arial, "Liberation Sans", sans-serif';
    g.fillStyle = '#fff4af';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 0, 0, 490);
    g.restore();
}

/** Draw the visible slice of a tail-to-head track. A segment over a seam
 * consists of two half steps meeting at the very same 3D edge point. */
export function drawTrack(g: Brush, track: readonly number[], n: number, face: number,
    start: number, end: number, color: string) {
    const x = (id: number) => id % n + 0.5;
    const y = (id: number) => Math.floor(id / n) % n + 0.5;
    let tip: Point | undefined;
    let angle = 0;
    let last = -1;
    g.beginPath();
    function line(time: number, length: number, px: number, py: number, dir: number) {
        const a = Math.max(start, time), b = Math.min(end, time + length);
        if (b <= a) return;
        const dx = DX[dir], dy = DY[dir];
        if (a !== last) g.moveTo(px + (a - time) * dx, py + (a - time) * dy);
        const tx = px + (b - time) * dx, ty = py + (b - time) * dy;
        g.lineTo(tx, ty);
        last = b;
        if (end === b) {
            tip = { x: tx, y: ty };
            angle = dir * HALF_PI;
        }
    }
    for (let i = Math.floor(start); i < end && i < track.length - 1; i++) {
        const a = track[i], b = track[i + 1];
        const from = faceOfCell(a, n), to = faceOfCell(b, n);
        if (from === face) line(i, from === to ? 1 : 0.5, x(a), y(a), heading(a, b, n));
        if (to === face && from !== face) {
            const dir = (heading(b, a, n) + 2) % 4;
            line(i + 0.5, 0.5, x(b) - 0.5 * DX[dir], y(b) - 0.5 * DY[dir], dir);
        }
    }
    const final = track.length - 1;
    if (end > final && faceOfCell(track[final], n) === face) {
        line(final, end - final, x(track[final]), y(track[final]), heading(track[final - 1], track[final], n));
    }
    if (last < 0) return;
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 0.335;
    g.strokeStyle = '#ffffff88';
    g.stroke();
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 0.265;
    g.stroke();
    if (!tip) return;
    g.save();
    g.translate(tip.x, tip.y);
    g.rotate(angle);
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
