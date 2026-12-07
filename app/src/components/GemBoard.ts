import { Container, Graphics, Rectangle, Sprite, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, floatText, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, aroundPlayArea, pieceSprite, type PictureInset } from './base/boardPicture';

/** A gem on the board: `id` follows it while it moves, `kind` is what it is (0–5). */
export interface Gem {
    id: number;
    kind: number;
}

/** One step of what happens after a swap; the board plays them in order. Places are row × cols + col. */
export interface GemStage {
    /** These two places swap their gems. */
    swap?: [number, number];
    /** …and swap back (the swap made no line). */
    back?: boolean;
    /** Gems (ids) that made lines: they burst. */
    clear?: number[];
    /** Gems falling to their new place. */
    fall?: { id: number; to: number }[];
    /** New gems dropping in from above. */
    spawn?: { id: number; kind: number; to: number }[];
    /** Points floating up from a place. */
    points?: { at: number; text: string };
}

export interface GemBoardConfig {
    rows: number;
    cols: number;
    /** Size of one place, px. */
    cell: number;
    padding: number;
    /** Ms of a swap; falls take a little longer per row. */
    swapMs: number;
    /** Where the wells lie in `assets.trayImage` (it replaces `padding`). */
    inset: PictureInset;
    assets: {
        frame: number;
        frameEdge: number;
        well: number;
        wellLight: number;
        selected: number;
        /** Colour of each kind: ruby, emerald, sapphire, topaz, amethyst, gold. */
        colors: number[];
        /** Pictures (asset aliases; missing ones are drawn): the tray with its wells, each kind's gem, the ring round the chosen gem. */
        trayImage: string | null;
        gemImages: string[];
        selectedImage: string | null;
    };
}

export interface GemBoardCommands {
    /** The whole board at once (a new game, a reshuffle), reading order; null = empty place. */
    setGems: (Gem | null)[];
    /** Animates these stages, then reports `played`. */
    play: GemStage[];
    /** Two places to point at (a hint); [] = none. */
    setHint: number[];
    /** Whether the player may swap. */
    setInteractive: boolean;
}

export interface GemBoardOutput {
    /** The player wants to swap two neighbouring places. */
    swap: { a: number; b: number };
    /** `play` finished. */
    played: void;
}

const DEFAULTS: GemBoardConfig = {
    rows: 8,
    cols: 8,
    cell: 46,
    padding: 8,
    swapMs: 150,
    inset: NO_INSET,
    assets: {
        frame: 0x10241a,
        frameEdge: 0xc9a24b,
        well: 0x0b1a12,
        wellLight: 0x13301f,
        selected: 0xf0c96e,
        colors: [0xd8323a, 0x2fae5f, 0x3a6fe0, 0xf0a52a, 0x9b4fd6, 0xe9d27a],
        trayImage: null,
        gemImages: [],
        selectedImage: null,
    },
};

const FALL_MS_PER_ROW = 55;
const CLEAR_MS = 190;

/**
 * The board of „Скъпоценности“ (match three): gems of six kinds, each with its own shape and colour
 * (ruby rhombus, emerald octagon, sapphire circle, topaz triangle, amethyst hexagon, gold star), so
 * they differ without colour too. Swipe a gem towards a neighbour, or tap two neighbours, to ask
 * for a swap (`swap`). The game answers with stages – swap (and back), burst, fall, new gems from
 * above, points – which the board plays one after another, then says `played`. With pictures the tray,
 * the gems and the ring round the chosen gem are pictures. Origin = top-left.
 */
export class GemBoard extends Component<GemBoardConfig, GemBoardCommands, GemBoardOutput> {
    private readonly tray = new Sprite();
    private readonly back = new Graphics();
    private readonly lit = new Graphics();
    private readonly ring = new Sprite();
    private readonly layer = new Container({ label: 'gems' });
    private readonly clip = new Graphics();
    private readonly fx = new Container({ label: 'effects' });
    private readonly views = new Map<number, Container>();
    /** Gem id at each place. */
    private places: (number | null)[] = [];
    private selected: number | null = null;
    private hint: number[] = [];
    private tapsOn = true;
    private drag: { place: number; x: number; y: number } | null = null;
    private queue: Promise<void> = Promise.resolve();
    private time = 0;
    private ticking = false;
    /** A new board (`setGems`) ends what was still playing on the old one. */
    private generation = 0;
    private readonly tick = () => this.pulse();

