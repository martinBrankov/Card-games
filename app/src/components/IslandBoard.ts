import { Container, Graphics, Sprite, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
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
        bridgeImage: string | null;
        lagoonImage: string | null;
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
        bridgeImage: null,
        lagoonImage: null,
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
 * A sea of islands (Мостове между острови): numbered islands on a lagoon, single and double
 * bridges between them; a check marks a complete island, a cross marks excess bridges, the picked one
 * glows. Reports taps and slides by cell; the game decides. Origin = top-left.
 */
export class IslandBoard extends Component<IslandBoardConfig, IslandBoardCommands, IslandBoardOutput> {
    private readonly water = new Graphics();
    private readonly bridgesLayer = new Graphics();
    private readonly spansLayer = new Container({ label: 'wooden bridges' });
    private readonly islandsLayer = new Container({ label: 'islands' });
    private islands: { cell: number; n: number }[] = [];
    private bridges: IslandBoardCommands['setBridges'] = [];
    private states: IslandState[] = [];
    private selected = -1;
    private down: { x: number; y: number; cell: number } | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<IslandBoardConfig>, context?: ComponentContext) {
        super('IslandBoard', DEFAULTS, settings, context);
        this.addChild(this.water, this.islandsLayer, this.bridgesLayer, this.spansLayer);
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
        const lagoon = this.loadedTexture(assets.lagoonImage);
        if (lagoon) {
            g.roundRect(0, 0, side, side, 12).fill({ texture: lagoon, textureSpace: 'local' }).stroke({ color: assets.waterEdge, width: 2 });
        } else for (let i = 0; i < size * size; i++) {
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
        const deck = this.loadedTexture(assets.bridgeImage);
        const r = c * (this.loadedTexture(assets.islandsIslandImage) ? 0.45 : 0.36);
        const g = this.bridgesLayer.clear();
        for (const child of this.spansLayer.removeChildren()) child.destroy();
        for (const b of this.bridges) {
            const p = this.centre(b.a);
            const q = this.centre(b.b);
            const horizontal = Math.abs(p.y - q.y) < 1;
            const ux = horizontal ? Math.sign(q.x - p.x) : 0;
            const uy = horizontal ? 0 : Math.sign(q.y - p.y);
            const gap = c * (deck ? 0.16 : 0.12);
            const offsets = b.count >= 2 ? [-gap, gap] : [0];
            for (const o of offsets) {
                const ox = horizontal ? 0 : o;
                const oy = horizontal ? o : 0;
                if (deck) {
                    const length = Math.hypot(p.x - q.x, p.y - q.y) - 2 * r;
                    const width = c * (b.count > 1 ? 0.25 : 0.34);
                    const x = Math.min(p.x, q.x) + ox + (horizontal ? r : 0);
                    const y = Math.min(p.y, q.y) + oy + (horizontal ? 0 : r);
                    g.moveTo(x, y + 2).lineTo(x + (horizontal ? length : 0), y + (horizontal ? 0 : length))
                        .stroke({ color: 0x001820, width: width * 0.8, alpha: 0.55 });
                    // Repeat complete spans on long crossings to keep the planks in proportion.
                    const spans = Math.max(1, Math.round(length / (width * deck.width / deck.height)));
                    const span = length / spans;
                    for (let j = 0; j < spans; j++) {
                        const plank = new Sprite(deck);
                        plank.anchor.set(0.5);
                        plank.width = span;
                        plank.height = width;
                        const mid = (j + 0.5) * span;
                        plank.position.set(x + (horizontal ? mid : 0), y + (horizontal ? 0 : mid));
                        if (!horizontal) plank.rotation = Math.PI / 2;
                        this.spansLayer.addChild(plank);
                    }
                    continue;
                }
                g.moveTo(p.x + ux * r + ox, p.y + uy * r + oy).lineTo(q.x - ux * r + ox, q.y - uy * r + oy);
            }
            if (!deck) g.stroke({ color: assets.bridge, width: Math.max(2.5, c * 0.09), cap: 'round' });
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
            const g = this.islandsLayer.addChild(new Graphics());
            const marker = new Graphics();
            const art = this.loadedTexture(assets.islandsIslandImage);
            const selected = island.cell === this.selected;
            const edge = state === 'over' ? assets.islandOver : done ? assets.islandDone : assets.islandEdge;
            if (art) {
                const d = c * 1.28;
                g.ellipse(x, y + c * 0.19, d * 0.49, d * 0.37).fill({ color: 0x003344, alpha: 0.32 })
                    .stroke({ color: 0xd4fffa, width: 0.85, alpha: 0.65 });
                const beach = this.islandsLayer.addChild(new Sprite(art));
                beach.anchor.set(0.5);
                beach.position.set(x, y);
                beach.width = beach.height = d;
                if (state !== 'open') {
                    const bx = x + c * 0.31;
                    const by = y - c * 0.26;
                    marker.circle(bx, by, c * 0.153).fill(done ? 0x047341 : edge).stroke({ color: 0xffdf83, width: 1.2 });
                    if (done) marker.moveTo(bx - c * 0.08, by).lineTo(bx - c * 0.02, by + c * 0.055).lineTo(bx + c * 0.08, by - c * 0.06);
                    else {
                        const k = c * 0.06;
                        marker.moveTo(bx - k, by - k).lineTo(bx + k, by + k).moveTo(bx - k, by + k).lineTo(bx + k, by - k);
                    }
                    marker.stroke({ color: 0xffffff, width: 1.8, cap: 'round', join: 'round' });
                }
            } else {
                g.circle(x, y, c * 0.36).fill(done ? assets.islandDone : assets.island).stroke({ color: edge, width: 2 });
            }
            if (selected) marker.circle(x, y, c * 0.61).stroke({ color: 0x003954, width: 5 }).stroke({ color: assets.selected, width: 3 });
            const fill = art ? (state === 'open' ? 0xffdf83 : 0xffffff) : done ? assets.textDone : state === 'over' ? assets.islandOver : assets.text;
            const text = new Text({ text: String(island.n), style: {
                fontFamily: 'Georgia, serif', fontSize: c * 0.44, fontWeight: 'bold', fill,
                stroke: art ? { color: 0x341404, width: c * 0.045 } : undefined,
            } });
            text.anchor.set(0.5);
            text.position.set(x, art ? y - c * 0.025 : y + 0.5);
            this.islandsLayer.addChild(marker, text);
        });
    }

    private cellAt(e: FederatedPointerEvent): number | null {
        const { size, padding } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - padding) / this.cell);
        const row = Math.floor((p.y - padding) / this.cell);
        const cell = row * size + col;
        const inside = col >= 0 && col < size && row >= 0 && row < size;
        if (inside && this.islands.some((i) => i.cell === cell)) return cell;
        // The beach extends past its grid cell, including into the outer padding.
        if (this.loadedTexture(this.config.assets.islandsIslandImage)) {
            for (const island of this.islands) {
                const { x, y } = this.centre(island.cell);
                if (Math.hypot(x - p.x, y - p.y) <= this.cell * 0.64) return island.cell;
            }
        }
        return inside ? cell : null;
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
