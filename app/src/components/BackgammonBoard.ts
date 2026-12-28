import { Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** Where a checker is: a point 1 … 24, the bar or off the board. */
export type BoardSpot = number | 'bar' | 'off';

/** A place the picked checker may go (`open`, gold) or may not (red, a cross): with the dice it takes („3“, „3+5“). */
export interface BackgammonReach {
    spot: BoardSpot;
    label: string;
    open: boolean;
}

/** The checkers: points 1 … 24 (+ white, − black; index 0 and 25 unused), the bar, off. */
export interface BackgammonPosition {
    points: readonly number[];
    pinned?: readonly number[];
    bar: { w: number; b: number };
    off: { w: number; b: number };
}

export interface BackgammonBoardConfig {
    width: number;
    height: number;
    /**
     * Where the points are inside the picture, as parts of its width / height:
     * the two fields (6 points each), the bar's centre, the top and bottom edges of the points.
     */
    geometry: { left: [number, number]; right: [number, number]; bar: number; top: number; bottom: number };
    /** A checker's size as a part of a point's width. */
    checkerScale: number;
    assets: {
        board: string | null;
        /** Checker pictures: white („w“, the player) and black. */
        checkers: { w: string | null; b: string | null };
        light: number;
        dark: number;
        felt: number;
        highlight: number;
    };
}

export interface BackgammonBoardCommands {
    setWidth: number;
    setPosition: BackgammonPosition;
    /** One checker slides from → to (a hit checker goes to the bar); then the board shows `position`. */
    move: { side: 'w' | 'b'; from: BoardSpot; to: BoardSpot; position: BackgammonPosition };
    /** The checker picked to move (glows), or none. */
    setSelected: BoardSpot | null;
    /** Where it may go („off“ lights the bear-off strip) and where it may not, each with its dice. */
    setReach: BackgammonReach[];
    /** Points / bar the player may move from now (a soft mark). */
    setSources: BoardSpot[];
}

export interface BackgammonBoardOutput {
    /** A point, the bar or the bear-off strip was tapped. */
    tap: BoardSpot;
}

const MOVE_MS = 260;
/** A place the checker may not go to. */
const BLOCKED = 0xe5483a;

const DEFAULTS: BackgammonBoardConfig = {
    width: 360,
    height: 560,
    geometry: { left: [0.05, 0.47], right: [0.53, 0.95], bar: 0.5, top: 0.04, bottom: 0.96 },
    checkerScale: 0.92,
    assets: { board: null, checkers: { w: null, b: null }, light: 0xefe1c0, dark: 0x8e2a22, felt: 0x0e3b26, highlight: 0xf2c14e },
};

/**
 * A tabla (backgammon) board seen by the player: points 1 – 6 bottom right, 7 – 12 bottom left,
 * 13 – 18 top left, 19 – 24 top right; the bar in the middle; bearing off to the right.
 * Checkers stack from the edge towards the middle. Taps come out as spots; the game decides
 * what they mean. Origin = top-left.
 */
export class BackgammonBoard extends Component<BackgammonBoardConfig, BackgammonBoardCommands, BackgammonBoardOutput> {
    private readonly rim = new Graphics();
    private readonly boardSprite = new Sprite();
    private readonly drawn = new Graphics();
    private readonly marks = new Graphics();
    private readonly layer = new Container({ label: 'checkers' });
    private readonly over = new Graphics();
    private readonly labels = new Container({ label: 'reach labels' });
    private checkers: BackgammonPosition = { points: Array(26).fill(0), bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } };
    private selected: BoardSpot | null = null;
    private reach: BackgammonReach[] = [];
    private sources: BoardSpot[] = [];

    constructor(settings?: Settings<BackgammonBoardConfig>, context?: ComponentContext) {
        super('BackgammonBoard', DEFAULTS, settings, context);
        this.addChild(this.drawn, this.boardSprite, this.rim, this.marks, this.layer, this.over, this.labels);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setWidth', width => {
            if (width !== this.config.width) this.configure({ width });
        });
        this.onCommand('setPosition', (p) => {
            this.checkers = p;
            this.drawCheckers();
        });
        this.onCommand('move', (m) => void this.slide(m.side, m.from, m.to, m.position));
        this.onCommand('setSelected', (s) => this.mark(() => (this.selected = s)));
        this.onCommand('setReach', (r) => this.mark(() => (this.reach = [...r])));
        this.onCommand('setSources', (s) => this.mark(() => (this.sources = [...s])));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    // ---------------------------------------------------------------- geometry

    private get pointWidth(): number {
        const { width, geometry } = this.config;
        return ((geometry.left[1] - geometry.left[0]) * width) / 6;
    }

    private get checkerSize(): number {
        return this.pointWidth * this.config.checkerScale;
    }

    /** Centre x of a point's column and whether it is on the top row. */
    private column(point: number): { x: number; top: boolean } {
        const { width, geometry } = this.config;
        const field = (range: [number, number], col: number) => (range[0] + ((range[1] - range[0]) * (col + 0.5)) / 6) * width;
        if (point <= 6) return { x: field(geometry.right, 6 - point), top: false };
        if (point <= 12) return { x: field(geometry.left, 12 - point), top: false };
        if (point <= 18) return { x: field(geometry.left, point - 13), top: true };
        return { x: field(geometry.right, point - 19), top: true };
    }

    /** Centre of the n-th checker (0 = at the edge) on a point, squeezed when the stack is long. */
    private slot(point: number, index: number, total: number): { x: number; y: number } {
        const { height, geometry } = this.config;
        const { x, top } = this.column(point);
        const d = this.checkerSize;
        const half = ((geometry.bottom - geometry.top) * height) / 2;
        const step = total > 1 ? Math.min(d, (half - d) / (total - 1)) : d;
        const edge = top ? geometry.top * height + d / 2 : geometry.bottom * height - d / 2;
        return { x, y: top ? edge + index * step : edge - index * step };
    }

    /** A checker on the bar: white below the middle, black above. */
    private barSlot(side: 'w' | 'b', index: number): { x: number; y: number } {
        const { width, height, geometry } = this.config;
        const mid = ((geometry.top + geometry.bottom) / 2) * height;
        const d = this.checkerSize;
        return { x: geometry.bar * width, y: side === 'w' ? mid + d * (0.7 + index * 0.8) : mid - d * (0.7 + index * 0.8) };
    }

    /** The bear-off strip: right of the right field, white's half (bottom). */
    private offRect(): Rectangle {
        const { width, height, geometry } = this.config;
        const x = geometry.right[1] * width;
        const mid = ((geometry.top + geometry.bottom) / 2) * height;
        return new Rectangle(x, mid, width - x, geometry.bottom * height - mid);
    }

    private spotCenter(spot: BoardSpot, side: 'w' | 'b', pos: BackgammonPosition): { x: number; y: number } {
        if (spot === 'bar') return this.barSlot(side, Math.max(0, pos.bar[side] - 1));
        if (spot === 'off') {
            const r = this.offRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
        const n = Math.abs(pos.points[spot]) + Number(!!pos.pinned?.[spot]);
        return this.slot(spot, Math.max(0, n - 1), Math.max(n, 1));
    }

    // ---------------------------------------------------------------- checkers

    private makeChecker(side: 'w' | 'b', at: { x: number; y: number }): Sprite | Graphics {
        const alias = this.config.assets.checkers[side];
        const texture = alias ? this.context.assets.texture(alias) : null;
        const d = this.checkerSize;
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.setSize(d, d);
            sprite.position.set(at.x, at.y);
            return sprite;
        }
        const g = new Graphics().circle(0, 0, d / 2).fill(side === 'w' ? 0xf1e6cc : 0x1d1d1d).stroke({ color: 0x000000, width: 1, alpha: 0.4 });
        g.position.set(at.x, at.y);
        return g;
    }

    private drawCheckers(): void {
        for (const c of this.layer.removeChildren()) c.destroy();
        const pos = this.checkers;
        for (let p = 1; p <= 24; p++) {
            const n = pos.points[p];
            const side = n > 0 ? 'w' : 'b';
            const pin = pos.pinned?.[p];
            const total = Math.abs(n) + Number(!!pin);
            if (pin) this.layer.addChild(this.makeChecker(pin > 0 ? 'w' : 'b', this.slot(p, 0, total)));
            for (let i = Number(!!pin); i < total; i++) this.layer.addChild(this.makeChecker(side, this.slot(p, i, total)));
        }
        for (const side of ['w', 'b'] as const) for (let i = 0; i < pos.bar[side]; i++) this.layer.addChild(this.makeChecker(side, this.barSlot(side, i)));
        this.drawMarks();
    }

    private async slide(side: 'w' | 'b', from: BoardSpot, to: BoardSpot, after: BackgammonPosition): Promise<void> {
        const start = this.spotCenter(from, side, this.checkers);
        const end = this.spotCenter(to, side, after);
        // the moving checker leaves its stack at once; the others stay until it lands
        const lifted = this.removeOne(from, side);
        const ghost = this.makeChecker(side, start);
        this.layer.addChild(ghost);
        const progress = { t: 0 };
        // A resize or a second move during flight must pick up the committed position.
        this.checkers = after;
        const scale = ghost.scale.x;
        await tween(progress, { t: 1 }, MOVE_MS, ease.inOutQuad, () => {
            if (ghost.destroyed) return;
            const t = progress.t, lift = Math.sin(Math.PI * t);
            ghost.position.set(start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t - lift * this.pointWidth * 0.65);
            ghost.scale.set(scale * (1 + lift * 0.12));
        }).done;
        if (ghost.destroyed) return;
        if (!this.destroyed && lifted !== undefined) this.drawCheckers();
    }

    /** The board without one checker on `from` (only for drawing while it slides). */
    private removeOne(from: BoardSpot, side: 'w' | 'b'): boolean {
        if (from === 'off') return true;
        const points = [...this.checkers.points];
        const bar = { ...this.checkers.bar };
        if (from === 'bar') bar[side] = Math.max(0, bar[side] - 1);
        else points[from] -= side === 'w' ? 1 : -1;
        this.checkers = { ...this.checkers, points, bar };
        this.drawCheckers();
        return true;
    }

    // ---------------------------------------------------------------- marks

    private mark(change: () => void): void {
        change();
        this.drawMarks();
    }

    /**
     * Sources: a ring on the top checker; selected: a gold ring; where it may go: a gold glow where it would land;
     * where it may not: a red ring with a cross over the blocking checkers. Each place has its dice next to it.
     */
    private drawMarks(): void {
        const { highlight } = this.config.assets;
        const d = this.checkerSize;
        const g = this.over.clear();
        for (const old of this.labels.removeChildren()) old.destroy();
        const top = (spot: BoardSpot) => this.spotCenter(spot, 'w', this.checkers);
        for (const s of this.sources) {
            if (s === this.selected) continue;
            const c = top(s);
            g.circle(c.x, c.y, d * 0.55).stroke({ color: highlight, width: 2, alpha: 0.8 });
        }
        if (this.selected !== null) {
            const c = top(this.selected);
            g.circle(c.x, c.y, d * 0.58).stroke({ color: highlight, width: 3 });
        }
        for (const r of this.reach) {
            const t = r.spot;
            if (t === 'bar') continue;
            if (t === 'off') {
                if (!r.open) continue;
                const box = this.offRect();
                g.roundRect(box.x + 1, box.y + 2, box.width - 2, box.height - 4, 4).fill({ color: highlight, alpha: 0.35 }).stroke({ color: highlight, width: 2 });
                this.diceLabel(r, box.x + box.width / 2, box.y + box.height / 2);
                continue;
            }
            const n = Math.abs(this.checkers.points[t]);
            const mine = this.checkers.points[t] > 0;
            const { top: upper } = this.column(t);
            if (r.open) {
                const c = this.slot(t, mine ? n : 0, mine ? n + 1 : 1);
                for (let i = 8; i > 0; i--) g.circle(c.x, c.y, d * (0.32 + i * 0.047)).fill({ color: highlight, alpha: 0.085 });
                g.circle(c.x, c.y, d * 0.42).stroke({ color: 0xfff2ae, width: 2 });
                g.circle(c.x, c.y, d * 0.17).fill(0xfff8cf);
                this.diceLabel(r, c.x, c.y + (upper ? 1 : -1) * d * 0.78);
            } else {
                // over the top checker that blocks the point (or where the checker would land)
                const c = n ? this.slot(t, n - 1, n) : this.slot(t, 0, 1);
                const k = d * 0.2;
                g.circle(c.x, c.y, d * 0.5).fill({ color: BLOCKED, alpha: 0.3 }).stroke({ color: BLOCKED, width: 2.5 });
                g.moveTo(c.x - k, c.y - k).lineTo(c.x + k, c.y + k).moveTo(c.x + k, c.y - k).lineTo(c.x - k, c.y + k).stroke({ color: 0xffe1dc, width: 3, cap: 'round' });
                this.diceLabel(r, c.x, c.y + (upper ? 1 : -1) * d * 0.82);
            }
        }
    }

    /** The dice of a place, small, beside its mark (towards the middle of the board). */
    private diceLabel(r: BackgammonReach, x: number, y: number): void {
        if (!r.label) return;
        const size = Math.max(12, Math.round(this.checkerSize * 0.42));
        const text = new Text({
            text: r.label,
            style: { fontFamily: this.context.theme.font, fontSize: size, fontWeight: '800', fill: r.open ? 0xfff2ae : 0xffc2ba, stroke: { color: 0x1b0f08, width: 3 } },
        });
        text.anchor.set(0.5);
        text.position.set(x, y);
        this.labels.addChild(text);
    }

    // ---------------------------------------------------------------- input

    private onTap(e: FederatedPointerEvent): void {
        const p = this.toLocal(e.global);
        const { width, height, geometry } = this.config;
        const fx = p.x / width;
        if (this.offRect().contains(p.x, p.y)) return this.notify('tap', 'off');
        if (Math.abs(fx - geometry.bar) < (geometry.right[0] - geometry.left[1]) / 2) return this.notify('tap', 'bar');
        const top = p.y < ((geometry.top + geometry.bottom) / 2) * height;
        const inField = (range: [number, number]) => (fx >= range[0] && fx <= range[1] ? Math.min(5, Math.floor(((fx - range[0]) / (range[1] - range[0])) * 6)) : null);
        const left = inField(geometry.left);
        const right = inField(geometry.right);
        if (left !== null) this.notify('tap', top ? 13 + left : 12 - left);
        else if (right !== null) this.notify('tap', top ? 19 + right : 6 - right);
    }

    protected render(): void {
        const { width, height, geometry, assets } = this.config;
        this.hitArea = new Rectangle(0, 0, width, height);
        const texture = assets.board ? this.context.assets.texture(assets.board) : null;
        this.boardSprite.visible = Boolean(texture);
        if (texture) {
            this.rim.clear().roundRect(1, 1, width - 2, height - 4, 12).fill(0xffffff);
            this.boardSprite.mask = this.rim;
            this.boardSprite.texture = texture;
            this.boardSprite.setSize(width, height);
        }
        const g = this.drawn.clear();
        if (!texture) {
            g.roundRect(0, 0, width, height, 10).fill(0x6b3d1c);
            for (const range of [geometry.left, geometry.right]) g.rect(range[0] * width, geometry.top * height, (range[1] - range[0]) * width, (geometry.bottom - geometry.top) * height).fill(assets.felt);
            for (let p = 1; p <= 24; p++) {
                const { x, top } = this.column(p);
                const w = this.pointWidth / 2;
                const base = top ? geometry.top * height : geometry.bottom * height;
                const tip = base + (top ? 1 : -1) * ((geometry.bottom - geometry.top) * height * 0.42);
                g.poly([x - w, base, x + w, base, x, tip]).fill(p % 2 ? assets.dark : assets.light);
            }
        }
        this.drawCheckers();
    }
}
