import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { drawLetterTile, type LetterLook } from './base/letterTile';

/** A tile on the grid: its letter and points; `pending` = laid this turn, not played yet (it can go back). */
export interface GridLetter {
    letter: string;
    value: number;
    pending?: boolean;
}

export interface LetterGridConfig {
    /** Squares a side. */
    size: number;
    cell: number;
    padding: number;
    /** What every square says while empty (a bonus: „2Б“, „3Д“, „★“), or null. */
    premiums: (string | null)[];
    /** Colour of a square by what it says. */
    premiumColors: Record<string, number>;
    assets: {
        board: number;
        empty: number;
        premiumText: number;
        tile: number;
        tileEdge: number;
        letter: number;
        value: number;
        /** The ring round tiles laid this turn, and round the last word played. */
        pending: number;
        last: number;
        /** A blank tile (the letters are written on it); missing → drawn. */
        tileImage: string | null;
    };
}

export interface LetterGridCommands {
    /** Every square: a tile or null. */
    setTiles: (GridLetter | null)[];
    /** Squares of the last word played (a soft ring); [] = none. */
    setLast: number[];
    setInteractive: boolean;
}

export interface LetterGridOutput {
    tap: number;
}

const DEFAULTS: LetterGridConfig = {
    size: 11,
    cell: 33,
    padding: 6,
    premiums: [],
    premiumColors: {},
    assets: {
        board: 0x0b2416,
        empty: 0x175238,
        premiumText: 0xffffff,
        tile: 0xf3e6c4,
        tileEdge: 0x8a6a3a,
        letter: 0x2b1a0a,
        value: 0x6b4a26,
        pending: 0xf0c96e,
        last: 0xfff2c4,
        tileImage: null,
    },
};

/**
 * The board of a word game: squares (bonus squares coloured and labelled), letter tiles with their points;
 * tiles laid this turn are ringed in gold and pop in, the last word played is ringed softly. Taps give the
 * square. Origin = top-left.
 */
export class LetterGrid extends Component<LetterGridConfig, LetterGridCommands, LetterGridOutput> {
    private readonly back = new Graphics();
    private readonly labels = new Container();
    private readonly layer = new Container({ label: 'tiles' });
    private readonly rings = new Graphics();
    private views = new Map<number, { view: Container; key: string }>();
    private tiles: (GridLetter | null)[] = [];
    private last: number[] = [];
    private tapsOn = true;

    constructor(settings?: Settings<LetterGridConfig>, context?: ComponentContext) {
        super('LetterGrid', DEFAULTS, settings, context);
        this.addChild(this.back, this.labels, this.layer, this.rings);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setTiles', (tiles) => this.show(tiles, true));
        this.onCommand('setLast', (last) => {
            this.last = [...last];
            this.drawRings();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.size * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.layoutWidth;
    }

    private spot(i: number): { x: number; y: number } {
        const { size, cell, padding } = this.config;
        return { x: padding + (i % size) * cell + cell / 2, y: padding + Math.floor(i / size) * cell + cell / 2 };
    }

    private get look(): LetterLook {
        const a = this.config.assets;
        return { tile: a.tile, edge: a.tileEdge, letter: a.letter, value: a.value, image: this.loadedTexture(a.tileImage) };
    }

    private textOf = (text: string, px: number, color: number) => this.make(Label, { texts: { text }, size: px, weight: '800', font: 'serif', color, anchorX: 0.5, anchorY: 0.5, align: 'center' });

    protected render(): void {
        const { size, cell, premiums, premiumColors, assets } = this.config;
        const w = this.layoutWidth;
        const g = this.back.clear().roundRect(0, 0, w, w, 10).fill(assets.board);
        for (const child of this.labels.removeChildren()) child.destroy();
        for (let i = 0; i < size * size; i++) {
            const { x, y } = this.spot(i);
            const p = premiums[i] ?? null;
            g.roundRect(x - cell / 2 + 1, y - cell / 2 + 1, cell - 2, cell - 2, 4).fill(p ? premiumColors[p] ?? assets.empty : assets.empty);
            if (p) {
                const l = this.textOf(p, cell * 0.36, assets.premiumText);
                l.position.set(x, y);
                l.alpha = 0.9;
                this.labels.addChild(l);
            }
        }
        this.hitArea = new Rectangle(0, 0, w, w);
        for (const { view } of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        const tiles = this.tiles;
        this.tiles = [];
        this.show(tiles, false);
    }

    private show(tiles: (GridLetter | null)[], animate: boolean): void {
        this.tiles = tiles.map((t) => (t ? { ...t } : null));
        const look = this.look;
        const size = this.config.cell - 3;
        this.tiles.forEach((t, i) => {
            const known = this.views.get(i);
            if (!t) {
                if (known) {
                    this.views.delete(i);
                    known.view.destroy({ children: true });
                }
                return;
            }
            const key = `${t.letter}${t.value}`;
            if (known && known.key === key) return;
            const view = known?.view ?? new Container();
            drawLetterTile(view, t.letter, t.value, size, look, this.textOf);
            if (!known) {
                const { x, y } = this.spot(i);
                view.position.set(x, y);
                this.layer.addChild(view);
                if (animate) {
                    view.scale.set(1.3);
                    void tween(view.scale, { x: 1, y: 1 }, 200, ease.outBack).done;
                }
            }
            this.views.set(i, { view, key });
        });
        this.labels.children.forEach((l) => (l.visible = true));
        this.drawRings();
    }

    private drawRings(): void {
        const { cell, assets } = this.config;
        const g = this.rings.clear();
        const half = cell / 2 - 1;
        this.tiles.forEach((t, i) => {
            if (!t?.pending) return;
            const { x, y } = this.spot(i);
            g.roundRect(x - half, y - half, half * 2, half * 2, 5).stroke({ color: assets.pending, width: 2.5 });
        });
        for (const i of this.last) {
            if (!this.tiles[i] || this.tiles[i]?.pending) continue;
            const { x, y } = this.spot(i);
            g.roundRect(x - half, y - half, half * 2, half * 2, 5).stroke({ color: assets.last, width: 1.5, alpha: 0.8 });
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { size, cell, padding } = this.config;
        const p = this.toLocal(e.global);
        const c = Math.floor((p.x - padding) / cell);
        const r = Math.floor((p.y - padding) / cell);
        if (c < 0 || c >= size || r < 0 || r >= size) return;
        this.notify('tap', r * size + c);
    }
}
