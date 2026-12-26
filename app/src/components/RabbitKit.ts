import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { RabbitRun } from './RabbitView';

export const RABBIT_KIT = ['bag', 'bomb', 'grenade', 'sling', 'blaster', 'mask', 'tank', 'glider', 'vine', 'ladder', 'tunnel', 'chest', 'coral', 'flag', 'wings', 'bolt', 'lavaDoor', 'groveDoor', 'iceDoor', 'moonDoor', 'sunDoor', 'reefDoor', 'lake', 'bough', 'log', 'sprig', 'cliff', 'gorge', 'grotto'] as const;
export const PORTALS = RABBIT_KIT.slice(16, 22);
export const WEAPONS = ['bolt', 'sling', 'blaster', 'bomb', 'grenade'] as const;
export type RabbitWeapon = typeof WEAPONS[number];
export type RabbitZone = { x: number; h: number; kind: 'vine' | 'ladder' | 'tunnel' } | { x: number; h: number; radius: number; kind: 'lake' | 'gap' };
export interface RabbitGear {
    doorHeights: number[];
    entrance: number;
    zones: RabbitZone[];
    scuba: boolean;
    weapon: RabbitWeapon;
    bagOpen: boolean;
    shots: { kind: RabbitWeapon; x: number; h: number; vx: number; vy: number; life: number; blast: number }[];
    swimming: boolean;
    climbing: boolean;
    gliding: boolean;
    takeoff: number;
    airJump: boolean;
    swing?: { pivot: number; angle: number; speed: number };
    checkpoint?: { x: number; h: number; time: number };
}

type Grip = { x: number; y: number };
type Kit = typeof RABBIT_KIT[number];

/** Draw only nearby equipment. Keep sprites pooled across frames and room changes. */
export class RabbitKit {
    private readonly pool: Sprite[] = [];
    private used = 0;
    private readonly rope: Graphics;
    private readonly wing: Sprite;
    private readonly effects: Graphics;
    private readonly water: Graphics;
    readonly bag: Sprite;
    readonly tank: Sprite;
    private readonly action: Sprite;
    private readonly menu: Container;
    private readonly slots: Sprite[];
    private readonly border: Graphics;
    private readonly label: Text;

    constructor(private readonly world: Container, rigging: Container, ui: Container, private readonly texture: (name: Kit) => Texture) {
        this.rope = rigging.addChild(new Graphics());
        this.wing = rigging.addChild(new Sprite());
        this.wing.visible = false;
        this.effects = world.addChild(new Graphics());
        this.water = world.addChild(new Graphics());
        const icon = (parent: Container, key: Kit) => {
            const s = parent.addChild(new Sprite(texture(key)));
            s.anchor.set(0.5);
            return s;
        };
        this.bag = icon(ui, 'bag');
        this.tank = icon(ui, 'tank');
        this.tank.anchor.y = 1;
        this.action = icon(ui, 'bolt');
        this.menu = ui.addChild(new Container());
        this.border = this.menu.addChild(new Graphics());
        this.slots = WEAPONS.map(k => icon(this.menu, k));
        this.label = this.menu.addChild(new Text({ style: { fill: 0xffe399, fontSize: 16, fontWeight: 'bold' } }));
        this.label.anchor.set(0.5);
    }

    private put(key: Kit, x: number, y: number, w: number, h = w, facing = 1) {
        const s = this.pool[this.used] ?? (this.pool[this.used] = this.world.addChild(new Sprite()));
        this.used++;
        s.visible = true;
        s.texture = this.texture(key);
        s.position.set(x, y);
        s.anchor.set(0.5);
        s.setSize(w, h);
        s.scale.x = Math.abs(s.scale.x) * facing;
        s.rotation = 0;
        s.alpha = 1;
        return s;
    }

    /** A single flexible stem. Its free end lags on release, leaves follow each local tangent. */
    private readonly stems = new Map<number, { time: number; x: number; y: number; bend: number }>();

