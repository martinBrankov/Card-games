import { Container, FillGradient, Graphics, Rectangle, Sprite, Text, Texture, type FederatedPointerEvent } from 'pixi.js';
import type { Settings } from '../elements';
import { GlassPanes, styleCaption } from '../elements/base/glass';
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
    kind: 'tank' | 'carrot' | 'gem' | 'heart' | 'coin' | typeof TREASURES[number];
    x: number;
    h: number;
    taken: boolean;
    underwater?: boolean;
}
export interface RabbitFoe {
    x: number;
    h: number;
    fly: boolean;
    /** It walks to the left. */
    left: boolean;
    beaten: boolean;
    defeatedAt?: number;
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
}

const TRAILS = [
    { sky: 'ember', ledge: 'emberLedge', rock: 0x321321, light: 0xff932b, rim: 14 },
    { sky: 'moss', ledge: 'mossLedge', rock: 0x1b332d, light: 0xf0ff89, rim: 25 },
    { sky: 'frost', ledge: 'frostLedge', rock: 0x16416a, light: 0xffffff, rim: 15 },
    { sky: 'shade', ledge: 'shadeLedge', rock: 0x211638, light: 0xcdaaff, rim: 14 },
    { sky: 'scarab', ledge: 'scarabLedge', rock: 0x59322b, light: 0xffe399, rim: 15 },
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
}
export interface RabbitViewOutput {
    /** What is held now: the direction (-1, 0, 1) and the hit button. */
    hold: { dir: number; hit: boolean; down: boolean; up: boolean };
    press: 'jump' | 'drop' | 'hit' | 'bag' | RabbitWeapon;
    /** The pause button or key; also the keyboard's answer to an open dialog. */
    pause: void;
}

const DEFAULTS: RabbitViewConfig = {
    texts: { keys: '', enter: '', missing: '', open: '', level: '', rooms: [] },
    models: '',
    end: 1000,
    pads: [],
    hearts: 3,
    castSeconds: 0.21,
    assets: Object.fromEntries(ART.map((name) => [name, null])) as Record<Art, null>,
};

