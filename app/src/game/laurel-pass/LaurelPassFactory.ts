import { ActionBar, Backdrop, Banner, DefenseField, DefenseHud, DefenseShop, Modal, Picture, TextPlate, TowerMenu } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GLASS_ROLES, glassButton, type GlassPictures } from '../skins/pictureLooks';
import { TowerDefenseLogic } from '../tower-defense';
import { LAUREL_MAP, LAUREL_MARKS, LAUREL_WATER, TOWER_ACTIONS, TOWER_KINDS, type LaurelPassConfig } from './config';

/** Everything on the „Лавровият проход“ screen. */
export interface LaurelPassComponents {
    backdrop: Backdrop;
    /** The map with the road, the glowing pads, the towers and the Celts. */
    field: DefenseField;
    hud: DefenseHud;
    /** The Roman commander who points at the hint; a tap goes on to his next bubble or hides him. */
    advisor: Picture;
    /** His speech bubble: the story, the words before a wave, what to do now (tappable like him). */
    hint: TextPlate;
    /** The tower cards (picture, name, price). */
    shop: DefenseShop;
    /** The menu of a tapped tower: its soldiers and building, and the orders (soldiers, repair, level, pull down). */
    menu: TowerMenu;
    start: ActionBar;
    banner: Banner;
}

/** Map size in map units (the picture scaled to 600 wide). */
export const MAP = LAUREL_MAP;
/** The width of the field in the design frame (the map is scaled to it). */
export const FIELD_WIDTH = 400;
/** Actions of the bars. */
export const START = 'START';

const PLATE = { fill: 0x3a2b1f, fillAlpha: 0.92, border: 0xc9a24b, borderWidth: 2, radius: 10 } as const;
const BUBBLE = { fill: 0xfbf0d6, fillAlpha: 0.97, border: 0x8a5a2b, borderWidth: 2, radius: 14 } as const;
const CARD = { fill: 0x3a2b1f, fillAlpha: 0.96, border: 0xc9a24b, borderWidth: 2, radius: 12 } as const;
/** Pictures of the tower kinds (asset roles). */
const TOWER_ROLES: Record<(typeof TOWER_KINDS)[number], string> = { bolt: 'towerBolt', pulse: 'towerPulse' };
/** Icons of the tower menu's cards (asset roles). */
const ACTION_ROLES: Record<(typeof TOWER_ACTIONS)[number], string> = { reinforce: 'iconReinforce', repair: 'iconRepair', upgrade: 'iconUpgrade', sell: 'iconDemolish' };
/** Size of the tower menu in the design frame. */
export const MENU_WIDTH = 252;

/** Creates the components and the logic of „Лавровият проход“. */
export class LaurelPassFactory extends GameFactory<LaurelPassConfig, LaurelPassComponents, TowerDefenseLogic> {
    protected readonly assetRoles = [
        'defenseBoard', 'towerBolt', 'towerPulse', 'enemyScoutFront', 'enemyScoutSide', 'enemyHeavy', 'enemyBreaker', 'buildPad', 'advisor', 'runningWater', 'waterFlow',
        'unitSquad', 'unitBuilder', 'takenBanner', 'iconReinforce', 'iconRepair', 'iconUpgrade', 'iconDemolish',
    ];
    /** The themed background around the map (cover-fit; without it a dark brown fill) and the glass buttons (AT-62). */
    protected readonly optionalAssetRoles = ['background', ...Object.values(GLASS_ROLES)];

    /** A glass button (AT-62; the main one the selected glass with gold text), or {} = the theme's button when the pack has no glass. */
    private glass(main: boolean) {
        const keys = Object.keys(GLASS_ROLES) as (keyof typeof GLASS_ROLES)[];
        if (!keys.every((k) => this.hasRole(GLASS_ROLES[k]))) return {};
        const pictures = Object.fromEntries(keys.map((k) => [k, this.asset(GLASS_ROLES[k])])) as GlassPictures;
        return glassButton(pictures, main, main ? 0xffdc8a : 0xf3e6c4, 0xa89a7a, 0xf3e6c4);
    }

    createLogic(): TowerDefenseLogic {
        return new TowerDefenseLogic();
    }

