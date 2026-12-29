import { playable } from './RabbitScenery';
import { TRAIL_PLANES, TRAIL_SUPPORTS, WORLDS } from './RabbitRegions';
import { RabbitReef } from './RabbitReef';
import { RabbitMap } from './RabbitMap';
import { atmosphere } from './RabbitAtmosphere';
import { Container, FillGradient, Graphics, Rectangle, Sprite, Text, Texture, type FederatedPointerEvent } from 'pixi.js';
import { afterFirstScreen, paintFrom, pictureReady, sceneNeeds, type Settings } from '../elements';
import { GlassPanes } from '../elements/base/glass';
import { Component, type ComponentContext } from './base/Component';
import { fontFamily } from '../elements/base/theme';
import { fadeHint, shadeHint } from './base/hint';
import type { RabbitHero } from './RabbitHero';

import { RabbitKit, RABBIT_KIT, PORTALS, WEAPONS, type RabbitGear, type RabbitWeapon } from './RabbitKit';
import { RabbitRewards } from './RabbitRewards';
import type { RabbitEnemies } from './RabbitEnemies';

const TREASURES = ['key', 'acorn', 'feather', 'moon', 'sun'] as const;
export interface RabbitPad {
    x: number;
    h: number;
    w: number;
}
export interface RabbitItem {
    kind: 'chest' | 'tank' | 'carrot' | 'gem' | 'heart' | 'coin' | typeof TREASURES[number];
    x: number;
    h: number;
    taken: boolean;
    underwater?: boolean;
    openedAt?: number;
}
export interface RabbitFoe {
    x: number;
    h: number;
    fly: boolean;
    /** It walks to the left. */
    left: boolean;
    beaten: boolean;
    defeatedAt?: number;
    repel?: { time: number; dir: number };
}
/** One frame of the run. Lengths in world points, heights above the ground. */
export interface RabbitRun extends RabbitGear {
    phase: 'playing' | 'pause' | 'won' | 'lost';
    time: number;
    x: number;
    h: number;
    vx: number;
    vy: number;
    facing: number;
    standing: number | null;
    hearts: number;
    end: number;
    level: number;
    room: number;
    pads: RabbitPad[];
    doors: number[];
    relics: number[];
    /** At 0.5 the light covers the screen and the room changes. */
    passage?: { to: number | 'finish'; progress: number };
    coins: number;
    crouching: boolean;
    carrots: number;
    gems: number;
    kills: number;
    totals: { carrots: number; gems: number; kills: number; end: number };
    refill: RabbitGear['ammo'];
    /** Seconds left: it cannot be hurt; its hit is still going. */
    safe: number;
    hurt: number;
    hit: number;
    items: RabbitItem[];
    foes: RabbitFoe[];
}
export interface RabbitTexts {
    /** The keyboard's keys, shown for a while on a computer. */
    keys: string;
    enter: string;
    missing: string;
    open: string;
    level: string;
    rooms: string[];
    stages: string[];
}

const TRAILS = [
    { sky: 'ember', ledge: 'emberLedge', rock: 0x321321, light: 0xff932b, rim: 14 },
    { sky: 'moss', ledge: 'mossLedge', rock: 0x1b332d, light: 0xf0ff89, rim: 25 },
    { sky: 'frost', ledge: 'frostLedge', rock: 0x16416a, light: 0xffffff, rim: 15 },
    { sky: 'shade', ledge: 'shadeLedge', rock: 0x211638, light: 0xcdaaff, rim: 14 },
    { sky: 'scarab', ledge: 'scarabLedge', rock: 0x59322b, light: 0xffe399, rim: 15 },
] as const;
const REGIONS = [
    {sky:'amber',ledge:'amberShelf',rock:0x49271c,rim:12,tint:0xff9d46,light:'#ffec82'},
    {sky:'glacier',ledge:'glacierShelf',rock:0x133755,rim:10,tint:0x99dbff,light:'#e6ffff'},
    {sky:'lagoon',ledge:'lagoonShelf',rock:0x144858,rim:18,tint:0xaaffcf,light:'#fff7ac'},
    {sky:'tempest',ledge:'tempestShelf',rock:0x221730,rim:10,tint:0xb78de8,light:'#ffda95'},
] as const;
const ART = ['forest', 'ground', 'ledge', 'tree', 'bush', 'carrot', 'gem', 'heart', 'ogre', 'bat', 'gate', 'door', 'coin', ...TREASURES, 'magic', ...RABBIT_KIT,
    ...TRAILS.flatMap(trail => [trail.sky, trail.ledge])] as const;
type Art = (typeof ART)[number];

export interface RabbitViewConfig {
    texts: RabbitTexts;
    /** The address of the 3D rabbit's files (`host.packUrl`); '' = the drawn one. */
    models: string;
    /** Where the gate stands. */
    end: number;
    pads: RabbitPad[];
    /** Most hearts. */
    hearts: number;
    castSeconds: number;
    assets: Partial<Record<Art, string | null>>;
}
export interface RabbitViewCommands {
    resize: { width: number; height: number; topInset?: number };
    frame: RabbitRun;
    revival: number;
}
export interface RabbitViewOutput {
    /** What is held now: the direction (-1, 0, 1) and the hit button. */
    hold: { dir: number; hit: boolean; down: boolean; up: boolean };
    press: 'inspect' | 'start' | 'jump' | 'drop' | 'hit' | 'bag' | RabbitWeapon;
    /** The pause key; also the keyboard's answer to an open dialog. */
    pause: void;
    choose: number;
}

const DEFAULTS: RabbitViewConfig = {
    texts: { keys: '', enter: '', missing: '', open: '', level: '', rooms: [], stages: [] },
    models: '',
    end: 1000,
    pads: [],
    hearts: 2,
    castSeconds: 0.21,
    assets: Object.fromEntries(ART.map((name) => [name, null])) as Record<Art, null>,
};

/** Flat colours in place of missing pictures. */
const FLAT: Partial<Record<Art, number>> = {
    coin: 0xffce33, key: 0xff5348, acorn: 0x82fb72, feather: 0x5bcaff, moon: 0xb081ff, sun: 0xffb534, door: 0x328377,
    forest: 0x98dfed, ground: 0x6d8f3a, ledge: 0x7c9b45, tree: 0x3f7d53, bush: 0x4d8f4f, carrot: 0xff8a2a, gem: 0x49d6ff, heart: 0xff4b56, ogre: 0x7a3f9b, bat: 0xb3283a, gate: 0x8a5a33,
};
const SPARK = { ...FLAT, chest: 0xffd98a, carrot: 0xffcb32, gem: 0x71ffff, heart: 0xff7a86 };
const FACE = 0x19181c;
const GOLD = 0xffd98a;
/** The ground stands this far down the screen. */
const GROUND_AT = 0.76;
const PANEL_W = 336;
const PANEL_H = 42;

type Key = 'left' | 'right' | 'drop' | 'hit' | 'jump';
interface Pad {
    key: Key;
    x: number;
    y: number;
    r: number;
}
interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    colour: number;
}
const KEYS: Record<string, Key> = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
    ArrowDown: 'drop', KeyS: 'drop', KeyX: 'hit', KeyF: 'hit',
};
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/**
 * „Супер Заек“ on the screen: a sunny forest in layers that drift at their own speeds, ledges, carrots, crystals,
 * enemies and a 3D rabbit between them; above, a plate with the hearts and the way to the gate; below, the buttons for
 * the fingers (they answer to a mouse too). It draws the run it is given and says what is held and pressed; the rules are the game's.
 */
