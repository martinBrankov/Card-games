import { ActionBar, Backdrop, Banner, DefenseField, DefenseHud, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { TowerDefenseLogic } from '../tower-defense/TowerDefenseLogic';
import { LAUREL_MARKS, TOWER_KINDS, type LaurelPassConfig } from './config';

/** Everything on the „Лавровият проход“ screen. */
export interface LaurelPassComponents {
    backdrop: Backdrop;
    hud: DefenseHud;
    hint: TextPlate;
    field: DefenseField;
    towers: ActionBar;
    start: ActionBar;
    banner: Banner;
}

/** Map size = the size of board.png. */
export const MAP = { width: 600, height: 720 } as const;
/** The width of the field in the design frame (the map is scaled to it). */
export const FIELD_WIDTH = 400;
/** Actions of the bars. */
export const START = 'START';

const PLATE = { fill: 0x3a2b1f, fillAlpha: 0.92, border: 0xc9a24b, borderWidth: 2, radius: 10 } as const;

/** Creates the components and the logic of „Лавровият проход“. */
export class LaurelPassFactory extends GameFactory<LaurelPassConfig, LaurelPassComponents, TowerDefenseLogic> {
    protected readonly assetRoles = ['defenseBoard', 'towerBolt', 'towerPulse', 'enemyScout', 'enemyHeavy', 'defenseBase'];

    createLogic(): TowerDefenseLogic {
        return new TowerDefenseLogic();
    }

    createComponents(): LaurelPassComponents {
        const t = this.config.texts;
        const rules = this.config.rules;
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x241a12, radius: 0 }, board: null } }),
            hud: this.create(DefenseHud, { width: 384, height: 52, baseMax: rules.startBase, texts: { base: t.base, supplies: t.supplies, wave: t.wave, pause: t.pause } }),
            hint: this.create(TextPlate, { width: 384, height: 34, texts: { text: t.hintPick }, fontScale: 0.5, assets: { background: PLATE, icon: null } }),
            field: this.create(DefenseField, {
                width: FIELD_WIDTH,
                map: MAP,
                pads: [...rules.pads],
                entry: LAUREL_MARKS.entry,
                base: LAUREL_MARKS.base,
                texts: { entry: t.entry, base: t.baseMark },
                assets: {
                    board: this.asset('defenseBoard'),
                    base: this.asset('defenseBase'),
                    towers: { bolt: this.asset('towerBolt'), pulse: this.asset('towerPulse') },
                    enemies: { scout: this.asset('enemyScout'), heavy: this.asset('enemyHeavy') },
                },
            }),
            towers: this.create(ActionBar, {
                maxWidth: 384,
                buttonHeight: 56,
                gap: 10,
                font: 'serif',
                fontSize: 14,
                actions: TOWER_KINDS.map((kind) => ({ id: kind, label: this.towerLabel(kind, false), variant: 'secondary' as const })),
            }),
            start: this.create(ActionBar, { maxWidth: 384, buttonHeight: 56, font: 'serif', fontSize: 18, actions: [{ id: START, label: t.startWave, variant: 'primary' }] }),
            banner: this.create(Banner, { width: 320, height: 92, font: 'serif', textColor: 0xf6ead0, assets: { info: PLATE, success: { ...PLATE, fill: 0x1f6f6b }, warning: PLATE, danger: { ...PLATE, fill: 0xa63a2c } } }),
        };
    }

    /** „Лаврова стрела · 60“, with a mark in front when it is the chosen one. */
    towerLabel(kind: (typeof TOWER_KINDS)[number], chosen: boolean): string {
        return `${chosen ? '✓ ' : ''}${this.config.texts.towers[kind]} · ${this.config.rules.towers[kind].cost}`;
    }

    /** A dialog (pause, the end). */
    dialog(settings: { title: string; message?: string; dismiss?: string | null; buttons: { label: string; value: string; primary?: boolean }[] }): Modal {
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, variant: b.primary ? ('primary' as const) : ('secondary' as const) })),
            buttonLayout: 'column',
            font: 'serif',
            dismissValue: settings.dismiss ?? null,
            width: 320,
            assets: { dialog: PLATE, dim: 0.6 },
        });
    }
}
