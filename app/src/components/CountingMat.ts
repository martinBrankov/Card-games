import { Container, Graphics, Rectangle, Sprite, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface CountingThing {
    /** Its middle on the mat, px. */
    x: number;
    y: number;
    /** Its picture (asset alias) or null (a ball of its colour is drawn). */
    image: string | null;
    colour: number;
    /** One of those to count. */
    target: boolean;
}

export interface CountingAsk {
    things: CountingThing[];
    /** The things' size, px. */
    size: number;
    /** Which kind to count, shown at the top (big ones), or null. */
    ask: { image: string | null; colour: number } | null;
    choices: number[];
    /** Which question of how many (dots at the top). */
    at: number;
    of: number;
}

export interface CountingMatConfig {
    width: number;
    /** The band with the dots, the mat with the things and the row of number tiles under it, px. */
    bandHeight: number;
    matHeight: number;
    tilesHeight: number;
    assets: {
        mat: number;
        matEdge: number;
        ink: number;
        gold: number;
        tiles: number[];
        tileInk: number;
        dot: number;
        dotDone: number;
    };
}

export interface CountingMatCommands {
    setQuestion: CountingAsk;
    /** The game's answer to a tapped number: the right one glows and the things count themselves, a wrong one shakes. */
    answer: { index: number; right: boolean };
    celebrate: void;
    setInteractive: boolean;
}

export interface CountingMatOutput {
    /** A number tile was tapped (its index). */
    choose: number;
    /** A thing was counted by a tap (its number). */
    counted: number;
}

const DEFAULTS: CountingMatConfig = {
    width: 360,
    bandHeight: 46,
    matHeight: 300,
    tilesHeight: 116,
    assets: {
        mat: 0xfffaf0,
        matEdge: 0xc9a24b,
        ink: 0x23406e,
        gold: 0xd4a017,
        tiles: [0xffe082, 0xf8bbd0, 0xb3e5fc, 0xc5e1a5],
        tileInk: 0x2b2b2b,
        dot: 0xe6dcc6,
        dotDone: 0xd4a017,
    },
};

const FONT = 'Verdana, "Trebuchet MS", Arial, sans-serif';
const TILE = { w: 76, h: 86 };
const GAP = 12;
/** The things lie this far in from the mat's edge; the count-up's pace, ms; how long the confetti falls. */
const INSET = 10;
const COUNT_MS = 170;
const CONFETTI_MS = 1500;

interface ThingView {
    data: CountingThing;
    view: Container;
    badge: Container | null;
}

/**
 * A counting mat for small children: dots for the round's questions (and, for the big ones, the kind to count in
 * a pill), a cream mat with the things on it – a tap on a thing puts its number on it in a gold badge – and a row
 * of big number tiles. A tapped tile is `choose`; the game answers – the right tile glows and the things to count
 * hop one by one with their numbers, the others fade; a wrong tile shakes and fades. `celebrate` throws confetti.
 * Origin = top-left.
 */
export class CountingMat extends Component<CountingMatConfig, CountingMatCommands, CountingMatOutput> {
    private readonly back = new Graphics();
    private readonly band = new Container({ label: 'band' });
    private readonly mat = new Container({ label: 'mat' });
    private readonly tiles = new Container({ label: 'tiles' });
    private readonly fx = new Container({ label: 'fx' });
    private things: ThingView[] = [];
    private counted = 0;
    private question: CountingAsk | null = null;
    private faded = new Set<number>();
    private touchOn = true;

    constructor(settings?: Settings<CountingMatConfig>, context?: ComponentContext) {
        super('CountingMat', DEFAULTS, settings, context);
        this.addChild(this.back, this.band, this.mat, this.tiles, this.fx);
        this.onCommand('setQuestion', (q) => this.show(q));
        this.onCommand('answer', ({ index, right }) => (right ? this.right(index) : this.wrong(index)));
        this.onCommand('celebrate', () => this.confetti());
        this.onCommand('setInteractive', (on) => (this.touchOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.bandHeight + this.config.matHeight + this.config.tilesHeight;
    }

    protected render(): void {
        const { width, bandHeight, matHeight, tilesHeight, assets } = this.config;
        this.back.clear().roundRect(0, bandHeight, width, matHeight, 18).fill(assets.mat).stroke({ color: assets.matEdge, width: 3 });
        this.hitArea = new Rectangle(0, 0, width, bandHeight + matHeight + tilesHeight);
        this.mat.position.set(INSET, bandHeight + INSET);
        if (this.question) this.show(this.question);
    }

    private text(value: string, size: number, colour: number): Text {
        const t = new Text({ text: value, style: { fontFamily: FONT, fontSize: size, fontWeight: 'bold', fill: colour } });
        t.anchor.set(0.5);
        return t;
    }

    /** A thing: its picture fitted in `size`, or a shiny ball of its colour. */
    private picture(image: string | null, colour: number, size: number): Container {
        const texture = this.loadedTexture(image);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.scale.set(Math.min(size / texture.width, size / texture.height));
            return sprite;
        }
        return new Graphics().circle(0, 0, size * 0.42).fill(colour).stroke({ color: 0x000000, width: 2, alpha: 0.25 }).ellipse(-size * 0.14, -size * 0.16, size * 0.12, size * 0.08).fill({ color: 0xffffff, alpha: 0.6 });
    }

    private show(q: CountingAsk): void {
        this.question = q;
        this.faded.clear();
        this.counted = 0;
        const { width, bandHeight, assets } = this.config;
        // the dots, and the kind to count
        this.band.removeChildren().forEach((c) => c.destroy());
        const dots = new Graphics();
        const dotsX = q.ask ? 24 : width / 2 - ((q.of - 1) * 18) / 2;
        for (let k = 0; k < q.of; k++) dots.circle(dotsX + k * 18, bandHeight / 2, 5.5).fill(k < q.at ? assets.dotDone : assets.dot);
        this.band.addChild(dots);
        if (q.ask) {
            const pill = new Container();
            pill.addChild(new Graphics().roundRect(-52, -20, 104, 40, 20).fill(assets.mat).stroke({ color: assets.matEdge, width: 2.5 }));
            const icon = this.picture(q.ask.image, q.ask.colour, 32);
            icon.x = -22;
            const mark = this.text('?', 26, assets.ink);
            mark.x = 24;
            pill.addChild(icon, mark);
            pill.position.set(width - 64, bandHeight / 2);
            this.band.addChild(pill);
        }
        // the things on the mat
        this.mat.removeChildren().forEach((c) => c.destroy());
        this.things = q.things.map((data) => {
            const view = new Container();
            view.addChild(this.picture(data.image, data.colour, q.size));
            view.position.set(data.x, data.y);
            view.eventMode = 'static';
            view.cursor = 'pointer';
            const thing: ThingView = { data, view, badge: null };
            view.on('pointertap', (e: FederatedPointerEvent) => {
                e.stopPropagation();
                if (this.touchOn) this.count(thing);
            });
            this.mat.addChild(view);
            return thing;
        });
        this.drawTiles(q);
    }

    private drawTiles(q: CountingAsk): void {
        this.tiles.removeChildren().forEach((c) => c.destroy());
        const { width, bandHeight, matHeight, tilesHeight, assets } = this.config;
        const n = q.choices.length;
        const total = n * TILE.w + (n - 1) * GAP;
        q.choices.forEach((value, k) => {
            const tile = new Container({ label: `tile ${value}` });
            tile.addChild(
                new Graphics().roundRect(-TILE.w / 2, -TILE.h / 2 + 4, TILE.w, TILE.h, 16).fill({ color: 0x000000, alpha: 0.18 }),
                new Graphics().roundRect(-TILE.w / 2, -TILE.h / 2, TILE.w, TILE.h, 16).fill(assets.tiles[k % assets.tiles.length]).stroke({ color: 0xffffff, width: 3, alpha: 0.8 }),
                this.text(String(value), 52, assets.tileInk),
            );
            tile.position.set(width / 2 - total / 2 + TILE.w / 2 + k * (TILE.w + GAP), bandHeight + matHeight + tilesHeight / 2 + 2);
            tile.eventMode = 'static';
            tile.cursor = 'pointer';
            tile.on('pointertap', (e: FederatedPointerEvent) => {
                e.stopPropagation();
                if (this.touchOn && !this.faded.has(k)) this.notify('choose', k);
            });
            this.tiles.addChild(tile);
        });
    }

    /** A thing gets the next number in a gold badge and hops. */
    private count(thing: ThingView): void {
        if (thing.badge) return;
        this.counted += 1;
        this.badge(thing, this.counted);
        this.notify('counted', this.counted);
    }

    private badge(thing: ThingView, n: number): void {
        const { assets } = this.config;
        const size = this.question?.size ?? 60;
        thing.badge?.destroy();
        const badge = new Container();
        badge.addChild(new Graphics().circle(0, 0, 14).fill(assets.gold).stroke({ color: 0xffffff, width: 2.5 }), this.text(String(n), 16, 0xffffff));
        badge.position.set(size * 0.36, -size * 0.36);
        thing.view.addChild(badge);
        thing.badge = badge;
        const y = thing.data.y;
        void tween(thing.view, { y: y - 12 }, 110, ease.outQuad).done.then(() => !thing.view.destroyed && tween(thing.view, { y }, 170, ease.outBack));
    }

    /** The right tile glows; the things to count number themselves one by one (in reading order), the others fade. */
    private right(index: number): void {
        const tile = this.tiles.children[index] as Container | undefined;
        if (!tile) return;
        const { assets } = this.config;
        tile.addChild(new Graphics().roundRect(-TILE.w / 2 - 4, -TILE.h / 2 - 4, TILE.w + 8, TILE.h + 8, 19).stroke({ color: assets.gold, width: 5 }));
        void tween(tile.scale, { x: 1.15, y: 1.15 }, 140, ease.outQuad).done.then(() => !tile.destroyed && tween(tile.scale, { x: 1, y: 1 }, 220, ease.outBack));
        for (const t of this.things) {
            t.badge?.destroy();
            t.badge = null;
            if (!t.data.target) t.view.alpha = 0.35;
        }
        const targets = this.things.filter((t) => t.data.target).sort((a, b) => a.data.y - b.data.y || a.data.x - b.data.x);
        targets.forEach((t, k) => setTimeout(() => !t.view.destroyed && this.badge(t, k + 1), k * COUNT_MS));
    }

    /** A wrong tile shakes its head and fades. */
    private wrong(index: number): void {
        const tile = this.tiles.children[index];
        if (!tile) return;
        this.faded.add(index);
        const x = tile.x;
        void (async () => {
            for (const dx of [-10, 10, -7, 7, 0]) {
                if (tile.destroyed) return;
                await tween(tile, { x: x + dx }, 60, ease.outQuad).done;
            }
            if (!tile.destroyed) tile.alpha = 0.35;
        })();
    }

    /** Confetti in the tiles' colours falls over the mat. */
    private confetti(): void {
        const { width, bandHeight, matHeight, assets } = this.config;
        const colours = [...assets.tiles, assets.gold, 0xe53935, 0x43a047];
        const bits: { g: Graphics; vx: number; vy: number; spin: number }[] = [];
        for (let k = 0; k < 36; k++) {
            const g = new Graphics().rect(-4, -2.5, 8, 5).fill(colours[k % colours.length]);
            g.position.set(20 + ((k * 97) % (width - 40)), bandHeight - 10 - ((k * 53) % 60));
            g.rotation = k;
            this.fx.addChild(g);
            bits.push({ g, vx: ((k % 7) - 3) * 12, vy: 170 + ((k * 31) % 120), spin: ((k % 5) - 2) * 3 });
        }
        let age = 0;
        const step = (ticker: Ticker) => {
            const dt = ticker.deltaMS / 1000;
            age += ticker.deltaMS;
            for (const b of bits) {
                if (b.g.destroyed) continue;
                b.g.x += b.vx * dt;
                b.g.y += b.vy * dt;
                b.g.rotation += b.spin * dt;
                b.g.alpha = b.g.y > bandHeight + matHeight ? 0 : Math.max(0, 1 - Math.max(0, age - CONFETTI_MS * 0.6) / (CONFETTI_MS * 0.4));
            }
            if (age >= CONFETTI_MS || this.destroyed) {
                Ticker.shared.remove(step);
                for (const b of bits) if (!b.g.destroyed) b.g.destroy();
            }
        };
        Ticker.shared.add(step);
    }
}
