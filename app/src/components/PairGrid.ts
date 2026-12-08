import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { fitInside } from './base/boardPicture';

export interface PairGridConfig {
    cols: number;
    rows: number;
    /** Size of one (square) card, px. */
    card: number;
    gap: number;
    /** Ms of turning a card over. */
    flipMs: number;
    /** Share of the card the picture fills. */
    picture: number;
    assets: {
        back: number;
        backEdge: number;
        front: number;
        frontEdge: number;
        glow: number;
        /** Colour of each face (id 0…), for drawn faces. */
        colors: number[];
        /** Pictures (asset aliases; missing ones are drawn): the back, the front without a picture, each face's picture. */
        backImage: string | null;
        frontImage: string | null;
        faces: (string | null)[];
    };
}

export interface PairGridCommands {
    /** A new deal: `cols × rows` cards, all face down. */
    setCards: { cols: number; rows: number; card: number };
    /** Turns a card face up, showing `face`. */
    open: { index: number; face: number };
    /** Turns cards face down again. */
    close: number[];
    /** A found pair: the cards hop and keep a golden glow. */
    match: number[];
    /** Every card hops in turn (all pairs found). */
    celebrate: void;
    setInteractive: boolean;
}

export interface PairGridOutput {
    /** A card was tapped (row × cols + col). */
    tap: number;
}

const DEFAULTS: PairGridConfig = {
    cols: 3,
    rows: 2,
    card: 100,
    gap: 10,
    flipMs: 240,
    picture: 0.8,
    assets: {
        back: 0x2a6f9a,
        backEdge: 0xf0c96e,
        front: 0xfff7e6,
        frontEdge: 0xe0b860,
        glow: 0xffd75a,
        colors: [0xe8833a, 0xa0673a, 0x8b5a2b, 0x4caf50, 0xf28fb1, 0xf5c93a, 0xd8d8e0, 0xe8a33a],
        backImage: null,
        frontImage: null,
        faces: [],
    },
};

interface CardView {
    view: Container;
    back: Container;
    front: Container;
    glow: Graphics;
    face: number | null;
    up: boolean;
}

/**
 * A memory game's table: square cards face down in a grid. The game turns cards over (`open` with the
 * face, `close`), marks found pairs (`match`: a hop and a golden glow) and gets taps on cards.
 * Cards are pictures (back, front, a picture per face) or drawn. Origin = top-left of the grid.
 */
export class PairGrid extends Component<PairGridConfig, PairGridCommands, PairGridOutput> {
    private readonly layer = new Container({ label: 'cards' });
    private cards: CardView[] = [];
    private tapsOn = true;

