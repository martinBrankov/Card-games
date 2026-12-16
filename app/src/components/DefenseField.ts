import { Container, DisplacementFilter, Graphics, isWebGLSupported, Rectangle, Sprite, Texture, Ticker } from 'pixi.js';
import { BuildPad, DurabilityMeter, Label, type BuildPadStatus, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { DefenseRoad, type RoadSection } from './DefenseRoad';
import { DefenseWater, type WaterScene } from './DefenseWater';
import type { DefenseActors } from './DefenseActors';

export interface FieldAttack {
    source: string;
    target: string;
    from: DefensePoint;
    to: DefensePoint;
    style: 'spell' | 'throw' | 'volley' | 'smash' | 'melee' | 'bolt' | 'pulse' | 'hostile';
}

export interface DefensePoint {
    x: number;
    y: number;
}

export interface DefenseTowerView {
    /** Pad index the tower stands on. */
    pad: number;
    kind: string;
    /** 1 = as built (no badge); 2, 3… get a Roman numeral and a slightly bigger picture. */
    level?: number;
    /** Held by the enemy: the picture is dimmed and carries the enemy's sign; no garrison shown. */
    taken?: boolean;
    /** The part of the building left (0…1), shown as a meter when below 1; null / missing = it can not be broken. */
    building?: number | null;
    /** Soldiers in it now and at most (a plate at its foot); null / missing = no garrison. */
    soldiers?: { now: number; max: number } | null;
    /** A builder upgrades it: how far (0…1); null / missing = nobody works on it. */
    work?: number | null;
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
    /** It stands and hits (a breaker at a tower): the picture swings instead of walking. */
    acting?: boolean;
}

/** One of the player's people (a builder, a squad) walking on the map or working at a tower. */
export interface DefenseUnitView {
    pad?: number;
    id: number;
    kind: string;
    x: number;
    y: number;
    /** 0…1 of its hit points left. */
    ratio: number;
    /** At work (a builder at its tower): it bobs in place. */
    working: boolean;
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
    /** Enemy kind → a tint of its picture (a chief in gold); none when missing. */
    enemyTint: Record<string, number>;
    /** Size of one figure of the player's people, map units. */
    unitSize: number;
    /** Unit kind → how many figures stand for it (a squad shows three); 1 when missing. */
    unitCrowd: Record<string, number>;
    baseSize: number;
    /** Pictures stand on their point (a tower's foot on its pad, an enemy's feet on the route) instead of being centred on it. */
    standing: boolean;
    /** 3D troops with a reserve squad near this camp, or the legacy sprites when absent. */
    camp: DefensePoint | null;
    /** Draw the entrance arrows, the base ring and their captions (off when the map picture shows them). */
    marks: boolean;
    /**
     * Running water: `assets.water` (a picture of the water over `area`, map units, transparent where nothing may
     * move) is laid on the map and rippled by `assets.flow` (a tileable displacement map) scrolling down at `speed`
     * map units a second; `strength` = how far it moves, px. Off without an area or the two pictures.
     */
    water: {
        area: { x: number; y: number; width: number; height: number } | null;
        speed: number;
        strength: number;
        /** Optional flow paths and splash zones for each board, independent of the displacement map. */
        currents?: { portrait: WaterScene; wide: WaterScene };
    };
    verges?: { portrait: RoadSection[]; wide: RoadSection[] };
    texts: { entry: string; base: string };
    assets: {
        /** The map picture (asset alias); null = a plain drawn ground. */
        board: string | null;
        wideBoard?: string | null;
        roadside?: string | null;
        base: string | null;
        /** Tower kind → picture alias. */
        towers: Record<string, string>;
        /** Enemy kind → picture alias (a still picture; with `motion` it is not needed). */
        enemies: Record<string, string>;
        /** Enemy kind → walk cycles; kinds without one walk as a still picture that sways. */
        motion: Record<string, DefenseMotion>;
        /** Unit kind → picture alias of the player's people (a still picture that sways while it walks). */
        units: Record<string, string>;
        /** The enemy's sign on a tower it took (null = the tower is only dimmed). */
        taken: string | null;
        /** Picture of a build pad (null = drawn squares). */
        pad: string | null;
        /** The running water over `water.area`, and the map that moves it (see `water`). */
        water: string | null;
        flow: string | null;
    };
}

interface FieldViewport {
    width: number;
    height: number;
    scale: number;
    wide: boolean;
    project: (point: DefensePoint) => DefensePoint;
}

export interface DefenseFieldCommands {
    setViewport: FieldViewport;
    /** The status of every pad, in pad order. */
    setPads: BuildPadStatus[];
    setTowers: DefenseTowerView[];
    setEnemies: DefenseEnemyView[];
    setUnits: DefenseUnitView[];
    /** A reach circle around a pad (map units); null hides it. */
    showRange: { pad: number; radius: number; depth?: number } | null;
    /** A flash from a tower to its target; `hostile` = a tower the enemy took shoots at one of the player's people (red). */
    shoot: { from: DefensePoint; to: DefensePoint; kind: string; hostile?: boolean };
    /** An enemy's throw (a spear) at one of the player's people or at a tower's garrison. */
    strike: { from: DefensePoint; to: DefensePoint; target: 'unit' | 'tower' };
    /** A blow on the tower on this pad: it shakes, dust flies. */
    smash: number;
    /** The tower on this pad fell: a cloud of dust and stones. */
    fall: number;
    /** The base was hit: it flashes. */
    hitBase: void;
    dropGate: void;
    /** The keyboard cursor stands on this pad (null = nowhere). */
    setCursor: number | null;
    /** How fast the game runs (1, 2, 4…): walk cycles, sways and blows follow it. */
    setSpeed: number;
    freeze: boolean;
    attack: FieldAttack;
    casualty: string;
    resetActors: void;
}

export interface DefenseFieldOutput {
    /** A pad or the tower on it was tapped (its index). */
    tapPad: number;
    /** The pointer is over a pad or its tower (its index), or left (null). */
    pointPad: number | null;
    /** The map was tapped away from the pads and towers. */
    tapGround: void;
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
    enemyTint: {},
    unitSize: 48,
    unitCrowd: {},
    baseSize: 88,
    standing: false,
    camp: null,
    marks: true,
    water: { area: null, speed: 30, strength: 5 },
    texts: { entry: 'ВХОД', base: 'БАЗА' },
    assets: { board: null, base: null, towers: {}, enemies: {}, motion: {}, units: {}, taken: null, pad: null, water: null, flow: null },
};

const BEAM_MS = 160;
const SPEAR_MS = 240;
const FLASH_MS = 360;
const GATE_FALL_MS = 700;
const SHAKE_MS = 320;
const PUFF_MS = 520;
const FALL_MS = 900;
const FALLBACK_COLORS = [0xe0b552, 0x3fa7a0, 0xc65a3c, 0x7f6bd1];
const UNIT_COLORS = [0xb8322a, 0x9a6b2f];
/** Where a standing picture's point is: a little above its bottom edge (feet, the foot of a tower). */
const FOOT = 0.92;
/** How fast the walking direction follows the moves (0…1 per update). */
const TURN = 0.35;
/** A still picture sways this much while it walks (radians) and this often (per second). */
const SWAY = { angle: 0.07, speed: 9 };
/** A breaker at a tower swings its weapon: this much (radians), this often (per second). */
const SWING = { angle: 0.28, speed: 7 };
/** One tile of the flow map on the map (units): longer than wide, so the ripples run along the stream. */
const FLOW_TILE = { width: 70, height: 160 };
/** How much bigger a tower picture gets with each level above the first. */
const LEVEL_GROWTH = 0.07;
const LEVEL_NAMES = ['I', 'II', 'III', 'IV', 'V'];
/** Where the figures of a crowd stand, as parts of the unit size (the first one in front). */
const CROWD = [
    { x: 0, y: 0.12 },
    { x: -0.32, y: -0.04 },
    { x: 0.32, y: -0.04 },
];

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
    acting: boolean;
}