    constructor(settings?: Settings<GemBoardConfig>, context?: ComponentContext) {
        super('GemBoard', DEFAULTS, settings, context);
        this.layer.mask = this.clip;
        this.addChild(this.back, this.tray, this.lit, this.clip, this.layer, this.ring, this.fx);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', () => (this.drag = null));
        this.onCommand('setGems', (gems) => this.setGems(gems));
        this.onCommand('play', (stages) => {
            this.queue = this.queue.then(() => this.playAll(stages));
        });
        this.onCommand('setHint', (places) => {
            this.hint = [...places];
            this.drawLit();
        });
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.select(null);
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.box.width;
    }

    get layoutHeight(): number {
        return this.box.height;
    }

    /** The board's size and where the wells start: inside the tray picture's frame, or after `padding`. */
    private get box(): { width: number; height: number; x: number; y: number } {
        const { rows, cols, cell, padding, inset, assets } = this.config;
        if (this.loadedTexture(assets.trayImage)) return aroundPlayArea(cols * cell, rows * cell, inset);
        return { width: cols * cell + padding * 2, height: rows * cell + padding * 2, x: padding, y: padding };
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.removeTick();
        super.destroy(options);
    }

    private center(place: number): { x: number; y: number } {
        const { cols, cell } = this.config;
        const { x, y } = this.box;
        return { x: x + (place % cols) * cell + cell / 2, y: y + Math.floor(place / cols) * cell + cell / 2 };
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const { rows, cols, cell, assets } = this.config;
        const { width: w, height: h, x, y } = this.box;
        const g = this.back.clear();
        const tray = this.loadedTexture(assets.trayImage);
        this.tray.visible = Boolean(tray);
        if (tray) {
            this.tray.texture = tray;
            this.tray.setSize(w, h);
            g.roundRect(2, 6, w - 4, h - 4, 14).fill({ color: 0x000000, alpha: 0.35 });
        } else {
            g.roundRect(0, 0, w, h, 14).fill(assets.frame).stroke({ color: assets.frameEdge, width: 3 });
            g.roundRect(x - 2, y - 2, cols * cell + 4, rows * cell + 4, 8).fill(assets.well);
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if ((r + c) % 2 === 0) g.rect(x + c * cell, y + r * cell, cell, cell).fill(assets.wellLight);
        }
        this.clip.clear().rect(x, y, cols * cell, rows * cell).fill(0xffffff);
        this.hitArea = new Rectangle(x, y, cols * cell, rows * cell);
        this.drawLit();
    }

    /** A gem of `kind`, centred on (0, 0): its picture, or drawn. */
    private makeGem(kind: number): Container {
        const { cell, assets } = this.config;
        const picture = this.loadedTexture(assets.gemImages[kind % 6]);
        if (picture) {
            const view = new Container();
            view.addChild(pieceSprite(picture, cell * 0.86));
            return view;
        }
        const color = assets.colors[kind % assets.colors.length];
        const r = cell * 0.38;
        const g = new Graphics();
        const shape = (scale: number) => {
            const s = r * scale;
            switch (kind % 6) {
                case 0: return [0, -s, s * 0.85, 0, 0, s, -s * 0.85, 0];
                case 1: return polygon(8, s * 0.98, Math.PI / 8);
                case 3: return [0, -s, s * 0.95, s * 0.78, -s * 0.95, s * 0.78];
                case 4: return polygon(6, s, 0);
                case 5: return star(5, s * 1.02, s * 0.5);
                default: return null;
            }
        };
        const outer = shape(1);
        const inner = shape(0.62);
        const shade = darken(color, 0.55);
        if (outer) {
            g.poly(outer).fill(color).stroke({ color: shade, width: 2 });
            g.poly(inner!).fill({ color: lighten(color, 0.35), alpha: 0.7 });
        } else {
            g.circle(0, 0, r).fill(color).stroke({ color: shade, width: 2 });
            g.circle(0, 0, r * 0.62).fill({ color: lighten(color, 0.35), alpha: 0.6 });
        }
        g.circle(-r * 0.32, -r * 0.38, r * 0.17).fill({ color: 0xffffff, alpha: 0.85 });
        const view = new Container();
        view.addChild(g);
        return view;
    }

