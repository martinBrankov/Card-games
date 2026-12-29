import { Container, Graphics, Rectangle, Sprite } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, aroundPlayArea, type PictureInset } from './base/boardPicture';

/** A ladder (up) or a snake (down) from one square to another (1–100). */
export interface LadderLink {
    from: number;
    to: number;
}

/** A pawn on the board. */
export interface LadderPawn {
    id: string;
    /** 0 = before the board, 1–100. */
    square: number;
    color: number;
    /** Its picture (asset alias; a pawn standing, seen a little from the front), or drawn as a disc of `color`. */
    image?: string | null;
}

export interface LadderBoardConfig {
    /** Squares per side (10 → 1–100). */
    size: number;
    /** Size of a square, px. */
    cell: number;
    padding: number;
    /** Ms of one step; a ladder / snake ride takes `rideMs`. */
    stepMs: number;
    rideMs: number;
    /** Where the 10 × 10 squares lie in `assets.boardImage` (it replaces `padding`). */
    inset: PictureInset;
    assets: {
        frame: number;
        light: number;
        dark: number;
        number: number;
        ladder: number;
        snake: number;
        snakeBelly: number;
        /**
         * The board picture (asset alias): its squares, ladders and snakes drawn in it, matching the
         * links the game gives; only the numbers are written over it. Null = everything drawn.
         */
        boardImage: string | null;
        /** Pictures of the pawns in the order `setPawns` gives them (asset aliases); a pawn's own `image` comes first. */
        pawnImages: (string | null)[];
    };
}

export interface LadderBoardCommands {
    setLinks: LadderLink[];
    /** Pawns where they are (no animation). */
    setPawns: LadderPawn[];
    choose: { id: string; square: number } | null;
    /** Walks a pawn square by square along `path`, then rides to `ride` (a ladder / snake), then reports `moved`. */
    move: { id: string; path: number[]; ride?: number };
}

export interface LadderBoardOutput {
    /** A `move` finished. */
    moved: string;
    selected: string;
    destination: number;
}

const DEFAULTS: LadderBoardConfig = {
    size: 10,
    cell: 36,
    padding: 8,
    stepMs: 150,
    rideMs: 650,
    inset: NO_INSET,
    assets: { frame: 0x3b2a18, light: 0xf3e6c4, dark: 0xe2c983, number: 0x6b5a3a, ladder: 0x8a5a2b, snake: 0x2e8b57, snakeBelly: 0xc9e27a, boardImage: null, pawnImages: [] },
};

/**
 * The board of „Змии и стълби“: squares 1–100 winding up from the bottom left, ladders (rails and
 * rungs) and snakes (curving bodies with a head) drawn between squares, and pawns that walk square by
 * square and then ride a ladder up or a snake down. With a board picture the squares, ladders and
 * snakes are the picture (it must show the same links) and pawns may be pictures too. Origin = top-left.
 */
export class LadderBoard extends Component<LadderBoardConfig, LadderBoardCommands, LadderBoardOutput> {
    private readonly squares = new Graphics();
    private readonly picture = new Sprite();
    private readonly numbers = new Container({ label: 'numbers' });
    private readonly linksLayer = new Graphics();
    private readonly pawnLayer = new Container({ label: 'pawns' });
    private readonly marker = new Graphics({ label: 'ladder-choice' });
    private choice: LadderBoardCommands['choose'] = null;
    private selected = false;
    private links: LadderLink[] = [];
    private pawns = new Map<string, { view: Container; square: number; color: number }>();
    private queue: Promise<void> = Promise.resolve();

