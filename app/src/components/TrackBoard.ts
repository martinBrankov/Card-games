import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

/** A space of the track: its name, a second line (a price, a sign), its band colour (null = none). */
export interface TrackSpace {
    label: string;
    sub: string;
    color: number | null;
}

export interface TrackBoardConfig {
    /** Spaces on a side, the corners included (the track has 4 × (perSide − 1)). */
    perSide: number;
    /** Size of a space, px. */
    cell: number;
    padding: number;
    spaces: TrackSpace[];
    /** Ms a token takes per space. */
    hopMs: number;
    assets: {
        board: number;
        boardEdge: number;
        space: number;
        spaceEdge: number;
        text: number;
        sub: number;
        /** Frame colour of a space owned by player 1, 2, … */
        owners: number[];
        /** Colour of each token. */
        tokens: number[];
        /** Pictures (asset aliases) of the tokens; missing → drawn. */
        tokenImages: (string | null)[];
        house: number;
        highlight: number;
    };
}

export interface TrackBoardCommands {
    /** Owner of every space: 0 = none, n = player n. */
    setOwners: number[];
    /** Houses on every space. */
    setHouses: number[];
    /** Where each token stands; a token that moves hops space by space (forwards, or back for a short way). */
    setTokens: number[];
    /** A space to light (the one shown in the info line), or none. */
    setHighlight: number | null;
    setInteractive: boolean;
}

export interface TrackBoardOutput {
    /** A space was tapped. */
    tap: number;
}

const DEFAULTS: TrackBoardConfig = {
    perSide: 7,
    cell: 52,
    padding: 6,
    spaces: [],
    hopMs: 120,
    assets: {
        board: 0x0f3324,
        boardEdge: 0xc9a24b,
        space: 0xf3e6c4,
        spaceEdge: 0x8a6a3a,
        text: 0x2b1a0a,
        sub: 0x6b4a26,
        owners: [0xe0b046, 0x2f6fd0],
        tokens: [0xe0b046, 0x2f6fd0],
        tokenImages: [],
        house: 0x2e8b57,
        highlight: 0xfff2c4,
    },
};

/** Moves this many spaces or fewer forwards; longer ones go back the short way (a card's step back). */
const FORWARD_MAX = 15;

/**
 * A track of spaces round a square (a property game): each space has a colour band on its inner side, a
 * name and a second line; an owner frames it in their colour, houses stand on its band. Tokens hop along
 * the track when they move. The middle is free for dice. Taps come out as the space. Origin = top-left.
 */