interface UnitPart {
    id: number;
    kind: string;
    box: Container;
    figures: Sprite[];
    shapes: Graphics;
    meter: DurabilityMeter;
    x: number;
    dx: number;
    working: boolean;
}

interface TowerPart {
    pad: number;
    kind: string;
    level: number;
    taken: boolean;
    /** At the pad's point; takes taps. */
    box: Container;
    /** The picture and its sign; shakes when hit. */
    body: Container;
    sprite: Sprite;
    shape: Graphics;
    banner: Sprite;
    meter: DurabilityMeter;
    work: Graphics;
    badge: Graphics;
    badgeText: Label;
    guard: Graphics;
    guardText: Label;
    shake: number;
    /** The last view drawn (to skip what did not change). */
    shown: string;
}

interface Fx {
    g: Graphics;
    life: number;
    total: number;
    /** Called every frame with the part of the life gone (0 → 1). */
    step?: (gone: number) => void;
}

/**
 * The battlefield of a tower-defense game: the map picture with the route, the build pads, the towers on
 * them (with their garrison, building meter, level and the enemy's sign when taken), the enemies walking along
 * the route (each with a durability meter), the player's people walking to the towers, the entrance and the
 * base, a reach circle, the flashes of the shots, thrown spears, blows on towers and falling towers. It draws
 * what it is told and reports taps on pads, towers and the ground; the game decides what a tap means. Works in
 * map units inside, scaled to `width`. Origin = top-left.
 */
export class DefenseField extends Component<DefenseFieldConfig, DefenseFieldCommands, DefenseFieldOutput> {
    private viewport?: FieldViewport;
    private activeRange: DefenseFieldCommands['showRange'] = null;
    private readonly world = new Container({ label: 'map' });
    private readonly ground = new Graphics();
    private readonly road = new DefenseRoad();
    private readonly boardSprite = new Sprite();
    /** The running water: its picture over the board, moved by the flow map. */
    private readonly currents = new DefenseWater();
    private readonly waterSprite = new Sprite();
    private readonly flowSprite = new Sprite();
    private waterFilter: DisplacementFilter | null = null;
    private flowOffset = 0;
    private readonly marks = new Graphics();
    private readonly baseSprite = new Sprite();
    private readonly range = new Graphics();
    /** Tappable tower overlays and meters. In 2D the sprites share this depth order too. */
    private readonly figures = new Container({ label: 'figures' });
    private readonly beamLayer = new Container({ label: 'shots' });
    private readonly padLayer = new Container({ label: 'pads' });
    private readonly pads: BuildPad[] = [];
    private readonly towers = new Map<number, TowerPart>();
    private readonly enemies = new Map<number, EnemyPart>();
    private readonly units = new Map<number, UnitPart>();
    private readonly fx: Fx[] = [];
    /** Cut frames of each walk-cycle picture. */
    private readonly frames = new Map<string, Texture[]>();
    private flash = 0;
    // Keep the collapse independent of transient effects, which are cleared on rotation.
    private gateFall: number | null = null;
    /** Animation time, ms: runs `speed` times as fast as real time. */
    private clock = 0;
    private speed = 1;
    private frozen = false;
    private actors?: DefenseActors;
    private readonly stage3d = new Sprite();
    private projectedFoes: DefenseEnemyView[] = [];
    private projectedCrew: DefenseUnitView[] = [];
    private foes: DefenseEnemyView[] = [];
    private crew: DefenseUnitView[] = [];
    private dirty = false;
    private drawing = false;

