import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, aroundPlayArea, pieceSprite, type PictureInset } from './base/boardPicture';

/** What stands on a place: 0 = nothing, 1 = black, 2 = white. */
export type Stone = 0 | 1 | 2;

export interface StoneBoardConfig {
    /** Places per side. */
    size: number;
    /** Distance between places, px. */
    cell: number;
    /** `points`: stones on the line crossings (Го, Пет в редица); `cells`: in the squares (Реверси). */
    mode: 'points' | 'cells';
    /** Space around the grid, px. */
    padding: number;
    /** Places marked with a dot on the board (the star points of Го). */
    stars: number[];
    /** A soft round shadow under each stone; off for flat marks (the X and O of Морски шах). */
    shadow: boolean;
    /** Where the grid (with its padding) lies in `assets.boardImage`: the frame of the picture. */
    inset: PictureInset;
    assets: {
        board: number;
        boardEdge: number;
        line: number;
        black: number;
        white: number;
        hint: number;
        last: number;
        win: number;
        /** Pictures (asset aliases): the board without grid lines, the two stones, a disc seen edge-on (half turned). Missing ones are drawn. */
        boardImage: string | null;
        blackImage: string | null;
        whiteImage: string | null;
        flipImage: string | null;
    };
}

export interface StoneBoardCommands {
    /** Every place, reading order. New stones drop in; a stone that changes colour turns over. */
    setStones: Stone[];
    /** Small dots where a move is possible; [] = none. */
    setHints: number[];
    /** A mark on the last stone played, or none. */
    setLast: number | null;
    /** Places to light (the winning line); [] = none. */
    setLine: number[];
    /** Whether taps are reported. */
    setInteractive: boolean;
}

export interface StoneBoardOutput {
    /** A place was tapped (row × size + col). */
    tap: number;
}

const DEFAULTS: StoneBoardConfig = {
    size: 9,
    cell: 40,
    mode: 'points',
    padding: 24,
    stars: [],
    shadow: true,
    inset: NO_INSET,
    assets: {
        board: 0xd9b26a,
        boardEdge: 0x7a5228,
        line: 0x3b2a18,
        black: 0x1b1b1b,
        white: 0xf4efe2,
        hint: 0x2b1a0a,
        last: 0xd9534f,
        win: 0xf0c96e,
        boardImage: null,
        blackImage: null,
        whiteImage: null,
        flipImage: null,
    },
};

/**
 * A board of stones on a grid, for Го and Пет в редица (stones on the crossings) and Реверси (discs
 * in the squares). The game gives every place; new stones drop in with a small bounce, stones that
 * change colour turn over (Реверси), dots show where a move is possible, a mark shows the last stone
 * and a golden glow a winning line. Taps come out as the nearest place. With pictures the board and the
 * stones are the pictures (the grid stays drawn, so it is exact) and a disc turns over through its
 * edge-on picture. Origin = top-left.
 */
export class StoneBoard extends Component<StoneBoardConfig, StoneBoardCommands, StoneBoardOutput> {
    private readonly shadow = new Graphics();
    private readonly picture = new Sprite();
    private readonly back = new Graphics();
    private readonly glow = new Graphics();
    private readonly layer = new Container({ label: 'stones' });
    private readonly marks = new Graphics();
    private views: (Container | null)[] = [];
    private stones: Stone[] = [];
    private hints: number[] = [];
    private last: number | null = null;
    private line: number[] = [];
    private tapsOn = true;

