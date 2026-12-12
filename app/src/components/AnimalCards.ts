import { Container, Graphics, Rectangle, Sprite, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface AnimalCardsQuestion {
    /** The voice written out („Мяу!“), under the speaker. */
    says: string;
    /** The cards: a picture (asset alias) or a sign drawn as text until the picture comes. */
    cards: { image: string | null; sign: string | null }[];
    /** Which question of how many (dots at the top). */
    at: number;
    of: number;
}

export interface AnimalCardsConfig {
    width: number;
    /** The band with the speaker and the voice's word, and the cards' area under it, px. */
    bandHeight: number;
    cardsHeight: number;
    assets: {
        card: number;
        cardEdge: number;
        gold: number;
        ink: number;
        bubble: number;
        speaker: number;
        dot: number;
        dotDone: number;
    };
}

export interface AnimalCardsCommands {
    setQuestion: AnimalCardsQuestion;
    /** A voice sounds: the speaker's waves pulse. */
    ring: void;
    /** The game's answer to a tapped card: the right one glows and hops, a wrong one shakes and fades. */
    answer: { index: number; right: boolean };
    celebrate: void;
    setInteractive: boolean;
}

export interface AnimalCardsOutput {
    /** A card was tapped (its index). */
    choose: number;
    /** The speaker (or the word) was tapped: play the voice again. */
    listen: void;
}

const DEFAULTS: AnimalCardsConfig = {
    width: 360,
    bandHeight: 118,
    cardsHeight: 330,
    assets: { card: 0xfffaf0, cardEdge: 0xc9a24b, gold: 0xd4a017, ink: 0x23406e, bubble: 0xffffff, speaker: 0xd4a017, dot: 0xe6dcc6, dotDone: 0xd4a017 },
};

const FONT = 'Verdana, "Trebuchet MS", Arial, sans-serif';
const SIGN_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const GAP = 14;
const CONFETTI_MS = 1500;

/**
 * Animal cards for small children (Звуци на животни): dots for the round's questions, a gold speaker with waves and
 * a speech bubble with the voice's word („Мяу!“) – a tap on them is `listen` –, and 2–4 big cards with animals (a
 * picture, or a sign until the picture comes). A tapped card is `choose`; the game answers – the right card glows
 * and hops, a wrong one shakes and fades. `ring` pulses the speaker's waves while a voice sounds; `celebrate`
 * throws confetti. Origin = top-left.
 */
export class AnimalCards extends Component<AnimalCardsConfig, AnimalCardsCommands, AnimalCardsOutput> {
    private readonly band = new Container({ label: 'band' });
    private readonly waves = new Graphics();
    private readonly cards = new Container({ label: 'cards' });
    private readonly fx = new Container({ label: 'fx' });
    private question: AnimalCardsQuestion | null = null;
    private faded = new Set<number>();
    private touchOn = true;

    constructor(settings?: Settings<AnimalCardsConfig>, context?: ComponentContext) {
        super('AnimalCards', DEFAULTS, settings, context);
        this.addChild(this.band, this.cards, this.fx);
        this.onCommand('setQuestion', (q) => this.show(q));
        this.onCommand('ring', () => this.ring());
        this.onCommand('answer', ({ index, right }) => (right ? this.right(index) : this.wrong(index)));
        this.onCommand('celebrate', () => this.confetti());
        this.onCommand('setInteractive', (on) => (this.touchOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.bandHeight + this.config.cardsHeight;
    }

    protected render(): void {
        this.hitArea = new Rectangle(0, 0, this.config.width, this.layoutHeight);
        if (this.question) this.show(this.question);
    }

    private show(q: AnimalCardsQuestion): void {
        this.question = q;
        this.faded.clear();
        this.drawBand(q);
        this.drawCards(q);
    }

    /** The dots, the speaker with its waves and the bubble with the word. */
    private drawBand(q: AnimalCardsQuestion): void {
        const { width, bandHeight, assets } = this.config;
        this.band.removeChildren().forEach((c) => c !== this.waves && c.destroy());
        this.waves.clear();
        const dots = new Graphics();
        for (let k = 0; k < q.of; k++) dots.circle(width / 2 + (k - (q.of - 1) / 2) * 18, 12, 5.5).fill(k < q.at ? assets.dotDone : assets.dot);
        const y = (bandHeight + 22) / 2;
        const speaker = new Graphics()
            .circle(0, 0, 34)
            .fill(assets.speaker)
            .stroke({ color: 0xffffff, width: 3 })
            .roundRect(-16, -9, 11, 18, 2)
            .fill(0xffffff)
            .poly([-6, -9, 8, -20, 8, 20, -6, 9])
            .fill(0xffffff);
        speaker.position.set(58, y);
        this.waves.position.set(58, y);
        this.drawWaves(1);
        const bubble = new Container();
        const word = new Text({ text: q.says, style: { fontFamily: FONT, fontSize: 30, fontWeight: 'bold', fill: assets.ink } });
        word.anchor.set(0.5);
        const w = Math.min(width - 130, Math.max(150, word.width + 40));
        if (word.width > w - 24) word.scale.set((w - 24) / word.width);
        bubble.addChild(new Graphics().poly([-w / 2 + 6, 6, -w / 2 - 14, 14, -w / 2 + 8, -6]).fill(assets.bubble).roundRect(-w / 2, -30, w, 60, 26).fill(assets.bubble).stroke({ color: assets.cardEdge, width: 2.5 }), word);
        bubble.position.set(118 + w / 2, y);
        for (const tap of [speaker, bubble]) {
            tap.eventMode = 'static';
            tap.cursor = 'pointer';
            tap.on('pointertap', (e: FederatedPointerEvent) => {
                e.stopPropagation();
                this.notify('listen');
            });
        }
        this.band.addChild(dots, this.waves, speaker, bubble);
    }

    private drawWaves(strength: number): void {
        const g = this.waves.clear();
        for (let k = 1; k <= 3; k++) g.arc(14, 0, 12 + k * 9, -0.7, 0.7).stroke({ color: this.config.assets.speaker, width: 3.5, alpha: Math.max(0, strength - (k - 1) * 0.25) });
    }

    /** The speaker's waves pulse for a moment. */
    private ring(): void {
        let age = 0;
        const step = (ticker: Ticker) => {
            age += ticker.deltaMS;
            if (this.destroyed) return void Ticker.shared.remove(step);
            this.waves.scale.set(1 + Math.abs(Math.sin(age / 90)) * 0.35);
            if (age > 1100) {
                this.waves.scale.set(1);
                Ticker.shared.remove(step);
            }
        };
        Ticker.shared.add(step);
    }

    /** 2 side by side, 3 as two and one, 4 as two by two. */
    private drawCards(q: AnimalCardsQuestion): void {
        this.cards.removeChildren().forEach((c) => c.destroy());
        const { width, bandHeight, cardsHeight, assets } = this.config;
        const n = q.cards.length;
        const rows = n <= 2 ? 1 : 2;
        const size = n <= 2 ? Math.min((width - GAP * 3) / 2, cardsHeight - 40) : Math.min((width - GAP * 3) / 2, (cardsHeight - GAP * 3) / 2);
        q.cards.forEach((card, k) => {
            const row = rows === 1 ? 0 : Math.floor(k / 2);
            const inRow = rows === 1 ? n : row === 0 ? 2 : n - 2;
            const col = rows === 1 ? k : k % 2;
            const x = width / 2 + (col - (inRow - 1) / 2) * (size + GAP);
            const y = bandHeight + (rows === 1 ? cardsHeight / 2 : GAP + size / 2 + row * (size + GAP));
            const view = new Container({ label: `card ${k}` });
            view.addChild(
                new Graphics().roundRect(-size / 2, -size / 2 + 5, size, size, 22).fill({ color: 0x000000, alpha: 0.18 }),
                new Graphics().roundRect(-size / 2, -size / 2, size, size, 22).fill(assets.card).stroke({ color: assets.cardEdge, width: 3 }),
            );
            const texture = this.loadedTexture(card.image);
            if (texture) {
                const sprite = new Sprite(texture);
                sprite.anchor.set(0.5);
                sprite.scale.set(Math.min((size * 0.82) / texture.width, (size * 0.82) / texture.height));
                view.addChild(sprite);
            } else if (card.sign) {
                const sign = new Text({ text: card.sign, style: { fontFamily: SIGN_FONT, fontSize: size * 0.55 } });
                sign.anchor.set(0.5);
                view.addChild(sign);
            }
            view.position.set(x, y);
            view.eventMode = 'static';
            view.cursor = 'pointer';
            view.on('pointertap', (e: FederatedPointerEvent) => {
                e.stopPropagation();
                if (this.touchOn && !this.faded.has(k)) this.notify('choose', k);
            });
            this.cards.addChild(view);
        });
    }

    private right(index: number): void {
        const card = this.cards.children[index] as Container | undefined;
        if (!card) return;
        const size = (card.children[1] as Graphics).width;
        card.addChild(new Graphics().roundRect(-size / 2 - 4, -size / 2 - 4, size + 8, size + 8, 25).stroke({ color: this.config.assets.gold, width: 6 }));
        const y = card.y;
        void tween(card, { y: y - 18 }, 150, ease.outQuad).done.then(() => !card.destroyed && tween(card, { y }, 240, ease.outBack));
        void tween(card.scale, { x: 1.06, y: 1.06 }, 150, ease.outQuad).done.then(() => !card.destroyed && tween(card.scale, { x: 1, y: 1 }, 240, ease.outBack));
    }

    private wrong(index: number): void {
        const card = this.cards.children[index];
        if (!card) return;
        this.faded.add(index);
        const x = card.x;
        void (async () => {
            for (const dx of [-12, 12, -8, 8, 0]) {
                if (card.destroyed) return;
                await tween(card, { x: x + dx }, 60, ease.outQuad).done;
            }
            if (!card.destroyed) card.alpha = 0.35;
        })();
    }

    private confetti(): void {
        const { width, bandHeight, cardsHeight, assets } = this.config;
        const colours = [assets.gold, 0xe53935, 0x43a047, 0x1e88e5, 0xec407a, 0xfb8c00];
        const bits: { g: Graphics; vx: number; vy: number; spin: number }[] = [];
        for (let k = 0; k < 36; k++) {
            const g = new Graphics().rect(-4, -2.5, 8, 5).fill(colours[k % colours.length]);
            g.position.set(20 + ((k * 97) % (width - 40)), bandHeight - 10 - ((k * 53) % 60));
            g.rotation = k;
            this.fx.addChild(g);
            bits.push({ g, vx: ((k % 7) - 3) * 12, vy: 180 + ((k * 31) % 120), spin: ((k % 5) - 2) * 3 });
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
                b.g.alpha = b.g.y > bandHeight + cardsHeight ? 0 : Math.max(0, 1 - Math.max(0, age - CONFETTI_MS * 0.6) / (CONFETTI_MS * 0.4));
            }
            if (age >= CONFETTI_MS || this.destroyed) {
                Ticker.shared.remove(step);
                for (const b of bits) if (!b.g.destroyed) b.g.destroy();
            }
        };
        Ticker.shared.add(step);
    }
}
