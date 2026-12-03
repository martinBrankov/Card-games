import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, Panel, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A ship to show: `size` cells from (`row`, `col`), going right (horizontal) or down. `sunk` ships are drawn darker. */
export interface BoardShip {
    size: number;
    row: number;
    col: number;
    horizontal: boolean;
    sunk?: boolean;
}

/** A shot already fired at a cell (row × 10 + col): a hit (red cross) or a miss (white dot). */
export interface BoardShot {
    cell: number;
    hit: boolean;
}

export interface BattleshipBoardConfig {
    /** Cells per side. */
    cells: number;
    /** Size of one cell, px. */
    cell: number;
    /** The golden frame around the chart, px (the grid starts after it and the coordinates). */
    padding: number;
    /** Width of the strip with the coordinates, px. */
    labelSize: number;
    texts: {
        /** One letter per column. */
        columns: string[];
    };
    assets: {
        /** The sea picture under the grid (asset alias); null = drawn. */
        ocean: string | null;
        /** The frame (9-slice picture or a drawn look). */
        frame: SkinAsset | null;
        /** Ship size → picture of the horizontal ship. A ship without a picture is drawn. */
        ships: Record<number, string>;
        hit: string | null;
        miss: string | null;
        target: string | null;
        /** Grid lines and coordinates. */
        line: number;
        coordinates: number;
        sea: number;
    };
}

export interface BattleshipBoardCommands {
    /** The ships on show (replaces the ones before). */
    setShips: BoardShip[];
    /** Every shot on this board (replaces the ones before). */
    setShots: BoardShot[];
    /** The golden aim on one cell, or none. */
    setTarget: number | null;
    /** Whether taps on cells are reported. */
    setInteractive: boolean;
}

export interface BattleshipBoardOutput {
    /** A cell was tapped (row × cells + column). */
    tapCell: number;
}