    private vine(s: RabbitRun, z: RabbitZone, grip?: Grip) {
        const g = this.rope;
        const held = s.swing?.pivot === z.x;
        const phase = s.time * 2.4 + z.x;
        const dx = held ? s.x - z.x + (grip?.x ?? 0) : Math.sin(phase) * 29;
        const dy = held ? z.h - s.h - (grip?.y ?? 101) - 6 : 231 + Math.cos(phase * 2) * 4;
        const bend = held ? -s.swing!.speed * 9 : 19 * Math.sin(phase - 1);
        let state = this.stems.get(z.x);
        if (!state || s.time < state.time || s.time - state.time > 0.3) {
            state = { time: s.time, x: dx, y: dy, bend };
            this.stems.set(z.x, state);
        }
        const dt = s.time - state.time;
        const follow = held ? 1 : 1 - Math.exp(-dt * 6);
        state.x += (dx - state.x) * follow;
        state.y += (dy - state.y) * follow;
        state.bend += (bend - state.bend) * (1 - Math.exp(-dt * 8));
        state.time = s.time;
        const path: number[] = [];
        for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            const bow = Math.sin(t * Math.PI) * (state.bend + 6 * Math.sin(phase + t * 7));
            const x = z.x + state.x * t + bow, y = -z.h + state.y * t;
            if (i % 4 === 2) {
                const side = i % 8 === 2 ? 1 : -1;
                const size = 56 - 28 * t;
                const leaf = this.put('sprig', x, y, size, size * 0.65, side);
                leaf.anchor.set(0.06, 0.55);
                leaf.rotation = -Math.atan2(x - path[path.length - 2], y - path[path.length - 1]) + side * (0.62 + 0.14 * Math.sin(phase + i));
            }
            path.push(x, y);
        }
        for (const [width, color] of [[15, 0x332715], [11, 0x7d571e], [6, 0x9cad23], [2, 0xe7ee72]]) {
            g.poly(path, false).stroke({ width, color, cap: 'round', join: 'round' });
        }
        for (let i = 4; i < path.length - 2; i += 6) {
            g.moveTo(path[i] - 5, path[i + 1] + 4).lineTo(path[i] + 5, path[i + 1] - 4)
                .stroke({ width: 3, color: 0x534719 });
        }
        g.ellipse(z.x + state.x, -z.h + state.y + 7, 13, 16).stroke({ color: 0x422a12, width: 10 })
            .ellipse(z.x + state.x, -z.h + state.y + 7, 13, 16).stroke({ color: 0xd4ac34, width: 5 });
    }

    draw(s: RabbitRun, left: number, width: number, grip?: Grip) {
        this.used = 0;
        this.rope.clear();
        const g = this.effects.clear(), water = this.water.clear();
        for (const z of s.zones) {
            if (z.x < left - 1200 || z.x > left + width + 1200) continue;
            if (z.kind === 'vine') this.vine(s, z, grip);
            if (z.kind === 'gap') {
                for (const sign of [-1, 1]) {
                    const x = z.x + sign * (z.radius + 78);
                    g.moveTo(x, 2).lineTo(x, -128).stroke({ color: 0x523015, width: 9 });
                    g.moveTo(x - 2, 0).lineTo(x - 2, -128).stroke({ color: 0xe4b468, width: 3 });
                    for (let i = 0; i < 6; i++) {
                        const y = -110 + Math.sin(s.time * 6 - i * 0.8) * i * 1.1;
                        g.moveTo(x - sign * i * 13, y).lineTo(x - sign * (i + 1) * 13, y + 1)
                            .stroke({ width: 32 - i * 3, color: i % 2 ? 0xfff6cd : 0xe04715 });
                    }
                }
                for (let i = 0; i < 16; i++) {
                    const t = (s.time * 0.42 + i * 0.34) % 1;
                    const x = z.x + (i * 197 % 1180) - 590 + 50 * Math.sin(t * 3);
                    const y = 110 - 590 * t;
                    g.moveTo(x, y).quadraticCurveTo(x + 25, y - 25, x + 5, y - 65)
                        .stroke({ width: 3, color: 0xffffff, alpha: 0.54 * Math.sin(t * Math.PI) });
                }
            }
            if (z.kind === 'lake') {
                const y = -z.h;
                water.moveTo(z.x - 360, y).lineTo(z.x + 360, y)
                    .quadraticCurveTo(z.x + 335, y + 179, z.x + 210, y + 179)
                    .lineTo(z.x - 210, y + 179).quadraticCurveTo(z.x - 335, y + 179, z.x - 360, y)
                    .fill({ color: 0x1bbac5, alpha: 0.11 });
                for (let i = 0; i < 38; i++) {
                    const x = z.x - 350 + i * 18;
                    const wave = y + 3 * Math.sin(s.time * 3 + i * 0.55);
                    if (Math.sin(i + s.time * 3) > 0) water.moveTo(x, wave).lineTo(x + 19, wave - 1)
                        .stroke({ color: 0xf3ffff, width: 2, alpha: 0.68 });
                }
                for (let i = 0; i < 21; i++) {
                    const t = (s.time * 0.32 + i * 0.31) % 1;
                    water.circle(z.x + (i * 181 % 570) - 285 + Math.sin(t * 12) * 5, y + 155 * (1 - t), 2 + i % 4)
                        .stroke({ color: 0xc5ffff, width: 1.4, alpha: 0.55 * Math.sin(t * Math.PI) });
                }
                if (s.swimming && Math.abs(s.x - z.x) < z.radius) {
                    const depth = -s.h - y;
                    if (depth < 77) {
                        for (let i = 0; i < 3; i++) {
                            const t = (s.time * 1.8 + i / 3) % 1;
                            water.ellipse(s.x - s.vx * t * 0.22, y + t * 6, 19 + t * 55, 3 + t * 7)
                                .stroke({ width: 3, color: 0xe2ffff, alpha: 1 - t });
                        }
                    } else for (let i = 0; i < 5; i++) {
                        const t = (s.time + i / 5) % 1;
                        water.circle(s.x + 30 * s.facing + 7 * Math.sin(8 * t), y + (depth - 78) * (1 - t), 2 + 5 * t)
                            .stroke({ width: 2, color: 0xddffff, alpha: 1 - t });
                    }
                }
            }
        }
        const { x, h, facing } = s;
        const wing = this.wing;
        wing.visible = s.gliding;
        if (s.gliding) {
            wing.texture = this.texture('glider');
            wing.setSize(263, 163);
            wing.scale.x = Math.abs(wing.scale.x) * facing;
            wing.position.set(x + (grip?.x ?? 0), -h - (grip?.y ?? 108) + 14);
            wing.anchor.set(0.56, 0.89);
            wing.rotation = facing * (Math.sin(s.time * 5) * 0.045 + 0.04);
        }
        if (s.swimming && s.scuba) {
            this.put('tank', x - facing * 15, -h - 69, 38, 64, facing).rotation = facing * 0.94;
            this.put('mask', x + facing * 33, -h - 78, 54, 45, facing);
        }
        if (s.airJump && s.vy > 0) this.put('wings', x, -h + 8, 104, 51).alpha = Math.min(1, s.vy / 380);
        if (s.weapon !== 'bolt' && !s.swimming && !s.swing && !s.climbing && !s.gliding) {
            const recoil = s.hit * 28;
            const gun = this.put(s.weapon, x + facing * (35 - recoil), -h - (s.crouching ? 32 : 58), 50, 42, facing);
            gun.rotation = -facing * recoil * 0.045;
        }
        for (const shot of s.shots) {
            if (shot.blast) {
                const t = 1 - shot.life / 0.26, r = shot.blast * Math.sqrt(t);
                g.circle(shot.x, -shot.h, r).fill({ color: 0xff7428, alpha: 0.6 * (1 - t) })
                    .stroke({ width: 10 * (1 - t), color: 0xffec93, alpha: 1 - t });
                for (let i = 0; i < 14; i++) g.circle(shot.x + r * Math.cos(i * 2.7), -shot.h + r * Math.sin(i * 2.7), 12 * (1 - t)).fill(0xffde41);
            } else if (shot.kind === 'bomb' || shot.kind === 'grenade') {
                this.put(shot.kind, shot.x, -shot.h, 43).rotation = shot.vx ? s.time * 8 : 0;
            } else {
                const laser = shot.kind === 'blaster';
                g.moveTo(shot.x, -shot.h).lineTo(shot.x - shot.vx * 0.055, -shot.h + shot.vy * 0.055)
                    .stroke({ color: laser ? 0x40ffff : 0xffca53, width: 8, alpha: 0.8 });
                g.circle(shot.x, -shot.h, laser ? 7 : 10).fill(laser ? 0xffffff : 0xb77633).stroke({ width: 2, color: 0xffffce });
            }
        }
        const flag = s.checkpoint;
        if (flag) this.put('flag', flag.x - 64, -flag.h - 40, 74, 86);
        for (let i = this.used; i < this.pool.length; i++) this.pool[i].visible = false;
    }

    select(x: number, y: number) {
        const index = this.slots.findIndex(slot => Math.hypot(x - slot.x, y - slot.y) <= slot.width * 0.72);
        return WEAPONS[index] ?? 'bag';
    }

    hud(s: RabbitRun, width: number, height: number, attack: { x: number; y: number; r: number }) {
        const unit = Math.min(width / 390, height / 330, 1.25);
        this.bag.position.set(width - 49 * unit, height - 165 * unit);
        this.bag.setSize(55 * unit, 55 * unit);
        this.tank.position.set(width - 32, 158);
        this.tank.setSize(30, 40);
        this.tank.visible = s.scuba;
        this.action.visible = s.entrance >= 0 || s.weapon !== 'bolt';
        this.action.texture = this.texture(PORTALS[s.entrance] ?? s.weapon);
        this.action.position.set(attack.x, attack.y);
        this.action.setSize(attack.r * 1.45, attack.r * 1.45);
        this.menu.visible = s.bagOpen;
        if (!s.bagOpen) return;
        const step = Math.min(76, (width - 32) / 5), y = height / 2;
        const g = this.border.clear();
        g.rect(0, 0, width, height).fill({ color: 0x08051c, alpha: 0.55 });
        g.roundRect(width / 2 - step * 2.5 - 8, y - 79, step * 5 + 16, 136, 22)
            .fill(0x21182a).stroke({ width: 2, color: 0xffd173 });
        this.label.position.set(width / 2, y - 54);
        this.label.text = 'Арсенал  •  ' + ['Магия', 'Прашка', 'Бластер', 'Бомба', 'Граната'][WEAPONS.indexOf(s.weapon)];
        this.slots.forEach((slot, i) => {
            slot.position.set(width / 2 + step * (i - 2), y + 8);
            slot.setSize(step * 0.69, step * 0.69);
            g.circle(slot.x, slot.y, step * 0.44).fill(s.weapon === WEAPONS[i] ? 0x99713d : 0x100e19)
                .stroke({ color: 0xffdc86, width: 1.4 });
        });
    }
}
