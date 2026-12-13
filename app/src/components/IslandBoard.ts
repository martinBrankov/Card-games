import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type IslandDir = 'up' | 'down' | 'left' | 'right';
export type IslandState = 'open' | 'done' | 'over';

export interface IslandBoardConfig {
    /** Cells a side. */
    size: number;
    /** The board's side, px. */
    side: number;
    padding: number;
    /** A finger that moved more than this (share of a cell) slid. */
    swipe: number;
    assets: {
        islandsIslandImage: string | null;
        water: number;
        waterEdge: number;
        dot: number;
        island: number;
        islandEdge: number;
        islandDone: number;
        islandOver: number;
        text: number;
        textDone: number;
        bridge: number;
        selected: number;
    };
}

export interface IslandBoardCommands {
    setSize: number;
    /** The islands: their cells and numbers. */
    setIslands: { cell: number; n: number }[];
    /** Bridges between two cells (1 or 2). */
    setBridges: { a: number; b: number; count: number }[];
    /** Each island's state (in `setIslands` order): still open, exactly its number, too many. */
    setStates: IslandState[];
    /** The picked island's cell, or −1. */
    setSelected: number;
    setInteractive: boolean;
}

export interface IslandBoardOutput {
    /** A tap on a cell. */
    tap: number;
    /** A slide that began on a cell. */
    swipe: { cell: number; dir: IslandDir };
}

const DEFAULTS: IslandBoardConfig = {
    size: 7,
    side: 360,
    padding: 8,
    swipe: 0.45,
    assets: {
        islandsIslandImage: null,
        water: 0x0b2a3a,
        waterEdge: 0xc9a24b,
        dot: 0x2f5a70,
        island: 0x16303d,
        islandEdge: 0xe0c07a,
        islandDone: 0xe2b85a,
        islandOver: 0xd9534f,
        text: 0xf3e6c4,
        textDone: 0x2a1a08,
        bridge: 0xd8c39a,
        selected: 0x7fe0ff,
    },
};

/**
 * A sea of islands (Мостове между острови): round islands with their numbers on a grid of dots, single and double
 * bridges between them; an island with exactly its number turns gold, one with too many red, the picked one
 * glows. Reports taps and slides by cell; the game decides. Origin = top-left.
 */