export class RabbitView extends Component<RabbitViewConfig, RabbitViewCommands, RabbitViewOutput> {
    private models?: Promise<void>;
    private readonly scenery = this.addChild(new Container());
    private readonly far = this.scenery.addChild(new Container());
    private readonly trees = this.scenery.addChild(new Container());
    private readonly world = this.scenery.addChild(new Container());
    private readonly near = this.scenery.addChild(new Container());
    private readonly motes = this.scenery.addChild(new Graphics());
    private readonly sky: Sprite;
    private readonly horizon = new Sprite();
    private landscape: Texture = Texture.WHITE;
    private portrait: Texture = Texture.WHITE;
    private readonly gorge: Sprite;
    private readonly itemsLayer: Container;
    private readonly foesLayer: Container;
    private readonly shadow: Graphics;
    private readonly shallows = new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: [
            { offset: 0, color: 'rgba(77, 233, 241, .47)' },
            { offset: .36, color: 'rgba(35, 182, 198, .22)' },
            { offset: 1, color: 'rgba(27, 154, 185, 0)' },
        ],
    });
    private readonly shade = new FillGradient({
        type: 'radial', textureSpace: 'local',
        center: { x: 0.5, y: 0.5 }, outerCenter: { x: 0.5, y: 0.5 },
        innerRadius: 0, outerRadius: 0.5,
        colorStops: [
            { offset: 0, color: 'rgba(32, 19, 28, 0.33)' },
            { offset: 0.32, color: 'rgba(32, 19, 28, 0.23)' },
            { offset: 0.66, color: 'rgba(32, 19, 28, 0.065)' },
            { offset: 1, color: 'rgba(32, 19, 28, 0)' },
        ],
    });
    private readonly actor: Container;
    private readonly standIn: Graphics;
    private readonly blows: Graphics;
    private readonly spell: Sprite;
    private readonly panes = this.addChild(new GlassPanes(this.frost));
    private readonly hud = this.addChild(new Graphics());
    private readonly hearts: Sprite[] = [];
    private readonly leaves: Graphics[] = [];
    private readonly oaks: Container;
    private readonly blends = new Map<string, Texture>();
    private readonly weather = new Graphics();
    private readonly help = this.addChild(new Container());
    private hero?: RabbitHero;
    private enemies?: RabbitEnemies;
    private readonly terrain: Container;
    private coralChest?: Sprite;
    private readonly doors: Container[] = [];
    private readonly kit: RabbitKit;
    private readonly mapView: RabbitMap;
    private readonly rewards: RabbitRewards;
    controlsShade: { color: number; alpha: number } | null = null;
    private readonly goal: Text;
    private readonly hint: Text;
    private gate!: Sprite;
    private run?: RabbitRun;
    private readonly sparks: Spark[] = [];
    private readonly keys = new Set<Key>();
    private readonly fingers = new Map<number, Key>();
    private touch = false;
    private modelsAsked = false;
    private readonly keysWidth: number;
    private pads: Pad[] = [];
    private readonly aquatic: RabbitReef;
    private camera = 0;
    private lift = 0;
    private w = 1;
    private h = 1;
    private topInset = 0;

    constructor(settings?: Settings<RabbitViewConfig>, context?: ComponentContext) {
        super('RabbitView', DEFAULTS, settings, context);
        this.sky = this.picture(this.far, 'forest', 0, 0, 1);
        this.far.addChild(this.horizon);
        this.horizon.anchor.set(.5, 1);
        this.gorge = this.picture(this.far, 'gorge', 0, 0, 1);
        this.far.addChild(this.weather);
        this.oaks = this.world.addChild(new Container());
        for (let i = 0; i < 13; i++) {
            const leaf = this.scenery.addChild(new Graphics());
            leaf.moveTo(-12, 0).quadraticCurveTo(-3, -13, 13, -2).quadraticCurveTo(3, 10, -12, 0)
                .fill([0xfeb632, 0xb5dc39, 0xf18722][i % 3]).stroke({ color: 0x684b18, width: 0.8 });
            leaf.moveTo(-15, 2).quadraticCurveTo(-5, -2, 8, -2).stroke({color: 0xffea89, width: 1.5});
            leaf.scale.x = 0.53 + 0.17 * (i % 4);
            this.leaves.push(leaf);
        }
        this.terrain = this.world.addChild(new Container());
        this.aquatic = this.world.addChild(new RabbitReef(key => this.loadedTexture(this.config.assets[key]) ?? Texture.WHITE));
        this.itemsLayer = this.world.addChild(new Container());
        this.foesLayer = this.world.addChild(new Container());
        this.shadow = this.world.addChild(new Graphics().ellipse(0, 0, 59, 15).fill(this.shade));
        const rigging = this.world.addChild(new Container());
        this.actor = this.world.addChild(new Container());
        this.standIn = this.actor.addChild(drawnRabbit());
        this.spell = this.picture(this.world, 'magic', 0, 0, 140);
        this.spell.anchor.set(0, 0.5);
        this.spell.visible = false;
        this.blows = this.world.addChild(new Graphics());

        for (let i = 0; i < this.config.hearts; i++) this.hearts.push(this.picture(this, 'heart', 0, 0, 24));
        const count = () => {
            const text = this.addChild(new Text({ style: { fontFamily: fontFamily(this.context.theme, 'ui'), fontSize: 17, fontWeight: '900', fill: 0xffffff } }));
            text.anchor.set(0, 0.5);
            return text;
        };
        this.goal = count();
        this.hint = count();
        this.hint.anchor.set(0.5);
        this.kit = new RabbitKit(this.world, rigging, this, key => this.loadedTexture(this.config.assets[key] ?? null) ?? Texture.WHITE);
        this.rewards = this.addChild(new RabbitRewards());
        const art = (key: Art) => this.loadedTexture(this.config.assets[key] ?? null) ?? Texture.WHITE;
        this.mapView = this.addChild(new RabbitMap(art('dormant'), art('goldenLeaves'), TREASURES.map(art), this.config.texts.stages, REGIONS.map(r => art(r.sky))));
        this.rewards.eventMode = 'none';
        const shade = this.help.addChild(new Graphics());
        const keys = this.help.addChild(new Text({ text: this.config.texts.keys, style: { fontFamily: fontFamily(this.context.theme, 'ui'), fontSize: 15, fontWeight: '900', fill: 0xffffff } }));
        keys.anchor.set(0.5);
        shadeHint(shade, 0, 0, keys.width, keys.height);
        this.keysWidth = keys.width;
        this.help.visible = false;

        this.eventMode = 'static';
        this.touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
        this.onCommand('resize', ({ width, height, topInset = 0 }) => {
            this.w = width;
            this.h = height;
            this.topInset = topInset;
            this.hitArea = new Rectangle(0, 0, width, height);
            this.scenery.y = -topInset;
            this.placeControls();
            this.camera = this.cameraGoal();
            this.render();
        });
        this.onCommand('revival', seconds => this.mapView.revive(seconds));
        this.onCommand('frame', (run) => this.follow(run));
        this.listenToFingers();
        this.listenToKeys();
        // The oak map shows no models: they come behind it, or as soon as a level is entered (`follow`).
        void afterFirstScreen().then(() => this.loadModels());
    }

    /** The 3D rabbit and the enemies, once. */
    private loadModels(): Promise<void> {
        if (!this.config.models || this.destroyed) return Promise.resolve();
        return (this.models ??= Promise.all([this.loadHero(), this.loadEnemies()]).then(() => this.showKeys()));
    }

    /** The keys, for a while, where there is a mouse and no finger. */
    private showKeys(): void {
        if (this.destroyed || this.touch || this.run?.mapOpen) return;
        this.help.visible = true;
        fadeHint(this.help, 7000);
    }

    // ---------------------------------------------------------------- the forest

    private picture(parent: Container, name: Art, x: number, y: number, width: number, height = 0): Sprite {
        const texture = this.loadedTexture(this.config.assets[name] ?? null);
        const sprite = parent.addChild(new Sprite(texture ?? Texture.WHITE));
        if (!texture) sprite.tint = FLAT[name] ?? 0xffffff;
        sprite.anchor.set(0.5, 1);
        sprite.position.set(x, y);
        sprite.setSize(width, height || (width * sprite.texture.height) / sprite.texture.width);
        return sprite;
    }

    /** The trees behind the path and the dark bushes in front of the camera. */
    private plant({ level, room, end }: RabbitRun): void {
        for (const layer of [this.trees, this.near]) {
            for (const sprite of layer.removeChildren()) sprite.destroy();
        }
        if (room >= 0) {
            const [landmark, bank] = TRAIL_PLANES[level - 1][room];
            for (let i = 0; i * 465 < end * .62 + 860; i++) {
                const x = 95 + (room * 27 % 100) + i * 465 + i * 73 % 96;
                const tower = this.picture(this.trees, landmark, x, 22, 185 + (i * 41 + room * 13) % 70);
                if (i % 2) tower.scale.x *= -1;
                this.picture(this.trees, bank, x + 96, 10, 124);
            }
            for (let i = 0; i * 339 < end * 1.24 + 860; i++) {
                const x = 46 + i * 339 + i * 43 % 62;
                const edge = this.picture(this.near, bank, x, 207, level === 2 ? 200 : 290);
                edge.tint = 0x928ba4;
                if (i % 2) edge.scale.x *= -1;
            }
            return;
        }
        const art = WORLDS[level - 2];
        if (art) {
            // Different spacing in each plane keeps the silhouettes from lining up repeatedly.
            for (let i = 0; i * 684 < this.config.end * .62 + 1600; i++) {
                const x = 68 + i * 684 + (i * 137 % 213);
                const tree = this.picture(this.trees, art.grove, x, 47, 243 + (i * 53 % 89));
                if (i % 3 === 1) tree.scale.x *= -1;
                this.picture(this.trees, art.thicket, x + (i % 2 ? -113 : 107), 31, 165);
            }
            for (let i = 0; i * (level === 2 ? 595 : 398) < this.config.end * 1.24 + 1600; i++) {
                const x = 35 + i * (level === 2 ? 595 : 398) + (i * 89 % 121);
                const bush = this.picture(this.near, art.thicket, x, level === 2 ? 185 : 290 + i % 3 * 16, level === 2 ? 240 : 280 + (i * 47 % 81));
                bush.tint = 0x958ca8;
                if (i % 2) bush.scale.x *= -1;
            }
            return;
        }
        for (let i = 0; i * 789 < this.config.end * 0.62 + 2400; i++) {
            const x = i * 789 - 48;
            const tree = this.picture(this.trees, 'tree', x, 48, 320 + ((i * 91) % 76));

            if (i % 2) tree.scale.x *= -1;
            this.picture(this.trees, 'bush', x + 155, 24, 164 + (i % 3) * 52);
        }
        for (let i = 0; i * 425 < this.config.end * 1.24 + 2600; i++) {
            const bush = this.picture(this.near, 'bush', i * 425 + 30, 268 + (i % 3) * 20, 315 + ((i * 71) % 79));
            bush.tint = 0x589795;
            if (i % 2) bush.scale.x *= -1;
        }
    }

    /** Feather transparent edges once at the source resolution, including the bottom of the rock tiles. */
    private blend(sprite: Sprite, horizontal: number, top: number, bottom: number) {
        const original = sprite.texture;
        const id = [original.uid, horizontal, top, bottom].join('/');
        let texture = this.blends.get(id);
        if (!texture) {
            const canvas = document.createElement('canvas');
            const w = canvas.width = original.width, h = canvas.height = original.height;
            const ctx = canvas.getContext('2d')!;
            texture = Texture.from(canvas);
            paintFrom(original, texture, (image) => {
                ctx.drawImage(image, 0, 0, w, h);
                ctx.globalCompositeOperation = 'destination-in';
                for (const [direction, a, b] of [[0, horizontal, horizontal], [1, top, bottom]]) {
                    const gradient = ctx.createLinearGradient(0, 0, direction ? 0 : w, direction ? h : 0);
                    if (a) gradient.addColorStop(0, 'transparent');
                    gradient.addColorStop(a, '#fff');
                    gradient.addColorStop(1 - b, '#fff');
                    if (b) gradient.addColorStop(1, 'transparent');
                    ctx.fillStyle = gradient;
                    ctx.fillRect(0, 0, w, h);
                }
            });
            this.blends.set(id, texture);
        }
        sprite.texture = texture;
    }

    private lake(x: number, level: number, room: number) {
        const art = WORLDS[level - 2];
        const layer = this.terrain;
        if (art) {
            const region = REGIONS[level - 2];
            const wall = art.walls[room === 4 ? 1 : 0];
            const shelf = room === 4 ? art.steps[4] : wall;
            const bank = TRAIL_PLANES[level - 1][room]?.[1] ?? art.cluster;
            // Keep the outside edges of the water behind irregular rock silhouettes.
            layer.addChild(new Graphics().rect(x - 350, 104, 700, 505).fill(0x144b63)
                .rect(x - 1480, 608, 2960, 2300).fill(0x082432));
            for (let i = 0; i < 5; i++) {
                const shaft = this.picture(layer, art.depth, x, 725 + i * 421, 854, 700);
                this.blend(shaft, .085, i ? .39 : .105, 0);
                if (i % 2) shaft.scale.x *= -1;
            }
            layer.addChild(new Graphics().rect(x - 368, 25, 736, 230).fill(this.shallows));
            // Only the air pocket beyond the rock divider has a painted waterline.
            const bed = this.picture(layer, art.depth, x + 805, 2350, 1200, 1100);
            this.blend(bed, .15, .24, .12);
            const pool = this.picture(layer, art.pool, x + 1055, 1944, 1020, 1020);
            this.blend(pool, .11, .12, .13);
            // Match the passage limits in traversal.ts, leaving clearance for the swimmer.
            this.picture(layer, wall, x + 363, 1712, 659, 595);
            for (let i = 0; i < 3; i++) {
                const rock = this.picture(layer, wall, x - 118 + i * 570, 2450, 610, 610);
                if (i % 2) rock.scale.x *= -1;
            }
            this.picture(layer, wall, x + 1170, 1980, 628, 500);
            playable(this.picture(layer, shelf, x + 1170, 1609 - region.rim * 1.61, 663, 145), this.blends, region.light);
            if (room === 4) this.picture(layer, bank, x + 1280, 1473, 144);
            for (const side of [-1, 1]) {
                const cliff = this.picture(layer, room === 4 ? wall : art.crag, x + side * 511, 365, 357, 365);
                cliff.scale.x *= -side;
                if (level !== 2 || room >= 0) this.picture(layer, bank, x + side * 405, 8, 92);
            }
            return;
        }
        layer.addChild(new Graphics().rect(x - 370, 220, 740, 360).fill(0x082432)
            .rect(x - 1480, 579, 2960, 2300).fill(0x082432));
        this.blend(this.picture(layer, 'lake', x, 337, 980, 542), 0.122, 0, 0.16);
        this.blend(this.picture(layer, 'passage', x + 578, 2124, 1536, 1024), 0.05, 0.13, 0.1);
        this.blend(this.picture(layer, 'shaft', x, 1280, 620, 1240), 0.19, 0.10, 0.12);
        for (const side of [-1, 1]) {
            const bank = this.picture(layer, 'stones', x + side * 511, 314, 336, 351);
            bank.scale.x *= -side;
            this.picture(layer, 'meadow', x + side * 411, 14, 146).scale.x *= side;
        }
    }

    private forestFloor(run: RabbitRun): void {
        const region = REGIONS[run.level-2];
        const art = WORLDS[run.level - 2];
        const bank = (start: number, end: number) => {
            if (region) {
                const ledge = art.steps[run.room] ?? region.ledge;
                const count = Math.ceil((end-start)/(run.room >= 0 ? 296 : run.level === 2 ? 485 : 740)), width=(end-start)/count;
                this.terrain.addChild(new Graphics().rect(start,44,end-start,1200).fill(region.rock));
                // Overlap the shaded rock faces underneath the playable lip.
                for (let depth = run.level === 2 ? 1 : 3; depth > 0; depth--) {
                    for (let i = 0; i < count; i++) {
                        const x = start + (i + .5) * width;
                        const rock = this.picture(this.terrain, ledge, x, 140 + 89 * depth, width + 34, 178);
                        rock.tint = [0xffffff, 0x74667d, 0x403853, 0x262437][depth];
                        rock.alpha = 1 - depth * .18;
                        if ((i + depth) % 2) rock.scale.x *= -1;
                    }
                }
                for (let i=0;i<count;i++) {
                    const x=start+(i+.5)*width;
                    const slab = this.picture(this.terrain,ledge,x,166-region.rim*1.85,width+46,166);
                    playable(slab, this.blends, region.light);
                    if (i%2) slab.scale.x*=-1;
                }
                return;
            }
            const count = Math.ceil((end - start) / 1040), width = (end - start) / count;
            this.terrain.addChild(new Graphics().rect(start, 165, end - start, 1100).fill(0x302021));
            for (let i = 0; i < count; i++) {
                const tile = this.picture(this.terrain, 'ground', start + (i + 0.5) * width, 255, width + 2, 344);
                this.blend(tile, 0, 0, 0.26);
                if (i % 2) tile.scale.x *= -1;
            }
        };
        let start = -1250;
        const zones = [...run.zones].sort((a, b) => a.x - b.x);
        for (const z of zones) {
            if (z.kind !== 'lake' && z.kind !== 'gap') continue;
            const margin = z.kind === 'lake' ? z.radius + 22 : z.radius + 185;
            bank(start, z.x - margin);
            start = z.x + margin;
        }
        bank(start, run.end + 1300);
        for (const z of zones) {
            if (z.kind === 'lake') this.lake(z.x, run.level, run.room);
            if (z.kind === 'gap') for (const side of [-1, 1]) {
                const lip = z.x + side * z.radius;
                const cliff = this.picture(this.terrain, art?.crag ?? 'stones', lip + side * 201, 446, 442, 490);
                cliff.scale.x *= -side;
                this.picture(this.terrain, art?.cluster ?? 'meadow', lip + side * 215, 8, 177).scale.x *= side;
            }
        }
    }

    private ladder(x: number, height: number) {
        this.picture(this.terrain, 'ladder', x, 10, 168, height + 10);
        this.picture(this.terrain, 'meadow', x - 54, 15, 103);
    }

    /** The ground, the ledges and the gate. */
    private pave(run: RabbitRun): void {
        const { end, pads } = run;
        for (const child of this.terrain.removeChildren()) child.destroy({ children: true });
        for (const child of this.oaks.removeChildren()) child.destroy();
        this.doors.length = 0;
        const region = REGIONS[run.level - 2];
        const art = WORLDS[run.level - 2];
        const trail = art && run.room >= 0 ? {
            sky: art.paths[run.room] ?? (run.room === 4 ? art.pool : art.depth),
            ledge: art.steps[run.room] ?? region.ledge,
            rock: region.rock, rim: run.room < 4 ? 12 : region.rim,
        } : run.room === 5 ? { ...TRAILS[1], ledge: 'reefStep' as const } : TRAILS[run.room];
        const background = run.room === 5 && !art ? 'grotto' : trail?.sky ?? region?.sky ?? 'forest';
        this.landscape = this.loadedTexture(this.config.assets[background]) ?? Texture.WHITE;
        this.portrait = art ? this.loadedTexture(this.config.assets[art.portraits[run.room + 1]]) ?? this.landscape : this.landscape;
        const rock = trail?.rock ?? 0x302021;
        const continuousFloor = trail && !(region && run.room === 4);
        if (continuousFloor) {
            this.terrain.addChild(new Graphics().rect(-1500, 39, end + 5600, 1500).fill(rock));
            // Tile short room art at its native width instead of stretching it across the floor.
            const stride = art ? 278 : 570;
            for (let i = -4; i * stride < end + 2400; i++) {
                const strip = this.picture(this.terrain, trail.ledge, (i + .5) * stride, 155 - trail.rim * 1.65, stride + (stride === 278 ? 29 : 44), 155);
                if (region) playable(strip, this.blends, region.light);
                if (i % 2) strip.scale.x *= -1;
            }
        } else this.forestFloor(run);
        for (const z of run.zones) {
            if (continuousFloor && z.kind === 'lake') this.lake(z.x, run.level, run.room);
            if (art && z.kind === 'ladder') {
                this.picture(this.terrain, art.climbs[run.room] ?? art.rungs, z.x, 8, Math.min(115, z.h * .57), z.h + 12);
                this.picture(this.terrain, TRAIL_PLANES[run.level - 1][run.room]?.[1] ?? art.cluster, z.x - 53, 12, 73);
            } else if (z.kind === 'ladder') this.ladder(z.x, z.h);
            if (art && z.kind === 'tunnel') {
                this.picture(this.terrain, art.arch, z.x, 12, 401, 188);
                continue;
            }
            if (z.kind === 'tunnel') {
                this.terrain.addChild(new Graphics().roundRect(z.x - 104, -103, 208, 102, 42).fill(0x382316));
                this.picture(this.terrain, 'log', z.x, 8, 416, 217);
                for (const side of [-1, 1]) this.picture(this.terrain, 'meadow', z.x + side * 137, 12, 118);
            }
            if (z.kind === 'vine') {
                const side = z.x % 1000 < 500 ? 1 : -1;
                if (art) {
                    // The top ring begins 18 points above the physics pivot, inside the solid tip.
                    const beam = TRAIL_SUPPORTS[run.level - 2][run.room];
                    const tip = run.room >= 0 ? [.16, .15, .16, .15, .16][run.room] : [.18, .16, .19, .16][run.level - 2];
                    const foot = run.room >= 0 ? 64 : 44;
                    const pillar = this.picture(this.oaks, beam ?? art.pillar, z.x - side * 163, foot, 462, (z.h + foot + 18) / (1 - tip));
                    pillar.scale.x *= side;
                    if (run.room >= 0 || run.level !== 2) {
                        this.picture(this.oaks, TRAIL_PLANES[run.level - 1][run.room]?.[1] ?? art.cluster, z.x - side * 298, 8, 126);
                    }
                    continue;
                }
                const branch = this.picture(this.oaks, 'bough', z.x - side * 251, 25, 784, (z.h + 25) / 0.58);

                branch.scale.x *= side;
                this.picture(this.oaks, 'vineCrown', z.x, -z.h + 4, 176, 65).scale.x *= side;
            }
        }
        if (run.room === 5) {
            for (let i = 0; i < 5; i++) this.picture(this.terrain, TRAIL_PLANES[run.level - 1][5][1], 74 + i * 211, 24, 134);
            this.coralChest = this.picture(this.terrain, 'chest', run.items[0].x, 5, 112);
        }
        if (run.room < 0) run.doors.forEach((x, i) => {
            const h = run.doorHeights[i], size = i === 5 ? 81 : 162;
            const door = this.terrain.addChild(new Container());
            door.position.set(x, 6 - h);
            this.picture(door, art?.door ?? PORTALS[i], 0, 0, size, size);
            if (art) {
                const seal = this.picture(door, TREASURES[i] ?? 'mask', 0, -size * .32, size * .33);
                seal.anchor.set(.5);
            }
            this.doors.push(door);
            for (const side of [-1, 1]) {
                const leaves = this.picture(this.terrain, art?.cluster ?? 'meadow', x + side * size * 0.44, 9 - h, size * 0.53);
                leaves.scale.x *= side;
            }
        });
        // The small ledges have their own rock faces at the same scale as the bank.
        const padArt = art ? art.steps[run.room] ?? art.pad : trail?.ledge ?? 'ledge';
        for (const pad of pads) {
            const step = this.picture(this.terrain, padArt, pad.x, 90 - (trail?.rim ?? region?.rim ?? 15) - pad.h, pad.w, 90);
            if (region) playable(step, this.blends, region.light);
        }
        this.gate = this.picture(this.terrain, art?.exit ?? 'gate', end, 5, 220);
    }

    private async loadEnemies() {
        try {
            const { RabbitEnemies } = await import('./RabbitEnemies');
            const enemies = await RabbitEnemies.load(this.config.models);
            if (this.destroyed) return enemies.destroy();
            this.enemies = enemies;
            this.world.addChildAt(enemies.view, this.world.getChildIndex(this.actor));
            this.render();
        } catch (error) {
            console.warn('RabbitView: using forest sprites', error);
        }
    }

    /** The 3D rabbit takes the place of the drawn one; a device that cannot draw it keeps the drawn one. */
    private async loadHero(): Promise<void> {
        try {
            const { RabbitHero } = await import('./RabbitHero');
            const glider = this.loadedTexture(this.config.assets.glider ?? null);
            await pictureReady(glider);
            const hero = await RabbitHero.load(this.config.models, glider?.source.resource as HTMLImageElement, () => {
                this.standIn.visible = true;
            });
            if (this.destroyed) {
                hero.destroy();
                return;
            }
            this.hero = hero;
            this.actor.addChild(hero.view);
            this.standIn.visible = false;
            this.render();
        } catch (error) {
            if (!this.destroyed) console.warn('RabbitView: no WebGL rabbit, the drawn one stays', error);
        }
    }

    // ---------------------------------------------------------------- input

    private listenToFingers(): void {
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            const { x, y } = e.getLocalPosition(this);
            if (this.run?.phase === 'won') return;
            if (this.run?.mapOpen) {
                const level = this.mapView.target(x,y);
                if (level && level !== this.run.level) this.notify('choose', level);
                else if (level || this.mapView.accepts(x,y)) this.notify('press', 'start');
                return;
            }
            if (e.pointerType !== 'mouse' && !this.touch) {
                this.touch = true;
                this.placeControls();
            }
            if (this.run?.bagOpen) {
                const key = this.kit.select(x, y);
                if (key) this.notify('press', key);
                else this.render();
                return;
            }
            if (this.run?.testing && Math.abs(x - this.w / 2) <= Math.min(PANEL_W, this.w - 24) / 2 && y >= 8 && y <= 8 + PANEL_H) {
                this.letGo();
                this.notify('press', 'inspect');
                return;
            }
            if (Math.hypot(x - this.kit.bag.x, y - this.kit.bag.y) < this.kit.bag.width * 0.76) {
                this.letGo();
                this.notify('press', 'bag');
                return;
            }
            const key = this.keyAt(x, y);
            if (!key) return;
            this.fingers.set(e.pointerId, key);
            this.pressed(key);
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => {
            // A thumb slides between the two arrows without leaving the glass.
            const held = this.fingers.get(e.pointerId);
            if (held !== 'left' && held !== 'right') return;
            const { x, y } = e.getLocalPosition(this);
            const key = this.keyAt(x, y);
            if (key === held || (key !== 'left' && key !== 'right')) return;
            this.fingers.set(e.pointerId, key);
            this.tellHeld();
        });
        for (const type of ['pointerup', 'pointercancel', 'pointerupoutside'] as const) {
            this.on(type, (e: FederatedPointerEvent) => {
                if (this.fingers.delete(e.pointerId)) this.tellHeld();
            });
        }
    }

    private listenToKeys(): void {
        const down = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement | null)?.closest?.('button,input,textarea,select')) return;
            if (this.run?.mapOpen) {
                if (!e.repeat && /^Digit[1-5]$/.test(e.code)) this.notify('choose', Number(e.code.slice(-1)));
                if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
                    e.preventDefault();
                    this.notify('press', 'start');
                }
                return;
            }
            if (this.run?.bagOpen && e.code === 'Escape') {
                this.notify('press', 'bag');
                return;
            }
            const over = this.run?.phase !== 'playing';
            if (e.code === 'Escape' || e.code === 'KeyP' || (over && e.code === 'Enter')) {
                e.preventDefault();
                if (!e.repeat) this.notify('pause');
                return;
            }
            if (this.run?.bagOpen && e.code === 'KeyX') return;
            if (!over && (e.code === 'KeyB' || /^Digit[1-5]$/.test(e.code))) {
                if (!e.repeat) {
                    this.letGo();
                    this.notify('press', e.code === 'KeyB' ? 'bag' : WEAPONS[Number(e.code.slice(-1)) - 1]);
                }
                return;
            }
            const key = KEYS[e.code];
            if (!key) return;
            e.preventDefault();
            if (e.repeat || over) return;
            this.keys.add(key);
            this.pressed(key);
        };
        const up = (e: KeyboardEvent) => {
            if (this.keys.delete(KEYS[e.code])) this.tellHeld();
        };
        const blur = () => this.letGo();
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', blur);
        this.addSubscription(() => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('keyup', up);
            window.removeEventListener('blur', blur);
        });
    }

    /** The button under a finger; near is enough. */
    private keyAt(x: number, y: number): Key | null {
        let best: Key | null = null;
        let nearest = 1.3;
        for (const pad of this.pads) {
            const d = Math.hypot(x - pad.x, y - pad.y) / pad.r;
            if (d < nearest) [best, nearest] = [pad.key, d];
        }
        return best;
    }

    private pressed(key: Key): void {
        this.tellHeld();
        if (key === 'jump' || key === 'drop' || key === 'hit') this.notify('press', key);
    }

    private isHeld(key: Key): boolean {
        return this.keys.has(key) || [...this.fingers.values()].includes(key);
    }

    private tellHeld(): void {
        this.notify('hold', { dir: Number(this.isHeld('right')) - Number(this.isHeld('left')), hit: this.isHeld('hit'), down: this.isHeld('drop'), up: this.isHeld('jump') });
    }

    private letGo(): void {
        if (!this.keys.size && !this.fingers.size) return;
        this.keys.clear();
        this.fingers.clear();
        this.tellHeld();
    }

    // ---------------------------------------------------------------- a frame

    /** The next frame: sparks where something changed, the camera a little closer to the rabbit. */
    private follow(run: RabbitRun): void {
        const before = this.run;
        const dt = before ? run.time - before.time : 0;
        this.run = run;
        if (!before || dt < 0 || before.room !== run.room || before.level !== run.level) {
            this.sparks.length = 0;
            if (!before || dt < 0 || before.level !== run.level) this.rewards.reset();
            // Do not retain processed backdrops for all five worlds on mobile.
            if (before && before.level !== run.level) {
                this.sky.texture = this.horizon.texture = Texture.WHITE;
                for (const texture of this.blends.values()) texture.destroy(true);
                this.blends.clear();
            }
            if (!before || before.level !== run.level || before.room !== run.room) this.plant(run);
            this.pave(run);
            this.fillLayers(run);
            this.camera = this.cameraGoal();
            this.lift = this.cameraLift(run);
        } else {
            run.items.forEach((item, i) => {
                if (!item.taken || before.items[i].taken) return;
                const colour = SPARK[item.kind] ?? GOLD;
                this.burst(item.x, -item.h, colour, 5);
                const target = item.kind === 'heart' ? this.hearts[before.hearts] : this.kit.bag;
                const special = item.kind === 'tank' || TREASURES.some(k => k === item.kind);
                if (target && item.kind !== 'chest') this.rewards.launch(this.itemsLayer.children[i] as Sprite, target, run.time, colour, special, this.zoom);
            });
            run.foes.forEach((foe, i) => {
                if (foe.beaten && !before.foes[i].beaten) this.burst(foe.x, -36 - foe.h, 0xffca4e);
            });
            if (run.hearts < before.hearts) this.burst(run.x, -run.h - 55, 0xff4b41);
            if (run.testing && Math.abs(run.x - before.x) > 250) {
                this.camera = this.cameraGoal();
                this.lift = this.cameraLift(run);
            }
            this.camera += (this.cameraGoal() - this.camera) * Math.min(1, dt * 8);
            this.lift += (this.cameraLift(run) - this.lift) * Math.min(1, dt * 6);
            this.fly(dt);
        }
        if (run.mapOpen || run.phase !== 'playing') this.letGo();
        const ladder = run.climbing && run.zones.find(z => z.kind === 'ladder' && z.x === run.x);
        this.hero?.pose({
            facing: run.facing, vx: run.vx, vy: run.vy, hurt: run.hurt > 0, crouching: run.crouching,
            cast: run.hit / this.config.castSeconds, grounded: run.standing !== null,
            climbPhase: ladder ? run.h * 8 / (2 * ladder.h) : undefined,
            swingAngle: run.swing?.angle, gliding: run.gliding, swimming: run.swimming, scuba: run.scuba, weapon: run.weapon, airJump: run.airJump, dt: Math.max(0, dt),
        });
        this.render();
    }

    private fillLayers(run: RabbitRun): void {
        for (const layer of [this.itemsLayer, this.foesLayer]) for (const child of layer.removeChildren()) child.destroy();
        for (const item of run.items) this.picture(this.itemsLayer, item.kind, item.x, -item.h, item.kind === 'carrot' || item.kind === 'coin' ? 38 : item.kind === 'gem' || item.kind === 'heart' ? 49 : item.kind === 'chest' ? 68 : 94);
        for (const foe of run.foes) this.picture(this.foesLayer, foe.fly ? 'bat' : 'ogre', foe.x, -foe.h, foe.fly ? 94 : 77);
    }

    private burst(x: number, y: number, colour: number, count = 13): void {
        for (let i = 0; i < count; i++) {
            this.sparks.push({ x, y, vx: Math.random() * 340 - 170, vy: -Math.random() * 330, life: 0.25 + Math.random() * 0.25, colour });
        }
    }

    private fly(dt: number): void {
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life -= dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.vy += 890 * dt;
            if (s.life <= 0) this.sparks.splice(i, 1);
        }
    }

    /** Screen points per world point: a phone held upright sees about 540 of the path, a wide screen its height. */
    private get zoom(): number {
        const height = this.h + this.topInset;
        return Math.min(height / 720, Math.max(this.w / 540, height / 1010));
    }

    private cameraLift(run: RabbitRun) {
        const lake = run.zones.find(z => z.kind === 'lake' && Math.abs(run.x - z.x) < (run.h < -225 ? 1220 : z.radius + 250));
        if (lake && lake.kind === 'lake' && run.h < 105) {
            if (run.level > 1) {
                const edge = clamp((lake.radius + 220 - Math.abs(run.x - lake.x)) / 230, 0, 1);
                const approach = edge * edge * (3 - 2 * edge);
                const depth = Math.max(0, -104 - run.h);
                return (run.h - 105 - Math.min(91, depth * .23)) * (depth ? 1 : approach);
            }
            const blend = clamp((lake.radius + 220 - Math.abs(run.x - lake.x)) / 230, 0, 1);
            return run.h < -104 ? run.h - Math.min(196, 105 + (-104 - run.h) * 0.23) : -blend * (105 - run.h);
        }
        return Math.max(0, run.h - 225);
    }

    private cameraGoal(): number {
        const width = this.w / this.zoom;
        const run = this.run;
        const pool = run?.zones.find(z => z.kind === 'lake' && Math.abs(z.x - run.x) < 1220);
        if (pool && run && run.h < -1020) {
            const x = run.x - width * 0.5;
            const caveX = width < 1513 ? clamp(x, pool.x - 183, pool.x + 1330 - width) : pool.x + 578 - width * .5;
            return x + (caveX - x) * clamp((-1020 - run.h) / 330, 0, 1);
        }
        const fraction = 0.32 + clamp((-(this.run?.h ?? 0) - 100) / 310, 0, 1) * 0.18;
        return clamp((this.run?.x ?? 0) - width * fraction, 0, Math.max(0, (this.run?.end ?? this.config.end) + 175 - width));
    }

    protected render(): void {
        const run = this.run;
        if (!run) return;
        this.mapView.visible = run.mapOpen || run.phase === 'won';
        // Behind the map nothing is seen: hidden, its pictures are not waited for.
        this.scenery.visible = this.world.visible = !this.mapView.visible;
        if (!run.mapOpen && !this.modelsAsked) {
            this.modelsAsked = true;
            sceneNeeds(this.loadModels());
        }
        if (this.mapView.visible) {
            this.help.visible = false;
            this.controlsShade = null;
            this.mapView.layout(run, this.w, this.h, this.topInset);
            return;
        }
        this.drawWorld(run);
        this.drawHud(run);
        if (this.pads.length) this.kit.hud(run, this.w, this.h, this.pads, this.topInset);
        this.rewards.visible = !run.bagOpen;
        this.rewards.updateFlights(run.time);
        for (const slot of this.hearts) if (this.rewards.pending(slot)) slot.alpha = 0.22;
        this.controlsShade = this.rewards.flash(run.passage?.progress ?? 0, (this.world.x + run.x) * this.zoom,
            (this.world.y - run.h - 68) * this.zoom - this.topInset, this.w, this.h, this.topInset);
        if (run.bagOpen) this.controlsShade = { color: 0x08051c, alpha: 0.64 };
    }

    private drawWorld(run: RabbitRun): void {
        const zoom = this.zoom,
            width = this.w / zoom,
            height = (this.h + this.topInset) / zoom,
            base = height * GROUND_AT;
        const { camera, lift, sky } = this;
        this.scenery.scale.set(zoom);
        const region = REGIONS[run.level - 2];
        // Frame the visible sky above the terrain. Keep the whole backdrop across open water and gaps.
        const tall = width < height * .92;
        const source = tall ? this.portrait : this.landscape;
        const backdrop = source;
        if (sky.texture !== backdrop) sky.texture = backdrop;
        // A fixed horizon prevents zoom pulses on jumps and at the edge of a lake.
        const needed = Math.min(height, base + 90);
        const scale = Math.max(width * 1.035 / backdrop.width, needed / backdrop.height) * (region ? (run.room < 0 ? 1.24 : 1.09) : 1);
        const skyWidth = backdrop.width * scale, skyHeight = backdrop.height * scale;
        sky.setSize(skyWidth, skyHeight);
        const pan = clamp(camera / Math.max(1, run.end - width), 0, 1);
        // In short chambers a wide panorama could otherwise overtake the playable floor.
        const span = (skyWidth - width) * (region ? .45 : .78);
        const travel = run.room < 0 ? span : Math.min(span, Math.max(0, run.end - width) * .22);
        sky.position.set(width / 2 + travel * (.5 - pan),
            skyHeight - (skyHeight - needed) * .43 + (region ? clamp(lift * .14, -65, (skyHeight - needed) * .43) : 0));
        // Extend the distant scenery behind gaps, without enlarging the painted landmarks.
        this.horizon.visible = sky.y < height;
        if (this.horizon.visible) {
            this.horizon.texture = backdrop;
            this.horizon.scale.set(sky.scale.x, -sky.scale.y);
            this.horizon.position.set(sky.x, sky.y - .5);
        }
        const wide = Math.min(this.gorge.texture.width, Math.max(width + 150, height));
        // Grounded props share the floor's vertical travel, even at the peak of a double jump.
        const groundY = base + lift;
        this.trees.position.set(-camera * 0.62, groundY);
        this.world.position.set(-camera, groundY);
        this.near.position.set(-camera * 1.24, groundY);
        this.near.visible = run.h > -158;
        this.trees.visible = run.h >= -205;
        if (run.room === 4) {
            const pool = run.zones.find(z => z.kind === 'lake');
            if (pool) for (const layer of [this.trees, this.near]) {
                for (const prop of layer.children) {
                    const distance = Math.abs(prop.x + layer.x + camera - pool.x);
                    prop.alpha = clamp((distance - pool.radius - 145) / 135, 0, 1);
                }
            }
        }

        const gap = run.zones.find(z => z.kind === 'gap');
        const aboveGap = gap?.kind === 'gap' && Math.abs(run.x - gap.x) < gap.radius;
        this.gorge.visible = false;
        if (gap?.kind === 'gap') {
            const mix = clamp((gap.radius + 580 - Math.abs(run.x - gap.x)) / 580, 0, 1);
            this.gorge.visible = !region && mix > 0;
            this.gorge.alpha = mix;
            this.gorge.setSize(wide, wide);
            const margin = Math.max(0, (wide - width) / 2);
            this.gorge.position.set(width / 2 + clamp((gap.x - camera - width / 2) * 0.18, -margin, margin), wide - Math.max(0, wide - height) * 0.45);
            for (const layer of [this.trees, this.near]) for (const plant of layer.children) {
                const x = plant.x + layer.x + camera;
                if (region) {
                    // Fade the entire silhouette clear of a bank before the rabbit dives.
                    const distance = Math.abs(x - gap.x) - gap.radius;
                    let clear = distance;
                    for (const z of run.zones) {
                        if (z.kind === 'lake') clear = Math.min(clear, Math.abs(x - z.x) - z.radius);
                    }
                    plant.alpha = clamp((clear - 130) / 160, 0, 1);
                    continue;
                }
                plant.alpha = clamp((Math.abs(x - gap.x) - gap.radius - 135) / 190, 0, 1);
                if (layer === this.near) for (const z of run.zones) {
                    if (z.kind === 'lake' && Math.abs(x - z.x) < z.radius + 185) plant.alpha = 0;
                }
            }
        }

        if (region) this.weather.clear();
        else atmosphere(this.weather, sky, run.room, run.time, this.gorge.visible ? this.gorge.alpha : 0);
        this.gate.visible = run.room < 0 && (run.testing || run.relics.length === TREASURES.length);
        this.doors.forEach((door, i) => {
            const distance = Math.hypot(run.x - door.x, run.h - run.doorHeights[i]);
            door.visible = (i === 5 ? !run.scuba : !run.relics.includes(i)) && distance < 125;
            door.alpha = clamp((125 - distance) / 65, 0, 1);
        });
        this.foesLayer.visible = !this.enemies?.draw(run, camera, width);
        this.kit.beginChests();
        run.items.forEach((item, i) => {
            const sprite = this.itemsLayer.children[i];
            if (item.kind === 'chest') {
                this.kit.chest(sprite as Sprite, item, run);
                return;
            }
            if (item.kind === 'tank' && this.coralChest) this.kit.chest(this.coralChest, item, run);
            sprite.visible = !item.taken;
            sprite.y = 18 - item.h + Math.sin(run.time * 3 + item.x) * 5;
        });
        run.foes.forEach((foe, i) => {
            const sprite = this.foesLayer.children[i];
            sprite.visible = !foe.beaten;
            sprite.position.set(foe.x, -foe.h - Math.abs(Math.sin((run.time * 1.6 + i * 3) * 4)) * 5);
            sprite.scale.x = Math.abs(sprite.scale.x) * (foe.left ? 1 : -1); // the pictures look to the left
        });
        this.aquatic.draw(run, camera + width / 2, -lift - 196);
        this.actor.position.set(run.x, 14 - run.h);
        this.actor.visible = true;
        this.actor.alpha = run.hurt > 0 ? 0.78 : 1;

        this.kit.draw(run, camera, width, this.standIn.visible ? undefined : this.hero?.palms);
        this.standIn.scale.set(run.facing, run.crouching ? 0.65 : 1);
        let floor = 0;
        for (const pad of run.pads) if (Math.abs(run.x - pad.x) < pad.w * 0.47 && run.h >= pad.h) floor = Math.max(floor, pad.h);
        this.shadow.position.set(run.x, run.h < -225 ? -run.h : -floor);
        this.shadow.alpha = run.swimming || aboveGap ? 0 : 1 / (1 + Math.max(0, run.h - floor) * 0.018);
        this.shadow.scale.set(1 + (1 - this.shadow.alpha) * 0.32);

        const g = this.blows.clear();
        for (const [i, door] of this.doors.entries()) {
            if (!door.visible) {
                // A faint mote is the only clue before the hidden entrance appears.
                if (Math.abs(run.x - door.x) < 280 && !run.relics.includes(i) && !(i === 5 && run.scuba)) {
                    g.circle(door.x, door.y - 44 + 6 * Math.sin(run.time * 3), 4).fill({ color: GOLD, alpha: 0.72 });
                }
                continue;
            }
            for (let i = 0; i < 10; i++) {
                const phase = i * 0.1 + run.time * 0.55;
                const x = door.x + (70 + Math.sin(phase * 7) * 12) * (i % 2 ? -1 : 1);
                g.circle(x, door.y - 125 * (phase % 1), 3.2).fill({ color: 0xffef80, alpha: door.alpha });
            }
        }
        this.spell.visible = run.weapon === 'bolt' && run.hit > 0 && !run.hurt && this.spell.texture !== Texture.WHITE;
        if (this.spell.visible) {
            const progress = 1 - run.hit / this.config.castSeconds;
            const palms = this.standIn.visible ? undefined : this.hero?.palms;
            const x = run.x + (palms?.x ?? run.facing * 22);
            const y = this.actor.y - (palms?.y ?? 66);
            const pulse = Math.sin(progress * Math.PI);
            const reach = 20 + 66 * Math.min(1, progress * 4);
            const span = 48 + 136 * Math.sqrt(pulse);
            this.spell.position.set(x + run.facing * progress * 12, y);
            this.spell.setSize(reach, span);
            this.spell.scale.x = run.facing * Math.abs(this.spell.scale.x);
            this.spell.rotation = run.facing * (progress - 0.5) * 0.45;
            this.spell.alpha = Math.min(1, progress * 12, (1 - progress) * 6);
            this.drawCurrent(g, progress, reach, span, run.facing);
        }
        for (const s of this.sparks) g.circle(s.x, s.y, Math.min(5, s.life * 21)).fill(s.colour);
        this.leaves.forEach((leaf, i) => {
            leaf.tint = region?.tint ?? 0xffffff;
            leaf.visible = (!region || run.level===2) && run.h > -132 && (run.room < 0 || run.room === 1);
            const t = run.time, phase = t * (1.3 + i % 4 * 0.23) + i * 7;
            const x = t * (52 + i * 6) + i * 233 - camera * (0.25 + i % 3 * 0.3);
            leaf.position.set(((x % (width + 120)) + width + 120) % (width + 120) - 60 + Math.sin(phase) * 28,
                (i * 227 + t * (35 + i * 4)) % (height + 90) - 45 + 17 * Math.cos(phase));
            leaf.rotation = phase * 0.6 + Math.sin(phase);
            leaf.scale.y = 0.12 + 0.76 * Math.abs(Math.sin(phase));
            leaf.alpha = 0.52 + 0.28 * Math.sin(phase);
        });
        this.trees.children.forEach((tree, i) => tree.rotation = ((run.room >= 0 || run.level === 5) && i % 2 === 0 ? 0 : .013) * Math.sin(run.time * 1.3 + i));
        const m = this.motes.clear();
        if (region && run.h > -100) {
            if (run.room >= 0) {
                const glow = [0xffaa43, 0xaeebff, 0x8affef, 0xef9fff][run.level - 2];
                for (let i = 0; i < 22; i++) {
                    const t = run.time * (.25 + run.room * .07) + i * 1.77;
                    const x = (i * 197 + width + Math.sin(t) * 55) % width;
                    const y = height * (1 - (t * .13) % 1);
                    const r = 2 + i % 5;
                    if (run.room >= 4 || run.level === 4) m.circle(x, y, r).stroke({color: glow, alpha: .5, width: 1.4});
                    else m.star(x, y, 4, r, 1.3, t).fill({color: glow, alpha: .55 + .4 * Math.sin(t)});
                }
            }
            for (let i=0; i<72; i++) {
                const x = (i*251+width+40+Math.sin(i+run.time)*19)%(width+40);
                const y = (i*187+run.time*(run.level===5?480:56+i%45))%height;
                if (run.level===3) m.circle(x,y,1+i%4).fill({color:0xffffff,alpha:.76});
                if (run.level===5) m.moveTo(x,y).lineTo(x-7,y+24).stroke({color:0xdbcaff,width:1.6,alpha:.45});
                if (run.level===4 && i<18) m.ellipse(x,base-40+12*Math.sin(run.time*2+i),7,1).fill({color:0xfffdcc,alpha:.55});
            }
        }
        for (let i = 0; i < 42; i++) {
            const x = (((i * 193 - camera * 0.8 + run.time * 15) % width) + width) % width;
            m.circle(x, ((i * 111) % base) + Math.sin(run.time + i) * 20, 1 + (i % 3)).fill({ color: region?.tint ?? TRAILS[run.room]?.light ?? 0xffffb1, alpha: 0.4 + 0.35 * Math.sin(run.time * 2 + i) });
        }
    }

    /** Trace both edges of the crescent. Cast time also freezes the discharge on pause. */
    private drawCurrent(g: Graphics, progress: number, reach: number, span: number, facing: number): void {
        const { x, y, rotation, alpha } = this.spell;
        const c = Math.cos(rotation), s = Math.sin(rotation);
        for (const side of [-1, 1]) {
            const head = side * (progress * 2 - 1);
            const path: number[] = [];
            for (let i = 0; i <= 32; i++) {
                const t = i / 16 - 1;
                const edge = 1 - t * t;
                const phase = i * 2.4 - side * progress * 48;
                const jitter = 5 * Math.sin(phase) + 3 * Math.sin(phase * 2.7);
                const bolt = (side * 12 + jitter) * edge;
                const dx = facing * (reach * (0.05 + edge * (0.78 + 0.24 * t * t)) + bolt);
                const dy = span * t * 0.45;
                const px = x + dx * c - dy * s, py = y + dx * s + dy * c;
                path.push(px, py);
                const power = 1 - Math.abs(t - head) * 5;
                if (power > 0) {
                    g.circle(px, py, 10 * power).fill({ color: 0x18efff, alpha: alpha * 0.32 });
                    g.circle(px, py, 4 * power).fill({ color: 0xffffff, alpha });
                }
            }
            g.poly(path, false).stroke({ width: 7, color: 0x106aff, alpha: alpha * 0.4, join: 'round' });
            g.poly(path, false).stroke({ width: 3.4, color: 0x27eaff, alpha: alpha * 0.9 });
            g.poly(path, false).stroke({ width: 1.6, color: 0xffffff, alpha });
        }
    }

    // ---------------------------------------------------------------- the plate and the buttons

    /** Two arrows under the left thumb; drop, hit and the big jump under the right one. */
    private placeControls(): void {
        const { w, h } = this;
        const s = clamp(Math.min(w / 390, h / 330), 0.62, 1.25);
        const y = h - 74 * s;
        this.pads = [
            { key: 'left', x: 52 * s, y: y - 16 * s, r: 36 * s },
            { key: 'right', x: 136 * s, y, r: 36 * s },
            { key: 'jump', x: w - 54 * s, y: y - 10 * s, r: 42 * s },
            { key: 'hit', x: w - 140 * s, y: y + 14 * s, r: 34 * s },
            { key: 'drop', x: w - 130 * s, y: y - 70 * s, r: 27 * s },
        ];
        if (this.touch) this.help.visible = false;
        this.help.scale.set(Math.min(1, (w - 24) / Math.max(1, this.keysWidth)));
        this.help.position.set(w / 2, 8 + PANEL_H + 56);
    }

    private drawHud(run: RabbitRun): void {
        const glass = this.uiLook.glass;
        const g = this.hud.clear();
        this.panes.reset();
        const width = Math.min(PANEL_W, this.w - 24),
            left = (this.w - width) / 2,
            top = 8;
        if (glass) this.panes.show(left, top, width, PANEL_H);
        else g.roundRect(left, top, width, PANEL_H, 18).fill({ color: FACE, alpha: 0.9 }).stroke({ color: GOLD, width: 1.6 });
        const row = top + 21;
        const tight = Math.min(1, width / 300); // a phone held sideways has a narrow plate
        this.hearts.forEach((heart, i) => {
            heart.setSize(24 * tight, (24 * tight * heart.texture.height) / heart.texture.width);
            heart.position.set(left + 14 + (14 + i * 26) * tight, row + 11 * tight);
            heart.alpha = i < run.hearts ? 1 : 0.22;
        });
        const t = this.config.texts;
        const y = top + PANEL_H;
        this.goal.text = run.room < 0 ? t.level + ' ' + run.level : WORLDS[run.level - 2]?.names[run.room] ?? t.rooms[run.room];
        if (run.testing) this.goal.text = run.room < 0
            ? '∞  Ниво ' + run.level + (run.x >= run.end - 200 ? '  •  Начало ↺' : '  •  Следващ вход →')
            : '∞  ' + this.goal.text + '  •  Изход';
        this.goal.position.set(left + 86 * tight, row);
        this.goal.scale.set(1);
        this.goal.scale.set(Math.min(0.94, (width - 86 * tight - 52) / Math.max(1, this.goal.width)));
        this.hint.text = run.testing ? '' : run.room < 0 && !run.scuba && Math.abs(run.x - run.doors[4]) < 136 ? 'Вземи акваланга от първия тунел' : run.room >= 0 ? '' : this.gate.visible ? t.open : run.x > run.end - 400 ? t.missing : '';
        this.hint.visible = !!this.hint.text;
        if (this.hint.visible) {
            this.help.visible = false;
            this.hint.position.set(this.w / 2, y + 38);
            this.hint.scale.set(1);
            this.hint.scale.set(Math.min(1, (width - 16) / this.hint.width));
            const w = this.hint.width + 16;
            g.roundRect((this.w - w) / 2, y + 22, w, 32, 12).fill({ color: FACE, alpha: 0.9 }).stroke({ color: GOLD, width: 1 });
        }
        const ink = glass ? this.frost.ink : 0xffffff;
        for (const pad of this.pads) this.drawPad(g, pad, ink);
    }

    private drawPad(g: Graphics, { key, x, y, r }: Pad, ink: number): void {
        const held = this.isHeld(key);
        g.circle(x, y, r).fill({ color: held ? 0x433622 : 0x101014, alpha: 0.95 })
            .stroke({ color: held ? 0xffffff : GOLD, width: 1.5 });
        const run = this.run;
        if (run && key === 'drop' && (run.swimming || run.zones.some(z => z.kind === 'tunnel' && Math.abs(z.x - run.x) < 209))) return;
        if (run && key === 'jump' && (run.swing || run.climbing || run.gliding || run.zones.some(z =>
            z.kind === 'gap' ? Math.abs(z.x - run.x) < z.radius + 320 : (z.kind === 'ladder' || z.kind === 'vine') && Math.abs(z.x - run.x) < 60))) return;
        if (key === 'hit') return;
        const s = r * 0.36;
        const shape: Record<Key, number[]> = {
            left: [-1.1, 0, 0.7, -1.05, 0.7, 1.05],
            right: [1.1, 0, -0.7, -1.05, -0.7, 1.05],
            jump: [0, -1.1, 1.05, 0.7, -1.05, 0.7],
            drop: [0, 1.1, 1.05, -0.7, -1.05, -0.7],
            hit: [0.35, -1.45, -0.95, 0.25, -0.1, 0.25, -0.35, 1.45, 0.95, -0.3, 0.1, -0.3],
        };
        g.poly(shape[key].map((n, i) => (i % 2 ? y : x) + n * s)).fill(ink);
    }

    override destroy(): void {
        if (this.destroyed) return;
        this.enemies?.destroy();
        this.hero?.destroy();
        this.hero = undefined;
        super.destroy({ children: true });
        for (const texture of this.blends.values()) texture.destroy(true);
        this.shallows.destroy();
        this.shade.destroy();
    }
}

/** A simple rabbit in a cape, facing right; its feet are at the origin, like the 3D one's. */
function drawnRabbit(): Graphics {
    const g = new Graphics();
    g.poly([-8, -78, -52, -22, -14, -26]).fill(0xd3303a);
    for (const x of [-10, 9]) g.ellipse(x, -128, 7, 24).fill(0xf3e4d2).ellipse(x, -126, 3, 16).fill(0xf0a9a0);
    g.ellipse(0, -50, 21, 27).fill(0x2b2f38);
    g.ellipse(-10, -18, 12, 7).ellipse(12, -18, 12, 7).fill(0xf3e4d2);
    g.circle(2, -92, 22).fill(0xf3e4d2);
    g.circle(9, -95, 3.4).fill(0x1c1a1f).circle(21, -88, 3).fill(0xe2757b);
    return g;
}
