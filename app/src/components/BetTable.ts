import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A place to bet on: its box on the table (px), its text and colour. */
export interface BetSpot {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    /** Fill under the text (a red or black number); null = the felt. */
    color?: number | null;
    textColor?: number;
    /** Text size, px (default: as big as fits). */
    textSize?: number;
}

export interface BetTableConfig {
    width: number;
    height: number;
    spots: BetSpot[];
    /** Diameter of a chip, px. */
    chipSize: number;
    assets: {
        /** The cloth (asset alias); null = drawn. */
        felt: string | null;
        chip: string | null;
        /** The marker put on the winning number. */
        dolly: string | null;
        /** Drawn cloth, the lines and the text. */
        cloth: number;
        line: number;
        text: number;
    };
}

export interface BetTableCommands {
    setSpots: BetSpot[];
    /** Chips on the table: spot id → amount (a spot not listed has none). */
    setChips: Record<string, number>;
    /** Lights these spots (the winning bets); [] = none. */
    setWinners: string[];
    /** The marker on this spot (null = off). */
    setDolly: string | null;
    /** Whether taps are taken. */
    setEnabled: boolean;
}

export interface BetTableOutput {
    /** A spot was tapped. */
    tap: string;
}

const DEFAULTS: BetTableConfig = {
    width: 380,
    height: 160,
    spots: [],
    chipSize: 24,
    assets: { felt: null, chip: null, dolly: null, cloth: 0x0e5a2e, line: 0xf3e6c4, text: 0xf3e6c4 },
};