    constructor(settings?: Settings<DefenseFieldConfig>, context?: ComponentContext) {
        super('DefenseField', DEFAULTS, settings, context);
        this.baseSprite.anchor.set(0.5);
        this.flowSprite.renderable = false;
        this.world.addChild(
            this.ground,
            this.boardSprite,
            this.road,
            this.waterSprite,
            this.flowSprite,
            this.currents,
            this.marks,
            this.baseSprite,
            this.range,
            this.padLayer,
            this.figures,
            this.beamLayer,
        );
        this.addChild(this.world);
        if (this.config.camp && isWebGLSupported()) {
            this.world.addChildAt(this.stage3d, this.world.getChildIndex(this.figures));
            this.stage3d.eventMode = 'none';
            this.stage3d.visible = false;
            void import('./DefenseActors')
                .then(async ({ DefenseActors }) => {
                    if (this.destroyed) return;
                    const stage = new DefenseActors(this.config, () => {
                        this.dirty = true;
                    });
                    try {
                        await stage.towers.load();
                    } catch (error) {
                        stage.destroy();
                        throw error;
                    }
                    if (this.destroyed) {
                        stage.destroy();
                        return;
                    }
                    this.actors = stage;
                    // Pixi caches a sprite's local bounds unless the texture is dynamic.
                    // Recompute them whenever the Three canvas changes aspect on rotation.
                    const texture = Texture.from(this.actors.canvas, true);
                    texture.dynamic = true;
                    this.stage3d.texture = texture;
                    this.frameActors();
                    this.actors.canvas.addEventListener('webglcontextlost', this.restoreSprites);
                    this.dirty = true;
                })
                .catch(() => this.restoreSprites());
        }
        for (const ground of [this.ground, this.boardSprite]) {
            ground.eventMode = 'static';
            ground.on('pointertap', () => this.notify('tapGround'));
        }
        // Pictures that take no taps must be out of the hit test: under an interactive parent Pixi lets the topmost
        // picture under the finger swallow a tap (the water hid the map, a walking Celt or a shot hid a pad).
        for (const part of [this.waterSprite, this.flowSprite, this.marks, this.baseSprite, this.range, this.beamLayer]) part.eventMode = 'none';
        this.buildPads();
        this.buildCaptions();

        this.onCommand('setViewport', (view) => {
            this.viewport = view;
            this.render();
            for (const [i, pad] of this.pads.entries()) {
                const p = this.project(this.config.pads[i]);
                pad.position.set(p.x, p.y);
                const tower = this.towers.get(i);
                if (tower) {
                    tower.box.position.set(p.x, p.y);
                    this.fitTower(tower);
                }
            }
            this.setEnemies(this.foes);
            this.setUnits(this.crew);
            this.showRange(this.activeRange);
            for (const fx of this.fx.splice(0)) fx.g.destroy();
            this.frameActors();
        });
        this.onCommand('setPads', (statuses) => statuses.forEach((status, i) => this.pads[i] && this.tell(this.pads[i], 'setStatus', status)));
        this.onCommand('setTowers', (towers) => this.setTowers(towers));
        this.onCommand('setEnemies', (enemies) => {
            this.dirty ||= this.foes.length > 0 || enemies.length > 0;
            this.foes = enemies;
            this.setEnemies(enemies);
        });
        this.onCommand('setUnits', (units) => {
            this.dirty ||= this.crew.length > 0 || units.length > 0;
            this.crew = units;
            this.setUnits(units);
        });
        this.onCommand('freeze', (v) => {
            this.frozen = v;
        });
        this.onCommand('attack', (attack) => {
            const event = { ...attack, from: this.project(attack.from), to: this.project(attack.to) };
            if (event.style === 'spell') {
                const hostile = event.source.startsWith('e');
                const color = hostile ? 0xf570ff : 0x5deaff;
                const { x, y } = event.to;
                const ring = new Graphics();
                this.addFx(ring, 750, (t) => {
                    // The luminous ring spreads across the ground on impact.
                    const r = 66 * Math.max(0, (t - 0.38) / 0.62);
                    ring.clear().ellipse(x, y, r, r * 0.62).fill({ color, alpha: 0.24 * (1 - t) }).stroke({ color, width: 5, alpha: 1 - t });
                });
            }
            if (this.actors) {
                this.actors.attack(event);
                this.drawing = true;
            } else if (event.style === 'throw') {
                this.strike({ ...event, target: event.target === 'tower' ? 'tower' : 'unit' });
            } else if (event.style !== 'smash') {
                this.shoot({ ...event, kind: event.style, hostile: event.style === 'hostile' || event.source.startsWith('e'), walker: event.source !== 'tower' });
            }
        });
        this.onCommand('casualty', (key) => this.actors?.fall(key));
        this.onCommand('resetActors', () => {
            this.actors?.reset();
            this.flash = 0;
            this.gateFall = null;
            this.baseSprite.tint = 0xffffff;
            this.baseSprite.rotation = 0;
            this.baseSprite.alpha = 1;
            this.baseSprite.visible = !!this.config.assets.base;
            this.dirty = true;
            this.stage3d.visible = false;
            this.frozen = false;
            for (const fx of this.fx.splice(0)) fx.g.destroy();
        });
        this.onCommand('showRange', (range) => this.showRange(range));
        this.onCommand('shoot', (shot) => this.shoot({ ...shot, from: this.project(shot.from), to: this.project(shot.to) }));
        this.onCommand('strike', (strike) => this.strike({ ...strike, from: this.project(strike.from), to: this.project(strike.to) }));
        this.onCommand('smash', (pad) => this.smash(pad));
        this.onCommand('fall', (pad) => this.fall(pad));
        this.onCommand('hitBase', () => {
            this.flash = FLASH_MS;
            const p = this.project(this.config.base);
            this.dust(p.x, p.y - 20, 24, PUFF_MS, 4);
        });
        this.onCommand('dropGate', () => {
            const p = this.project(this.config.base);
            this.dust(p.x, p.y - 22, 72, 820, 12);
            this.gateFall ??= 0;
        });
        this.onCommand('setCursor', (cursor) => this.pads.forEach((pad, i) => this.tell(pad, 'setFocused', i === cursor)));
        this.onCommand('setSpeed', (speed) => {
            this.speed = Math.max(0.1, speed);
        });
        Ticker.shared.add(this.tick, this);
        this.render();
    }

