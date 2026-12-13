import { Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

type Point = { x: number; y: number };
type Piece = { colour: number; cells: number[]; points: Point[]; locked: boolean; targets: number[][] };
interface State {
    pieces: Piece[];
    selected: number;
    won: boolean;
}
interface Config {
    assets: { board: string | null };
}
interface Commands {
    setState: State;
}
interface Output {
    move: { id: number; cells: number[] };
    turn: number;
}
const U = 44,
    X = 15,
    Y = 14,
    TRAY = 342;
const point = (k: number) => ({ x: 2 * (k % 7) + 1 - (Math.floor(k / 7) % 2), y: Math.floor(k / 7) });
const pixel = (p: Point) => ({ x: X + (p.x * U) / 2, y: Y + p.y * U });
const extent = (points: Point[]) => ({ w: Math.max(...points.map((p) => p.x)) / 2 + 1, h: Math.max(...points.map((p) => p.y)) + 1 });
function centre(cells: number[]) {
    const pts = cells.map((k) => pixel(point(k)));
    const mid = (axis: 'x' | 'y') => {
        const values = pts.map((p) => p[axis]);
        return (Math.min(...values) + Math.max(...values) + U) / 2;
    };
    return { x: mid('x'), y: mid('y') };
}

// Only exposed half-cell edges form the continuous walls of a frame.
function frame(g: Graphics, pts: Point[], x: number, y: number, u: number, colour: number) {
    const tiles = new Set(pts.flatMap((p) => [p.y * 32 + p.x, p.y * 32 + p.x + 1]));
    const lines: number[][] = [];
    for (const n of tiles) {
        const l = x + ((n % 32) * u) / 2,
            t = y + Math.floor(n / 32) * u,
            r = l + u / 2,
            b = t + u;
        g.rect(l, t, u / 2, u).fill({ color: colour, alpha: 0.22 });
        if (!tiles.has(n - 32)) lines.push([l, t, r, t]);
        if (!tiles.has(n + 32)) lines.push([l, b, r, b]);
        if (!tiles.has(n - 1)) lines.push([l, t, l, b]);
        if (!tiles.has(n + 1)) lines.push([r, t, r, b]);
    }
    const stroke = (dy: number, width: number, color: number, alpha = 1) => {
        for (const [a, b, c, d] of lines) g.moveTo(a, b + dy).lineTo(c, d + dy);
        g.stroke({ color, width, alpha, cap: 'round' });
    };
    stroke(u * 0.07, u * 0.23, 0x020718);
    stroke(u * 0.055, u * 0.19, colour, 0.68);
    stroke(-u * 0.023, u * 0.175, colour);
    stroke(-u * 0.076, u * 0.035, 0xffffff, 0.62);
}
export class ColourSquareBoard extends Component<Config, Commands, Output> {
    private readonly surface = new Graphics();
    private readonly pieces = new Graphics();
    private readonly floating = new Graphics();
    private state: State = { pieces: [], selected: -1, won: false };
    private slots: { half: number; id: number; x: number; y: number }[] = [];
    private drag: { id: number; pointer: number; start: Point; offset: Point; moved: boolean; target?: number[] } | null = null;
    get layoutWidth() {
        return 360;
    }
    get layoutHeight() {
        return 478;
    }
    constructor(settings?: Settings<Config>, context?: ComponentContext) {
        super('ColourSquareBoard', { assets: { board: null } }, settings, context);
        this.addChild(this.surface, this.pieces, this.floating);
        this.eventMode = 'static';
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.onCommand('setState', (s) => {
            this.state = s;
            this.cancel();
        });
        this.on('pointerdown', (e) => this.down(e));
        this.on('globalpointermove', (e) => this.move(e));
        this.on('pointerup', (e) => this.up(e));
        this.on('pointerupoutside', (e) => this.up(e));
        this.on('pointercancel', () => this.cancel());
        this.render();
    }
    protected render() {
        const g = this.surface.clear(),
            texture = this.loadedTexture(this.config.assets.board);
        if (texture) g.context.setFillStyle({ alpha: 1 }).texture(texture, 0xffffff, 0, 0, 360, 337);
        else g.roundRect(0, 0, 360, 337, 14).fill(0x0b1628);
        for (let k = 0; k < 49; k++) {
            const { x, y } = pixel(point(k));
            g.roundRect(x + 1, y + 1, U - 2, U - 2, 5)
                .fill(0x101c33)
                .stroke({ color: 0x51688d, width: 1 });
            g.roundRect(x + 11, y + 12, 22, 22, 6).fill(0x030916);
            g.roundRect(x + 12, y + 10, 20, 20, 5)
                .fill(0x253550)
                .stroke({ color: 0x425676, width: 1 });
            g.moveTo(x + 16, y + 12)
                .lineTo(x + 28, y + 12)
                .stroke({ color: 0x6a7c92, width: 1.6 });
        }
        this.paint();
    }
    private paint() {
        const g = this.pieces.clear(),
            { pieces, selected } = this.state;
        this.slots = [];
        const loose = pieces.flatMap((p, id) => (p.cells.length ? [] : [id]));
        const cols = loose.length > 8 ? 5 : 4;
        const pitch = 360 / cols;
        loose.forEach((id, i) => {
            const row = Math.floor(i / cols),
                count = Math.min(cols, loose.length - row * cols);
            const x = 180 + ((i % cols) - (count - 1) / 2) * pitch,
                y = TRAY + (loose.length <= 4 ? 65 : 33 + 67 * row);
            this.slots.push({ id, x, y, half: pitch / 2 });
            const active = id === selected;
            const h = loose.length <= 4 ? 90 : 62;
            g.roundRect(x - pitch / 2 + 3, y - h / 2, pitch - 6, h, 10)
                .fill({ color: active ? 0x1b4061 : 0x071429, alpha: 0.94 })
                .stroke({ color: active ? 0xffdb73 : 0x415678, width: active ? 2 : 1 });
            if (id === this.drag?.id) return;
            const p = pieces[id],
                { w, h: rows } = extent(p.points),
                s = Math.min((pitch - 20) / w, (h - 12) / rows);
            frame(g, p.points, x - (w * s) / 2, y - (rows * s) / 2, s, p.colour);
        });
        pieces.forEach((p, id) => {
            if (!p.cells.length || id === this.drag?.id) return;
            frame(g, p.cells.map(point), X, Y, U, p.colour);
            if (p.locked) {
                const a = pixel(point(p.cells[0]));
                g.circle(a.x + 22, a.y + 20, 4).fill(0xffffff);
            }
        });
    }
    private down(e: FederatedPointerEvent) {
        if (this.state.won || this.drag) return;
        const start = e.getLocalPosition(this);
        const id =
            this.slots.find((s) => Math.abs(s.x - start.x) < s.half && Math.abs(s.y - start.y) < (this.slots.length <= 4 ? 46 : 33))?.id ??
            this.state.pieces.findIndex((p) =>
                p.cells.some((k) => {
                    const a = pixel(point(k));
                    return start.x >= a.x && start.x < a.x + U && start.y >= a.y && start.y < a.y + U;
                }),
            );
        const p = this.state.pieces[id];
        if (!p || p.locked) return;
        const c = p.cells.length ? centre(p.cells) : start;
        this.drag = { id, pointer: e.pointerId, start, offset: { x: c.x - start.x, y: c.y - start.y }, moved: false };
    }
    private move(e: FederatedPointerEvent) {
        const d = this.drag;
        if (!d || d.pointer !== e.pointerId) return;
        const pos = e.getLocalPosition(this);
        if (!d.moved && Math.hypot(pos.x - d.start.x, pos.y - d.start.y) < 5) return;
        if (!d.moved) {
            d.moved = true;
            this.paint();
        }
        const p = this.state.pieces[d.id],
            { w, h } = extent(p.points);
        let x = pos.x + d.offset.x,
            y = pos.y + d.offset.y;
        let best = U * 0.79;
        d.target = undefined;
        for (const cells of p.targets) {
            const c = centre(cells),
                dist = Math.hypot(c.x - x, c.y - y);
            if (dist < best) {
                best = dist;
                d.target = cells;
            }
        }
        const g = this.floating.clear();
        if (d.target) {
            const c = centre(d.target);
            x = c.x;
            y = c.y;
            for (const k of d.target) {
                const a = pixel(point(k));
                g.rect(a.x, a.y, U, U).fill({ color: 0x68ffdb, alpha: 0.42 });
            }
        }
        frame(g, p.points, x - (w * U) / 2, y - (h * U) / 2, U, p.colour);
    }
    private up(e: FederatedPointerEvent) {
        const d = this.drag;
        if (!d || d.pointer !== e.pointerId) return;
        this.move(e);
        this.cancel();
        if (!d.moved) this.notify('turn', d.id);
        else if (d.target) this.notify('move', { id: d.id, cells: d.target });
        else if (e.getLocalPosition(this).y >= TRAY) this.notify('move', { id: d.id, cells: [] });
    }
    private cancel() {
        this.drag = null;
        this.floating.clear();
        this.paint();
    }
}
