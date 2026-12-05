import { Container, DisplacementFilter, Graphics, Rectangle, Sprite, Texture, Ticker } from 'pixi.js';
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

/** A walk cycle in one picture: `frames` equal frames in one row, played at `fps`. */
export interface DefenseSheet {
    texture: string;
    frames: number;
    fps: number;
}

/** How an enemy kind walks: `front` = towards the viewer (used while it goes down the map), `side` = to the right (mirrored while it goes left). */
export interface DefenseMotion {
    front?: DefenseSheet;
    side?: DefenseSheet;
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
    /** Sizes in map units (pictures keep their shape inside a square of that side; a pad picture is `padSize` wide). */
    padSize: number;
    hitSize: number;
    towerSize: number;
    enemySize: number;
    /** Enemy kind → its size as a part of `enemySize` (a heavy one bigger); 1 when missing. */
    enemyScale: Record<string, number>;
    baseSize: number;
    /** Pictures stand on their point (a tower's foot on its pad, an enemy's feet on the route) instead of being centred on it. */
    standing: boolean;
    /** Draw the entrance arrows, the base ring and their captions (off when the map picture shows them). */
    marks: boolean;
    /**
     * Running water: inside `area` (map units) the map picture ripples where `assets.water` (a mask over that area)
     * is white, by `assets.flow` (a tileable displacement map) scrolling down at `speed` map units a second;
     * `strength` = how far the picture moves, px. Off without an area or the two pictures.
     */
    water: { area: { x: number; y: number; width: number; height: number } | null; speed: number; strength: number };
    texts: { entry: string; base: string };
    assets: {
        /** The map picture (asset alias); null = a plain drawn ground. */
        board: string | null;
        base: string | null;
        /** Tower kind → picture alias. */
        towers: Record<string, string>;
        /** Enemy kind → picture alias (a still picture; with `motion` it is not needed). */
        enemies: Record<string, string>;
        /** Enemy kind → walk cycles; kinds without one walk as a still picture that sways. */
        motion: Record<string, DefenseMotion>;
        /** Picture of a build pad (null = drawn squares). */
        pad: string | null;
        /** Mask of the running water over `water.area`, and the map that moves it (see `water`). */
        water: string | null;
        flow: string | null;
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
    enemyScale: {},
    baseSize: 88,
    standing: false,
    marks: true,
    water: { area: null, speed: 36, strength: 7 },
    texts: { entry: 'ВХОД', base: 'БАЗА' },
    assets: { board: null, base: null, towers: {}, enemies: {}, motion: {}, pad: null, water: null, flow: null },
};

const BEAM_MS = 160;
const FLASH_MS = 360;
const FALLBACK_COLORS = [0xe0b552, 0x3fa7a0, 0xc65a3c, 0x7f6bd1];
/** Where a standing picture's point is: a little above its bottom edge (feet, the foot of a tower). */
const FOOT = 0.92;
/** How fast the walking direction follows the moves (0…1 per update). */
const TURN = 0.35;
/** A still enemy picture sways this much while it walks (radians) and this often (per second). */
const SWAY = { angle: 0.07, speed: 9 };
/** One tile of the flow map on the map (units): longer than wide, so the ripples run along the stream. */
const FLOW_TILE = { width: 70, height: 160 };

interface EnemyPart {
    id: number;
    kind: string;
    box: Container;
    sprite: Sprite;
    shape: Graphics;
    meter: DurabilityMeter;
    /** Last position and the smoothed walking direction. */
    x: number;
    y: number;
    dx: number;
    dy: number;
    slowed: boolean;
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
    /** The running water: a piece of the board, masked to the stream and moved by the flow map. */
    private readonly waterSprite = new Sprite();
    private readonly waterMask = new Sprite();
    private readonly flowSprite = new Sprite();
    private waterTexture: Texture | null = null;
    private waterFilter: DisplacementFilter | null = null;
    private flowOffset = 0;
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
    /** Cut frames of each walk-cycle picture. */
    private readonly frames = new Map<string, Texture[]>();
    private flash = 0;
    private clock = 0;