    private project(p: DefensePoint) {
        return this.viewport?.project(p) ?? p;
    }

    private frameActors() {
        if (!this.actors) return;
        const { width, height } = this.viewport ?? this.config.map;
        const { camp, pads } = this.config;
        this.actors.resize(
            width,
            height,
            pads.map((p) => this.project(p)),
            camp ? this.project(camp) : null,
        );
        for (const part of this.towers.values()) this.placeTower(part);
        const canvas = this.actors.canvas;
        this.stage3d.texture.source.resize(canvas.width, canvas.height);
        this.stage3d.setSize(width, height);
        this.stage3d.visible = false;
        this.dirty = true;
    }

    get layoutWidth(): number {
        if (this.viewport) return this.viewport.width * this.viewport.scale;
        return this.config.width;
    }

    get layoutHeight(): number {
        if (this.viewport) return this.viewport.height * this.viewport.scale;
        return (this.config.width * this.config.map.height) / this.config.map.width;
    }

    /** Pixels per map unit. */
    get unit(): number {
        return this.viewport?.scale ?? this.config.width / this.config.map.width;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        for (const frames of this.frames.values()) for (const frame of frames) frame.destroy(false);
        this.frames.clear();
        this.waterFilter?.destroy();
        this.releaseActors();
        super.destroy(options);
    }

    private releaseActors() {
        if (!this.actors) return;
        this.actors.canvas.removeEventListener('webglcontextlost', this.restoreSprites);
        const texture = this.stage3d.texture;
        this.stage3d.texture = Texture.EMPTY;
        if (texture !== Texture.EMPTY) texture.destroy(true);
        this.actors.destroy();
        this.actors = undefined;
    }

    private readonly restoreSprites = () => {
        this.releaseActors();
        this.stage3d.visible = false;
        this.baseSprite.renderable = true;
        this.showFigures(true);
        this.sortWalkers();
        this.animate();
    };

