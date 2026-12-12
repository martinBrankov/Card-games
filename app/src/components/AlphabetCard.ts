import { Container, Graphics, Rectangle, Sprite, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** What the card shows: the big letter (find the same), the word with its first letter missing, or only the picture. */
export type AlphabetCardMode = 'letter' | 'blank' | 'picture';

export interface AlphabetQuestion {
    mode: AlphabetCardMode;
    letter: string;
    word: string;
    /** The picture (asset alias) or, until it comes, a sign drawn as text. */
    image: string | null;
    sign: string;
    choices: string[];
    /** Which question of how many (dots at the top). */
    at: number;
    of: number;
}

export interface AlphabetCardConfig {
    width: number;
    /** The card, and the row of tiles under it, px. */
    cardHeight: number;
    tilesHeight: number;
    assets: {
        card: number;
        cardEdge: number;
        ink: number;
        gold: number;
        slot: number;
        /** The tiles' colours, by turns. */
        tiles: number[];
        tileInk: number;
        dot: number;
        dotDone: number;
    };
}

export interface AlphabetCardCommands {
    setQuestion: AlphabetQuestion;
    /** The game's answer to a tapped tile: the right one flies into its place, a wrong one shakes and fades. */
    answer: { index: number; right: boolean };
    /** A round won: confetti. */
    celebrate: void;
    setInteractive: boolean;
}

export interface AlphabetCardOutput {
    /** A tile was tapped (its index). */
    choose: number;
}

const DEFAULTS: AlphabetCardConfig = {
    width: 360,
    cardHeight: 340,
    tilesHeight: 120,
    assets: {
        card: 0xfffaf0,
        cardEdge: 0xc9a24b,
        ink: 0x23406e,
        gold: 0xd4a017,
        slot: 0xf3e6c4,
        tiles: [0xffe082, 0xf8bbd0, 0xb3e5fc, 0xc5e1a5],
        tileInk: 0x2b2b2b,
        dot: 0xe6dcc6,
        dotDone: 0xd4a017,
    },
};

const LETTER_FONT = 'Verdana, "Trebuchet MS", Arial, sans-serif';
const SIGN_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
/** The picture's box, a tile's size, the gap between tiles, how long the confetti falls. */
const PICTURE = 170;
const TILE = { w: 78, h: 88 };
const GAP = 12;
const CONFETTI_MS = 1500;

/**
 * A big alphabet card for small children: a picture (or its sign until the picture comes) and under it the big
 * letter, the word with an empty place for its first letter, or one empty place alone; dots for the round's
 * questions; and a row of big letter tiles. A tapped tile is `choose`; the game answers – the right tile flies
 * into its place (the place turns gold, the word shows whole), a wrong one shakes and fades. `celebrate` throws
 * confetti. Origin = top-left.
 */
export class AlphabetCard extends Component<AlphabetCardConfig, AlphabetCardCommands, AlphabetCardOutput> {
    private readonly back = new Graphics();
    private readonly dots = new Graphics();
    private readonly picture = new Container({ label: 'picture' });
    private readonly words = new Container({ label: 'word' });
    private readonly tiles = new Container({ label: 'tiles' });
    private readonly fx = new Container({ label: 'fx' });
    /** Where the right letter goes, and what shows it there. */
    private target = { x: 0, y: 0, scale: 1 };
    private placeLetter: Text | null = null;
    private wordAfter: Text | null = null;
    private question: AlphabetQuestion | null = null;
    private faded = new Set<number>();
    private touchOn = true;

    constructor(settings?: Settings<AlphabetCardConfig>, context?: ComponentContext) {
        super('AlphabetCard', DEFAULTS, settings, context);
        this.addChild(this.back, this.dots, this.picture, this.words, this.tiles, this.fx);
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
        return this.config.cardHeight + this.config.tilesHeight;
    }

    protected render(): void {
        const { width, cardHeight, tilesHeight, assets } = this.config;
        this.back.clear().roundRect(0, 0, width, cardHeight, 18).fill(assets.card).stroke({ color: assets.cardEdge, width: 3 });
        this.hitArea = new Rectangle(0, 0, width, cardHeight + tilesHeight);
        if (this.question) this.show(this.question);
    }

    private letterText(text: string, size: number, colour: number): Text {
        const t = new Text({ text, style: { fontFamily: LETTER_FONT, fontSize: size, fontWeight: 'bold', fill: colour } });
        t.anchor.set(0.5);
        return t;
    }

    private show(q: AlphabetQuestion): void {
        this.question = q;
        this.faded.clear();
        const { width, cardHeight, assets } = this.config;
        // the round's dots
        const d = this.dots.clear();
        for (let k = 0; k < q.of; k++) d.circle(width / 2 + (k - (q.of - 1) / 2) * 18, 18, 5.5).fill(k < q.at ? assets.dotDone : assets.dot);
        // the picture, or its sign
        this.picture.removeChildren().forEach((c) => c.destroy());
        const texture = this.loadedTexture(q.image);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.scale.set(Math.min(PICTURE / texture.width, PICTURE / texture.height));
            this.picture.addChild(sprite);
        } else {
            const sign = new Text({ text: q.sign, style: { fontFamily: SIGN_FONT, fontSize: 112 } });
            sign.anchor.set(0.5);
            this.picture.addChild(sign);
        }
        this.picture.position.set(width / 2, 38 + PICTURE / 2);
        this.picture.scale.set(1);
        // the letter, the word with its empty place, or the place alone
        this.words.removeChildren().forEach((c) => c.destroy());
        this.placeLetter = null;
        this.wordAfter = null;
        const y = cardHeight - 72;
        if (q.mode === 'letter') {
            const big = this.letterText(`${q.letter} ${q.letter.toLowerCase()}`, 58, assets.ink);
            big.position.set(width / 2, y - 6);
            const word = this.letterText(q.word, 20, assets.ink);
            word.alpha = 0.75;
            word.position.set(width / 2, y + 44);
            this.words.addChild(big, word);
            this.placeLetter = big;
            this.target = { x: width / 2 - big.width / 4, y: y - 6, scale: 0.9 };
        } else {
            const rest = q.mode === 'blank' ? this.letterText(q.word.slice(q.letter.length), 44, assets.ink) : null;
            const slotW = 58;
            const slotH = 66;
            const total = slotW + (rest ? 8 + rest.width : 0);
            const scale = Math.min(1, (width - 40) / total);
            const row = new Container();
            const box = new Graphics().roundRect(-slotW / 2, -slotH / 2, slotW, slotH, 10).fill(assets.slot).stroke({ color: assets.cardEdge, width: 2.5 });
            box.position.set(slotW / 2, 0);
            const letter = this.letterText(q.letter, 48, assets.gold);
            letter.position.set(slotW / 2, 0);
            letter.visible = false;
            row.addChild(box, letter);
            if (rest) {
                rest.anchor.set(0, 0.5);
                rest.position.set(slotW + 8, 0);
                row.addChild(rest);
            }
            row.scale.set(scale);
            row.position.set(width / 2 - (total * scale) / 2, y);
            this.words.addChild(row);
            this.placeLetter = letter;
            this.target = { x: row.x + (slotW / 2) * scale, y, scale: (slotH / TILE.h) * scale };
            if (q.mode === 'picture') {
                const word = this.letterText(q.word, 22, assets.ink);
                word.position.set(width / 2, y + 50);
                word.visible = false;
                this.words.addChild(word);
                this.wordAfter = word;
            }
        }
        this.drawTiles(q);
    }

    private drawTiles(q: AlphabetQuestion): void {
        this.tiles.removeChildren().forEach((c) => c.destroy());
        const { width, cardHeight, tilesHeight, assets } = this.config;
        const n = q.choices.length;
        const total = n * TILE.w + (n - 1) * GAP;
        q.choices.forEach((letter, k) => {
            const tile = new Container({ label: `tile ${letter}` });
            const colour = assets.tiles[k % assets.tiles.length];
            tile.addChild(
                new Graphics().roundRect(-TILE.w / 2, -TILE.h / 2 + 4, TILE.w, TILE.h, 16).fill({ color: 0x000000, alpha: 0.18 }),
                new Graphics().roundRect(-TILE.w / 2, -TILE.h / 2, TILE.w, TILE.h, 16).fill(colour).stroke({ color: 0xffffff, width: 3, alpha: 0.8 }),
                this.letterText(letter, 52, assets.tileInk),
            );
            tile.position.set(width / 2 - total / 2 + TILE.w / 2 + k * (TILE.w + GAP), cardHeight + tilesHeight / 2 + 4);
            tile.eventMode = 'static';
            tile.cursor = 'pointer';
            tile.on('pointertap', (e: FederatedPointerEvent) => {
                e.stopPropagation();
                if (this.touchOn && !this.faded.has(k)) this.notify('choose', k);
            });
            this.tiles.addChild(tile);
        });
    }

    /** The right tile flies into its place; the place turns gold, the word shows. */
    private right(index: number): void {
        const tile = this.tiles.children[index];
        if (!tile) return;
        this.tiles.setChildIndex(tile, this.tiles.children.length - 1);
        void tween(tile, { x: this.target.x, y: this.target.y }, 380, ease.inOutQuad);
        void tween(tile.scale, { x: this.target.scale, y: this.target.scale }, 380, ease.inOutQuad).done.then(() => {
            if (tile.destroyed) return;
            tile.visible = false;
            if (this.placeLetter) {
                this.placeLetter.visible = true;
                this.placeLetter.style.fill = this.config.assets.gold;
                const s = this.placeLetter.scale;
                void tween(s, { x: 1.25, y: 1.25 }, 120, ease.outQuad).done.then(() => !this.placeLetter?.destroyed && tween(s, { x: 1, y: 1 }, 200, ease.outBack));
            }
            if (this.wordAfter) this.wordAfter.visible = true;
            this.sparkle(this.target.x, this.target.y);
            void tween(this.picture.scale, { x: 1.08, y: 1.08 }, 140, ease.outQuad).done.then(() => !this.picture.destroyed && tween(this.picture.scale, { x: 1, y: 1 }, 220, ease.outBack));
        });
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

    private sparkle(x: number, y: number): void {
        const gold = this.config.assets.gold;
        for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const dot = new Graphics().star(0, 0, 4, 7, 3).fill(gold);
            dot.position.set(x, y);
            this.fx.addChild(dot);
            void tween(dot, { x: x + Math.cos(a) * 52, y: y + Math.sin(a) * 40, alpha: 0 }, 520, ease.outQuad).done.then(() => dot.destroy());
        }
    }

    /** Confetti in the tiles' colours falls over the card. */
    private confetti(): void {
        const { width, cardHeight, assets } = this.config;
        const colours = [...assets.tiles, assets.gold, 0xe53935, 0x43a047];
        const bits: { g: Graphics; vx: number; vy: number; spin: number }[] = [];
        for (let k = 0; k < 36; k++) {
            const g = new Graphics().rect(-4, -2.5, 8, 5).fill(colours[k % colours.length]);
            g.position.set(20 + ((k * 97) % (width - 40)), -10 - ((k * 53) % 60));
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
                b.g.alpha = b.g.y > cardHeight ? 0 : Math.max(0, 1 - Math.max(0, age - CONFETTI_MS * 0.6) / (CONFETTI_MS * 0.4));
            }
            if (age >= CONFETTI_MS || this.destroyed) {
                Ticker.shared.remove(step);
                for (const b of bits) if (!b.g.destroyed) b.g.destroy();
            }
        };
        Ticker.shared.add(step);
    }
}