    constructor(settings?: Settings<PairGridConfig>, context?: ComponentContext) {
        super('PairGrid', DEFAULTS, settings, context);
        this.addChild(this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setCards', (deal) => this.configure(deal));
        this.onCommand('open', ({ index, face }) => this.turn(index, face));
        this.onCommand('close', (indices) => indices.forEach((i) => this.turn(i, null)));
        this.onCommand('match', (indices) => this.found(indices));
        this.onCommand('celebrate', () => this.celebrate());
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        const { cols, card, gap } = this.config;
        return cols * card + (cols - 1) * gap;
    }

    get layoutHeight(): number {
        const { rows, card, gap } = this.config;
        return rows * card + (rows - 1) * gap;
    }

    private centre(index: number): { x: number; y: number } {
        const { cols, card, gap } = this.config;
        return { x: (index % cols) * (card + gap) + card / 2, y: Math.floor(index / cols) * (card + gap) + card / 2 };
    }

    protected render(): void {
        const { cols, rows } = this.config;
        this.layer.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.cards = [];
        for (let i = 0; i < cols * rows; i++) this.cards.push(this.makeCard(i));
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
    }

    private makeCard(index: number): CardView {
        const { card, assets } = this.config;
        const view = new Container({ label: `card-${index}` });
        const c = this.centre(index);
        view.position.set(c.x, c.y);
        const shadow = new Graphics().roundRect(-card / 2 + 2, -card / 2 + 5, card - 4, card - 2, card * 0.14).fill({ color: 0x000000, alpha: 0.3 });
        const glow = new Graphics().roundRect(-card / 2 - 5, -card / 2 - 5, card + 10, card + 10, card * 0.18).stroke({ color: assets.glow, width: 6, alpha: 0.9 });
        glow.visible = false;
        const back = this.side(assets.backImage, assets.back, assets.backEdge, true);
        const front = this.side(assets.frontImage, assets.front, assets.frontEdge, false);
        front.visible = false;
        view.addChild(shadow, glow, back, front);
        this.layer.addChild(view);
        return { view, back, front, glow, face: null, up: false };
    }

    /** One side of a card: its picture, or a drawn rounded card (the back with a star). */
    private side(image: string | null, color: number, edge: number, back: boolean): Container {
        const { card } = this.config;
        const side = new Container();
        const picture = this.loadedTexture(image);
        if (picture) {
            const s = new Sprite(picture);
            s.anchor.set(0.5);
            s.setSize(card, card);
            side.addChild(s);
            return side;
        }
        const g = new Graphics().roundRect(-card / 2, -card / 2, card, card, card * 0.14).fill(color).stroke({ color: edge, width: 3 });
        if (back) g.star(0, 0, 5, card * 0.22, card * 0.1).fill({ color: edge, alpha: 0.85 });
        side.addChild(g);
        return side;
    }

    /** Puts face `face` on the front (or clears it). */
    private dress(c: CardView, face: number): void {
        const { card, picture, assets } = this.config;
        while (c.front.children.length > 1) c.front.removeChildAt(1).destroy({ children: true });
        c.face = face;
        const texture = this.loadedTexture(assets.faces[face]);
        if (texture) {
            const s = new Sprite(texture);
            s.anchor.set(0.5);
            fitInside(s, card * picture, card * picture);
            c.front.addChild(s);
            return;
        }
        const color = assets.colors[face % assets.colors.length] ?? 0xc9a24b;
        c.front.addChild(new Graphics().circle(0, 0, card * 0.3).fill(color));
        c.front.addChild(this.make(Label, { texts: { text: String(face + 1) }, size: Math.round(card * 0.3), weight: '800', color: 0xffffff, font: 'serif', anchorX: 0.5, anchorY: 0.5 }));
    }

    /** Turns a card: squeeze to an edge, change side, open out. `face` null = face down. */
    private turn(index: number, face: number | null): void {
        const c = this.cards[index];
        if (!c) return;
        const up = face !== null;
        if (up) this.dress(c, face);
        if (c.up === up) return;
        c.up = up;
        if (!up) c.glow.visible = false;
        const half = this.config.flipMs / 2;
        const view = c.view;
        void tween(view.scale, { x: 0 }, half, ease.inQuad).done.then(() => {
            if (view.destroyed) return;
            c.back.visible = !c.up;
            c.front.visible = c.up;
            return tween(view.scale, { x: 1 }, half, ease.outQuad).done;
        });
    }

    private found(indices: number[]): void {
        for (const index of indices) {
            const c = this.cards[index];
            if (!c) continue;
            c.glow.visible = true;
            const view = c.view;
            setTimeout(() => {
                if (view.destroyed) return;
                void tween(view.scale, { x: 1.12, y: 1.12 }, 140, ease.outQuad).done.then(() => !view.destroyed && tween(view.scale, { x: 1, y: 1 }, 200, ease.outBack));
            }, this.config.flipMs);
        }
    }

    private celebrate(): void {
        this.cards.forEach((c, k) => {
            const view = c.view;
            const y = this.centre(k).y;
            setTimeout(() => {
                if (view.destroyed) return;
                void tween(view, { y: y - 14 }, 150, ease.outQuad).done.then(() => !view.destroyed && tween(view, { y }, 220, ease.inQuad));
            }, this.config.flipMs + k * 50);
        });
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { cols, rows, card, gap } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor(p.x / (card + gap));
        const row = Math.floor(p.y / (card + gap));
        if (col < 0 || col >= cols || row < 0 || row >= rows) return;
        if (p.x - col * (card + gap) > card || p.y - row * (card + gap) > card) return;
        this.notify('tap', row * cols + col);
    }
}
