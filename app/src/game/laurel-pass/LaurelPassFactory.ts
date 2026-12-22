import { verges } from './road';
import { currents } from './water';
import { GoldSkin } from '../skins/GoldSkin';
import { ActionBar, Backdrop, Banner, DefenseField, DefenseHud, Modal, Picture, TextPlate, TowerMenu } from '../../components';
import { GameFactory } from '../base/GameFactory';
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
    /** The menu of a tapped tower: its soldiers and building, and the orders (soldiers, repair, level, pull down). */
    menu: TowerMenu;
    pause: ActionBar;
    rival: Picture;
    threat: TextPlate;
    start: ActionBar;
    banner: Banner;
}

/** Map size in map units (the picture scaled to 600 wide). */
export const MAP = LAUREL_MAP;
/** The width of the field in the design frame (the map is scaled to it). */
export const FIELD_WIDTH = 400;
/** Actions of the bars. */
export const START = 'START';

const PLATE = { fill: 0x1b1e24, fillAlpha: 0.92, border: 0x898b92, borderWidth: 1, radius: 10 } as const;
const CARD = { fill: 0x1b1e24, fillAlpha: 0.96, border: 0x898b92, borderWidth: 1, radius: 12 } as const;
/** Pictures of the tower kinds (asset roles). */
const TOWER_ROLES: Record<(typeof TOWER_KINDS)[number], string> = { bolt: 'towerBolt', pulse: 'towerPulse' };
/** Icons of the tower menu's cards (asset roles). */
const ACTION_ROLES: Record<(typeof TOWER_ACTIONS)[number], string> = { reinforce: 'iconReinforce', repair: 'iconRepair', upgrade: 'iconUpgrade', sell: 'iconDemolish' };
/** Size of the tower menu in the design frame. */
export const MENU_WIDTH = 306;

/** Creates the components and the logic of „Лавровият проход“. */
export class LaurelPassFactory extends GameFactory<LaurelPassConfig, LaurelPassComponents, TowerDefenseLogic> {
    private readonly gold = new GoldSkin((role) => this.asset(role));
    protected readonly assetRoles = [
        'buttonDark', 'buttonGold', 'legatus', 'druid', 'rival', 'defenseBoard', 'towerBolt', 'towerPulse', 'enemyScoutFront', 'enemyScoutSide', 'enemyHeavy', 'enemyBreaker', 'buildPad', 'advisor', 'runningWater', 'waterFlow',
        'hospital', 'barracks', 'farm', 'forge', 'greenPad', 'gateIcon', 'stockIcon', 'waveIcon', 'builderIcon', 'squadIcon',
        'unitSquad', 'unitBuilder', 'takenBanner', 'iconReinforce', 'iconRepair', 'iconUpgrade', 'iconDemolish',
    ];
    /** The themed background around the map (cover-fit; without it a dark brown fill). */
    protected readonly optionalAssetRoles = ['background', 'defenseWide', 'roadside'];

    get hasPanorama():boolean {
        return this.hasRole('defenseWide');
    }

    createLogic(): TowerDefenseLogic {
        return new TowerDefenseLogic();
    }

    private villageIcons() {
        return Object.fromEntries(Object.keys(this.config.rules.village?.buildings ?? {}).map(id => [id, this.asset(id)]));
    }