export class IslandBoard extends Component<IslandBoardConfig, IslandBoardCommands, IslandBoardOutput> {
    private readonly water = new Graphics();
    private readonly bridgesLayer = new Graphics();
    private readonly islandsLayer = new Container({ label: 'islands' });
    private islands: { cell: number; n: number }[] = [];
    private bridges: IslandBoardCommands['setBridges'] = [];
    private states: IslandState[] = [];
    private selected = -1;
    private down: { x: number; y: number; cell: number } | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<IslandBoardConfig>, context?: ComponentContext) {
        super('IslandBoard', DEFAULTS, settings, context);
        this.addChild(this.water, this.bridgesLayer, this.islandsLayer);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.onUp(e));
        this.onCommand('setSize', (size) => this.configure({ size }));
        this.onCommand('setIslands', (islands) => {
            this.islands = islands.map((i) => ({ ...i }));
            this.states = islands.map(() => 'open');
            this.drawIslands();
            this.drawBridges();
        });
        this.onCommand('setBridges', (bridges) => {
            this.bridges = bridges.map((b) => ({ ...b }));
            this.drawBridges();
        });
        this.onCommand('setStates', (states) => {
            this.states = [...states];
            this.drawIslands();
        });
        this.onCommand('setSelected', (cell) => {
            this.selected = cell;
            this.drawIslands();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.side;
    }

    get layoutHeight(): number {
        return this.config.side;
    }

    private get cell(): number {
        return (this.config.side - this.config.padding * 2) / this.config.size;
    }

    private centre(cell: number): { x: number; y: number } {
        const { size, padding } = this.config;
        const c = this.cell;
        return { x: padding + (cell % size) * c + c / 2, y: padding + Math.floor(cell / size) * c + c / 2 };
    }

    protected render(): void {
        const { size, side, assets } = this.config;
        const g = this.water.clear().roundRect(0, 0, side, side, 12).fill(assets.water).stroke({ color: assets.waterEdge, width: 2 });
        for (let i = 0; i < size * size; i++) {
            const { x, y } = this.centre(i);
            g.circle(x, y, 1.6).fill({ color: assets.dot, alpha: 0.9 });
        }
        this.hitArea = new Rectangle(0, 0, side, side);
        this.drawIslands();
        this.drawBridges();
    }

    private drawBridges(): void {
        const { assets } = this.config;
        const c = this.cell;
        const r = c * 0.36;
        const g = this.bridgesLayer.clear();
        for (const b of this.bridges) {
            const p = this.centre(b.a);
            const q = this.centre(b.b);
            const horizontal = Math.abs(p.y - q.y) < 1;
            const ux = horizontal ? Math.sign(q.x - p.x) : 0;
            const uy = horizontal ? 0 : Math.sign(q.y - p.y);
            const offsets = b.count >= 2 ? [-c * 0.12, c * 0.12] : [0];
            for (const o of offsets) {
                const ox = horizontal ? 0 : o;
                const oy = horizontal ? o : 0;
                g.moveTo(p.x + ux * r + ox, p.y + uy * r + oy).lineTo(q.x - ux * r + ox, q.y - uy * r + oy);
            }
            g.stroke({ color: assets.bridge, width: Math.max(2.5, c * 0.09), cap: 'round' });
        }
    }

    private drawIslands(): void {
        const { assets } = this.config;
        const c = this.cell;
        for (const child of this.islandsLayer.removeChildren()) child.destroy();
        this.islands.forEach((island, i) => {
            const { x, y } = this.centre(island.cell);
            const state = this.states[i] ?? 'open';
            const done = state === 'done';
            const g = new Graphics();
            if (island.cell === this.selected) g.circle(x, y, c * 0.46).fill({ color: assets.selected, alpha: 0.35 });
            g.circle(x, y, c * 0.36)
                .fill(done ? assets.islandDone : assets.island)
                .stroke({ color: state === 'over' ? assets.islandOver : island.cell === this.selected ? assets.selected : assets.islandEdge, width: state === 'over' ? 3 : 2 });
            const islandArt = this.loadedTexture(assets.islandsIslandImage);
            if (islandArt && state === 'open') g.texture(islandArt, 0xffffff, x - c * 0.35, y - c * 0.35, c * 0.7, c * 0.7);
            const text = new Text({ text: String(island.n), style: { fontFamily: 'Georgia, serif', fontSize: c * 0.42, fontWeight: 'bold', fill: done ? assets.textDone : state === 'over' ? assets.islandOver : assets.text } });
            text.anchor.set(0.5);
            text.position.set(x, y + 0.5);
            this.islandsLayer.addChild(g, text);
        });
    }

    private cellAt(e: FederatedPointerEvent): number | null {
        const { size, padding } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - padding) / this.cell);
        const row = Math.floor((p.y - padding) / this.cell);
        return col < 0 || col >= size || row < 0 || row >= size ? null : row * size + col;
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const cell = this.cellAt(e);
        if (cell === null) return;
        const p = this.toLocal(e.global);
        this.down = { x: p.x, y: p.y, cell };
    }

    private onUp(e: FederatedPointerEvent): void {
        const down = this.down;
        this.down = null;
        if (!down || !this.tapsOn) return;
        const p = this.toLocal(e.global);
        const dx = p.x - down.x;
        const dy = p.y - down.y;
        if (Math.hypot(dx, dy) < this.cell * this.config.swipe) {
            this.notify('tap', down.cell);
            return;
        }
        const dir: IslandDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        this.notify('swipe', { cell: down.cell, dir });
    }
}
