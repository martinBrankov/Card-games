import { SpriteLayer } from './base/SpriteLayer';
import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

const HUD_HEIGHT = 36;

export type ShooterEnemyKind = 'probe' | 'rock' | 'warden';
export type ShooterPickupKind = 'twin' | 'shield' | 'life';

export interface ShooterFieldConfig {
    sceneBackdrop: boolean;
    width: number;
    height: number;
    /** The ship's line and size. */
    shipY: number;
    shipR: number;
    assets: {
        /** Pictures (optional): the space behind, the ship, a probe, a meteor, the warden; drawn by code without them. */
        spaceShooterSpaceImage: string | null;
        spaceShooterShipImage: string | null;
        spaceShooterProbeImage: string | null;
        spaceShooterRockImage: string | null;
        spaceShooterWardenImage: string | null;
        spaceShooterLifeImage: string | null;
        spaceShooterShieldImage: string | null;
        spaceShooterTwinImage: string | null;
        spaceShooterFireImage: string | null;
        spaceShooterPlasmaImage: string | null;
        spaceShooterLaserImage: string | null;
        space: number;
        spaceLow: number;
        nebula: number;
        hull: number;
        trim: number;
        cockpit: number;
        flame: number;
        crystal: number;
        crystalCore: number;
        rock: number;
        rockDark: number;
        warden: number;
        wardenEye: number;
        myShot: number;
        theirShot: number;
        shield: number;
        life: number;
    };
}

export interface ShooterFieldState {
    ship: { x: number; lives: number; shield: boolean; twin: boolean; twinRemaining?: number; safe: boolean };
    enemies: { id: number; kind: ShooterEnemyKind; x: number; y: number; r: number; hp: number; maxHp: number; spin: number }[];
    shots: { x: number; y: number; mine: boolean; twin?: boolean; angle?: number }[];
    pickups: { kind: ShooterPickupKind; x: number; y: number }[];
    /** Seconds (the stars' drift, the flames, the blinking). */
    time: number;
    over: boolean;
}

export interface ShooterFieldCommands {
    setState: ShooterFieldState;
    /** A flash of sparks at a point (a hit, a downed enemy); size is its radius. */
    burst: { x: number; y: number; size: number; colour?: number };
    setInteractive: boolean;
}

export interface ShooterFieldOutput {
    /** The finger went down / moved / came up; x in the field. */
    press: number;
    drag: number;
    release: void;
}

const DEFAULTS: ShooterFieldConfig = {
    sceneBackdrop: false,
    width: 360,
    height: 520,
    shipY: 466,
    shipR: 16,
    assets: {
        spaceShooterSpaceImage: null,
        spaceShooterShipImage: null,
        spaceShooterProbeImage: null,
        spaceShooterRockImage: null,
        spaceShooterWardenImage: null,
        spaceShooterLifeImage: null,
        spaceShooterShieldImage: null,
        spaceShooterTwinImage: null,
        spaceShooterFireImage: null,
        spaceShooterPlasmaImage: null,
        spaceShooterLaserImage: null,
        space: 0x060a1c,
        spaceLow: 0x161c44,
        nebula: 0x5b3f9e,
        hull: 0x1f3a6b,
        trim: 0xc9a24b,
        cockpit: 0x7fe3ff,
        flame: 0xffa64d,
        crystal: 0x8e5cf7,
        crystalCore: 0xff6fae,
        rock: 0x6d5f53,
        rockDark: 0x3e342c,
        warden: 0x2d4a46,
        wardenEye: 0xff4d4d,
        myShot: 0xffd54f,
        theirShot: 0xff5c8a,
        shield: 0x6fe0ff,
        life: 0xe8505b,
    },
};

/** Stars in three layers: how fast each drifts down, px/s. */
const STAR_LAYERS = [10, 26, 60];
const STARS = 72;
const BURST_S = 0.5;