    createComponents(): LaurelPassComponents {
        const t = this.config.texts;
        const rules = this.config.rules;
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x241a12, radius: 0 }, cover: this.optionalAsset('background'), board: null } }),
            field: this.createField(),
            hud: this.create(DefenseHud, { width: 384, height: 52, baseMax: rules.startBase, speedButton: true, texts: { base: t.base, supplies: t.supplies, wave: t.wave, pause: t.pause, speed: t.speed } }),
            advisor: this.create(Picture, { image: this.asset('advisor'), width: 118, anchorX: 0, anchorY: 0, mirror: true, tappable: true }),
            hint: this.create(TextPlate, {
                width: 196,
                height: 64,
                multiline: true,
                wrap: true,
                padding: 8,
                fontScale: 0.2,
                tappable: true,
                color: 0x3a2410,
                texts: { text: t.hintPick },
                assets: { background: BUBBLE, icon: null },
            }),
            shop: this.create(DefenseShop, {
                items: TOWER_KINDS.map((kind) => ({ id: kind, name: t.towers[kind], price: rules.towers[kind].cost, picture: this.asset(TOWER_ROLES[kind]) })),
                cardWidth: 108,
                cardHeight: 82,
                gap: 8,
                textColor: 0xf6ead0,
                assets: { card: CARD },
            }),
            menu: this.create(TowerMenu, {
                width: MENU_WIDTH,
                textColor: 0xf6ead0,
                texts: { soldiers: t.soldiers, building: t.building },
                assets: { panel: PLATE, card: { ...CARD, fill: 0x2a1f17, radius: 9, borderWidth: 1.5 }, icons: Object.fromEntries(TOWER_ACTIONS.map((a) => [a, this.asset(ACTION_ROLES[a])])) },
            }),
            start: this.create(ActionBar, { maxWidth: 152, buttonHeight: 58, font: 'serif', fontSize: 16, actions: [{ id: START, label: t.startWave, variant: 'primary', assets: this.glass(true) }] }),
            banner: this.create(Banner, { width: 320, height: 92, font: 'serif', textColor: 0xf6ead0, assets: { info: PLATE, success: { ...PLATE, fill: 0x1f6f6b }, warning: PLATE, danger: { ...PLATE, fill: 0xa63a2c } } }),
        };
    }

    /** The map: pictures stand on their points (towers on the pads, the Celts' and the Romans' feet on the ground); a squad shows three legionaries; the gate and the road's end are in the picture, so no drawn marks; the stream on the left runs. */
    private createField(): DefenseField {
        const t = this.config.texts;
        return this.create(DefenseField, {
            width: FIELD_WIDTH,
            map: MAP,
            pads: [...this.config.rules.pads],
            entry: LAUREL_MARKS.entry,
            base: LAUREL_MARKS.base,
            padSize: 84,
            hitSize: 80,
            towerSize: 123,
            enemySize: 66,
            enemyScale: { heavy: 1.22, breaker: 1.4, chief: 1.85 },
            enemyTint: { chief: 0xffd98a },
            unitSize: 46,
            unitCrowd: { squad: 3 },
            standing: true,
            marks: false,
            water: { area: LAUREL_WATER, speed: 30, strength: 5 },
            texts: { entry: t.entry, base: t.baseMark },
            assets: {
                board: this.asset('defenseBoard'),
                base: null,
                towers: { bolt: this.asset('towerBolt'), pulse: this.asset('towerPulse') },
                enemies: { heavy: this.asset('enemyHeavy'), breaker: this.asset('enemyBreaker'), chief: this.asset('enemyHeavy') },
                units: { squad: this.asset('unitSquad'), builder: this.asset('unitBuilder') },
                taken: this.asset('takenBanner'),
                motion: {
                    scout: {
                        front: { texture: this.asset('enemyScoutFront'), frames: 8, fps: 12 },
                        side: { texture: this.asset('enemyScoutSide'), frames: 12, fps: 14 },
                    },
                },
                pad: this.asset('buildPad'),
                water: this.asset('runningWater'),
                flow: this.asset('waterFlow'),
            },
        });
    }

    /** A dialog (pause, the end, the levels); a `disabled` button is shown but can not be pressed (a locked level). */
    dialog(settings: { title: string; message?: string; dismiss?: string | null; buttons: { label: string; value: string; primary?: boolean; disabled?: boolean }[] }): Modal {
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, variant: b.primary ? ('primary' as const) : ('secondary' as const), disabled: b.disabled, assets: this.glass(!!b.primary) })),
            buttonLayout: 'column',
            font: 'serif',
            dismissValue: settings.dismiss ?? null,
            width: 320,
            assets: { dialog: PLATE, dim: 0.6 },
        });
    }
}