    private showFigures(visible: boolean) {
        for (const tower of this.towers.values()) {
            tower.sprite.renderable = tower.shape.renderable = visible;
        }
        for (const part of this.enemies.values()) {
            part.sprite.renderable = part.shape.renderable = visible;
        }
        for (const part of this.units.values()) {
            for (const sprite of part.figures) sprite.renderable = visible;
            part.shapes.renderable = visible;
        }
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

    private textureOf(alias: string | undefined | null) {
        return alias ? this.context.assets.texture(alias) : null;
    }

    /** A picture of the kind (kept in shape inside a `size` square), or a drawn disc when the pack has none. */
    private figure(alias: string | undefined, size: number, index: number, colors = FALLBACK_COLORS): { sprite: Sprite; shape: Graphics } {
        const sprite = new Sprite();
        sprite.anchor.set(0.5, this.config.standing ? FOOT : 0.5);
        const shape = new Graphics();
        const texture = this.textureOf(alias);
        if (texture) {
            this.fit(sprite, texture, size);
        } else {
            sprite.visible = false;
            const y = this.config.standing ? -size * 0.4 : 0;
            shape
                .circle(0, y, size * 0.4)
                .fill(colors[index % colors.length])
                .stroke({ width: 3, color: 0x2a1f17 });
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
        frames = Array.from(
            { length: sheet.frames },
            (_, i) => new Texture({ source: texture.source, frame: new Rectangle(texture.frame.x + i * w, texture.frame.y, w, texture.frame.height) }),
        );
        this.frames.set(sheet.texture, frames);
        return frames;
    }

    // ---------------------------------------------------------------- towers

    private setTowers(views: DefenseTowerView[]): void {
        const standingOn = new Set(views.map((v) => v.pad));
        for (const [pad, part] of this.towers) {
            if (standingOn.has(pad) && views.find((v) => v.pad === pad)?.kind === part.kind) continue;
            part.box.destroy({ children: true });
            this.towers.delete(pad);
            this.actors?.towers.remove(pad);
            this.dirty = true;
        }
        for (const view of views) {
            if (!this.config.pads[view.pad]) continue;
            const part = this.towers.get(view.pad) ?? this.makeTower(view);
            this.updateTower(part, view);
        }
        this.sortWalkers();
    }

    private makeTower(view: DefenseTowerView): TowerPart {
        const p = this.project(this.config.pads[view.pad]);
        const kinds = Object.keys(this.config.assets.towers);
        const { sprite, shape } = this.figure(this.config.assets.towers[view.kind], this.config.towerSize, Math.max(0, kinds.indexOf(view.kind)));
        const banner = new Sprite();
        banner.anchor.set(0.5);
        banner.visible = false;
        const body = new Container();
        body.addChild(sprite, shape, banner);
        const meter = this.make(DurabilityMeter, { width: 50, height: 8, hideWhenFull: true });
        const work = new Graphics();
        const badge = new Graphics();
        const badgeText = this.make(Label, { texts: { text: '' }, size: 15, weight: '800', font: 'serif', anchorX: 0.5, anchorY: 0.5, color: 0x2b1a0a });
        const guard = new Graphics();
        const guardText = this.make(Label, { texts: { text: '' }, size: 17, weight: '800', font: 'serif', anchorX: 0, anchorY: 0.5, color: 0xf6ead0 });
        const box = new Container({ label: `tower:${view.pad}` });
        box.addChild(body, guard, guardText, meter, work, badge, badgeText);
        box.position.set(p.x, this.config.standing ? p.y : p.y - 4);
        box.eventMode = 'static';
        box.cursor = 'pointer';
        box.on('pointertap', () => this.notify('tapPad', view.pad));
        box.on('pointerover', () => this.notify('pointPad', view.pad));
        box.on('pointerout', () => this.notify('pointPad', null));
        this.figures.addChild(box);
        const part: TowerPart = { pad: view.pad, kind: view.kind, level: 0, taken: false, box, body, sprite, shape, banner, meter, work, badge, badgeText, guard, guardText, shake: 0, shown: '' };
        this.towers.set(view.pad, part);
        return part;
    }

    /** Size, sign, garrison plate, building meter, upgrade bar and level badge of a standing tower. */
    private updateTower(part: TowerPart, view: DefenseTowerView): void {
        const shown = JSON.stringify(view);
        if (part.shown === shown) return;
        part.shown = shown;
        const level = view.level ?? 1;
        const size = this.towerSize(level);
        const texture = this.textureOf(this.config.assets.towers[view.kind]);
        if (texture) this.fit(part.sprite, texture, size);
        const height = texture ? Math.abs(part.sprite.height) : size * 0.8;
        const width = texture ? Math.abs(part.sprite.width) : size * 0.8;
        const top = this.config.standing ? -height * FOOT : -height / 2;
        part.box.hitArea = new Rectangle(-width / 2, top, width, -top + 12);
        const taken = Boolean(view.taken);
        part.sprite.tint = taken ? 0x9c9188 : 0xffffff;
        part.shape.tint = part.sprite.tint;

        const banner = this.textureOf(this.config.assets.taken);
        part.banner.visible = taken && Boolean(banner);
        if (banner && taken) {
            this.fit(part.banner, banner, size * 0.36);
            part.banner.position.set(0, top + height * 0.42);
        }

        // the building: a meter over the top while damaged
        const building = view.building ?? null;
        if (building !== null) this.tell(part.meter, 'setValue', Math.max(0, Math.min(1, building)));
        part.meter.visible = building !== null && building < 1 && !taken;
        part.meter.position.set(-25, top - 14);

        // an upgrade in progress: a gold bar over the meter
        const g = part.work.clear();
        if (view.work !== null && view.work !== undefined) {
            const k = Math.max(0, Math.min(1, view.work));
            g.roundRect(-25, top - 26, 50, 8, 4).fill({ color: 0x1b140e, alpha: 0.85 });
            if (k > 0) g.roundRect(-24, top - 25, 48 * k, 6, 3).fill(0xf0c96e);
        }

        // the garrison: a dark plate at the foot with a shield and the number of soldiers
        const soldiers = view.soldiers ?? null;
        const showGuard = soldiers !== null && !taken;
        part.guard.visible = showGuard;
        part.guardText.visible = showGuard;
        if (showGuard) {
            const low = soldiers.now <= 1;
            this.tell(part.guardText, 'setText', String(soldiers.now));
            this.tell(part.guardText, 'setColor', low ? 0xff8a70 : 0xf6ead0);
            const w = 26 + part.guardText.width;
            const y = 14;
            const gg = part.guard.clear();
            gg.roundRect(-w / 2, y - 12, w, 24, 12)
                .fill({ color: 0x1b140e, alpha: 0.82 })
                .stroke({ width: 2, color: low ? 0xd9553f : 0xc9a24b });
            const sx = -w / 2 + 12;
            gg.roundRect(sx - 6, y - 8, 12, 16, 4)
                .fill(0xb8322a)
                .stroke({ width: 1.5, color: 0xf0c96e });
            gg.circle(sx, y, 2.4).fill(0xf0c96e);
            part.guardText.position.set(sx + 10, y);
        }

        // the level: a gold disc with a Roman numeral on the tower's shoulder (none at level 1)
        const b = part.badge.clear();
        const named = level > 1;
        part.badgeText.visible = named;
        if (named) {
            const x = -width / 2 + 10;
            const y = top + 22;
            b.circle(x, y, 14).fill(0xe0b552).stroke({ width: 2.5, color: 0x2b1a0a });
            this.tell(part.badgeText, 'setText', LEVEL_NAMES[level - 1] ?? String(level));
            this.tell(part.badgeText, 'setSize', level >= 3 ? 12 : 15);
            part.badgeText.position.set(x, y + 1);
        }
        if (part.level !== level || part.taken !== taken) {
            part.level = level;
            part.taken = taken;
            this.fitTower(part);
            this.placeTower(part);
        }
    }

    private towerSize(level: number) {
        return this.config.towerSize * (1 + LEVEL_GROWTH * (level - 1));
    }

    private fitTower(part: TowerPart) {
        // Leave space for the roof and upgrade bar at the upper edge in landscape.
        const height = this.towerSize(part.level) * FOOT + 26;
        part.box.scale.set(this.viewport?.wide ? Math.max(0.7, Math.min(1, (part.box.y - 2) / height)) : 1);
    }

    private placeTower(part: TowerPart) {
        const size = this.towerSize(part.level) * part.box.scale.y;
        this.actors?.placeTower(part.pad, part.kind, size, part.taken);
        this.dirty = true;
    }

    // ---------------------------------------------------------------- walkers

    private setEnemies(views: DefenseEnemyView[]): void {
        views = this.projectedFoes = views.map((v) => ({ ...v, ...this.project(v) }));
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
                const width = Math.min(40, Math.round(size * 0.72));
                const meter = this.make(DurabilityMeter, { width, height: 6, hideWhenFull: true });
                meter.position.set(-width / 2, this.config.standing ? -size * FOOT - 9 : -size / 2 - 8);
                const box = new Container();
                box.addChild(sprite, shape, meter);
                box.eventMode = 'none';
                this.figures.addChild(box);
                part = { id: view.id, kind: view.kind, box, sprite, shape, meter, x: view.x, y: view.y, dx: 0, dy: 1, slowed: false, acting: false };
                this.enemies.set(view.id, part);
            }
            this.follow(part, view.x, view.y);
            part.box.position.set(view.x, view.y);
            this.tell(part.meter, 'setValue', view.ratio);
            part.slowed = view.slowed;
            part.acting = Boolean(view.acting);
            const tint = view.slowed ? 0x8fd6ff : (this.config.enemyTint[view.kind] ?? 0xffffff);
            part.sprite.tint = tint;
            part.shape.tint = tint;
        }
        this.sortWalkers();
        this.animate();
    }