    constructor(settings?: Settings<StoneBoardConfig>, context?: ComponentContext) {
        super('StoneBoard', DEFAULTS, settings, context);
        this.addChild(this.shadow, this.picture, this.back, this.glow, this.layer, this.marks);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setStones', (stones) => this.show(stones));
        this.onCommand('setHints', (hints) => {
            this.hints = [...hints];
            this.drawMarks();
        });
        this.onCommand('setLast', (last) => {
            this.last = last;
            this.drawMarks();
        });
        this.onCommand('setLine', (line) => {
            this.line = [...line];
            this.drawGlow();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.box.width;
    }

    get layoutHeight(): number {
        return this.layoutWidth;
    }

    /** The grid with its padding, px. */
    private get playArea(): number {
        const { size, cell, padding, mode } = this.config;
        return padding * 2 + (mode === 'points' ? (size - 1) * cell : size * cell);
    }

    /** The board: its size and where the grid's padding starts (inside the picture's frame, if there is a picture). */
    private get box(): { width: number; x: number } {
        const inset = this.loadedTexture(this.config.assets.boardImage) ? this.config.inset : NO_INSET;
        const { width, x } = aroundPlayArea(this.playArea, this.playArea, inset);
        return { width, x };
    }

    /** Where the first line / cell starts. */
    private get gridStart(): number {
        return this.box.x + this.config.padding;
    }

    /** Centre of a place. */
    private spot(index: number): { x: number; y: number } {
        const { size, cell, mode } = this.config;
        const shift = (mode === 'cells' ? cell / 2 : 0) + this.gridStart;
        return { x: shift + (index % size) * cell, y: shift + Math.floor(index / size) * cell };
    }

    protected render(): void {
        const { size, cell, mode, stars, assets } = this.config;
        const w = this.layoutWidth;
        const o = this.gridStart;
        const g = this.back.clear();
        const picture = this.loadedTexture(assets.boardImage);
        this.shadow.clear().roundRect(picture ? 2 : 0, picture ? 6 : 4, picture ? w - 4 : w, picture ? w - 4 : w, 12).fill({ color: 0x000000, alpha: 0.35 });
        this.picture.visible = Boolean(picture);
        if (picture) {
            this.picture.texture = picture;
            this.picture.setSize(w, w);
        } else g.roundRect(0, 0, w, w, 12).fill(assets.board).stroke({ color: assets.boardEdge, width: 4 });
        const span = mode === 'points' ? (size - 1) * cell : size * cell;
        const lines = mode === 'points' ? size : size + 1;
        for (let i = 0; i < lines; i++) {
            g.moveTo(o + i * cell, o).lineTo(o + i * cell, o + span);
            g.moveTo(o, o + i * cell).lineTo(o + span, o + i * cell);
        }
        g.stroke({ color: assets.line, width: mode === 'points' ? 1.2 : 1.6, alpha: 0.9 });
        if (mode === 'points') g.rect(o, o, span, span).stroke({ color: assets.line, width: 2 });
        for (const s of stars) {
            const { x, y } = this.spot(s);
            g.circle(x, y, Math.max(2.5, cell * 0.09)).fill(assets.line);
        }
        this.hitArea = new Rectangle(0, 0, w, w);
        for (const v of this.views) v?.destroy({ children: true });
        this.views = [];
        const stones = this.stones;
        this.stones = [];
        this.show(stones, false);
        this.drawGlow();
        this.drawMarks();
    }

    /** Radius of a stone, px. */
    private get radius(): number {
        return this.config.cell * (this.config.mode === 'cells' ? 0.4 : 0.46);
    }

    /** Puts the look of `stone` into a stone's view: its picture over a soft shadow, or drawn. */
    private drawStone(view: Container, stone: Stone): void {
        const { assets } = this.config;
        const r = this.radius;
        for (const child of view.removeChildren()) child.destroy();
        const g = new Graphics();
        if (this.config.shadow) g.circle(1.5, 2.5, r).fill({ color: 0x000000, alpha: 0.35 });
        view.addChild(g);
        const picture = this.loadedTexture(stone === 1 ? assets.blackImage : assets.whiteImage);
        if (picture) {
            view.addChild(pieceSprite(picture, r * 2));
            return;
        }
        g.circle(0, 0, r).fill(stone === 1 ? assets.black : assets.white).stroke({ color: stone === 1 ? 0x000000 : 0xb9b09a, width: 1 });
        g.circle(-r * 0.32, -r * 0.34, r * 0.32).fill({ color: 0xffffff, alpha: stone === 1 ? 0.18 : 0.6 });
    }

    /** A disc seen edge-on (half way through turning over): the picture, no shadow. */
    private drawEdge(view: Container): boolean {
        const picture = this.loadedTexture(this.config.assets.flipImage);
        if (!picture) return false;
        for (const child of view.removeChildren()) child.destroy();
        view.addChild(pieceSprite(picture, this.radius * 2.1, this.radius * 2));
        return true;
    }

    private show(stones: Stone[], animate = true): void {
        const before = this.stones;
        this.stones = [...stones];
        stones.forEach((stone, i) => {
            const old = before[i] ?? 0;
            let view = this.views[i] ?? null;
            if (!stone) {
                if (view) {
                    const gone = view;
                    this.views[i] = null;
                    if (animate) void tween(gone, { alpha: 0 }, 180).done.then(() => gone.destroy());
                    else gone.destroy();
                }
                return;
            }
            if (!view) {
                view = new Container();
                const { x, y } = this.spot(i);
                view.position.set(x, y);
                this.layer.addChild(view);
                this.views[i] = view;
                this.drawStone(view, stone);
                if (animate) {
                    view.scale.set(1.35);
                    view.alpha = 0;
                    void tween(view, { alpha: 1 }, 140).done;
                    void tween(view.scale, { x: 1, y: 1 }, 240, ease.outBack).done;
                }
                return;
            }
            if (old !== stone) {
                // turn over: squash, change colour, open again
                const v = view;
                const delay = animate ? Math.abs((i % this.config.size) - 3.5) * 15 : 0;
                if (!animate) return this.drawStone(v, stone);
                setTimeout(() => (this.loadedTexture(this.config.assets.flipImage) ? this.turnOverOnEdge(v, stone) : this.turnOver(v, stone)), delay);
            }
        });
    }

    /** Turns a stone over by squashing it sideways (drawn discs). */
    private turnOver(v: Container, stone: Stone): void {
        if (v.destroyed) return;
        void tween(v.scale, { x: 0 }, 110, ease.inQuad).done.then(() => {
            if (v.destroyed) return;
            this.drawStone(v, stone);
            void tween(v.scale, { x: 1 }, 130, ease.outQuad).done;
        });
    }

    /** Turns a disc over through its edge-on picture: it tips down, shows its edge, and opens on the other side. */
    private turnOverOnEdge(v: Container, stone: Stone): void {
        if (v.destroyed) return;
        void tween(v.scale, { y: 0.22 }, 90, ease.inQuad).done.then(() => {
            if (v.destroyed || !this.drawEdge(v)) return;
            v.scale.y = 1;
            setTimeout(() => {
                if (v.destroyed) return;
                this.drawStone(v, stone);
                v.scale.y = 0.22;
                void tween(v.scale, { y: 1 }, 120, ease.outQuad).done;
            }, 70);
        });
    }

    private drawMarks(): void {
        const { cell, assets } = this.config;
        const g = this.marks.clear();
        for (const h of this.hints) {
            const { x, y } = this.spot(h);
            g.circle(x, y, cell * 0.13).fill({ color: assets.hint, alpha: 0.35 });
        }
        if (this.last !== null && this.stones[this.last]) {
            const { x, y } = this.spot(this.last);
            g.circle(x, y, cell * 0.12).fill(assets.last);
        }
    }

    /** The winning line: a glow round each stone on the crossings, a lit square in each cell. */
    private drawGlow(): void {
        const { cell, assets, mode } = this.config;
        const g = this.glow.clear();
        for (const p of this.line) {
            const { x, y } = this.spot(p);
            if (mode === 'cells') g.roundRect(x - cell * 0.44, y - cell * 0.44, cell * 0.88, cell * 0.88, cell * 0.12).fill({ color: assets.win, alpha: 0.45 });
            else g.circle(x, y, cell * 0.62).fill({ color: assets.win, alpha: 0.55 });
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { size, cell, mode } = this.config;
        const p = this.toLocal(e.global);
        const shift = (mode === 'cells' ? cell / 2 : 0) + this.gridStart;
        const col = Math.round((p.x - shift) / cell);
        const row = Math.round((p.y - shift) / cell);
        if (col < 0 || col >= size || row < 0 || row >= size) return;
        this.notify('tap', row * size + col);
    }
}