    constructor(settings?: Settings<DefenseFieldConfig>, context?: ComponentContext) {
        super('DefenseField', DEFAULTS, settings, context);
        this.baseSprite.anchor.set(0.5);
        this.flowSprite.renderable = false;
        this.world.addChild(this.ground, this.boardSprite, this.waterSprite, this.waterMask, this.flowSprite, this.marks, this.baseSprite, this.range, this.padLayer, this.towerLayer, this.enemyLayer, this.beamLayer);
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
        for (const frames of this.frames.values()) for (const frame of frames) frame.destroy(false);
        this.frames.clear();
        this.waterTexture?.destroy(false);
        this.waterFilter?.destroy();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- parts

    private buildPads(): void {
        this.config.pads.forEach((p, i) => {
            const pad = this.make(BuildPad, { size: this.config.padSize, hitSize: this.config.hitSize, assets: { picture: this.config.assets.pad } });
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
        if (!this.config.marks) return;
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

    /** A picture of the kind (kept in shape inside a `size` square), or a drawn disc when the pack has none. */
    private figure(alias: string | undefined, size: number, index: number): { sprite: Sprite; shape: Graphics } {
        const sprite = new Sprite();
        sprite.anchor.set(0.5, this.config.standing ? FOOT : 0.5);
        const shape = new Graphics();
        const texture = this.textureOf(alias);
        if (texture) {
            this.fit(sprite, texture, size);
        } else {
            sprite.visible = false;
            shape.circle(0, 0, size * 0.4).fill(FALLBACK_COLORS[index % FALLBACK_COLORS.length]).stroke({ width: 3, color: 0x2a1f17 });
        }
        return { sprite, shape };
    }

    /** Show `texture` in a `size` square, keeping its shape (a mirrored sprite stays mirrored). */
    private fit(sprite: Sprite, texture: Texture, size: number): void {
        const flip = Math.sign(sprite.scale.x) || 1;
        sprite.texture = texture;
        const k = size / Math.max(texture.width, texture.height);
        sprite.scale.set(k * flip, k);
    }

    /** The frames of a walk-cycle picture, cut once. */
    private framesOf(sheet: DefenseSheet): Texture[] {
        let frames = this.frames.get(sheet.texture);
        if (frames) return frames;
        const texture = this.textureOf(sheet.texture);
        if (!texture) return [];
        const w = texture.frame.width / sheet.frames;
        frames = Array.from({ length: sheet.frames }, (_, i) => new Texture({ source: texture.source, frame: new Rectangle(texture.frame.x + i * w, texture.frame.y, w, texture.frame.height) }));
        this.frames.set(sheet.texture, frames);
        return frames;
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
            box.position.set(p.x, this.config.standing ? p.y : p.y - 4);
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
        for (const view of views) {
            const size = this.sizeOf(view.kind);
            let part = this.enemies.get(view.id);
            if (!part) {
                const motion = this.config.assets.motion[view.kind];
                const still = this.config.assets.enemies[view.kind] ?? motion?.front?.texture ?? motion?.side?.texture;
                const { sprite, shape } = this.figure(still, size, Math.max(0, kinds.indexOf(view.kind)));
                const meter = this.make(DurabilityMeter, { width: 40, height: 8, hideWhenFull: true });
                meter.position.set(-20, this.config.standing ? -size * FOOT - 10 : -size / 2 - 8);
                const box = new Container();
                box.addChild(sprite, shape, meter);
                this.enemyLayer.addChild(box);
                part = { id: view.id, kind: view.kind, box, sprite, shape, meter, x: view.x, y: view.y, dx: 0, dy: 1, slowed: false };
                this.enemies.set(view.id, part);
            }
            this.follow(part, view.x, view.y);
            part.box.position.set(view.x, view.y);
            this.tell(part.meter, 'setValue', view.ratio);
            part.slowed = view.slowed;
            part.sprite.tint = view.slowed ? 0x8fd6ff : 0xffffff;
            part.shape.tint = view.slowed ? 0x8fd6ff : 0xffffff;
        }
        this.enemyLayer.children.sort((a, b) => a.y - b.y);
        this.animate();
    }

    private sizeOf(kind: string): number {
        return this.config.enemySize * (this.config.enemyScale[kind] ?? 1);
    }

    /** Update the walking direction from the last move (smoothed, so a corner does not flicker). */
    private follow(part: EnemyPart, x: number, y: number): void {
        const mx = x - part.x;
        const my = y - part.y;
        part.x = x;
        part.y = y;
        const len = Math.hypot(mx, my);
        if (len < 1e-6) return;
        part.dx += (mx / len - part.dx) * TURN;
        part.dy += (my / len - part.dy) * TURN;
    }

    /** Walk cycles: the frame of the moment, facing the way the enemy goes; still pictures sway. */
    private animate(): void {
        for (const part of this.enemies.values()) {
            const size = this.sizeOf(part.kind);
            const motion = this.config.assets.motion[part.kind];
            const pace = part.slowed ? 0.6 : 1;
            const down = part.dy > Math.abs(part.dx) * 0.7;
            const sheet = motion ? (down ? motion.front ?? motion.side : motion.side ?? motion.front) : undefined;
            const frames = sheet ? this.framesOf(sheet) : [];
            const left = part.dx < -0.05;
            if (sheet && frames.length) {
                const frame = frames[Math.floor((this.clock / 1000) * sheet.fps * pace + part.id * 3) % frames.length];
                part.sprite.scale.x = Math.abs(part.sprite.scale.x) * (sheet === motion?.side && left ? -1 : 1);
                this.fit(part.sprite, frame, size);
                part.sprite.rotation = 0;
            } else {
                part.sprite.scale.x = Math.abs(part.sprite.scale.x) * (left ? -1 : 1);
                part.sprite.rotation = Math.sin((this.clock / 1000) * SWAY.speed * pace + part.id) * SWAY.angle;
            }
        }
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
        // standing pictures: from the top of the tower to the enemy's body
        if (this.config.standing) {
            from = { x: from.x, y: from.y - this.config.towerSize * 0.62 };
            to = { x: to.x, y: to.y - this.config.enemySize * 0.45 };
        }
        g.moveTo(from.x, from.y - 4).lineTo(to.x, to.y).stroke({ width: slowing ? 7 : 4, color, cap: 'round' });
        g.circle(to.x, to.y, slowing ? 16 : 10).fill({ color, alpha: 0.7 });
        this.beamLayer.addChild(g);
        this.beams.push({ g, life: BEAM_MS });
    }

    private tick(ticker: Ticker): void {
        this.clock += ticker.deltaMS;
        if (this.enemies.size) this.animate();
        if (this.waterSprite.visible && this.config.water.area) {
            this.flowOffset = (this.flowOffset + (this.config.water.speed * ticker.deltaMS) / 1000) % FLOW_TILE.height;
            this.flowSprite.y = this.config.water.area.y + this.flowOffset;
        }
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

    /** The running water over the board picture (see `water`). */
    private renderWater(board: Texture | null): void {
        const { water, assets, map } = this.config;
        const mask = this.textureOf(assets.water ?? undefined);
        const flow = this.textureOf(assets.flow ?? undefined);
        const area = water.area;
        const on = Boolean(board && area && mask && flow);
        this.waterSprite.visible = on;
        this.waterMask.visible = on;
        if (!on || !board || !area || !mask || !flow) return;
        // the stream's piece of the board picture, in the picture's own pixels
        const k = board.frame.width / map.width;
        this.waterTexture?.destroy(false);
        this.waterTexture = new Texture({ source: board.source, frame: new Rectangle(board.frame.x + area.x * k, board.frame.y + area.y * k, area.width * k, area.height * k) });
        this.waterSprite.texture = this.waterTexture;
        this.waterSprite.position.set(area.x, area.y);
        this.waterSprite.setSize(area.width, area.height);
        this.waterMask.texture = mask;
        this.waterMask.position.set(area.x, area.y);
        this.waterMask.setSize(area.width, area.height);
        this.waterSprite.mask = this.waterMask;
        flow.source.addressMode = 'repeat';
        this.flowSprite.texture = flow;
        this.flowSprite.setSize(FLOW_TILE.width, FLOW_TILE.height);
        this.flowSprite.position.set(area.x, area.y + this.flowOffset);
        this.waterFilter ??= new DisplacementFilter({ sprite: this.flowSprite, scale: water.strength });
        this.waterFilter.scale.set(water.strength, water.strength);
        this.waterSprite.filters = [this.waterFilter];
    }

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
        this.renderWater(texture);
        const baseTexture = this.textureOf(assets.base ?? undefined);
        this.baseSprite.position.set(base.x, base.y);
        if (baseTexture) {
            this.baseSprite.texture = baseTexture;
            this.baseSprite.setSize(baseSize, baseSize);
        }
        this.baseSprite.visible = Boolean(baseTexture);
        // Different signs: the entrance is a row of arrows pointing into the field, the base stands in a ring.
        const g = this.marks.clear();
        if (!this.config.marks) return;
        for (let i = 0; i < 3; i++) {
            const y = entry.y - 22 + i * 16;
            g.moveTo(entry.x - 16, y).lineTo(entry.x, y + 11).lineTo(entry.x + 16, y).stroke({ width: 6, color: theme.info, cap: 'round', join: 'round' });
        }
        g.circle(base.x, base.y, baseSize * 0.62).fill({ color: theme.accent, alpha: 0.25 }).stroke({ width: 5, color: theme.accent });
        if (!baseTexture) g.roundRect(base.x - 26, base.y - 26, 52, 52, 8).fill(theme.danger);
    }
}