    private setUnits(views: DefenseUnitView[]): void {
        views = this.projectedCrew = views.map((v) => ({ ...v, ...this.project(v) }));
        const alive = new Set(views.map((v) => v.id));
        for (const [id, part] of this.units) {
            if (alive.has(id)) continue;
            part.box.destroy({ children: true });
            this.units.delete(id);
        }
        const kinds = Object.keys(this.config.assets.units);
        for (const view of views) {
            let part = this.units.get(view.id);
            if (!part) part = this.makeUnit(view, Math.max(0, kinds.indexOf(view.kind)));
            const mx = view.x - part.x;
            if (Math.abs(mx) > 1e-6) part.dx += (Math.sign(mx) - part.dx) * TURN;
            part.x = view.x;
            part.box.position.set(view.x, view.y);
            part.working = view.working;
            this.tell(part.meter, 'setValue', view.ratio);
        }
        this.sortWalkers();
        this.animate();
    }

    private makeUnit(view: DefenseUnitView, index: number): UnitPart {
        const size = view.kind === 'legatus' ? 60 : this.config.unitSize;
        const count = Math.max(1, Math.min(CROWD.length, this.config.unitCrowd[view.kind] ?? 1));
        const box = new Container();
        const figures: Sprite[] = [];
        const shapes = new Graphics();
        const texture = this.textureOf(this.config.assets.units[view.kind]);
        // the back ones first, so the front one covers them
        for (const spot of CROWD.slice(0, count).reverse()) {
            const x = count > 1 ? spot.x * size : 0;
            const y = count > 1 ? spot.y * size : 0;
            if (texture) {
                const sprite = new Sprite();
                sprite.anchor.set(0.5, this.config.standing ? FOOT : 0.5);
                this.fit(sprite, texture, size);
                sprite.position.set(x, y);
                figures.push(sprite);
                box.addChild(sprite);
            } else {
                shapes
                    .circle(x, y - (this.config.standing ? size * 0.4 : 0), size * 0.34)
                    .fill(UNIT_COLORS[index % UNIT_COLORS.length])
                    .stroke({ width: 3, color: 0x2a1f17 });
            }
        }
        box.addChild(shapes);
        const meter = this.make(DurabilityMeter, { width: 32, height: 6, hideWhenFull: true });
        meter.position.set(-16, this.config.standing ? -size * FOOT - 10 : -size / 2 - 8);
        box.addChild(meter);
        box.eventMode = 'none';
        this.figures.addChild(box);
        const part: UnitPart = { id: view.id, kind: view.kind, box, figures, shapes, meter, x: view.x, dx: 0, working: view.working };
        this.units.set(view.id, part);
        return part;
    }