    createComponents(): LaurelPassComponents {
        const t = this.config.texts;
        const rules = this.config.rules;
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x241a12, radius: 0 }, cover: this.optionalAsset('background'), board: null } }),
            field: this.createField(),
            hud: this.create(DefenseHud, { width: 48, height: 54, icons: ['gateIcon', 'stockIcon', 'waveIcon', 'builderIcon', 'squadIcon'].map(role => this.asset(role)), reserves: { builders: t.builders, squads: t.squads }, baseMax: rules.startBase, speedButton: true, texts: { base: t.base, supplies: t.supplies, wave: t.wave, pause: t.pause, speed: t.speed } }),
            pause: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', icon: 'menu', assets: this.gold.button('dark') }] }),
            rival: this.create(Picture, { image: this.asset('rival'), width: 104, anchorX: 0, anchorY: 0 }),
            threat: this.create(TextPlate, {
                width: 208, height: 66, multiline: true, wrap: true, padding: 10, fontScale: 0.26,
                color: 0xffeac2, texts: { text: '' }, assets: { background: { ...PLATE, fill: 0x50131b, fillAlpha: 0.98, border: 0xffc365, borderWidth: 2 }, icon: null },
            }),
            advisor: this.create(Picture, { image: this.asset('advisor'), width: 118, anchorX: 0, anchorY: 0, mirror: true, tappable: true }),
            hint: this.create(TextPlate, {
                width: 196,
                height: 64,
                multiline: true,
                wrap: true,
                padding: 8,
                fontScale: 0.2,
                tappable: true,
                color: 0xfafbfc,
                texts: { text: t.hintPick },
                assets: { background: null, icon: null },
            }).asHint(false),
            menu: this.create(TowerMenu, {
                width: MENU_WIDTH, cardHeight: 88,
                textColor: 0xfafbfc,
                texts: { soldiers: t.soldiers, building: t.building },
                assets: { panel: PLATE, card: { ...CARD, fill: 0x15181e, radius: 9, borderWidth: 1.5 }, icons: {
                    ...Object.fromEntries(TOWER_ACTIONS.map((a) => [a, this.asset(ACTION_ROLES[a])])),
                    ...Object.fromEntries(TOWER_KINDS.map(k => [k, this.asset(TOWER_ROLES[k])])),
                    ...this.villageIcons(),
                } },
            }),
            start: this.create(ActionBar, { maxWidth: 128, buttonHeight: 46, font: 'serif', fontSize: 14, actions: [{ id: START, label: t.startWave, assets: this.gold.button('gold') }] }),
            banner: this.create(Banner, { width: 320, height: 92, font: 'serif', textColor: 0xfafbfc, assets: { info: PLATE, success: { ...PLATE, fill: 0x1f6f6b }, warning: PLATE, danger: { ...PLATE, fill: 0xa63a2c } } }),
        };
    }

    /** The map: pictures stand on their points (towers on the pads, the Celts' and the Romans' feet on the ground); a squad shows its surviving legionaries; the gate and the road's end are in the picture, so no drawn marks; the stream on the left runs. */
    private createField(): DefenseField {
        const t = this.config.texts;
        return this.create(DefenseField, {
            width: FIELD_WIDTH,
            models: this.host.packUrl('laurel-pass'),
            map: MAP,
            pads: [...this.config.rules.pads, ...(this.config.rules.village?.sites ?? [])],
            entry: LAUREL_MARKS.entry,
            base: LAUREL_MARKS.base,
            baseSize: 148,
            padSize: 84,
            hitSize: 80,
            towerSize: 123,
            enemySize: 43,
            enemyScale: { heavy: 1.16, breaker: 1.26, chief: 1.56, druid: 1.4 },
            enemyTint: { chief: 0xffd98a },
            unitSize: 35,
            unitCrowd: { squad: 3 },
            standing: true,
            camp: this.config.rules.crew?.camp ?? null,
            marks: false,
            verges,
            water: { area: LAUREL_WATER, speed: 30, strength: 5, currents },
            texts: { entry: t.entry, base: t.baseMark },
            assets: {
                board: this.asset('defenseBoard'),
                roadside: this.optionalAsset('roadside'),
                wideBoard: this.optionalAsset('defenseWide'),
                base: null,
                village: { first: this.config.rules.pads.length, empty: this.asset('greenPad'), buildings: this.villageIcons() },
                towers: { bolt: this.asset('towerBolt'), pulse: this.asset('towerPulse') },
                enemies: { druid: this.asset('druid'), heavy: this.asset('enemyHeavy'), breaker: this.asset('enemyBreaker'), chief: this.asset('enemyHeavy') },
                units: { legatus: this.asset('legatus'), squad: this.asset('unitSquad'), builder: this.asset('unitBuilder') },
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
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, assets: this.gold.button(b.primary ? 'gold' : 'dark'), disabled: b.disabled })),
            rulesText: this.config.texts.rules.join('\n\n') || this.host.rulesText,
            buttonLayout: 'column',
            font: 'serif',
            dismissValue: settings.dismiss ?? null,
            width: 320,
            assets: { dialog: this.gold.plate(), dim: 0.6 },
        });
    }
}
