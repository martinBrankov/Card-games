import { ActionBar, Backdrop, Banner, Modal, PictureHand, PicturePile, PlayerSeat, TextPlate, type PictureCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { RunesLogic } from './RunesLogic';
import type { RunesConfig } from './config';
import { NORMAL_SYMBOLS, RUNE_COLORS, SPECIAL_SYMBOLS, faceOf } from './rules';
import type { RuneColor, RuneSymbol } from './types';

/** Everything on the „Руни“ table. */
export interface RunesComponents {
    backdrop: Backdrop;
    /** The three bots left to right (only their card count shows). */
    seats: PlayerSeat[];
    /** You (name, count, turn glow). */
    playerSeat: PlayerSeat;
    /** „Твой ход“, „Печат · само …“, „Ехо · …“. */
    status: TextPlate;
    drawPile: PicturePile;
    discard: PicturePile;
    hand: PictureHand;
    /** „Тегли“ / „Край на хода“ / „Нов рунд“ (outside the scrolling hand). */
    actions: ActionBar;
    /** „Меню“: new round and the rules. */
    menu: ActionBar;
    banner: Banner;
}

/** Ids of the action buttons. */
export const ACTION = { draw: 'DRAW', endTurn: 'END_TURN', newRound: 'NEW_ROUND', menu: 'MENU' } as const;

/** Colours of the table (the GPT design: dark blue, light text, amber accent). */
export const RUNES_LOOK = { table: 0x0f1830, plate: 0x16223f, border: 0x3a4f80, text: 0xeef2ff, accent: 0xf5c15c } as const;
/** Card colours, for outlines and texts. */
export const RUNE_TINT: Record<RuneColor, number> = { amber: 0xf5c15c, teal: 0x6fe3c8, iris: 0xb8a6ff, rose: 0xff8fa3 };

const PLATE = { fill: RUNES_LOOK.plate, fillAlpha: 0.94, border: RUNES_LOOK.border, borderWidth: 2, radius: 12 } as const;
const HAND_CARD = 76;
const PILE_CARD = 104;

/** Role of the picture of a face: „amber-sun“ → „runeAmberSun“. */
export function faceRole(color: RuneColor, symbol: RuneSymbol): string {
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
    return `rune${cap(color)}${cap(symbol)}`;
}

const FACE_ROLES = RUNE_COLORS.flatMap((color) => [...NORMAL_SYMBOLS, ...SPECIAL_SYMBOLS].map((symbol) => ({ color, symbol, role: faceRole(color, symbol) })));

/** Creates and configures the „Руни“ components and logic, and names the asset roles they use. */
export class RunesFactory extends GameFactory<RunesConfig, RunesComponents, RunesLogic> {
    protected readonly assetRoles = ['cardBack', ...FACE_ROLES.map((f) => f.role)];

    createLogic(): RunesLogic {
        return new RunesLogic();
    }

    createComponents(): RunesComponents {
        const t = this.config.texts;
        const names = this.config.names;
        const cards = this.cardAssets();
        return {
            backdrop: this.create(Backdrop, {
                texts: { title: t.title, subtitle: t.subtitle },
                textY: 0.045,
                textAlpha: 0.95,
                assets: { background: { fill: RUNES_LOOK.table, radius: 0 }, board: null },
            }),
            seats: [1, 2, 3].map((i) => this.createSeat(names[i])),
            playerSeat: this.createSeat(names[0]),
            status: this.create(TextPlate, { width: 290, height: 42, texts: { text: '' }, fontScale: 0.42, color: RUNES_LOOK.text, assets: { background: PLATE, icon: null } }),
            drawPile: this.create(PicturePile, { faceUp: false, cardWidth: PILE_CARD, texts: { label: t.drawPile }, assets: cards }),
            discard: this.create(PicturePile, { faceUp: true, cardWidth: PILE_CARD, texts: { label: t.discard }, showCount: false, assets: cards }),
            hand: this.create(PictureHand, { maxWidth: 380, cardWidth: HAND_CARD, spread: 0.8, lift: 12, outline: RUNES_LOOK.accent, disabled: true, assets: cards }),
            actions: this.create(ActionBar, {
                maxWidth: 260,
                buttonHeight: 48,
                fontSize: 17,
                actions: [
                    { id: ACTION.draw, label: t.draw, icon: null, variant: 'primary' },
                    { id: ACTION.endTurn, label: t.endTurn, icon: null, variant: 'primary' },
                    { id: ACTION.newRound, label: t.newRound, icon: 'refresh', variant: 'primary' },
                ],
                visible: [ACTION.draw],
            }),
            menu: this.create(ActionBar, { maxWidth: 92, buttonHeight: 36, fontSize: 14, actions: [{ id: ACTION.menu, label: t.menu, variant: 'secondary' }] }),
            banner: this.create(Banner, { width: 320, height: 92, textColor: RUNES_LOOK.text, assets: { info: PLATE, success: { ...PLATE, fill: 0x1f5a4c }, warning: PLATE, danger: { ...PLATE, fill: 0x6a2635 } } }),
        };
    }

    /** A dialog (menu, rules, the end of a round). */
    dialog(settings: { title: string; message?: string; dismiss?: string | null; buttons: { label: string; value: string; primary?: boolean }[] }): Modal {
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, variant: b.primary ? ('primary' as const) : ('secondary' as const) })),
            buttonLayout: 'column',
            dismissValue: settings.dismiss ?? null,
            width: 340,
            textColor: RUNES_LOOK.text,
            assets: { dialog: PLATE, dim: 0.6 },
        });
    }

    /** Back and the 24 faces, keyed by face name („amber-sun“). */
    private cardAssets(): Partial<PictureCardAssets> {
        const faces: Record<string, string> = {};
        for (const f of FACE_ROLES) faces[faceOf(f)] = this.asset(f.role);
        return { back: this.asset('cardBack'), faces };
    }

    private createSeat(name: string): PlayerSeat {
        return this.create(PlayerSeat, { texts: { name, status: '' }, avatarSize: 44, image: null, cardCount: 0, formatScore: (v: number) => String(v), assets: {} });
    }
}