/**
 * A vertical space shooter's field (Космически стрелец): deep space with drifting stars in three layers and a
 * nebula, the player's gold-edged ship at the bottom (flames, a twin gun, a shield's ring, blinking while safe),
 * violet crystal probes, spinning meteors with cracks, the warden with its life bar, the shots and pickups, bursts
 * of sparks, and the life and equipment indicators above the field. Pictures replace the drawn ship and enemies when the pack has them.
 * The game sends the state every frame; the finger's press, drag and release are reported. Origin = top-left.
 */
export class ShooterField extends Component<ShooterFieldConfig, ShooterFieldCommands, ShooterFieldOutput> {
    private readonly hud = new Graphics({ label: 'Ship status' });
    private readonly back = new Graphics();
    private readonly stars = new Graphics();
    private readonly sprites = new SpriteLayer();
    private readonly things = new Graphics();
    private readonly view = new Container({ label: 'view' });
    private readonly clip = new Graphics();
    private readonly starList: { x: number; y: number; layer: number; size: number }[] = [];
    private readonly bursts: { x: number; y: number; size: number; colour: number; born: number }[] = [];
    private last: ShooterFieldState | null = null;
    private pressed = -1;
    private touchOn = true;

    constructor(settings?: Settings<ShooterFieldConfig>, context?: ComponentContext) {
        super('ShooterField', DEFAULTS, settings, context);
        this.view.addChild(this.back, this.stars, this.sprites, this.things);
        this.addChild(this.view, this.clip, this.hud);
        this.view.y = this.clip.y = HUD_HEIGHT;
        this.view.mask = this.clip;
        let seed = 12345;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let k = 0; k < STARS; k++) this.starList.push({ x: rnd(), y: rnd(), layer: k % 3, size: 0.6 + rnd() * (k % 3) * 0.7 });
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.down(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => e.pointerId === this.pressed && this.notify('drag', this.toLocal(e.global).x));
        this.on('pointerup', (e: FederatedPointerEvent) => this.up(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.up(e));
        this.on('pointercancel', (e: FederatedPointerEvent) => this.up(e));
        this.onCommand('setState', (s) => this.draw(s));
        this.onCommand('burst', (b) => this.bursts.push({ ...b, colour: b.colour ?? 0xffd54f, born: this.last?.time ?? 0 }));
        this.onCommand('setInteractive', (on) => {
            this.touchOn = on;
            if (!on) this.pressed = -1;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height + HUD_HEIGHT;
    }

    private down(e: FederatedPointerEvent): void {
        if (!this.touchOn) return;
        this.pressed = e.pointerId;
        this.notify('press', this.toLocal(e.global).x);
    }

    private up(e: FederatedPointerEvent): void {
        if (e.pointerId !== this.pressed) return;
        this.pressed = -1;
        this.notify('release');
    }

    protected render(): void {
        const { width, height, assets } = this.config;
        const g = this.back.clear();
        g.visible = !this.config.sceneBackdrop;
        const bands = 12;
        for (let k = 0; k < bands; k++) {
            const mix = k / (bands - 1);
            const ch = (sh: number) => Math.round(((assets.space >> sh) & 255) * (1 - mix) + ((assets.spaceLow >> sh) & 255) * mix);
            g.rect(0, (height / bands) * k, width, height / bands + 1).fill((ch(16) << 16) | (ch(8) << 8) | ch(0));
        }
        // a soft nebula
        for (const [x, y, r, a] of [[0.25, 0.3, 120, 0.1], [0.75, 0.55, 150, 0.08], [0.4, 0.75, 90, 0.07], [0.8, 0.15, 70, 0.06]]) {
            for (let ring = 1; ring <= 5; ring++) g.circle(x * width, y * height, r * (0.35 + ring * 0.13)).fill({ color: assets.nebula, alpha: a / 3.2 });
        }
        const picture = this.loadedTexture(assets.spaceShooterSpaceImage);
        if (picture) g.context.setFillStyle({ alpha: 1 }).texture(picture, 0xffffff, 0, 0, width, height);
        this.clip.clear().roundRect(0, 0, width, height, 10).fill(0xffffff);
        this.hitArea = new Rectangle(0, 0, width, this.layoutHeight);
        this.draw(this.last ?? { ship: { x: width / 2, lives: 3, shield: false, twin: false, safe: false }, enemies: [], shots: [], pickups: [], time: 0, over: false });
    }

    private draw(s: ShooterFieldState): void {
        this.last = s;
        const { width, height, assets } = this.config;
        const st = this.stars.clear();
        for (const star of this.starList) {
            const y = (star.y * height + s.time * STAR_LAYERS[star.layer]) % height;
            st.circle(star.x * width, y, star.size).fill({ color: 0xffffff, alpha: 0.35 + star.layer * 0.25 });
        }
        this.sprites.beginFrame();
        const g = this.things.clear();
        for (const p of s.pickups) this.pickup(g, p.kind, p.x, p.y, s.time);
        for (const e of s.enemies) {
            if (e.kind === 'probe') this.probe(g, e.x, e.y, e.r, s.time + e.id);
            else if (e.kind === 'rock') this.rock(g, e.id, e.x, e.y, e.r, e.spin, e.hp / e.maxHp);
            else this.warden(g, e.x, e.y, e.r, e.hp / e.maxHp, s.time);
        }
        for (const shot of s.shots) {
            const picture = this.loadedTexture(!shot.mine ? assets.spaceShooterFireImage
                : shot.twin ? assets.spaceShooterPlasmaImage : assets.spaceShooterLaserImage);
            if (picture) {
                const bolt = this.sprites.place(picture, shot.x, shot.y, shot.mine ? 20 : 23, shot.mine ? 32 : 27, .5, shot.mine ? .25 : .8);
                bolt.rotation = shot.angle ?? 0;
            } else if (shot.mine) g.roundRect(shot.x - 1.5, shot.y - 6, 3, 12, 1.5).fill(assets.myShot).rect(shot.x - 0.5, shot.y - 5, 1, 8).fill(0xffffff);
            else g.circle(shot.x, shot.y, 7).fill({ color: assets.theirShot, alpha: 0.3 }).circle(shot.x, shot.y, 3.6).fill(assets.theirShot).circle(shot.x, shot.y, 1.6).fill(0xffffff);
        }
        const blink = s.ship.safe && Math.floor(s.time * 12) % 2 === 0;
        if (!s.over) this.ship(g, s.ship.x, this.config.shipY, s.ship, blink ? 0.35 : 1, s.time);
        this.sparks(g, s.time);
        this.drawStatus(s.ship);
    }

    /** Keep the indicators outside the clipped flight path, even when enemies enter from above. */
    private drawStatus(ship: ShooterFieldState['ship']): void {
        const { width, assets } = this.config;
        const g = this.hud.clear();
        const y = HUD_HEIGHT / 2;
        const life = this.loadedTexture(assets.spaceShooterLifeImage);
        const shield = this.loadedTexture(assets.spaceShooterShieldImage);
        const twin = this.loadedTexture(assets.spaceShooterTwinImage);
        const slots = Math.max(3, ship.lives);
        const left = width / 2 - (slots + 2) * 15 - 8;
        const divider = left + slots * 30 + 8;
        const right = divider + 68;
        g.roundRect(left - 5, 1, right - left + 10, 34, 17)
            .fill({ color: 0x100e20, alpha: 0.88 }).stroke({ color: assets.trim, width: 1 });
        g.moveTo(divider, 8).lineTo(divider, 28).stroke({ color: assets.trim, alpha: 0.65, width: 1 });
        for (let i = 0; i < slots + 2; i++) {
            const isShield = i === slots;
            const active = i < slots ? i < ship.lives : isShield ? ship.shield : ship.twin;
            const token = i < slots ? life : isShield ? shield : twin;
            const x = left + 15 + i * 30 + (i >= slots ? 16 : 0);
            if (token) {
                g.context.setFillStyle({ alpha: active ? 1 : 0.24 }).texture(token, 0xffffff, x - 13, y - 13, 26, 26);
            } else {
                this.pickup(g, i < slots ? 'life' : isShield ? 'shield' : 'twin', x, y, 0);
                if (!active) g.circle(x, y, 13).fill({ color: 0x100e20, alpha: 0.8 });
            }
            if (isShield && active) g.circle(x, y, 14).stroke({ color: assets.shield, width: 1.5 });
            if (i === slots + 1 && ship.twin) {
                const start = -Math.PI / 2;
                g.moveTo(x, y - 14).arc(x, y, 14, start, start + 2 * Math.PI * (ship.twinRemaining ?? 1))
                    .stroke({ color: assets.myShot, width: 2 });
            }
        }
    }

    /** The player's ship: a swallow-tailed dart with a gold edge, a cockpit, two flames; the twin gun's barrels; the shield's ring. */
    private ship(g: Graphics, x: number, y: number, ship: ShooterFieldState['ship'], alpha: number, time: number): void {
        const { assets, shipR } = this.config;
        const k = shipR / 16;
        const flicker = 5 + Math.abs(Math.sin(time * 37)) * 5;
        for (const side of [-1, 1]) {
            g.poly([x + side * 5 * k - 3 * k, y + 13 * k, x + side * 5 * k + 3 * k, y + 13 * k, x + side * 5 * k, y + (14 + flicker) * k]).fill({ color: assets.flame, alpha: alpha * 0.9 });
            g.poly([x + side * 5 * k - 1.5 * k, y + 13 * k, x + side * 5 * k + 1.5 * k, y + 13 * k, x + side * 5 * k, y + (14 + flicker * 0.5) * k]).fill({ color: 0xfff2a8, alpha });
        }
        const picture = this.loadedTexture(assets.spaceShooterShipImage);
        if (picture) g.context.setFillStyle({ alpha }).texture(picture, 0xffffff, x - 24 * k, y - 26 * k, 48 * k, 44 * k);
        else {
            const pts = [0, -24, 6, -8, 20, 8, 18, 13, 7, 9, 4, 15, -4, 15, -7, 9, -18, 13, -20, 8, -6, -8];
            g.poly(pts.map((v, i) => (i % 2 ? y : x) + v * k)).fill({ color: assets.hull, alpha }).stroke({ color: assets.trim, width: 1.6, alpha });
            g.poly([x, y - 18 * k, x + 2 * k, y + 8 * k, x - 2 * k, y + 8 * k]).fill({ color: assets.trim, alpha: alpha * 0.5 });
            g.ellipse(x, y - 6 * k, 3.5 * k, 6 * k).fill({ color: assets.cockpit, alpha });
        }
        if (ship.twin) for (const side of [-1, 1]) g.roundRect(x + side * 9 * k - 1.5 * k, y - 12 * k, 3 * k, 9 * k, 1).fill({ color: assets.myShot, alpha });
        if (ship.shield) {
            const r = 27 * k;
            const pulse = 0.5 + 0.5 * Math.sin(time * 4);
            g.circle(x, y, r).fill({ color: assets.shield, alpha: 0.07 })
                .stroke({ color: 0x269cff, width: 5 * k, alpha: 0.18 + pulse * 0.12 });
            g.circle(x, y, r).stroke({ color: assets.shield, width: 1.3 * k, alpha: 0.8 });
            for (let i = 0; i < 3; i++) {
                const a = i * Math.PI * 2 / 3 + time * 1.2;
                g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r).arc(x, y, r, a, a + 0.62).stroke({ color: 0xe6fcff, width: 2 * k });
                g.circle(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.7 * k).fill(assets.trim);
            }
        }
    }

    /** A violet crystal probe with a glowing core and two feelers. */
    private probe(g: Graphics, x: number, y: number, r: number, time: number): void {
        const { assets } = this.config;
        const picture = this.loadedTexture(assets.spaceShooterProbeImage);
        if (picture) {
            g.context.setFillStyle({ alpha: 1 }).texture(picture, 0xffffff, x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
            return;
        }
        const wob = Math.sin(time * 4) * 0.15;
        const pts = [[0, -1], [0.75, -0.3], [0.5, 0.65], [0, 1], [-0.5, 0.65], [-0.75, -0.3]];
        g.moveTo(x - 0.35 * r, y - 0.8 * r).lineTo(x - 0.6 * r, y - 1.25 * r).moveTo(x + 0.35 * r, y - 0.8 * r).lineTo(x + 0.6 * r, y - 1.25 * r).stroke({ color: assets.crystal, width: 1.5 });
        g.poly(pts.flatMap(([a, b]) => [x + (a + wob * b) * r, y + b * r])).fill(assets.crystal).stroke({ color: 0xd9c6ff, width: 1.4 });
        g.poly([x, y - r, x + 0.75 * r, y - 0.3 * r, x, y]).fill({ color: 0xffffff, alpha: 0.18 });
        const glow = 0.3 + Math.abs(Math.sin(time * 5)) * 0.15;
        g.circle(x, y + 0.05 * r, r * 0.55).fill({ color: assets.crystalCore, alpha: glow }).circle(x, y + 0.05 * r, r * 0.28).fill(assets.crystalCore);
    }

    /** A meteor: a lumpy stone (its shape from its id) with craters, turning; cracks once it is hit. */
    private rock(g: Graphics, id: number, x: number, y: number, r: number, spin: number, health: number): void {
        const { assets } = this.config;
        const picture = this.loadedTexture(assets.spaceShooterRockImage);
        if (picture) this.sprites.place(picture, x, y, r * 2.3, r * 2.3).rotation = spin;
        else {
            const pts: number[] = [];
            for (let k = 0; k < 9; k++) {
                const a = spin + (k / 9) * Math.PI * 2;
                const rr = r * (0.8 + (((id * 37 + k * 53) % 17) / 17) * 0.22);
                pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
            }
            g.poly(pts).fill(assets.rock).stroke({ color: assets.rockDark, width: 2 });
            for (const [d, a, cr] of [[0.4, 0.5, 0.22], [0.45, 2.6, 0.16], [0.2, 4.2, 0.13]]) g.circle(x + Math.cos(spin + a) * d * r, y + Math.sin(spin + a) * d * r, cr * r).fill(assets.rockDark);
        }
        if (health < 1) {
            g.moveTo(x - r * 0.5, y - r * 0.3).lineTo(x, y + r * 0.1).lineTo(x + r * 0.2, y + r * 0.6);
            if (health < 0.5) g.moveTo(x, y + r * 0.1).lineTo(x + r * 0.55, y - r * 0.25);
            g.stroke({ color: 0xffb066, width: 1.6, alpha: 0.9 });
        }
    }

    /** The warden: a wide armoured ship with gold edges, a red eye, two pods, three guns and its life bar. */
    private warden(g: Graphics, x: number, y: number, r: number, health: number, time: number): void {
        const { assets } = this.config;
        const k = r / 34;
        const picture = this.loadedTexture(assets.spaceShooterWardenImage);
        if (picture) g.context.setFillStyle({ alpha: 1 }).texture(picture, 0xffffff, x - 44 * k, y - 30 * k, 88 * k, 56 * k);
        else {
            for (const dx of [-10, 0, 10]) g.rect(x + dx * k - 2 * k, y + 12 * k, 4 * k, 10 * k).fill(assets.rockDark);
            g.poly([-34, -6, -22, -20, 22, -20, 34, -6, 24, 14, -24, 14].map((v, i) => (i % 2 ? y : x) + v * k)).fill(assets.warden).stroke({ color: assets.trim, width: 2 });
            g.poly([-14, -20, 14, -20, 8, -27, -8, -27].map((v, i) => (i % 2 ? y : x) + v * k)).fill(assets.warden).stroke({ color: assets.trim, width: 1.5 });
            for (const side of [-1, 1]) g.circle(x + side * 30 * k, y + 4 * k, 7 * k).fill(0xe0a030).stroke({ color: assets.rockDark, width: 1.5 });
            const pulse = 1 + Math.sin(time * 5) * 0.1;
            g.circle(x, y - 3 * k, 12 * k * pulse).fill({ color: assets.wardenEye, alpha: 0.25 }).circle(x, y - 3 * k, 8 * k).fill(assets.wardenEye).circle(x - 2.5 * k, y - 5.5 * k, 2.4 * k).fill(0xffffff);
        }
        const w = 80 * k;
        g.roundRect(x - w / 2, y - 40 * k, w, 6, 3).fill({ color: 0x000000, alpha: 0.6 }).stroke({ color: assets.trim, width: 1 });
        g.roundRect(x - w / 2 + 1, y - 40 * k + 1, Math.max(0, (w - 2) * health), 4, 2).fill(health > 0.35 ? 0xe0a030 : assets.wardenEye);
    }

    /** A falling pickup: a glowing orb with its sign – two barrels, a ring, a heart. */
    private pickup(g: Graphics, kind: ShooterPickupKind, x: number, y: number, time: number): void {
        const { assets } = this.config;
        const colour = kind === 'twin' ? assets.myShot : kind === 'shield' ? assets.shield : assets.life;
        const r = 11 * (1 + Math.sin(time * 6) * 0.06);
        const token = this.loadedTexture(kind === 'twin' ? assets.spaceShooterTwinImage
            : kind === 'shield' ? assets.spaceShooterShieldImage : assets.spaceShooterLifeImage);
        if (token) {
            const size = r * 2.85;
            g.circle(x, y, size * .61).fill({ color: colour, alpha: .19 });
            g.context.setFillStyle({ alpha: 1 }).texture(token, 0xffffff, x - size / 2, y - size / 2, size, size);
            const a = time * 3 + x;
            g.circle(x + Math.cos(a) * size * .5, y + Math.sin(a) * size * .5, 1.6).fill(0xfffadc);
            return;
        }
        g.circle(x, y, r + 5).fill({ color: colour, alpha: 0.18 }).circle(x, y, r).fill({ color: 0x0b1030, alpha: 0.85 }).stroke({ color: colour, width: 2 });
        if (kind === 'twin') g.roundRect(x - 4.5, y - 5, 3, 10, 1).fill(colour).roundRect(x + 1.5, y - 5, 3, 10, 1).fill(colour);
        else if (kind === 'shield') g.circle(x, y, 5.5).stroke({ color: colour, width: 2 });
        else g.circle(x - 2.6, y - 1.5, 3).fill(colour).circle(x + 2.6, y - 1.5, 3).fill(colour).poly([x - 5.4, y - 0.5, x + 5.4, y - 0.5, x, y + 5.5]).fill(colour);
    }

    /** Bursts: a ring that grows and sparks that fly out and fade. */
    private sparks(g: Graphics, time: number): void {
        for (let k = this.bursts.length - 1; k >= 0; k--) {
            const b = this.bursts[k];
            const age = time - b.born;
            if (age > BURST_S || age < 0) {
                this.bursts.splice(k, 1);
                continue;
            }
            const t = age / BURST_S;
            g.circle(b.x, b.y, b.size * (0.4 + t)).stroke({ color: b.colour, width: 2, alpha: 1 - t });
            for (let n = 0; n < 8; n++) {
                const a = (n / 8) * Math.PI * 2 + b.size;
                const d = b.size * (0.3 + t * 1.3);
                g.circle(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 2 * (1 - t) + 0.5).fill({ color: b.colour, alpha: 1 - t });
            }
        }
    }
}
