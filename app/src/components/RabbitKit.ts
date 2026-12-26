import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { RabbitRun } from './RabbitView';

export const RABBIT_KIT = ['bag', 'bomb', 'grenade', 'sling', 'blaster', 'mask', 'tank', 'glider', 'vine', 'ladder', 'tunnel', 'chest', 'coral', 'flag', 'wings', 'bolt', 'lavaDoor', 'groveDoor', 'iceDoor', 'moonDoor', 'sunDoor', 'reefDoor'] as const;
export const PORTALS = RABBIT_KIT.slice(16);
export const WEAPONS = ['bolt', 'sling', 'blaster', 'bomb', 'grenade'] as const;
export type RabbitWeapon = typeof WEAPONS[number];
export type RabbitZone = { x: number; h: number; kind: 'lake' | 'vine' | 'ladder' | 'tunnel' };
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
    airJump: boolean;
    swing?: { pivot: number; angle: number; speed: number };
    checkpoint?: { x: number; h: number; time: number };
}

type Kit = typeof RABBIT_KIT[number];

/** Draw only nearby equipment. Keep sprites pooled across frames and room changes. */
export class RabbitKit {
    private readonly pool: Sprite[] = [];
    private used = 0;
    private readonly effects: Graphics;
    private readonly water: Graphics;
    readonly bag: Sprite;
    readonly tank: Sprite;
    private readonly action: Sprite;
    private readonly menu: Container;
    private readonly slots: Sprite[];
    private readonly border: Graphics;
    private readonly label: Text;

    constructor(private readonly world: Container, ui: Container, private readonly texture: (name: Kit) => Texture) {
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

    draw(s: RabbitRun, left: number, width: number) {
        this.used = 0;
        const g = this.effects.clear(), water = this.water.clear();
        for (const z of s.zones) {
            if (z.x < left - 550 || z.x > left + width + 550) continue;
            if (z.kind === 'vine') {
                const a = s.swing?.pivot === z.x ? s.swing.angle : 0.07 * Math.sin(s.time * 2 + z.x);
                const held = s.swing?.pivot === z.x;
                const dx = held ? s.x + 22 * s.facing - z.x : Math.sin(a) * 235;
                const dy = held ? z.h - s.h - 94 : Math.cos(a) * 235;
                const vine = this.put('vine', z.x, -z.h + 5, 65, Math.hypot(dx, dy) * 1.12);
                vine.anchor.y = 0;
                vine.rotation = -Math.atan2(dx, dy);
                for (let j = 1; j <= 3; j++) this.put('vine', z.x, -z.h - 216 * j + 5, 65, 265).anchor.y = 0;
            }
            if (z.kind === 'lake') {
                const x = z.x - 270, y = -z.h;
                water.rect(x, y, 540, z.h + 12).fill({ color: 0x047ead, alpha: 0.38 });
                for (let i = 0; i <= 54; i++) {
                    const wave = y + 4 * Math.sin(s.time * 4 + i * 0.42);
                    if (i) water.lineTo(x + i * 10, wave);
                    else water.moveTo(x, wave);
                }
                water.stroke({ color: 0x90fdff, width: 5 });
                for (let i = 0; i < 22; i++) {
                    water.circle(x + (i * 181 % 540), -((s.time * 50 + i * 31) % z.h), 2 + i % 4)
                        .stroke({ color: 0xc5ffff, width: 1.4, alpha: 0.68 });
                }
            }
        }
        const { x, h, facing } = s;
        if (s.gliding) this.put('glider', x + facing * 13, -h - 145, 246, 145, facing);
        if (s.swimming && s.scuba) {
            this.put('tank', x - facing * 28, -h - 58, 38, 64, facing);
            this.put('mask', x + facing * 15, -h - 87, 54, 45, facing);
        }
        if (s.airJump && s.vy > 0) this.put('wings', x, -h + 8, 104, 51).alpha = Math.min(1, s.vy / 380);
        if (s.weapon !== 'bolt' && !s.swimming && !s.swing && !s.climbing && !s.gliding) {
            this.put(s.weapon, x + facing * 35, -h - (s.crouching ? 32 : 58), 52, 48, facing);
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
