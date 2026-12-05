import { Container, Graphics, Sprite, Ticker } from 'pixi.js';
import { BuildPad, DurabilityMeter, Label, type BuildPadStatus, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DefensePoint {
    x: number;
    y: number;
}

export interface DefenseTowerView {
    /** Pad index the tower stands on. */
    pad: number;
    kind: string;
}

export interface DefenseEnemyView {
    id: number;
    kind: string;
    /** Map position. */
    x: number;
    y: number;
    /** 0…1 of its durability left. */
    ratio: number;
    slowed: boolean;
}

export interface DefenseFieldConfig {
    /** Width on screen, px; the height follows the map's shape. */
    width: number;
    /** Size of the map picture in map units. */
    map: { width: number; height: number };
    /** Centres of the pads, in map units. */
    pads: DefensePoint[];
    /** Where the enemies come in and where the base stands, in map units. */
    entry: DefensePoint;
    base: DefensePoint;
    /** Sizes in map units. */
    padSize: number;
    hitSize: number;
    towerSize: number;
    enemySize: number;
    baseSize: number;
    texts: { entry: string; base: string };
    assets: {
        /** The map picture (asset alias); null = a plain drawn ground. */
        board: string | null;
        base: string | null;
        /** Tower kind → picture alias. */
        towers: Record<string, string>;
        /** Enemy kind → picture alias. */
        enemies: Record<string, string>;
    };
}

export interface DefenseFieldCommands {
    /** The status of every pad, in pad order. */
    setPads: BuildPadStatus[];
    setTowers: DefenseTowerView[];
    setEnemies: DefenseEnemyView[];
    /** A reach circle around a pad (map units); null hides it. */
    showRange: { pad: number; radius: number } | null;
    /** A flash from a tower to its target. */
    shoot: { from: DefensePoint; to: DefensePoint; kind: string };
    /** The base was hit: it flashes. */
    hitBase: void;
    /** The keyboard cursor stands on this pad (null = nowhere). */
    setCursor: number | null;
}

export interface DefenseFieldOutput {
    /** A pad was tapped (its index). */
    tapPad: number;
    /** The pointer is over a pad (its index), or left (null). */
    pointPad: number | null;
}

const DEFAULTS: DefenseFieldConfig = {
    width: 400,
    map: { width: 600, height: 720 },
    pads: [],
    entry: { x: 64, y: 40 },
    base: { x: 502, y: 668 },
    padSize: 88,
    hitSize: 72,
    towerSize: 84,
    enemySize: 62,
    baseSize: 88,
    texts: { entry: 'ВХОД', base: 'БАЗА' },
    assets: { board: null, base: null, towers: {}, enemies: {} },
};

const BEAM_MS = 160;
const FLASH_MS = 360;
const FALLBACK_COLORS = [0xe0b552, 0x3fa7a0, 0xc65a3c, 0x7f6bd1];

interface EnemyPart {
    box: Container;
    sprite: Sprite;
    shape: Graphics;
    meter: DurabilityMeter;
}

/**
 * The battlefield of a tower-defense game: the map picture with the route, the build pads, the towers on
 * them, the enemies walking along the route (each with a durability meter), the entrance and the base,
 * a reach circle and the flashes of the shots. It draws what it is told and reports taps on pads; the
 * game decides what a tap means. Works in map units inside, scaled to `width`. Origin = top-left.
 */
export class DefenseField extends Component<DefenseFieldConfig, DefenseFieldCommands, DefenseFieldOutput> {
    private readonly world = new Container({ label: 'map' });
    private readonly ground = new Graphics();
    private readonly boardSprite = new Sprite();
    private readonly marks = new Graphics();
    private readonly baseSprite = new Sprite();
    private readonly range = new Graphics();
    private readonly towerLayer = new Container({ label: 'towers' });
    private readonly enemyLayer = new Container({ label: 'enemies' });
    private readonly beamLayer = new Container({ label: 'shots' });
    private readonly padLayer = new Container({ label: 'pads' });
    private readonly pads: BuildPad[] = [];
    private readonly enemies = new Map<number, EnemyPart>();
    private readonly beams: { g: Graphics; life: number }[] = [];
    private flash = 0;

    constructor(settings?: Settings<DefenseFieldConfig>, context?: ComponentContext) {
        super('DefenseField', DEFAULTS, settings, context);
        this.baseSprite.anchor.set(0.5);
        this.world.addChild(this.ground, this.boardSprite, this.marks, this.baseSprite, this.range, this.padLayer, this.towerLayer, this.enemyLayer, this.beamLayer);
        this.addChild(this.world);
        this.buildPads();
        this.buildCaptions();

        this.onCommand('setPads', (statuses) => statuses.forEach((status, i) => this.pads[i] && this.tell(this.pads[i], 'setStatus', status)));
        this.onCommand('setTowers', (towers) => this.setTowers(towers));
        this.onCommand('setEnemies', (enemies) => this.setEnemies(enemies));
        this.onCommand('showRange', (range) => this.showRange(range));
        this.onCommand('shoot', (shot) => this.shoot(shot));
        this.onCommand('hitBase', () => {
            this.flash = FLASH_MS;
        });
        this.onCommand('setCursor', (cursor) => this.pads.forEach((pad, i) => this.tell(pad, 'setFocused', i === cursor)));
        Ticker.shared.add(this.tick, this);
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return (this.config.width * this.config.map.height) / this.config.map.width;
    }

    /** Pixels per map unit. */
    get unit(): number {
        return this.config.width / this.config.map.width;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    // ---------------------------------------------------------------- parts

    private buildPads(): void {
        this.config.pads.forEach((p, i) => {
            const pad = this.make(BuildPad, { size: this.config.padSize, hitSize: this.config.hitSize });
            pad.position.set(p.x, p.y);
            this.listen(pad.output.on('tap'), () => this.notify('tapPad', i));
            this.listen(pad.output.on('stateChange'), (state) => {
                if (state === 'hover') this.notify('pointPad', i);
                else if (state === 'normal') this.notify('pointPad', null);
            });
            this.pads.push(pad);
            this.padLayer.addChild(pad);
        });
    }

    private buildCaptions(): void {
        const { entry, base, texts } = this.config;
        const entryLabel = this.make(Label, { texts: { text: texts.entry }, size: 19, weight: '800', font: 'serif', anchorX: 0, anchorY: 0.5, color: 0xf6ead0 });
        entryLabel.position.set(entry.x + 38, entry.y);
        const baseLabel = this.make(Label, { texts: { text: texts.base }, size: 19, weight: '800', font: 'serif', anchorX: 1, anchorY: 0.5, color: 0xf6ead0 });
        baseLabel.position.set(base.x - 52, base.y);
        this.world.addChildAt(entryLabel, this.world.getChildIndex(this.baseSprite));
        this.world.addChildAt(baseLabel, this.world.getChildIndex(this.baseSprite));
    }

    private textureOf(alias: string | undefined) {
        return alias ? this.context.assets.texture(alias) : null;
    }

    /** A picture of the kind, or a drawn disc when the pack has none. */
    private figure(alias: string | undefined, size: number, index: number): { sprite: Sprite; shape: Graphics } {
        const sprite = new Sprite();
        sprite.anchor.set(0.5);
        const shape = new Graphics();
        const texture = this.textureOf(alias);
        if (texture) {
            sprite.texture = texture;
            sprite.setSize(size, size);
        } else {
            sprite.visible = false;
            shape.circle(0, 0, size * 0.4).fill(FALLBACK_COLORS[index % FALLBACK_COLORS.length]).stroke({ width: 3, color: 0x2a1f17 });
        }
        return { sprite, shape };
    }

    private setTowers(towers: DefenseTowerView[]): void {
        this.towerLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
        const kinds = Object.keys(this.config.assets.towers);
        for (const tower of towers) {
            const p = this.config.pads[tower.pad];
            if (!p) continue;
            const { sprite, shape } = this.figure(this.config.assets.towers[tower.kind], this.config.towerSize, Math.max(0, kinds.indexOf(tower.kind)));
            const box = new Container();
            box.addChild(sprite, shape);
            box.position.set(p.x, p.y - 4);
            this.towerLayer.addChild(box);
        }
    }

    private setEnemies(views: DefenseEnemyView[]): void {
        const alive = new Set(views.map((v) => v.id));
        for (const [id, part] of this.enemies) {
            if (alive.has(id)) continue;
            part.box.destroy({ children: true });
            this.enemies.delete(id);
        }
        const kinds = Object.keys(this.config.assets.enemies);
        const size = this.config.enemySize;
        for (const view of views) {
            let part = this.enemies.get(view.id);
            if (!part) {
                const { sprite, shape } = this.figure(this.config.assets.enemies[view.kind], size, Math.max(0, kinds.indexOf(view.kind)));
                const meter = this.make(DurabilityMeter, { width: 40, height: 8, hideWhenFull: true });
                meter.position.set(-20, -size / 2 - 8);
                const box = new Container();
                box.addChild(sprite, shape, meter);
                this.enemyLayer.addChild(box);
                part = { box, sprite, shape, meter };
                this.enemies.set(view.id, part);
            }
            part.box.position.set(view.x, view.y);
            this.tell(part.meter, 'setValue', view.ratio);
            part.sprite.tint = view.slowed ? 0x8fd6ff : 0xffffff;
            part.shape.tint = view.slowed ? 0x8fd6ff : 0xffffff;
        }
        this.enemyLayer.children.sort((a, b) => a.y - b.y);
    }

    private showRange(range: { pad: number; radius: number } | null): void {
        const g = this.range.clear();
        const p = range ? this.config.pads[range.pad] : null;
        if (!range || !p) return;
        const theme = this.context.theme;
        g.circle(p.x, p.y, range.radius).fill({ color: theme.accent, alpha: 0.16 }).stroke({ width: 3, color: theme.accent, alpha: 0.9 });
    }

    private shoot({ from, to, kind }: { from: DefensePoint; to: DefensePoint; kind: string }): void {
        const slowing = Object.keys(this.config.assets.towers).indexOf(kind) === 1;
        const color = slowing ? 0x6fd6ff : 0xffe08a;
        const g = new Graphics();
        g.moveTo(from.x, from.y - 4).lineTo(to.x, to.y).stroke({ width: slowing ? 7 : 4, color, cap: 'round' });
        g.circle(to.x, to.y, slowing ? 16 : 10).fill({ color, alpha: 0.7 });
        this.beamLayer.addChild(g);
        this.beams.push({ g, life: BEAM_MS });
    }

    private tick(ticker: Ticker): void {
        for (let i = this.beams.length - 1; i >= 0; i--) {
            const beam = this.beams[i];
            beam.life -= ticker.deltaMS;
            beam.g.alpha = Math.max(0, beam.life / BEAM_MS);
            if (beam.life <= 0) {
                beam.g.destroy();
                this.beams.splice(i, 1);
            }
        }
        if (this.flash > 0) {
            this.flash = Math.max(0, this.flash - ticker.deltaMS);
            this.baseSprite.tint = Math.floor(this.flash / 90) % 2 === 0 ? 0xff6a55 : 0xffffff;
        }
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const { map, assets, entry, base, baseSize } = this.config;
        this.world.scale.set(this.unit);
        const theme = this.context.theme;
        const texture = this.textureOf(assets.board ?? undefined);
        this.boardSprite.visible = Boolean(texture);
        this.ground.clear();
        if (texture) {
            this.boardSprite.texture = texture;
            this.boardSprite.setSize(map.width, map.height);
        } else {
            this.ground.roundRect(0, 0, map.width, map.height, 24).fill(0xd9a877).stroke({ width: 6, color: 0x3a2b1f });
        }
        const baseTexture = this.textureOf(assets.base ?? undefined);
        this.baseSprite.position.set(base.x, base.y);
        if (baseTexture) {
            this.baseSprite.texture = baseTexture;
            this.baseSprite.setSize(baseSize, baseSize);
        }
        this.baseSprite.visible = Boolean(baseTexture);
        // Different signs: the entrance is a row of arrows pointing into the field, the base stands in a ring.
        const g = this.marks.clear();
        for (let i = 0; i < 3; i++) {
            const y = entry.y - 22 + i * 16;
            g.moveTo(entry.x - 16, y).lineTo(entry.x, y + 11).lineTo(entry.x + 16, y).stroke({ width: 6, color: theme.info, cap: 'round', join: 'round' });
        }
        g.circle(base.x, base.y, baseSize * 0.62).fill({ color: theme.accent, alpha: 0.25 }).stroke({ width: 5, color: theme.accent });
        if (!baseTexture) g.roundRect(base.x - 26, base.y - 26, 52, 52, 8).fill(theme.danger);
    }
}