    constructor(settings?: Settings<LadderBoardConfig>, context?: ComponentContext) {
        super('LadderBoard', DEFAULTS, settings, context);
        this.addChild(this.squares, this.picture, this.numbers, this.linksLayer, this.pawnLayer, this.marker);
        this.marker.cursor = 'pointer';
        this.marker.on('pointertap', () => {
            if (!this.choice) return;
            const { id, square } = this.choice;
            if (!this.selected) {
                this.selected = true;
                this.drawChoice();
                this.notify('selected', id);
            } else {
                this.choose(null);
                this.notify('destination', square);
            }
        });
        this.onCommand('choose', (choice) => this.choose(choice));
        this.onCommand('setLinks', (links) => {
            this.links = [...links];
            this.drawLinks();
        });
        this.onCommand('setPawns', (pawns) => this.setPawns(pawns));
        this.onCommand('move', (m) => {
            this.choose(null);
            this.queue = this.queue.then(() => this.walk(m.id, m.path, m.ride));
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.box.width;
    }

    /** The board's size and where the squares start: inside the picture's frame, or after `padding`. */
    private get box(): { width: number; x: number; y: number } {
        const { size, cell, padding, inset, assets } = this.config;
        if (this.loadedTexture(assets.boardImage)) return aroundPlayArea(size * cell, size * cell, inset);
        return { width: size * cell + padding * 2, x: padding, y: padding };
    }

    get layoutHeight(): number {
        const atStart = [...this.pawns.values()].some(p => p.square === 0);
        return this.layoutWidth + (atStart ? this.config.cell * 1.15 : 0);
    }

    /** Centre of a square (1 = bottom left, rows wind back and forth); 0 = start at the foot of square 1. */
    center(square: number): { x: number; y: number } {
        const { size, cell } = this.config;
        const { x: left, y: top } = this.box;
        if (square <= 0) return { x: left + cell * 0.5, y: this.layoutWidth + cell * 0.85 };
        const k = square - 1;
        const row = Math.floor(k / size);
        const col = row % 2 === 0 ? k % size : size - 1 - (k % size);
        return { x: left + (col + 0.5) * cell, y: top + (size - 1 - row + 0.5) * cell };
    }

    protected render(): void {
        const { size, cell, assets } = this.config;
        const { width: W, x: left } = this.box;
        const g = this.squares.clear();
        const picture = this.loadedTexture(assets.boardImage);
        this.picture.visible = Boolean(picture);
        g.roundRect(0, 4, W, W, 10).fill({ color: 0x000000, alpha: 0.35 });
        if (picture) {
            this.picture.texture = picture;
            this.picture.setSize(W, W);
        } else g.roundRect(0, 0, W, W, 10).fill(assets.frame);
        for (const child of this.numbers.removeChildren()) child.destroy();
        for (let s = 1; s <= size * size; s++) {
            const { x, y } = this.center(s);
            if (!picture) g.rect(x - cell / 2, y - cell / 2, cell, cell).fill((Math.floor((s - 1) / size) + (s - 1)) % 2 ? assets.dark : assets.light);
            const label = this.make(Label, { texts: { text: String(s) }, size: Math.round(cell * 0.26), weight: '600', color: assets.number, font: 'serif', anchorX: 0, anchorY: 0 });
            label.position.set(x - cell / 2 + 2, y - cell / 2 + 1);
            this.numbers.addChild(label);
        }
        if (!picture) g.rect(left, left, size * cell, size * cell).stroke({ color: assets.frame, width: 2 });
        this.hitArea = new Rectangle(0, 0, W, this.layoutHeight);
        this.drawLinks();
        for (const [id, p] of this.pawns) this.place(id, p.square, false);
        this.drawChoice();
    }

    private choose(choice: LadderBoardCommands['choose']): void {
        this.choice = choice;
        this.selected = false;
        this.drawChoice();
    }

    /** Only the current target accepts taps, including when a bounce returns to the same square. */
    private drawChoice(): void {
        const g = this.marker.clear();
        const pawn = this.choice && this.pawns.get(this.choice.id);
        g.visible = !!pawn;
        g.eventMode = pawn ? 'static' : 'none';
        if (!pawn || !this.choice) return;
        const c = this.config.cell;
        const gold = 0xffdf67;
        if (!this.selected) {
            g.position.set(pawn.view.x, pawn.view.y - c * 0.26);
            g.circle(0, 0, c * 0.48).stroke({ width: 4, color: 0x5b340f });
            g.circle(0, 0, c * 0.48).stroke({ width: 2.4, color: gold });
            // Keep the other pawn out of the hit area when sharing a cell.
            const shared = pawn.square !== 0 && [...this.pawns.values()].some(p => p !== pawn && p.square === pawn.square);
            const left = pawn.view.x < this.center(pawn.square).x;
            g.hitArea = new Rectangle(shared && !left ? -c * 0.22 : -c * 0.56, -c * 0.56, shared ? c * 0.78 : c * 1.12, c * 1.12);
        } else {
            const { x, y } = this.center(this.choice.square);
            g.position.set(x, y);
            const r = c / 2;
            g.roundRect(1 - r, 1 - r, c - 2, c - 2, 4).fill({ color: 0x10b45a, alpha: .48 }).stroke({ color: 0x07482d, width: 3 });
            g.roundRect(2 - r, 2 - r, c - 4, c - 4, 3).stroke({ color: gold, width: 2 });
            g.circle(0, 0, c * .17).fill(0x008746).stroke({ color: 0xffffff, width: 2 });
            g.hitArea = new Rectangle(-r, -r, c, c);
        }
    }

    private drawLinks(): void {
        const { cell, assets } = this.config;
        const g = this.linksLayer.clear();
        if (this.loadedTexture(assets.boardImage)) return; // the picture shows them
        for (const link of this.links) {
            const a = this.center(link.from);
            const b = this.center(link.to);
            if (link.to > link.from) {
                // a ladder: two rails and rungs
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy);
                const nx = (-dy / len) * cell * 0.16;
                const ny = (dx / len) * cell * 0.16;
                g.moveTo(a.x + nx, a.y + ny).lineTo(b.x + nx, b.y + ny).moveTo(a.x - nx, a.y - ny).lineTo(b.x - nx, b.y - ny);
                const rungs = Math.max(2, Math.round(len / (cell * 0.38)));
                for (let k = 1; k < rungs; k++) {
                    const t = k / rungs;
                    g.moveTo(a.x + dx * t + nx, a.y + dy * t + ny).lineTo(a.x + dx * t - nx, a.y + dy * t - ny);
                }
                g.stroke({ color: assets.ladder, width: Math.max(2.5, cell * 0.09), cap: 'round' });
            } else {
                // a snake: head at `from`, tail at `to`, a wavy body
                const steps = 24;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy);
                const nx = -dy / len;
                const ny = dx / len;
                const points = Array.from({ length: steps + 1 }, (_, k) => {
                    const t = k / steps;
                    const wave = Math.sin(t * Math.PI * 3) * cell * 0.35 * (1 - t * 0.4);
                    return { x: a.x + dx * t + nx * wave, y: a.y + dy * t + ny * wave, w: cell * (0.26 - t * 0.18) };
                });
                for (let k = 0; k < steps; k++) {
                    const p = points[k];
                    const q = points[k + 1];
                    g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: assets.snake, width: p.w * 2, cap: 'round' });
                    if (k % 3 === 0) g.circle(p.x, p.y, p.w * 0.45).fill({ color: assets.snakeBelly, alpha: 0.8 });
                }
                g.ellipse(a.x, a.y, cell * 0.3, cell * 0.24).fill(assets.snake);
                g.circle(a.x - cell * 0.1, a.y - cell * 0.06, cell * 0.06).fill(0xffffff).circle(a.x + cell * 0.1, a.y - cell * 0.06, cell * 0.06).fill(0xffffff);
                g.circle(a.x - cell * 0.1, a.y - cell * 0.05, cell * 0.03).fill(0x000000).circle(a.x + cell * 0.1, a.y - cell * 0.05, cell * 0.03).fill(0x000000);
                g.moveTo(a.x, a.y + cell * 0.2).lineTo(a.x, a.y + cell * 0.36).stroke({ color: 0xc0392b, width: 2 });
            }
        }
    }

    private setPawns(pawns: LadderPawn[]): void {
        for (const p of this.pawns.values()) p.view.destroy({ children: true });
        this.choose(null);
        this.pawns.clear();
        for (const [index, p] of pawns.entries()) {
            const view = new Container({ label: `pawn-${p.id}` });
            const g = new Graphics();
            view.addChild(g);
            const r = this.config.cell * 0.27;
            const picture = this.loadedTexture(p.image ?? this.config.assets.pawnImages[index]);
            if (picture) {
                // a standing pawn: its foot on the middle of the square, a soft shadow under it
                const tall = this.config.cell * 0.92;
                g.ellipse(0, r * 0.55, r * 0.75, r * 0.3).fill({ color: 0x000000, alpha: 0.35 });
                const sprite = new Sprite(picture);
                sprite.anchor.set(0.5, 0.97);
                sprite.scale.set(tall / picture.height);
                sprite.y = r * 0.6;
                view.addChild(sprite);
            } else {
                g.circle(1, 2, r).fill({ color: 0x000000, alpha: 0.4 });
                g.circle(0, 0, r).fill(p.color).stroke({ color: 0xffffff, width: 2 });
                g.circle(-r * 0.3, -r * 0.35, r * 0.3).fill({ color: 0xffffff, alpha: 0.5 });
            }
            this.pawnLayer.addChild(view);
            this.pawns.set(p.id, { view, square: p.square, color: p.color });
        }
        for (const p of pawns) this.place(p.id, p.square, false);
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
    }

    /** Puts a pawn on a square; two pawns on one square stand side by side. */
    private place(id: string, square: number, animate: boolean, ms = this.config.stepMs): Promise<void> {
        const pawn = this.pawns.get(id);
        if (!pawn) return Promise.resolve();
        pawn.square = square;
        const others = [...this.pawns.entries()].filter(([other, p]) => other !== id && p.square === square);
        const c = this.center(square);
        const shift = others.length ? this.config.cell * 0.24 : 0;
        const index = [...this.pawns.keys()].indexOf(id);
        const x = c.x + (square === 0 ? index * this.config.cell * 1.15 : index % 2 ? shift : -shift);
        if (!animate) {
            pawn.view.position.set(x, c.y);
            return Promise.resolve();
        }
        return tween(pawn.view, { x, y: c.y }, ms, ease.inOutQuad).done;
    }

    private async walk(id: string, path: number[], ride?: number): Promise<void> {
        const pawn = this.pawns.get(id);
        if (!pawn) return;
        for (const square of path) {
            if (this.destroyed || this.pawns.get(id) !== pawn) return;
            // a little hop on every square
            void tween(pawn.view.scale, { x: 1.18, y: 1.18 }, this.config.stepMs / 2, ease.outQuad).done.then(() => !pawn.view.destroyed && tween(pawn.view.scale, { x: 1, y: 1 }, this.config.stepMs / 2, ease.inQuad));
            await this.place(id, square, true);
        }
        if (this.destroyed || this.pawns.get(id) !== pawn) return;
        if (ride !== undefined) await this.place(id, ride, true, this.config.rideMs);
        if (this.destroyed || this.pawns.get(id) !== pawn) return;
        for (const [other, p] of this.pawns) this.place(other, p.square, false);
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.notify('moved', id);
    }
}