const DEFAULTS: BattleshipBoardConfig = {
    cells: 10,
    cell: 24,
    padding: 14,
    labelSize: 18,
    texts: { columns: ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'] },
    assets: { ocean: null, frame: { fill: 0x000000, fillAlpha: 0, border: 0xc9a24b, borderWidth: 6, radius: 8 }, ships: {}, hit: null, miss: null, target: null, line: 0x5f8fc4, coordinates: 0xf3e6c4, sea: 0x0b2a4a },
};

/**
 * One sea chart of „Морска битка“: the golden frame, the sea, the grid, the coordinates (А–К across,
 * 1–10 down), ships, shots (white dot = miss, red cross = hit) and the golden aim. The game says what
 * is where; taps come out as cell numbers (row × 10 + column) and the game decides what they mean.
 * Origin = top-left of the frame.
 */
export class BattleshipBoard extends Component<BattleshipBoardConfig, BattleshipBoardCommands, BattleshipBoardOutput> {
    private readonly frame: Panel;
    private readonly sea = new Sprite();
    private readonly seaDrawn = new Graphics();
    private readonly grid = new Graphics();
    private readonly coordinates = new Container({ label: 'coordinates' });
    private readonly shipsLayer = new Container({ label: 'ships' });
    private readonly shotsLayer = new Container({ label: 'shots' });
    private readonly aim = new Container({ label: 'aim' });
    private ships: BoardShip[] = [];
    private shots: BoardShot[] = [];
    private target: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<BattleshipBoardConfig>, context?: ComponentContext) {
        super('BattleshipBoard', DEFAULTS, settings, context);
        this.frame = this.make(Panel, { background: this.config.assets.frame, width: this.layoutWidth, height: this.layoutHeight });
        this.addChild(this.seaDrawn, this.sea, this.grid, this.coordinates, this.shipsLayer, this.shotsLayer, this.aim, this.frame);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setShips', (ships) => {
            this.ships = [...ships];
            this.drawShips();
        });
        this.onCommand('setShots', (shots) => {
            this.shots = [...shots];
            this.drawShots();
        });
        this.onCommand('setTarget', (target) => {
            this.target = target;
            this.drawAim();
        });
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.padding * 2 + this.config.labelSize + this.config.cells * this.config.cell;
    }

    get layoutHeight(): number {
        return this.layoutWidth;
    }

    /** Where the grid starts (px from the board's origin). */
    get gridOrigin(): number {
        return this.config.padding + this.config.labelSize;
    }

    /** Centre of a cell in the board's coordinates. */
    cellCenter(cell: number): { x: number; y: number } {
        const { cells, cell: size } = this.config;
        const o = this.gridOrigin;
        return { x: o + ((cell % cells) + 0.5) * size, y: o + (Math.floor(cell / cells) + 0.5) * size };
    }

    // ---------------------------------------------------------------- drawing

    private texture(alias: string | null) {
        return alias ? this.context.assets.texture(alias) : null;
    }

    private picture(alias: string | null, width: number, height: number): Sprite | null {
        const texture = this.texture(alias);
        if (!texture) return null;
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.setSize(width, height);
        return sprite;
    }

    private clearLayer(layer: Container): void {
        for (const child of layer.removeChildren()) child.destroy({ children: true });
    }

    private drawShips(): void {
        this.clearLayer(this.shipsLayer);
        const { cell, assets } = this.config;
        for (const ship of this.ships) {
            const length = ship.size * cell;
            const thickness = cell * 0.9;
            const sprite = this.picture(assets.ships[ship.size] ?? null, length, thickness);
            const view: Sprite | Graphics = sprite ?? new Graphics().roundRect(-length / 2, -thickness / 2, length, thickness, thickness / 2).fill(0x8c97a3).stroke({ color: 0x3b4652, width: 1.5 });
            const first = this.cellCenter(ship.row * this.config.cells + ship.col);
            view.position.set(first.x + (ship.horizontal ? ((ship.size - 1) * cell) / 2 : 0), first.y + (ship.horizontal ? 0 : ((ship.size - 1) * cell) / 2));
            if (!ship.horizontal) view.rotation = Math.PI / 2;
            if (ship.sunk) view.tint = 0x8a6a6a;
            this.shipsLayer.addChild(view);
        }
    }

    private drawShots(): void {
        this.clearLayer(this.shotsLayer);
        const { cell, assets } = this.config;
        for (const shot of this.shots) {
            const c = this.cellCenter(shot.cell);
            const size = cell * 0.86;
            const sprite = this.picture(shot.hit ? assets.hit : assets.miss, size, size);
            if (sprite) {
                sprite.position.set(c.x, c.y);
                this.shotsLayer.addChild(sprite);
                continue;
            }
            const g = new Graphics();
            const r = cell * 0.28;
            if (shot.hit) g.moveTo(c.x - r, c.y - r).lineTo(c.x + r, c.y + r).moveTo(c.x + r, c.y - r).lineTo(c.x - r, c.y + r).stroke({ color: 0xe53935, width: Math.max(2, cell * 0.12), cap: 'round' });
            else g.circle(c.x, c.y, cell * 0.14).fill(0xf5f5f5);
            this.shotsLayer.addChild(g);
        }
    }

    private drawAim(): void {
        this.clearLayer(this.aim);
        if (this.target === null) return;
        const { cell, assets } = this.config;
        const c = this.cellCenter(this.target);
        const sprite = this.picture(assets.target, cell * 0.98, cell * 0.98);
        if (sprite) {
            sprite.position.set(c.x, c.y);
            this.aim.addChild(sprite);
            return;
        }
        const h = cell * 0.46;
        const g = new Graphics();
        g.rect(c.x - h, c.y - h, h * 2, h * 2).stroke({ color: 0xf2c14e, width: 2 }).circle(c.x, c.y, cell * 0.2).stroke({ color: 0xf2c14e, width: 1.5 });
        this.aim.addChild(g);
    }

    private drawCoordinates(): void {
        this.clearLayer(this.coordinates);
        const { cells, cell, labelSize, padding, texts, assets } = this.config;
        const o = this.gridOrigin;
        const size = Math.round(Math.min(cell * 0.62, labelSize * 0.8));
        const put = (text: string, x: number, y: number) => {
            const label = this.make(Label, { texts: { text }, size, weight: '700', color: assets.coordinates, font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            label.position.set(x, y);
            this.coordinates.addChild(label);
        };
        for (let i = 0; i < cells; i++) {
            put(texts.columns[i] ?? '', o + (i + 0.5) * cell, padding + labelSize / 2);
            put(String(i + 1), padding + labelSize / 2, o + (i + 0.5) * cell);
        }
    }

    private drawSea(): void {
        const { cells, cell, assets } = this.config;
        const o = this.gridOrigin;
        const side = cells * cell;
        const texture = this.texture(assets.ocean);
        this.sea.visible = Boolean(texture);
        if (texture) {
            this.sea.texture = texture;
            this.sea.position.set(o, o);
            this.sea.setSize(side, side);
        }
        this.seaDrawn.clear().rect(o, o, side, side).fill(assets.sea);
        const g = this.grid.clear();
        for (let i = 0; i <= cells; i++) {
            g.moveTo(o + i * cell, o).lineTo(o + i * cell, o + side).moveTo(o, o + i * cell).lineTo(o + side, o + i * cell);
        }
        g.stroke({ color: assets.line, width: 1, alpha: 0.55 });
    }

    // ---------------------------------------------------------------- input

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { cells, cell } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - this.gridOrigin) / cell);
        const row = Math.floor((p.y - this.gridOrigin) / cell);
        if (col < 0 || col >= cells || row < 0 || row >= cells) return;
        this.notify('tapCell', row * cells + col);
    }

    protected render(): void {
        const { cells, cell } = this.config;
        this.hitArea = new Rectangle(this.gridOrigin, this.gridOrigin, cells * cell, cells * cell);
        this.tell(this.frame, 'setSize', { width: this.layoutWidth, height: this.layoutHeight });
        this.tell(this.frame, 'setBackground', this.config.assets.frame);
        this.drawSea();
        this.drawCoordinates();
        this.drawShips();
        this.drawShots();
        this.drawAim();
    }
}