/** „1,2K“ for 1200; a chip shows its amount short. */
function short(amount: number): string {
    if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(amount % 1_000_000 ? 1 : 0).replace('.', ',')}M`;
    if (amount >= 1000) return `${(amount / 1000).toFixed(amount % 1000 ? 1 : 0).replace('.', ',')}K`;
    return String(amount);
}

/**
 * A betting table on cloth (Рулетка): spots the game lays out (numbers, dozens, red / black…), each with
 * its text and colour; taps come out as `tap` with the spot's id. Chips show the amount on each spot,
 * winning spots light up, and a marker (the dolly) stands on the winning number. Origin = top-left.
 */
export class BetTable extends Component<BetTableConfig, BetTableCommands, BetTableOutput> {
    private readonly felt = new Sprite();
    private readonly cloth = new Graphics();
    private readonly grid = new Graphics();
    private readonly texts = new Container({ label: 'texts' });
    private readonly glow = new Graphics();
    private readonly chips = new Container({ label: 'chips' });
    private readonly dolly = new Container({ label: 'dolly' });
    private amounts: Record<string, number> = {};
    private winners: string[] = [];
    private dollyAt: string | null = null;
    private enabled = true;

    constructor(settings?: Settings<BetTableConfig>, context?: ComponentContext) {
        super('BetTable', DEFAULTS, settings, context);
        this.addChild(this.felt, this.cloth, this.grid, this.glow, this.texts, this.chips, this.dolly);
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointertap', (e: FederatedPointerEvent) => this.tap(e));
        this.onCommand('setSpots', (spots) => this.configure({ spots }));
        this.onCommand('setChips', (chips) => {
            const before = this.amounts;
            this.amounts = { ...chips };
            this.drawChips(before);
        });
        this.onCommand('setWinners', (ids) => {
            this.winners = ids;
            this.drawGlow();
        });
        this.onCommand('setDolly', (id) => {
            this.dollyAt = id;
            this.drawDolly();
        });
        this.onCommand('setEnabled', (on) => {
            this.enabled = on;
            this.cursor = on ? 'pointer' : 'default';
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, assets, spots } = this.config;
        this.hitArea = new Rectangle(0, 0, width, height);
        const texture = this.loadedTexture(assets.felt);
        this.cloth.clear();
        if (texture) {
            this.felt.texture = texture;
            this.felt.width = width;
            this.felt.height = height;
            this.felt.visible = true;
        } else {
            this.felt.visible = false;
            this.cloth.roundRect(0, 0, width, height, 8).fill(assets.cloth);
        }
        const g = this.grid.clear();
        for (const s of spots) if (s.color !== undefined && s.color !== null) g.rect(s.x + 2, s.y + 2, s.width - 4, s.height - 4).fill({ color: s.color, alpha: 0.92 });
        for (const s of spots) if (s.label) g.rect(s.x, s.y, s.width, s.height);
        g.stroke({ color: assets.line, width: 1.2, alpha: 0.85 });
        for (const child of this.texts.removeChildren()) child.destroy({ children: true });
        for (const s of spots) {
            if (!s.label) continue;
            const size = s.textSize ?? Math.min(s.height * 0.5, (s.width * 1.5) / Math.max(1, s.label.length), 16);
            const label = this.make(Label, { texts: { text: s.label }, size, weight: '700', font: 'serif', color: s.textColor ?? assets.text, anchorX: 0.5, anchorY: 0.5 });
            label.position.set(s.x + s.width / 2, s.y + s.height / 2);
            this.texts.addChild(label);
        }
        this.drawGlow();
        this.drawChips({});
        this.drawDolly();
    }

    private spot(id: string): BetSpot | undefined {
        return this.config.spots.find((s) => s.id === id);
    }

    private tap(e: FederatedPointerEvent): void {
        if (!this.enabled) return;
        const p = e.getLocalPosition(this);
        const hit = this.config.spots.find((s) => p.x >= s.x && p.x < s.x + s.width && p.y >= s.y && p.y < s.y + s.height);
        if (hit) this.notify('tap', hit.id);
    }

    private drawGlow(): void {
        const g = this.glow.clear();
        for (const id of this.winners) {
            const s = this.spot(id);
            if (s) g.rect(s.x + 1, s.y + 1, s.width - 2, s.height - 2).fill({ color: 0xffe08a, alpha: 0.28 }).stroke({ color: 0xffe08a, width: 2.5 });
        }
    }

    private drawChips(before: Record<string, number>): void {
        for (const child of this.chips.removeChildren()) child.destroy({ children: true });
        const { chipSize, assets } = this.config;
        const texture = this.loadedTexture(assets.chip);
        for (const [id, amount] of Object.entries(this.amounts)) {
            const s = this.spot(id);
            if (!s || amount <= 0) continue;
            const chip = new Container();
            const size = Math.min(chipSize, s.width + 4, s.height + 4);
            if (texture) {
                const sprite = new Sprite(texture);
                sprite.anchor.set(0.5);
                sprite.width = size;
                sprite.height = size;
                chip.addChild(sprite);
            } else {
                chip.addChild(new Graphics().circle(0, 0, size / 2).fill(0x9a1a24).circle(0, 0, size * 0.34).fill(0x3a060c).stroke({ color: 0xe8c060, width: 1.5 }));
            }
            const text = short(amount);
            chip.addChild(this.make(Label, { texts: { text }, size: Math.min(size * 0.36, (size * 1.1) / text.length), weight: '800', font: 'serif', color: 0xfff1c8, anchorX: 0.5, anchorY: 0.5 }));
            chip.position.set(s.x + s.width / 2, s.y + s.height / 2);
            this.chips.addChild(chip);
            if ((before[id] ?? 0) !== amount) {
                // a new or bigger stack lands with a little bounce
                chip.scale.set(1.35);
                tween(chip.scale, { x: 1, y: 1 }, 180, ease.outBack);
            }
        }
    }

    private drawDolly(): void {
        for (const child of this.dolly.removeChildren()) child.destroy({ children: true });
        const s = this.dollyAt ? this.spot(this.dollyAt) : undefined;
        if (!s) return;
        const texture = this.loadedTexture(this.config.assets.dolly);
        const h = Math.max(s.height * 1.1, 26);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5, 0.85);
            sprite.scale.set(h / texture.height);
            this.dolly.addChild(sprite);
        } else {
            this.dolly.addChild(new Graphics().circle(0, -h * 0.45, h * 0.32).fill({ color: 0xe8f4ff, alpha: 0.9 }).stroke({ color: 0xc9a24b, width: 2 }));
        }
        this.dolly.position.set(s.x + s.width / 2, s.y + s.height * 0.75);
        this.dolly.alpha = 0;
        this.dolly.y -= 14;
        tween(this.dolly, { alpha: 1, y: this.dolly.y + 14 }, 260, ease.outQuad);
    }
}
