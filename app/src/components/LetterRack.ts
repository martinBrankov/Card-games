import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { drawLetterTile, type LetterLook } from './base/letterTile';

export interface RackLetter {
    letter: string;
    value: number;
}

export interface LetterRackConfig {
    slots: number;
    /** Size of a tile, px. */
    tile: number;
    gap: number;
    assets: {
        shelf: number;
        shelfEdge: number;
        tile: number;
        tileEdge: number;
        letter: number;
        value: number;
        selected: number;
        tileImage: string | null;
    };
}

export interface LetterRackCommands {
    /** Every slot: a tile or null (empty – its tile is on the board, or none is left). */
    setTiles: (RackLetter | null)[];
    /** The chosen slot (lifted, ringed), or none. */
    setSelected: number | null;
    setInteractive: boolean;
}

export interface LetterRackOutput {
    tap: number;
}

const DEFAULTS: LetterRackConfig = {
    slots: 7,
    tile: 46,
    gap: 6,
    assets: { shelf: 0x5a3b20, shelfEdge: 0xc9a24b, tile: 0xf3e6c4, tileEdge: 0x8a6a3a, letter: 0x2b1a0a, value: 0x6b4a26, selected: 0xf0c96e, tileImage: null },
};

const LIFT = 8;

/** The player's rack of letter tiles on a wooden shelf; the chosen tile is lifted and ringed. Taps give the slot. Origin = top-left. */
export class LetterRack extends Component<LetterRackConfig, LetterRackCommands, LetterRackOutput> {
    private readonly shelf = new Graphics();
    private readonly layer = new Container({ label: 'tiles' });
    private readonly ring = new Graphics();
    private views: (Container | null)[] = [];
    private tiles: (RackLetter | null)[] = [];
    private selected: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<LetterRackConfig>, context?: ComponentContext) {
        super('LetterRack', DEFAULTS, settings, context);
        this.addChild(this.shelf, this.layer, this.ring);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setTiles', (tiles) => this.show(tiles));
        this.onCommand('setSelected', (s) => {
            this.selected = s;
            this.place(true);
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        const { slots, tile, gap } = this.config;
        return slots * tile + (slots - 1) * gap + 16;
    }

    get layoutHeight(): number {
        return this.config.tile + LIFT + 14;
    }

    private slotX(i: number): number {
        const { tile, gap } = this.config;
        return 8 + i * (tile + gap) + tile / 2;
    }

    private textOf = (text: string, px: number, color: number) => this.make(Label, { texts: { text }, size: px, weight: '800', font: 'serif', color, anchorX: 0.5, anchorY: 0.5, align: 'center' });

    protected render(): void {
        const { tile, assets } = this.config;
        const w = this.layoutWidth;
        const top = LIFT + tile * 0.7;
        this.shelf.clear().roundRect(0, top, w, this.layoutHeight - top, 6).fill(assets.shelf).stroke({ color: assets.shelfEdge, width: 1.5 });
        this.hitArea = new Rectangle(0, 0, w, this.layoutHeight);
        for (const v of this.views) v?.destroy({ children: true });
        this.views = [];
        const tiles = this.tiles;
        this.tiles = [];
        this.show(tiles);
    }

    private show(tiles: (RackLetter | null)[]): void {
        const a = this.config.assets;
        const look: LetterLook = { tile: a.tile, edge: a.tileEdge, letter: a.letter, value: a.value, image: this.loadedTexture(a.tileImage) };
        this.tiles = tiles.map((t) => (t ? { ...t } : null));
        for (let i = 0; i < Math.max(this.views.length, tiles.length); i++) {
            const t = this.tiles[i] ?? null;
            let view = this.views[i] ?? null;
            if (!t) {
                view?.destroy({ children: true });
                this.views[i] = null;
                continue;
            }
            if (!view) {
                view = new Container();
                this.layer.addChild(view);
                this.views[i] = view;
            }
            drawLetterTile(view, t.letter, t.value, this.config.tile, look, this.textOf);
        }
        this.place(false);
    }

    private place(animate: boolean): void {
        const { tile, assets } = this.config;
        const g = this.ring.clear();
        this.views.forEach((view, i) => {
            if (!view) return;
            const y = LIFT + tile / 2 + (this.selected === i ? -LIFT : 0);
            if (animate) void tween(view, { x: this.slotX(i), y }, 120, ease.outQuad).done;
            else view.position.set(this.slotX(i), y);
            if (this.selected === i) g.roundRect(this.slotX(i) - tile / 2 - 3, y - tile / 2 - 3, tile + 6, tile + 6, 8).stroke({ color: assets.selected, width: 3 });
        });
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        const { tile, gap } = this.config;
        const i = Math.floor((p.x - 8 + gap / 2) / (tile + gap));
        if (i >= 0 && i < this.config.slots) this.notify('tap', i);
    }
}
