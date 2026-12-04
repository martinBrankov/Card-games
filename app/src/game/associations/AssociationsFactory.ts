import { ActionBar, AssociationGrid, Backdrop, Banner, ConnectionStatus, InputForm, TextPlate, type SkinAsset } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { AssociationsLogic } from './AssociationsLogic';
import { CARD_ROLES, type AssociationsConfig } from './config';
import { MAX_PLAYERS } from './engine';

/** Everything on the „Съзвучия“ screen. */
export interface AssociationsComponents {
    backdrop: Backdrop;
    /** Round and leader (or the room code). */
    round: TextPlate;
    timer: TextPlate;
    hint1: TextPlate;
    hint2: TextPlate;
    /** The leader's two hint fields, or the name and code fields before a room. */
    form: InputForm;
    grid: AssociationGrid;
    status: TextPlate;
    /** One plate per possible player (name and score). */
    players: TextPlate[];
    banner: Banner;
    actions: ActionBar;
    link: ConnectionStatus;
}

export const ACTION_IDS = ['CREATE', 'JOIN', 'START', 'CONFIRM', 'COPY', 'LEAVE', 'BACK'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

const PLATE: SkinAsset = { fill: 0x1b1f4b, border: 0xe8b04a, borderWidth: 1.2, radius: 10 };
const DEEP: SkinAsset = { fill: 0x121538, border: 0x3b4090, borderWidth: 1.2, radius: 10 };

/** Creates the components (indigo table, amber accents, the 12 illustrations) and the logic. */
export class AssociationsFactory extends GameFactory<AssociationsConfig, AssociationsComponents, AssociationsLogic> {
    protected readonly assetRoles = ['table', 'cardBack', ...CARD_ROLES];

    createLogic(): AssociationsLogic {
        return new AssociationsLogic();
    }

    createComponents(): AssociationsComponents {
        const t = this.config.texts;
        const plate = (width: number, height: number, fontScale: number, background: SkinAsset = PLATE) =>
            this.create(TextPlate, { width, height, fontScale, assets: { background, icon: null } });
        return {
            backdrop: this.create(Backdrop, { texts: { title: t.title, subtitle: t.subtitle }, textY: 0.6, textAlpha: 0.07, assets: { background: { fill: 0x0a0c24, radius: 0 }, board: this.asset('table') }, boardFit: 'cover' }),
            round: plate(236, 34, 0.42),
            timer: plate(110, 34, 0.5, DEEP),
            hint1: plate(360, 38, 0.4, DEEP),
            hint2: plate(360, 38, 0.4, DEEP),
            form: this.create(InputForm, { width: 330, fields: [] }),
            grid: this.create(AssociationGrid, {
                texts: { previewHint: t.previewHint },
                assets: { cards: Object.fromEntries(CARD_ROLES.map((role, i) => [String(i), this.asset(role)])), back: this.asset('cardBack') },
            }),
            status: plate(360, 28, 0.5, { fill: 0x0a0c24, radius: 8 }),
            players: Array.from({ length: MAX_PLAYERS }, () => plate(62, 30, 0.38)),
            banner: this.create(Banner, { width: 340, height: 78, font: 'serif', assets: { info: { fill: 0x2b3080, border: 0xe8b04a, borderWidth: 2, radius: 14 }, success: { fill: 0x2d6a46, border: 0xe8b04a, borderWidth: 2, radius: 14 }, warning: { fill: 0x7a5a1c, border: 0xe8b04a, borderWidth: 2, radius: 14 }, danger: { fill: 0x8a2d30, border: 0xe8b04a, borderWidth: 2, radius: 14 } } }),
            actions: this.createActions(),
            link: this.create(ConnectionStatus, { texts: { idle: t.link.connecting, connecting: t.link.connecting, open: t.link.open, reconnecting: t.link.reconnecting, closed: t.link.lost }, kind: '' }),
        };
    }

    private createActions(): ActionBar {
        const a = this.config.texts.actions;
        return this.create(ActionBar, {
            maxWidth: 360,
            buttonHeight: 46,
            font: 'serif',
            fontSize: 17,
            actions: [
                { id: 'CREATE', label: a.create },
                { id: 'JOIN', label: a.join, variant: 'secondary' },
                { id: 'START', label: a.start },
                { id: 'CONFIRM', label: a.confirm },
                { id: 'COPY', label: a.copy, variant: 'secondary' },
                { id: 'LEAVE', label: a.leave, variant: 'danger' },
                { id: 'BACK', label: a.back },
            ],
            visible: [],
        });
    }
}