    private sortWalkers(): void {
        // The fallback pictures need the same ground order. Use Pixi's sort to
        // invalidate its cached drawing instructions when two figures cross.
        if (!this.actors) {
            for (const box of this.figures.children) box.zIndex = box.y;
            this.figures.sortChildren();
        }
        // Labels are in Pixi, outside the 3D depth buffer. Never draw a hidden
        // unit's meter through stone, or a garrison plate over a passing soldier.
        const walkers = [...this.enemies.values(), ...this.units.values()];
        for (const walker of walkers) walker.meter.renderable = true;
        for (const tower of this.towers.values()) {
            const size = this.towerSize(tower.level) * tower.box.scale.y;
            let clear = true;
            for (const { box, meter } of walkers) {
                const dx = Math.abs(box.x - tower.box.x);
                const dy = box.y - tower.box.y;
                if (dy < 0) {
                    if (dx < size * 0.3 - meter.x && dy + meter.y + 6 > -size * FOOT) meter.renderable = false;
                } else if (dx < 35 && dy + meter.y < 26) clear = false;
            }
            tower.guard.renderable = tower.guardText.renderable = clear;
        }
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

    /** Walk cycles: the frame of the moment, facing the way the enemy goes; still pictures sway; a breaker at work swings; the player's people sway or bob. */
    private animate(): void {
        if (this.actors) return;
        const t = this.clock / 1000;
        for (const part of this.enemies.values()) {
            const size = this.sizeOf(part.kind);
            const motion = this.config.assets.motion[part.kind];
            const pace = part.slowed ? 0.6 : 1;
            const down = part.dy > Math.abs(part.dx) * 0.7;
            const sheet = part.acting ? undefined : motion ? (down ? (motion.front ?? motion.side) : (motion.side ?? motion.front)) : undefined;
            const frames = sheet ? this.framesOf(sheet) : [];
            const left = part.dx < -0.05;
            if (sheet && frames.length) {
                const frame = frames[Math.floor(t * sheet.fps * pace + part.id * 3) % frames.length];
                part.sprite.scale.x = Math.abs(part.sprite.scale.x) * (sheet === motion?.side && left ? -1 : 1);
                this.fit(part.sprite, frame, size);
                part.sprite.rotation = 0;
            } else if (part.acting) {
                // a blow: a quick lean forward, a slow pull back
                const phase = (t * SWING.speed * 0.5 + part.id * 0.3) % 1;
                part.sprite.rotation = (phase < 0.25 ? phase / 0.25 : 1 - (phase - 0.25) / 0.75) * SWING.angle * (left ? -1 : 1);
            } else {
                part.sprite.scale.x = Math.abs(part.sprite.scale.x) * (left ? -1 : 1);
                part.sprite.rotation = Math.sin(t * SWAY.speed * pace + part.id) * SWAY.angle;
            }
        }
        for (const part of this.units.values()) {
            const left = part.dx < -0.05;
            part.figures.forEach((sprite, i) => {
                sprite.scale.x = Math.abs(sprite.scale.x) * (left ? -1 : 1);
                if (part.working) {
                    sprite.rotation = 0;
                    sprite.pivot.y = (Math.abs(Math.sin(t * 8 + i)) * 6) / Math.abs(sprite.scale.y || 1);
                } else {
                    sprite.pivot.y = 0;
                    sprite.rotation = Math.sin(t * SWAY.speed + part.id + i * 1.7) * SWAY.angle;
                }
            });
        }
    }

    // ---------------------------------------------------------------- effects

    private showRange(range: { pad: number; radius: number; depth?: number } | null): void {
        this.activeRange = range;
        const g = this.range.clear();
        const p = range ? this.config.pads[range.pad] : null;
        if (!range || !p) return;
        const theme = this.context.theme;
        const centre = this.project(p);
        const ry = range.radius * (range.depth ?? 1);
        g.ellipse(centre.x, centre.y, range.radius, ry).fill({ color: 0x37e8cb, alpha: 0.14 }).stroke({ width: 6, color: 0x143635, alpha: 0.66 });
        g.ellipse(centre.x, centre.y, range.radius, ry).stroke({ width: 2.8, color: theme.text, alpha: 0.96 });
    }

    private addFx(g: Graphics, total: number, step?: (gone: number) => void): void {
        this.beamLayer.addChild(g);
        this.fx.push({ g, life: total, total, step });
    }

    private shoot({ from, to, kind, hostile, walker }: { from: DefensePoint; to: DefensePoint; kind: string; hostile?: boolean; walker?: boolean }): void {
        const slowing = !hostile && Object.keys(this.config.assets.towers).indexOf(kind) === 1;
        const color = hostile ? 0xff5a3c : slowing ? 0x6fd6ff : 0xffe08a;
        const g = new Graphics();
        // standing pictures: from the top of the tower to the target's body
        if (this.config.standing) {
            const height = walker ? (hostile ? this.config.enemySize : this.config.unitSize) * 0.5 : this.config.towerSize * 0.62;
            from = { x: from.x, y: from.y - height };
            to = { x: to.x, y: to.y - (hostile ? this.config.unitSize * 0.5 : this.config.enemySize * 0.45) };
        }
        g.moveTo(from.x, from.y - 4)
            .lineTo(to.x, to.y)
            .stroke({ width: slowing ? 7 : 4, color, cap: 'round' });
        g.circle(to.x, to.y, slowing ? 16 : 10).fill({ color, alpha: 0.7 });
        this.addFx(g, BEAM_MS);
    }

    /** A spear: a dark shaft with a bright point flying from the enemy to its target, then gone. */
    private strike({ from, to, target }: { from: DefensePoint; to: DefensePoint; target: 'unit' | 'tower' }): void {
        if (this.config.standing) {
            from = { x: from.x, y: from.y - this.config.enemySize * 0.55 };
            to = { x: to.x, y: to.y - (target === 'tower' ? this.config.towerSize * 0.45 : this.config.unitSize * 0.5) };
        }
        const g = new Graphics();
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        this.addFx(g, SPEAR_MS, (gone) => {
            const k = Math.min(1, gone * 1.6);
            const tip = { x: from.x + dx * k, y: from.y + dy * k - Math.sin(k * Math.PI) * len * 0.12 };
            g.clear();
            g.moveTo(tip.x - ux * 26, tip.y - uy * 26)
                .lineTo(tip.x, tip.y)
                .stroke({ width: 3, color: 0x4a2c14, cap: 'round' });
            g.moveTo(tip.x - ux * 7, tip.y - uy * 7)
                .lineTo(tip.x, tip.y)
                .stroke({ width: 4, color: 0xe8e2d4, cap: 'round' });
            if (k >= 1) g.circle(to.x, to.y, 9).fill({ color: 0xd9553f, alpha: 0.6 * (1 - gone) });
        });
    }

    /** A blow on a tower: it shakes and a puff of dust flies from its foot. */
    private smash(pad: number): void {
        const part = this.towers.get(pad);
        if (!this.config.pads[pad]) return;
        const p = this.project(this.config.pads[pad]);
        if (part) part.shake = SHAKE_MS;
        this.dust(p.x, p.y - 10, 26, PUFF_MS, 4);
    }

    /** A tower fell: a big cloud of dust and stones. */
    private fall(pad: number): void {
        if (!this.config.pads[pad]) return;
        const p = this.project(this.config.pads[pad]);
        this.dust(p.x, p.y - this.config.towerSize * 0.3, this.config.towerSize * 0.55, FALL_MS, 9);
    }

    private dust(x: number, y: number, radius: number, ms: number, stones: number): void {
        const g = new Graphics();
        const seeds = Array.from({ length: stones }, (_, i) => ({ a: (i / stones) * Math.PI * 2 + 0.4, r: 0.6 + ((i * 37) % 10) / 20 }));
        this.addFx(g, ms, (gone) => {
            g.clear();
            const k = 0.35 + gone * 0.9;
            g.circle(x, y, radius * k).fill({ color: 0xd8c8a8, alpha: 0.55 * (1 - gone) });
            g.circle(x - radius * 0.4 * k, y + 4, radius * 0.7 * k).fill({ color: 0xbfae8c, alpha: 0.5 * (1 - gone) });
            g.circle(x + radius * 0.45 * k, y + 2, radius * 0.6 * k).fill({ color: 0xcdbd9a, alpha: 0.5 * (1 - gone) });
            for (const s of seeds) {
                const d = radius * (0.4 + gone * 1.1) * s.r;
                g.rect(x + Math.cos(s.a) * d - 3, y + Math.sin(s.a) * d * 0.6 - 3 + gone * gone * 30, 6, 6).fill({ color: 0x7a6a55, alpha: 1 - gone });
            }
        });
    }

    private tick(ticker: Ticker): void {
        if (this.frozen) return;
        if (this.flash > 0) {
            this.flash = Math.max(0, this.flash - ticker.deltaMS);
            this.baseSprite.tint = this.flash > 0 && Math.floor(this.flash / 90) % 2 === 0 ? 0xff6a55 : 0xffffff;
            this.drawing = true;
        }
        if (this.gateFall !== null && this.gateFall < 1) {
            this.gateFall = Math.min(1, this.gateFall + ticker.deltaMS / GATE_FALL_MS);
            const drop = this.gateFall ** 2;
            this.baseSprite.rotation = drop * 0.46;
            this.baseSprite.alpha = 1 - drop;
            if (this.gateFall === 1) this.baseSprite.visible = false;
            this.drawing = true;
        }
        if (this.actors && (this.dirty || this.drawing)) {
            try {
                if (this.dirty) {
                    this.actors.sync(this.projectedFoes, this.projectedCrew);
                    this.showFigures(false);
                    this.dirty = false;
                }
                if (this.config.assets.base) {
                    this.baseSprite.renderable = !this.actors.placeGate(this.project(this.config.base), this.gateFall ?? 0, this.baseSprite.tint);
                }
                this.drawing = this.actors.draw(Math.min(0.15, ticker.deltaMS * 0.001 * this.speed));
                this.stage3d.visible = true;
                this.stage3d.texture.source.update();
            } catch {
                this.restoreSprites();
            }
        }
        this.clock += ticker.deltaMS * this.speed;
        if (this.enemies.size || this.units.size) this.animate();
        this.road.breeze(ticker.deltaMS * 0.001);
        this.currents.advance(ticker.deltaMS * 0.001);
        if (this.waterSprite.visible && this.config.water.area) {
            this.flowOffset = (this.flowOffset + (this.config.water.speed * ticker.deltaMS) / 1000) % FLOW_TILE.height;
            this.flowSprite.y = this.waterSprite.y + this.flowOffset;
        }
        for (const part of this.towers.values()) {
            if (part.shake <= 0) continue;
            part.shake = Math.max(0, part.shake - ticker.deltaMS);
            part.body.x = Math.sin(this.clock * 0.09) * 5 * (part.shake / SHAKE_MS);
            this.actors?.towers.shake(part.pad, part.body.x);
            this.drawing = true;
        }
        for (let i = this.fx.length - 1; i >= 0; i--) {
            const fx = this.fx[i];
            fx.life -= ticker.deltaMS;
            const gone = 1 - Math.max(0, fx.life / fx.total);
            if (fx.step) fx.step(gone);
            else fx.g.alpha = 1 - gone;
            if (fx.life <= 0) {
                fx.g.destroy();
                this.fx.splice(i, 1);
            }
        }
    }

    // ---------------------------------------------------------------- drawing

    /** The running water over the board picture (see `water`). */
    private renderWater(board: Texture | null): void {
        const { water, assets } = this.config;
        const picture = this.textureOf(assets.water);
        const flow = this.textureOf(assets.flow);
        const area = water.area;
        const on = Boolean(board && area && picture && flow && isWebGLSupported());
        this.waterSprite.visible = on;
        if (!on || !area || !picture || !flow) return;
        // the water's own picture (its edges fade out, so a ripple shows the still board under it, never a bank)
        this.waterSprite.texture = picture;
        this.waterSprite.position.set(area.x, area.y);
        this.waterSprite.setSize(area.width, area.height);
        flow.source.addressMode = 'repeat';
        this.flowSprite.texture = flow;
        this.flowSprite.setSize(FLOW_TILE.width, FLOW_TILE.height);
        this.flowSprite.position.set(area.x, area.y + this.flowOffset);
        this.waterFilter ??= new DisplacementFilter({ sprite: this.flowSprite, scale: water.strength });
        this.waterFilter.scale.set(water.strength, water.strength);
        this.waterSprite.filters = [this.waterFilter];
    }

    protected render(): void {
        const { assets, entry, base, baseSize } = this.config;
        const map = this.viewport ?? this.config.map;
        this.world.scale.set(this.unit);
        const theme = this.context.theme;
        const texture = this.textureOf(this.viewport?.wide ? assets.wideBoard : assets.board);
        this.boardSprite.visible = Boolean(texture);
        this.ground.clear();
        if (texture) {
            this.boardSprite.texture = texture;
            this.boardSprite.setSize(map.width, map.height);
        } else {
            this.ground.roundRect(0, 0, map.width, map.height, 24).fill(0xd9a877).stroke({ width: 6, color: 0x3a2b1f });
        }
        const verges = this.config.verges;
        this.road.fit(texture, this.textureOf(assets.roadside), this.viewport?.wide ? verges?.wide : verges?.portrait, map.width, map.height);
        this.renderWater(this.viewport?.wide ? null : texture);
        const currents = this.config.water.currents;
        this.currents.fit(texture, this.viewport?.wide ? currents?.wide : currents?.portrait, map.width, map.height);
        if (this.config.water.area && this.waterSprite.visible) {
            const sx = map.width / this.config.map.width,
                sy = map.height / this.config.map.height;
            const a = this.config.water.area;
            this.waterSprite.position.set(a.x * sx, a.y * sy);
            this.waterSprite.setSize(a.width * sx, a.height * sy);
            this.flowSprite.x = a.x * sx;
        }
        const baseTexture = this.textureOf(assets.base);
        const at = this.project(base);
        this.baseSprite.anchor.set(0.5, this.config.standing ? 0.9 : 0.5);
        this.baseSprite.position.set(at.x, at.y);
        if (baseTexture) {
            this.baseSprite.texture = baseTexture;
            this.baseSprite.setSize(baseSize, baseSize * baseTexture.height / baseTexture.width);
        }
        this.baseSprite.visible = Boolean(baseTexture) && this.gateFall !== 1;
        // Different signs: the entrance is a row of arrows pointing into the field, the base stands in a ring.
        const g = this.marks.clear();
        if (!this.config.marks) return;
        for (let i = 0; i < 3; i++) {
            const y = entry.y - 22 + i * 16;
            g.moveTo(entry.x - 16, y)
                .lineTo(entry.x, y + 11)
                .lineTo(entry.x + 16, y)
                .stroke({ width: 6, color: theme.info, cap: 'round', join: 'round' });
        }
        g.circle(base.x, base.y, baseSize * 0.62)
            .fill({ color: theme.accent, alpha: 0.25 })
            .stroke({ width: 5, color: theme.accent });
        if (!baseTexture) g.roundRect(base.x - 26, base.y - 26, 52, 52, 8).fill(theme.danger);
    }
}