    private setGems(gems: (Gem | null)[]): void {
        this.generation++;
        this.queue = Promise.resolve();
        for (const view of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        this.places = gems.map((gem, place) => {
            if (!gem) return null;
            const view = this.makeGem(gem.kind);
            const { x, y } = this.center(place);
            view.position.set(x, y);
            view.scale.set(0);
            void tween(view.scale, { x: 1, y: 1 }, 220 + (place % this.config.cols) * 20, ease.outBack).done;
            this.layer.addChild(view);
            this.views.set(gem.id, view);
            return gem.id;
        });
        this.select(null);
    }

    private drawLit(): void {
        const { cell, assets } = this.config;
        const g = this.lit.clear();
        const mark = (place: number, alpha: number) => {
            const { x, y } = this.center(place);
            g.roundRect(x - cell / 2 + 2, y - cell / 2 + 2, cell - 4, cell - 4, 8).fill({ color: assets.selected, alpha }).stroke({ color: assets.selected, width: 2.5, alpha: Math.min(1, alpha * 2.2) });
        };
        const ring = this.loadedTexture(assets.selectedImage);
        this.ring.visible = Boolean(ring) && this.selected !== null;
        if (ring && this.selected !== null) {
            const { x, y } = this.center(this.selected);
            this.ring.texture = ring;
            this.ring.anchor.set(0.5);
            this.ring.position.set(x, y);
            this.ring.setSize(cell * 1.04, cell * 1.04);
        } else if (this.selected !== null) mark(this.selected, 0.3);
        const glow = 0.18 + 0.16 * Math.sin(this.time / 160);
        for (const place of this.hint) mark(place, glow);
        if (this.hint.length) this.addTick();
        else this.removeTick();
    }

    private pulse(): void {
        this.time += Ticker.shared.deltaMS;
        this.drawLit();
    }

    private addTick(): void {
        if (this.ticking) return;
        this.ticking = true;
        Ticker.shared.add(this.tick);
    }

    private removeTick(): void {
        if (!this.ticking) return;
        this.ticking = false;
        Ticker.shared.remove(this.tick);
    }

    // ---------------------------------------------------------------- stages

    private async playAll(stages: GemStage[]): Promise<void> {
        const generation = this.generation;
        for (const stage of stages) {
            if (generation !== this.generation || this.destroyed) return;
            await this.playStage(stage);
        }
        if (generation === this.generation && !this.destroyed) this.notify('played');
    }

    private async playStage(stage: GemStage): Promise<void> {
        const { swapMs, cell } = this.config;
        if (stage.swap) {
            const [a, b] = stage.swap;
            await this.swapViews(a, b, swapMs);
            if (stage.back) await this.swapViews(a, b, swapMs);
        }
        if (stage.clear?.length) {
            const ids = new Set(stage.clear);
            this.places = this.places.map((id) => (id !== null && ids.has(id) ? null : id));
            await Promise.all(
                stage.clear.map((id) => {
                    const view = this.views.get(id);
                    this.views.delete(id);
                    if (!view) return Promise.resolve();
                    return Promise.all([tween(view.scale, { x: 1.45, y: 1.45 }, CLEAR_MS, ease.outQuad).done, tween(view, { alpha: 0 }, CLEAR_MS, ease.inQuad).done]).then(() => view.destroy({ children: true }));
                }),
            );
        }
        if (stage.points) {
            const { x, y } = this.center(stage.points.at);
            void floatText(this.fx, stage.points.text, x, y, { size: Math.round(cell * 0.5), color: 0xf6dc95, rise: cell * 1.2, duration: 800 });
        }
        const moves: Promise<void>[] = [];
        for (const { id, to } of stage.fall ?? []) {
            const view = this.views.get(id);
            if (!view) continue;
            const from = this.places.indexOf(id);
            if (from >= 0) this.places[from] = null;
            this.places[to] = id;
            const target = this.center(to);
            const rows = Math.max(1, Math.round((target.y - view.y) / cell));
            moves.push(tween(view, { y: target.y }, FALL_MS_PER_ROW * rows + 90, ease.inQuad).done);
        }
        const fresh = stage.spawn ?? [];
        // new gems of a column start stacked above the board, in the order they land
        const above = new Map<number, number>();
        for (const { id, kind, to } of [...fresh].sort((p, q) => q.to - p.to)) {
            const view = this.makeGem(kind);
            const target = this.center(to);
            const column = to % this.config.cols;
            const k = (above.get(column) ?? 0) + 1;
            above.set(column, k);
            view.position.set(target.x, this.box.y - k * cell + cell / 2);
            this.layer.addChild(view);
            this.views.set(id, view);
            this.places[to] = id;
            const rows = Math.max(1, Math.round((target.y - view.y) / cell));
            moves.push(tween(view, { y: target.y }, FALL_MS_PER_ROW * rows + 90, ease.inQuad).done);
        }
        await Promise.all(moves);
    }

    private swapViews(a: number, b: number, ms: number): Promise<void> {
        const ia = this.places[a];
        const ib = this.places[b];
        this.places[a] = ib;
        this.places[b] = ia;
        const pa = this.center(a);
        const pb = this.center(b);
        const va = ia !== null ? this.views.get(ia) : undefined;
        const vb = ib !== null ? this.views.get(ib) : undefined;
        return Promise.all([va && tween(va, { x: pb.x, y: pb.y }, ms, ease.inOutQuad).done, vb && tween(vb, { x: pa.x, y: pa.y }, ms, ease.inOutQuad).done]).then(() => undefined);
    }

    // ---------------------------------------------------------------- input

    private placeAt(e: FederatedPointerEvent): number | null {
        const { rows, cols, cell } = this.config;
        const { x, y } = this.box;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - x) / cell);
        const row = Math.floor((p.y - y) / cell);
        return col < 0 || col >= cols || row < 0 || row >= rows ? null : row * cols + col;
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const place = this.placeAt(e);
        this.drag = place === null ? null : { place, x: e.global.x, y: e.global.y };
    }

    /** A swipe of a third of a cell towards a neighbour asks for the swap at once. */
    private onMove(e: FederatedPointerEvent): void {
        if (!this.drag || !this.tapsOn) return;
        const scale = this.worldTransform.a || 1;
        const dx = (e.global.x - this.drag.x) / scale;
        const dy = (e.global.y - this.drag.y) / scale;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < this.config.cell * 0.35) return;
        const { cols, rows } = this.config;
        const from = this.drag.place;
        this.drag = null;
        const row = Math.floor(from / cols);
        const col = from % cols;
        const to = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? (col < cols - 1 ? from + 1 : null) : col > 0 ? from - 1 : null) : dy > 0 ? (row < rows - 1 ? from + cols : null) : row > 0 ? from - cols : null;
        this.select(null);
        if (to !== null) this.notify('swap', { a: from, b: to });
    }

    /** A tap chooses a gem; a tap on a neighbour of the chosen one asks for the swap. */
    private onUp(e: FederatedPointerEvent): void {
        if (!this.drag || !this.tapsOn) return;
        this.drag = null;
        const place = this.placeAt(e);
        if (place === null) return;
        const chosen = this.selected;
        if (chosen !== null && neighbours(chosen, place, this.config.cols)) {
            this.select(null);
            this.notify('swap', { a: chosen, b: place });
            return;
        }
        this.select(chosen === place ? null : place);
    }

    private select(place: number | null): void {
        this.selected = place;
        this.drawLit();
    }
}

function neighbours(a: number, b: number, cols: number): boolean {
    const ra = Math.floor(a / cols);
    const rb = Math.floor(b / cols);
    return (ra === rb && Math.abs(a - b) === 1) || (a % cols === b % cols && Math.abs(ra - rb) === 1);
}

function polygon(sides: number, r: number, turn: number): number[] {
    return Array.from({ length: sides }, (_, i) => {
        const a = turn + (i * Math.PI * 2) / sides - Math.PI / 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
    }).flat();
}

function star(points: number, outer: number, inner: number): number[] {
    return Array.from({ length: points * 2 }, (_, i) => {
        const a = (i * Math.PI) / points - Math.PI / 2;
        const r = i % 2 ? inner : outer;
        return [Math.cos(a) * r, Math.sin(a) * r];
    }).flat();
}

function mix(color: number, target: number, k: number): number {
    const ch = (c: number, s: number) => (c >> s) & 0xff;
    const m = (s: number) => Math.round(ch(color, s) + (ch(target, s) - ch(color, s)) * k) << s;
    return m(16) | m(8) | m(0);
}

const lighten = (color: number, k: number) => mix(color, 0xffffff, k);
const darken = (color: number, k: number) => mix(color, 0x000000, k);
