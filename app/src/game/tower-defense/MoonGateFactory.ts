import { ActionBar, Backdrop, Banner, BuildMenu, DefenseField, DefenseHud, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { TowerDefenseLogic } from './TowerDefenseLogic';
import { CELL, MOON_MAP, MOON_MARKS, MOON_TOWERS, type MoonGateConfig, type MoonTower } from './config';

/** Everything on the „Пазители на Лунната порта“ screen. */
export interface MoonGateComponents {
    backdrop: Backdrop;
    hud: DefenseHud;
    field: DefenseField;
    menu: BuildMenu;
    hint: TextPlate;
    bar: ActionBar;
    banner: Banner;
}

/** Width of the map, the HUD and the bars in the phone frame. */
export const MOON_WIDTH = 384;
/** Actions of the bottom bar. */
export const START = 'START';
export const PAUSE = 'PAUSE';

/** Asset role of each tower / enemy kind (pack `mystic-world`). */
const TOWER_ROLES: Record<MoonTower, string> = { obelisk: 'towerMoonBolt', lantern: 'towerFrostLantern', bloom: 'towerThornBloom' };
const ENEMY_ROLES = { wisp: 'enemyWisp', golem: 'enemyMossGolem' } as const;

/** Night palette of the drawn map: dark violet ground, warm light path, sparks of turquoise and moon gold. */
const TILES = { cell: CELL, ground: 0x241a3d, groundAlt: 0x2a1f46, path: 0xe9cfa0, pathEdge: 0xb48a62, deco: [0x4a3a78, 0x4fd6c8, 0x6c5aa6, 0xf0b96a] };
const SHOTS = { obelisk: { color: 0xffd27a, width: 4 }, lantern: { color: 0x8fe9ff, width: 6 }, bloom: { color: 0xff8fc0, width: 4 } };
const PLATE = { fill: 0x2c2149, fillAlpha: 0.94, border: 0x6f5aa8, borderWidth: 2, radius: 10 } as const;

/** Reach in cells, Bulgarian style: 2,5. */
export const cellsText = (radius: number): string => `${Math.round((radius / CELL) * 10) / 10}`.replace('.', ',');

/** Creates the components and the logic of „Пазители на Лунната порта“ (pack `mystic-world`, pixel art). */
export class MoonGateFactory extends GameFactory<MoonGateConfig, MoonGateComponents, TowerDefenseLogic> {
    protected readonly assetRoles = [...Object.values(TOWER_ROLES), ...Object.values(ENEMY_ROLES), 'defenseGate'];

    createLogic(): TowerDefenseLogic {
        return new TowerDefenseLogic();
    }

    createComponents(): MoonGateComponents {
        const t = this.config.texts;
        const rules = this.config.rules;
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x15102a, radius: 0 }, board: null } }),
            hud: this.create(DefenseHud, { width: MOON_WIDTH, height: 58, baseMax: rules.startBase, showPause: false, texts: { base: t.life, supplies: t.mana, wave: t.wave, pause: t.pause } }),
            field: this.create(DefenseField, {
                width: MOON_WIDTH,
                map: MOON_MAP,
                pads: [...rules.pads],
                route: [...rules.route],
                tiles: TILES,
                clip: true,
                pixelArt: true,
                entry: MOON_MARKS.entry,
                base: MOON_MARKS.gate,
                padSize: 56,
                hitSize: 72,
                towerSize: 50,
                enemySize: 46,
                baseSize: 100,
                baseRing: 0x4fd6c8,
                anchors: { obelisk: 1, lantern: 1, bloom: 1, golem: 1, wisp: 0.5 },
                shots: SHOTS,
                captions: { entry: null, base: MOON_MARKS.gateCaption },
                texts: { entry: t.entry, base: t.gate },
                assets: {
                    board: null,
                    base: this.asset('defenseGate'),
                    towers: Object.fromEntries(MOON_TOWERS.map((k) => [k, this.asset(TOWER_ROLES[k])])),
                    enemies: { wisp: this.asset(ENEMY_ROLES.wisp), golem: this.asset(ENEMY_ROLES.golem) },
                },
            }),
            menu: this.create(BuildMenu, {
                width: MOON_WIDTH,
                height: 112,
                gap: 8,
                pixelArt: true,
                items: MOON_TOWERS.map((kind) => ({
                    id: kind,
                    picture: this.asset(TOWER_ROLES[kind]),
                    texts: { name: t.towers[kind].name, effect: t.towers[kind].effect, cost: `${rules.towers[kind].cost}`, range: `${cellsText(rules.towers[kind].radius)} ${t.cells}` },
                })),
            }),
            hint: this.create(TextPlate, { width: MOON_WIDTH, height: 34, texts: { text: '' }, fontScale: 0.44, assets: { background: PLATE, icon: null } }),
            bar: this.create(ActionBar, {
                maxWidth: MOON_WIDTH,
                buttonHeight: 52,
                gap: 10,
                fontSize: 18,
                actions: [
                    { id: START, label: t.startWave, variant: 'primary' },
                    { id: PAUSE, label: t.pause, variant: 'secondary' },
                ],
            }),
            banner: this.create(Banner, { width: 300, height: 84, textColor: 0xf3ecff, assets: { info: PLATE, success: { ...PLATE, fill: 0x1f5f5a, border: 0x4fd6c8 }, warning: PLATE, danger: { ...PLATE, fill: 0x7a2a45 } } }),
        };
    }

    /** A dialog (pause, the end). */
    dialog(settings: { title: string; message?: string; dismiss?: string | null; buttons: { label: string; value: string; primary?: boolean }[] }): Modal {
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, variant: b.primary ? ('primary' as const) : ('secondary' as const) })),
            buttonLayout: 'column',
            dismissValue: settings.dismiss ?? null,
            width: 320,
            assets: { dialog: PLATE, dim: 0.6 },
        });
    }
}