/** Flat colours in place of missing pictures. */
const FLAT: Partial<Record<Art, number>> = {
    coin: 0xffce33, key: 0xff5348, acorn: 0x82fb72, feather: 0x5bcaff, moon: 0xb081ff, sun: 0xffb534, door: 0x328377,
    forest: 0x98dfed, ground: 0x6d8f3a, ledge: 0x7c9b45, tree: 0x3f7d53, bush: 0x4d8f4f, carrot: 0xff8a2a, gem: 0x49d6ff, heart: 0xff4b56, ogre: 0x7a3f9b, bat: 0xb3283a, gate: 0x8a5a33,
};
const SPARK = { ...FLAT, carrot: 0xffcb32, gem: 0x71ffff, heart: 0xff7a86 };
const FACE = 0x19181c;
const GOLD = 0xffd98a;
/** The ground stands this far down the screen. */
const GROUND_AT = 0.76;
const PANEL_W = 336;
const PANEL_H = 58;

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
    declare readonly sceneReady?: Promise<void>;
    private readonly scenery = this.addChild(new Container());
    private readonly far = this.scenery.addChild(new Container());
    private readonly trees = this.scenery.addChild(new Container());
    private readonly world = this.scenery.addChild(new Container());
    private readonly near = this.scenery.addChild(new Container());
    private readonly motes = this.scenery.addChild(new Graphics());
    private readonly sky: Sprite;
    private readonly gorge: Sprite;
    private readonly itemsLayer: Container;
    private readonly foesLayer: Container;
    private readonly shadow: Graphics;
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
    private readonly carrots: Text;
    private readonly gems: Text;
    private readonly marks: Sprite[];
    private readonly help = this.addChild(new Container());
    private hero?: RabbitHero;
    private enemies?: RabbitEnemies;
    private readonly terrain: Container;
    private readonly doors: Sprite[] = [];
    private readonly treasures: Sprite[];
    private readonly coin: Sprite;
    private readonly kit: RabbitKit;
    private readonly rewards: RabbitRewards;
    controlsShade: { color: number; alpha: number } | null = null;
    private readonly coins: Text;
    private readonly goal: Text;
    private readonly hint: Text;
    private gate!: Sprite;
    private run?: RabbitRun;
    private readonly sparks: Spark[] = [];
    private readonly keys = new Set<Key>();
    private readonly fingers = new Map<number, Key>();
    private touch = false;
    private readonly keysWidth: number;
    private pads: Pad[] = [];
    private pauseAt: { x: number; y: number } | null = null;
    private camera = 0;
    private lift = 0;
    private w = 1;
    private h = 1;
    private topInset = 0;

    constructor(settings?: Settings<RabbitViewConfig>, context?: ComponentContext) {
        super('RabbitView', DEFAULTS, settings, context);
        this.sky = this.picture(this.far, 'forest', 0, 0, 1);
        this.gorge = this.picture(this.far, 'gorge', 0, 0, 1);
        this.plant();
        this.terrain = this.world.addChild(new Container());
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
        this.marks = [this.picture(this, 'carrot', 0, 0, 22), this.picture(this, 'gem', 0, 0, 24)];
        const count = () => {
            const text = this.addChild(new Text({ style: { fontFamily: fontFamily(this.context.theme, 'ui'), fontSize: 17, fontWeight: '900', fill: 0xffffff } }));
            text.anchor.set(0, 0.5);
            return text;
        };
        this.carrots = count();
        this.gems = count();
        this.treasures = TREASURES.map(name => this.picture(this, name, 0, 0, 22));
        this.coin = this.picture(this, 'coin', 0, 0, 20);
        this.coins = count();
        this.goal = count();
        this.hint = count();
        this.hint.anchor.set(0.5);
        this.kit = new RabbitKit(this.world, rigging, this, key => this.loadedTexture(this.config.assets[key] ?? null) ?? Texture.WHITE);
        this.rewards = this.addChild(new RabbitRewards());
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
        this.onCommand('frame', (run) => this.follow(run));
        this.listenToFingers();
        this.listenToKeys();
        this.takePagePause();
        if (this.config.models) this.sceneReady = Promise.all([this.loadHero(), this.loadEnemies()]).then(() => { if (!this.destroyed) this.showKeys(); });
    }

    /** The keys, for a while, where there is a mouse and no finger. */
    private showKeys(): void {
        if (this.destroyed || this.touch) return;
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
    private plant(): void {
        for (let i = 0; i * 789 < this.config.end * 0.62 + 2400; i++) {
            const x = i * 789 - 48;
            const tree = this.picture(this.trees, 'tree', x, 48, 402 + ((i * 91) % 130));
            tree.tint = 0xc3e6bb;

            if (i % 2) tree.scale.x *= -1;
            this.picture(this.trees, 'bush', x + 155, 24, 164 + (i % 3) * 52);
        }
        for (let i = 0; i * 425 < this.config.end * 1.24 + 2600; i++) {
            const bush = this.picture(this.near, 'bush', i * 425 + 30, 213 + (i % 3) * 20, 315 + ((i * 71) % 106));
            bush.tint = 0x589795;
            if (i % 2) bush.scale.x *= -1;
        }
    }

    /** Cut the path into real banks and precipices. No continuous earth behind the water or gorge. */
    private forestFloor(run: RabbitRun): void {
        const bank = (start: number, end: number) => {
            const count = Math.ceil((end - start) / 1040);
            const width = (end - start) / count;
            this.terrain.addChild(new Graphics().rect(start, 165, end - start, 1400).fill(0x302021));
            for (let i = 0; i < count; i++) {
                const tile = this.picture(this.terrain, 'ground', start + (i + 0.5) * width, 255, width + 2, 344);
                if (i % 2) tile.scale.x *= -1;
            }
        };
        let start = -1250;
        for (const z of [...run.zones].sort((a, b) => a.x - b.x)) {
            if (z.kind !== 'lake' && z.kind !== 'gap') continue;
            const margin = z.kind === 'lake' ? z.radius + 78 : z.radius + 250;
            bank(start, z.x - margin);
            start = z.x + margin;
            if (z.kind === 'lake') {
                this.terrain.addChild(new Graphics().rect(z.x - margin, 296, margin * 2, 1280).fill(0x302021));
                this.picture(this.terrain, 'lake', z.x, 337, 980, 542);
                for (const side of [-1, 1]) this.picture(this.terrain, 'bush', z.x + side * margin, 16, 105);
            } else {
                for (const side of [-1, 1]) {
                    const lip = z.x + side * z.radius;
                    const cliff = this.picture(this.terrain, 'cliff', lip + side * 177, 500, 372, 565);
                    if (side > 0) cliff.scale.x *= -1;
                    this.picture(this.terrain, 'bush', lip + side * 258, 22, 185);
                    this.picture(this.terrain, 'sprig', lip + side * 105, 78, 71).scale.x *= -side;
                }
            }
        }
        bank(start, run.end + 1300);
    }

    private ladder(x: number, height: number) {
        const rope = this.terrain.addChild(new Graphics());
        const steps = Math.ceil(height / 39);
        const bend = (i: number) => 7 * Math.sin(i / steps * Math.PI);
        for (const side of [-1, 1]) {
            for (const [width, color] of [[10, 0x43250f], [6, 0xbe8033], [2, 0xf3c264]]) {
                rope.moveTo(x + side * 29, 0);
                for (let i = 1; i <= steps; i++) rope.lineTo(x + side * 29 + bend(i), -height * i / steps);
                rope.stroke({ width, color });
            }
        }
        for (let i = 1; i <= steps; i++) {
            const y = -height * i / steps, cx = x + bend(i);
            rope.roundRect(cx - 39, y - 5, 78, 12, 4).fill(0x9f5422).stroke({ width: 3, color: 0x4c2917 });
            rope.moveTo(cx - 34, y - 2).lineTo(cx + 34, y - 2).stroke({ width: 3, color: 0xffc35d });
            for (const side of [-1, 1]) rope.roundRect(cx + side * 29 - 5, y - 7, 10, 15, 3).fill(0xe6a558).stroke({ color: 0x63380e, width: 2 });
        }
        this.picture(this.terrain, 'bush', x - 48, 23, 118);
        this.picture(this.terrain, 'sprig', x + 24, 2 - height * 0.49, 56).rotation = 0.55;
    }

    /** The ground, the ledges and the gate. */
    private pave(run: RabbitRun): void {
        const { end, pads } = run;
        for (const child of this.terrain.removeChildren()) child.destroy();
        this.doors.length = 0;
        const trail = TRAILS[run.room === 5 ? 1 : run.room];
        this.trees.visible = this.near.visible = !trail;
        this.sky.texture = this.loadedTexture(this.config.assets[run.room === 5 ? 'grotto' : trail?.sky ?? 'forest'] ?? null) ?? Texture.WHITE;
        const rock = trail?.rock ?? 0x302021;
        if (trail) {
            this.terrain.addChild(new Graphics().rect(-1500, 39, end + 5600, 1500).fill(rock));
            for (let i = -2; i * 570 < end + 2400; i++) {
                const strip = this.picture(this.terrain, trail.ledge, i * 570 + 285, 155 - trail.rim * 1.65, 614, 155);
                if (i % 2) strip.scale.x *= -1;
            }
        } else this.forestFloor(run);
        for (const z of run.zones) {
            if (z.kind === 'ladder') this.ladder(z.x, z.h);
            if (z.kind === 'tunnel') {
                this.terrain.addChild(new Graphics().ellipse(z.x, -42, 138, 72).fill(0x382316));
                this.picture(this.terrain, 'log', z.x, 20, 416, 229);
            }
            if (z.kind === 'vine') {
                const side = z.x % 1000 < 500 ? 1 : -1;
                const branch = this.picture(this.terrain, 'bough', z.x - side * 234, 21, 640, (z.h + 21) * 1.91);
                branch.scale.x *= side;
                this.picture(this.terrain, 'tree', z.x - side * 530, 55, 575, 740);
                this.picture(this.terrain, 'bush', z.x - side * 432, 20, 208);
            }
        }
        if (run.room === 5) {
            for (let i = 0; i < 5; i++) this.picture(this.terrain, 'bush', 74 + i * 211, 24, 134);
            this.picture(this.terrain, 'chest', 770, 5, 112);
        }
        if (run.room < 0) run.doors.forEach((x, i) => {
            const h = run.doorHeights[i], size = i === 5 ? 81 : 162;
            this.doors.push(this.picture(this.terrain, PORTALS[i], x, 6 - h, size, size));
            for (const side of [-1, 1]) {
                const leaves = this.picture(this.terrain, 'bush', x + side * size * 0.44, 9 - h, size * 0.53);
                leaves.scale.x *= side;
            }
        });
        for (const pad of pads) this.picture(this.terrain, trail?.ledge ?? 'ledge', pad.x, 90 - (trail?.rim ?? 15) - pad.h, pad.w, 90);
        this.gate = this.picture(this.terrain, 'gate', end, 5, 220);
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
            const hero = await RabbitHero.load(this.config.models, () => {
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

    /** The Emerald header has a pause button of its own. */
    private takePagePause(): void {
        const nav = this.uiLook.navigation;
        if (!nav || !this.uiLook.table?.palette.adventure) return;
        const pause = () => this.notify('pause');
        nav.pause = pause;
        this.once('destroyed', () => {
            if (nav.pause === pause) delete nav.pause;
        });
    }

    private listenToFingers(): void {
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            const { x, y } = e.getLocalPosition(this);
            if (this.pauseAt && Math.hypot(x - this.pauseAt.x, y - this.pauseAt.y) < 24) {
                this.notify('pause');
                return;
            }
            if (e.pointerType !== 'mouse' && !this.touch) {
                this.touch = true;
                this.placeControls();
            }
            if (this.run?.bagOpen) {
                this.notify('press', this.kit.select(x, y));
                return;
            }
            if (Math.hypot(x - this.kit.bag.x, y - this.kit.bag.y) < this.kit.bag.width * 0.6) {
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
            this.pave(run);
            this.fillLayers(run);
            this.camera = this.cameraGoal();
            this.lift = this.cameraLift(run);
        } else {
            run.items.forEach((item, i) => {
                if (!item.taken || before.items[i].taken) return;
                const colour = SPARK[item.kind] ?? GOLD;
                this.burst(item.x, -item.h, colour, 5);
                const target = item.kind === 'tank' ? this.kit.tank : item.kind === 'carrot' ? this.marks[0] : item.kind === 'gem' ? this.marks[1]
                    : item.kind === 'heart' ? this.hearts[before.hearts] : item.kind === 'coin' ? this.coin
                    : this.treasures[TREASURES.indexOf(item.kind)];
                if (target) this.rewards.launch(this.itemsLayer.children[i] as Sprite, target, run.time, colour, this.treasures.includes(target) || item.kind === 'tank', this.zoom);
            });
            run.foes.forEach((foe, i) => {
                if (foe.beaten && !before.foes[i].beaten) this.burst(foe.x, -36 - foe.h, 0xffca4e);
            });
            if (run.hearts < before.hearts) this.burst(run.x, -run.h - 55, 0xff4b41);
            this.camera += (this.cameraGoal() - this.camera) * Math.min(1, dt * 8);
            this.lift += (this.cameraLift(run) - this.lift) * Math.min(1, dt * 6);
            this.fly(dt);
        }
        if (run.phase !== 'playing') this.letGo();
        const ladder = run.climbing && run.zones.find(z => z.kind === 'ladder' && z.x === run.x);
        this.hero?.pose({
            facing: run.facing, vx: run.vx, vy: run.vy, hurt: run.hurt > 0, crouching: run.crouching,
            cast: run.hit / this.config.castSeconds, grounded: run.standing !== null,
            climbPhase: ladder ? run.h * Math.ceil(ladder.h / 39) / (2 * ladder.h) : undefined,
            swingAngle: run.swing?.angle, gliding: run.gliding, swimming: run.swimming, dt: Math.max(0, dt),
        });
        this.render();
    }

    private fillLayers(run: RabbitRun): void {
        for (const layer of [this.itemsLayer, this.foesLayer]) for (const child of layer.removeChildren()) child.destroy();
        for (const item of run.items) this.picture(this.itemsLayer, item.kind, item.x, -item.h, item.kind === 'carrot' || item.kind === 'coin' ? 38 : item.kind === 'gem' || item.kind === 'heart' ? 49 : 94);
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
        return Math.min(height / 720, Math.max(this.w / 540, height / 1350));
    }

    private cameraLift(run: RabbitRun) {
        const lake = run.zones.find(z => z.kind === 'lake' && Math.abs(run.x - z.x) < z.radius + 220);
        if (lake && lake.kind === 'lake' && run.h < 105) {
            const blend = clamp((lake.radius + 220 - Math.abs(run.x - lake.x)) / 230, 0, 1);
            return -blend * clamp(105 - run.h, 0, 210);
        }
        return Math.max(0, run.h - 225);
    }

    private cameraGoal(): number {
        const width = this.w / this.zoom;
        return clamp((this.run?.x ?? 0) - width * 0.32, 0, Math.max(0, (this.run?.end ?? this.config.end) + 175 - width));
    }

    protected render(): void {
        const run = this.run;
        if (!run) return;
        this.drawWorld(run);
        this.drawHud(run);
        this.kit.hud(run, this.w, this.h, this.pads.find(p => p.key === 'hit') ?? { x: 0, y: 0, r: 0 });
        this.rewards.updateFlights(run.time);
        if (this.rewards.pending(this.kit.tank)) this.kit.tank.visible = false;
        this.carrots.text = String(run.carrots - this.rewards.pending(this.marks[0]));
        this.gems.text = String(run.gems - this.rewards.pending(this.marks[1]));
        this.coins.text = String(run.coins - this.rewards.pending(this.coin));
        for (const slot of [...this.treasures, ...this.hearts]) if (this.rewards.pending(slot)) slot.alpha = 0.22;
        this.controlsShade = this.rewards.flash(run.passage?.progress ?? 0, (this.world.x + run.x) * this.zoom,
            (this.world.y - run.h - 68) * this.zoom - this.topInset, this.w, this.h, this.topInset);
    }

    private drawWorld(run: RabbitRun): void {
        const zoom = this.zoom,
            width = this.w / zoom,
            height = (this.h + this.topInset) / zoom,
            base = height * GROUND_AT;
        const { camera, lift, sky } = this;
        this.scenery.scale.set(zoom);
        const wide = Math.max(width + 430, height * 2);
        sky.setSize(wide, wide / 2);
        sky.position.set(wide / 2 - (wide - width) * (0.25 + (0.55 * camera) / run.end), height + (wide / 2 - height) * 0.42 + lift * 0.08);
        this.trees.position.set(-camera * 0.62, base + lift * 0.65);
        this.world.position.set(-camera, base + lift);
        this.near.position.set(-camera * 1.24, base + lift * 1.15);

        const gap = run.zones.find(z => z.kind === 'gap');
        const aboveGap = gap?.kind === 'gap' && Math.abs(run.x - gap.x) < gap.radius;
        this.gorge.visible = false;
        if (gap?.kind === 'gap') {
            const mix = clamp((gap.radius + 580 - Math.abs(run.x - gap.x)) / 580, 0, 1);
            this.gorge.visible = mix > 0;
            this.gorge.alpha = mix;
            this.gorge.setSize(wide, wide / 2);
            const margin = Math.max(0, (wide - width) / 2);
            this.gorge.position.set(width / 2 + clamp((gap.x - camera - width / 2) * 0.18, -margin, margin), height + (wide / 2 - height) * 0.55 + lift * 0.1);
            for (const layer of [this.trees, this.near]) for (const plant of layer.children) {
                const x = plant.x + layer.x + camera;
                plant.alpha = clamp((Math.abs(x - gap.x) - gap.radius - 135) / 190, 0, 1);
                if (layer === this.near) for (const z of run.zones) {
                    if (z.kind === 'lake' && Math.abs(x - z.x) < z.radius + 185) plant.alpha = 0;
                }
            }
        }

        this.gate.visible = run.room < 0 && run.relics.length === TREASURES.length;
        this.doors.forEach((door, i) => {
            const distance = Math.hypot(run.x - door.x, run.h - run.doorHeights[i]);
            door.visible = (i === 5 ? !run.scuba : !run.relics.includes(i)) && distance < 125;
            door.alpha = clamp((125 - distance) / 65, 0, 1);
        });
        this.foesLayer.visible = !this.enemies?.draw(run, camera, width);
        run.items.forEach((item, i) => {
            const sprite = this.itemsLayer.children[i];
            sprite.visible = !item.taken;
            sprite.y = 18 - item.h + Math.sin(run.time * 3 + item.x) * 5;
        });
        run.foes.forEach((foe, i) => {
            const sprite = this.foesLayer.children[i];
            sprite.visible = !foe.beaten;
            sprite.position.set(foe.x, -foe.h - Math.abs(Math.sin((run.time * 1.6 + i * 3) * 4)) * 5);
            sprite.scale.x = Math.abs(sprite.scale.x) * (foe.left ? 1 : -1); // the pictures look to the left
        });
        this.actor.position.set(run.x, 14 - run.h);
        this.actor.visible = true;
        this.actor.alpha = run.hurt > 0 ? 0.78 : 1;
        this.actor.scale.y = run.crouching ? 0.56 : 1;
        this.kit.draw(run, camera, width, this.hero?.palms);
        this.standIn.scale.set(run.facing, run.crouching ? 0.65 : 1);
        let floor = 0;
        for (const pad of run.pads) if (Math.abs(run.x - pad.x) < pad.w * 0.47 && run.h >= pad.h) floor = Math.max(floor, pad.h);
        this.shadow.position.set(run.x, -floor);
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
        const m = this.motes.clear();
        for (let i = 0; i < 42; i++) {
            const x = (((i * 193 - camera * 0.8 + run.time * 15) % width) + width) % width;
            m.circle(x, ((i * 111) % base) + Math.sin(run.time + i) * 20, 1 + (i % 3)).fill({ color: TRAILS[run.room]?.light ?? 0xffffb1, alpha: 0.4 + 0.35 * Math.sin(run.time * 2 + i) });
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
        this.pauseAt = this.uiLook.navigation?.pause ? null : { x: w / 2 + Math.min(PANEL_W, w - 24) / 2 - 24, y: 8 + PANEL_H / 2 };
        const s = clamp(Math.min(w / 390, h / 330), 0.62, 1.25);
        const y = h - 74 * s;
        this.pads = [
            { key: 'left', x: 52 * s, y, r: 36 * s },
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
        const room = width - 14 - 98 * tight - (this.pauseAt ? 38 : 0);
        [this.carrots, this.gems].forEach((text, i) => {
            const x = left + 14 + 104 * tight + (i * room) / 2;
            this.marks[i].position.set(x, row + 12);
            text.scale.set(tight);
            text.position.set(x + 15, row);
            if (glass) styleCaption(text, glass.preset);
        });
        const t = this.config.texts;
        const y = top + PANEL_H + 16;
        g.roundRect(left, y - 15, width, 30, 14).fill({ color: FACE, alpha: 0.88 });
        this.goal.text = run.room < 0 ? t.level + ' ' + run.level : t.rooms[run.room];
        this.goal.position.set(left + 10, y);
        this.goal.scale.set(1);
        this.goal.scale.set(Math.min(0.85, width * 0.33 / this.goal.width));
        this.treasures.forEach((icon, i) => {
            icon.position.set(left + width * (0.4 + i * 0.074), y + 11);
            icon.alpha = run.relics.includes(i) ? 1 : run.room === i ? 0.72 : 0.24;
        });
        this.coin.position.set(left + width * 0.8, y + 10);
        this.coins.position.set(left + width * 0.84, y);
        this.coins.scale.set(0.9 * tight);
        const near = run.entrance >= 0;
        const zone = run.zones.find(z => Math.abs(z.x - run.x) < (z.kind === 'tunnel' ? 205 : 78));
        const canyon = run.zones.find(z => z.kind === 'gap' && Math.abs(run.x - z.x) < z.radius + 390);
        const guide = canyon && !run.gliding ? 'Двоен скок • Задръж втория за полет'
            : run.gliding ? 'Задръж ↑ за полет'
            : run.checkpoint && run.time - run.checkpoint.time < 1.8 ? '⚑  Запазено при вратата'
            : run.swing ? '← →  Люлей се  •  ↑  Отскочи'
            : run.swimming ? (run.scuba ? '↓  Гмурни се' : 'Потърси акваланг в тайния проход')
            : zone?.kind === 'ladder' ? '↑  Катерене' : zone?.kind === 'vine' ? '↑  Хвани лианата'
            : zone?.kind === 'tunnel' ? '↓ + →  Пълзене' : run.airJump ? 'Задръж ↑ за делтапланер' : '';
        this.hint.text = near ? (this.touch ? 'Натисни вратата' : t.enter) : guide ? guide : run.room >= 0 ? '' : this.gate.visible ? t.open : run.x > run.end - 400 ? t.missing : '';
        this.hint.visible = !!this.hint.text;
        if (this.hint.visible) {
            this.help.visible = false;
            this.hint.position.set(this.w / 2, y + 38);
            this.hint.scale.set(1);
            this.hint.scale.set(Math.min(1, (width - 16) / this.hint.width));
            const w = this.hint.width + 16;
            g.roundRect((this.w - w) / 2, y + 22, w, 32, 12).fill({ color: FACE, alpha: 0.9 }).stroke({ color: GOLD, width: 1 });
        }
        const way = width - (this.pauseAt ? 78 : 40);
        const done = clamp(run.x / run.end, 0, 1);
        g.roundRect(left + 20, top + 41, way, 7, 3.5).fill({ color: 0x000000, alpha: 0.6 });
        g.roundRect(left + 20, top + 41, Math.max(7, way * done), 7, 3.5).fill(0x8fe04a);
        g.circle(left + 20 + Math.max(3.5, way * done), top + 44.5, 5).fill(0xffffff);

        const ink = glass ? this.frost.ink : 0xffffff;
        if (this.pauseAt) {
            const { x, y } = this.pauseAt;
            if (!glass) g.circle(x, y, 16).fill(0x0d0d10).stroke({ color: GOLD, width: 1.4 });
            for (const dx of [-6, 2]) g.roundRect(x + dx, y - 7, 4, 14, 1.5).fill(ink);
        }
        for (const pad of this.pads) this.drawPad(g, pad, ink);
    }

    private drawPad(g: Graphics, { key, x, y, r }: Pad, ink: number): void {
        const held = this.isHeld(key);
        const main = key === 'jump';
        if (this.uiLook.glass) this.panes.show(x - r, y - r, r * 2, r * 2, held ? 'pressed' : 'normal');
        else {
            g.circle(x, y, r).fill({ color: main ? 0xf09a1a : FACE, alpha: held ? 1 : 0.86 }).stroke({ color: held ? 0xffffff : GOLD, width: 2.4 });
            g.circle(x, y, r - 5).stroke({ color: GOLD, width: 1, alpha: 0.55 });
        }
        if (key === 'hit' && this.run && (this.run.entrance >= 0 || this.run.weapon !== 'bolt')) return;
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