export class TrackBoard extends Component<TrackBoardConfig, TrackBoardCommands, TrackBoardOutput> {
    private readonly back = new Graphics();
    private readonly spacesLayer = new Container({ label: 'spaces' });
    private readonly glow = new Graphics();
    private readonly tokensLayer = new Container({ label: 'tokens' });
    private views: Container[] = [];
    private tokens: Container[] = [];
    private owners: number[] = [];
    private houses: number[] = [];
    private positions: number[] = [];
    private highlight: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<TrackBoardConfig>, context?: ComponentContext) {
        super('TrackBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.spacesLayer, this.glow, this.tokensLayer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setOwners', (owners) => {
            this.owners = [...owners];
            this.drawSpaces();
        });
        this.onCommand('setHouses', (houses) => {
            this.houses = [...houses];
            this.drawSpaces();
        });
        this.onCommand('setTokens', (positions) => this.moveTokens(positions));
        this.onCommand('setHighlight', (space) => {
            this.highlight = space;
            this.drawGlow();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.perSide * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.layoutWidth;
    }

    private get count(): number {
        return 4 * (this.config.perSide - 1);
    }

    /** Column and row of a space: 0 is the bottom-right corner, the track runs left, up, right, down. */
    private cellOf(i: number): { col: number; row: number; side: 'bottom' | 'left' | 'top' | 'right' } {
        const last = this.config.perSide - 1;
        const n = last;
        if (i < n) return { col: last - i, row: last, side: 'bottom' };
        if (i < 2 * n) return { col: 0, row: last - (i - n), side: 'left' };
        if (i < 3 * n) return { col: i - 2 * n, row: 0, side: 'top' };
        return { col: last, row: i - 3 * n, side: 'right' };
    }

    private box(i: number): Rectangle {
        const { cell, padding } = this.config;
        const { col, row } = this.cellOf(i);
        return new Rectangle(padding + col * cell, padding + row * cell, cell, cell);
    }

    protected render(): void {
        const { assets } = this.config;
        const w = this.layoutWidth;
        this.back.clear().roundRect(0, 0, w, w, 12).fill(assets.board).stroke({ color: assets.boardEdge, width: 3 });
        this.hitArea = new Rectangle(0, 0, w, w);
        for (const v of this.views) v.destroy({ children: true });
        this.views = [];
        for (let i = 0; i < this.count; i++) {
            const view = new Container();
            this.spacesLayer.addChild(view);
            this.views.push(view);
        }
        this.drawSpaces();
        for (const t of this.tokens) t.destroy({ children: true });
        this.tokens = [];
        const positions = this.positions;
        this.positions = [];
        this.moveTokens(positions, false);
        this.drawGlow();
    }

    /** Every space: its card, band, owner's frame and houses. */
    private drawSpaces(): void {
        const { cell, spaces, assets } = this.config;
        const band = cell * 0.2;
        this.views.forEach((view, i) => {
            for (const child of view.removeChildren()) child.destroy();
            const space = spaces[i] ?? { label: '', sub: '', color: null };
            const b = this.box(i);
            const g = new Graphics().roundRect(b.x + 1, b.y + 1, b.width - 2, b.height - 2, 4).fill(assets.space).stroke({ color: assets.spaceEdge, width: 1 });
            const { side } = this.cellOf(i);
            let inner = { x: b.x + 1, y: b.y + 1, w: b.width - 2, h: b.height - 2 };
            if (space.color !== null) {
                const r = side === 'bottom' ? { x: b.x + 1, y: b.y + 1, w: b.width - 2, h: band } : side === 'top' ? { x: b.x + 1, y: b.y + b.height - 1 - band, w: b.width - 2, h: band } : side === 'left' ? { x: b.x + b.width - 1 - band, y: b.y + 1, w: band, h: b.height - 2 } : { x: b.x + 1, y: b.y + 1, w: band, h: b.height - 2 };
                g.rect(r.x, r.y, r.w, r.h).fill(space.color);
                // houses stand on the band
                const n = this.houses[i] ?? 0;
                for (let k = 0; k < n; k++) {
                    const s = band * 0.62;
                    const along = side === 'bottom' || side === 'top';
                    const hx = along ? r.x + r.w / 2 + (k - (n - 1) / 2) * s * 1.3 - s / 2 : r.x + (r.w - s) / 2;
                    const hy = along ? r.y + (r.h - s) / 2 : r.y + r.h / 2 + (k - (n - 1) / 2) * s * 1.3 - s / 2;
                    g.rect(hx, hy, s, s).fill(assets.house).stroke({ color: 0x0b2416, width: 1 });
                }
                inner = side === 'bottom' ? { ...inner, y: inner.y + band, h: inner.h - band } : side === 'top' ? { ...inner, h: inner.h - band } : side === 'left' ? { ...inner, w: inner.w - band } : { ...inner, x: inner.x + band, w: inner.w - band };
            }
            const owner = this.owners[i] ?? 0;
            if (owner > 0) g.roundRect(b.x + 1.5, b.y + 1.5, b.width - 3, b.height - 3, 4).stroke({ color: assets.owners[owner - 1] ?? 0xffffff, width: 3 });
            view.addChild(g);
            const big = space.color === null;
            const name = this.make(Label, { texts: { text: space.label }, size: cell * (big ? 0.2 : 0.18), weight: '800', font: 'serif', color: assets.text, anchorX: 0.5, anchorY: 0.5, align: 'center' });
            name.position.set(inner.x + inner.w / 2, inner.y + inner.h * (space.sub ? 0.38 : 0.5));
            const sub = this.make(Label, { texts: { text: space.sub }, size: cell * (big ? 0.24 : 0.17), weight: '700', font: 'serif', color: assets.sub, anchorX: 0.5, anchorY: 0.5, align: 'center' });
            sub.position.set(inner.x + inner.w / 2, inner.y + inner.h * 0.72);
            // a long name shrinks to its space
            for (const label of [name, sub]) if (label.width > inner.w - 4) label.scale.set((inner.w - 4) / label.width);
            view.addChild(name, sub);
        });
    }

    /**
     * Where token `k` stands for space `i`: just inside the track, next to the space (so the space's text stays
     * readable), the tokens side by side.
     */
    private tokenSpot(i: number, k: number): { x: number; y: number } {
        const { cell } = this.config;
        const b = this.box(i);
        const n = this.config.perSide - 1;
        const corner = i % n === 0;
        const { side } = this.cellOf(i);
        // towards the middle of the board
        const inward: Record<string, [number, number]> = { bottom: [0, -1], left: [1, 0], top: [0, 1], right: [-1, 0] };
        const corners: [number, number][] = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ];
        const [dx, dy] = corner ? corners[i / n] : inward[side];
        const out = cell * (corner ? 0.62 : 0.5) + cell * 0.2;
        const shift = (k === 0 ? -1 : 1) * cell * 0.2;
        // side by side across the direction in
        const sx = corner ? shift * 0.7 * -dy : dy !== 0 ? shift : 0;
        const sy = corner ? shift * 0.7 * dx : dx !== 0 ? shift : 0;
        return { x: b.x + b.width / 2 + dx * out + sx, y: b.y + b.height / 2 + dy * out + sy };
    }

    private makeToken(k: number): Container {
        const { cell, assets } = this.config;
        const r = cell * 0.17;
        const view = new Container();
        view.addChild(new Graphics().circle(1, 2, r).fill({ color: 0x000000, alpha: 0.4 }));
        const picture = this.loadedTexture(assets.tokenImages[k] ?? null);
        if (picture) view.addChild(pieceSprite(picture, r * 2.4));
        else view.addChild(new Graphics().circle(0, 0, r).fill(assets.tokens[k] ?? 0xffffff).stroke({ color: 0x000000, width: 1.2, alpha: 0.6 }).circle(-r * 0.3, -r * 0.35, r * 0.3).fill({ color: 0xffffff, alpha: 0.55 }));
        this.tokensLayer.addChild(view);
        return view;
    }

    private moveTokens(positions: number[], animate = true): void {
        const { hopMs } = this.config;
        positions.forEach((to, k) => {
            let view = this.tokens[k];
            if (!view) {
                view = this.makeToken(k);
                this.tokens[k] = view;
                const s = this.tokenSpot(to, k);
                view.position.set(s.x, s.y);
                return;
            }
            const from = this.positions[k];
            if (from === to || from === undefined || !animate) {
                const s = this.tokenSpot(to, k);
                view.position.set(s.x, s.y);
                return;
            }
            const forward = (to - from + this.count) % this.count;
            const stepsOf = forward <= FORWARD_MAX ? forward : forward - this.count;
            const path: number[] = [];
            for (let s = 1; s <= Math.abs(stepsOf); s++) path.push((from + Math.sign(stepsOf) * s + this.count) % this.count);
            this.tokensLayer.addChild(view);
            let chain = Promise.resolve();
            for (const space of path) {
                const target = this.tokenSpot(space, k);
                const v = view;
                chain = chain.then(async () => {
                    if (v.destroyed) return;
                    void tween(v.scale, { x: 1.25, y: 1.25 }, hopMs / 2, ease.outQuad).done.then(() => !v.destroyed && tween(v.scale, { x: 1, y: 1 }, hopMs / 2, ease.inQuad));
                    await tween(v, { x: target.x, y: target.y }, hopMs, ease.inOutQuad).done;
                });
            }
        });
        this.positions = [...positions];
    }

    private drawGlow(): void {
        const g = this.glow.clear();
        if (this.highlight === null || this.highlight >= this.count) return;
        const b = this.box(this.highlight);
        g.roundRect(b.x - 1, b.y - 1, b.width + 2, b.height + 2, 6).stroke({ color: this.config.assets.highlight, width: 3 });
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        for (let i = 0; i < this.count; i++) {
            if (this.box(i).contains(p.x, p.y)) {
                this.notify('tap', i);
                return;
            }
        }
    }
}
