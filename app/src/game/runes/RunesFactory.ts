import { ActionBar, Backdrop, Banner, Modal, PictureHand, PicturePile, PlayerSeat, TextPlate, type PictureCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { pictureButton, picturePlate, type Slice } from '../skins/pictureLooks';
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
export const RUNES_LOOK = { table: 0x0f1830, plate: 0x1b1e24, border: 0x898b92, text: 0xfafbfc, accent: 0xffcb62 } as const;
/** Card colours, for outlines and texts. */
export const RUNE_TINT: Record<RuneColor, number> = { amber: 0xf5c15c, teal: 0x6fe3c8, iris: 0xb8a6ff, rose: 0xff8fa3 };

const PLATE = { fill: RUNES_LOOK.plate, fillAlpha: 0.94, border: RUNES_LOOK.border, borderWidth: 2, radius: 12 } as const;
const HAND_CARD = 76;
const PILE_CARD = 104;
/** The GPT pictures' 9-slice edges in points (buttons and the plate are pills with ornaments at the ends; files @2x). */
const PILL_SLICE: Slice = [22, 22, 22, 22];
/** Text on the amber main button. */
const ON_AMBER = 0x1f1405;
/** Portrait roles of the seats: you, then Георги, Мария, Иван left to right. */
const AVATAR_ROLES = ['avatarPlayer', 'avatarLeft', 'avatarPartner', 'avatarRight'];
/** The pictures of the GPT design beyond the cards; a pack without them is drawn in the table colours. */
const LOOK_ROLES = ['background', 'label', ...AVATAR_ROLES, 'button', 'buttonMain', 'plate', 'countBadge'];

/** Role of the picture of a face: „amber-sun“ → „runeAmberSun“. */
export function faceRole(color: RuneColor, symbol: RuneSymbol): string {
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
    return `rune${cap(color)}${cap(symbol)}`;
}

const FACE_ROLES = RUNE_COLORS.flatMap((color) => [...NORMAL_SYMBOLS, ...SPECIAL_SYMBOLS].map((symbol) => ({ color, symbol, role: faceRole(color, symbol) })));

/** Creates and configures the „Руни“ components and logic, and names the asset roles they use. */
export class RunesFactory extends GameFactory<RunesConfig, RunesComponents, RunesLogic> {
    protected readonly assetRoles = ['cardBack', ...FACE_ROLES.map((f) => f.role)];
    protected readonly optionalAssetRoles = LOOK_ROLES;

    createLogic(): RunesLogic {
        return new RunesLogic();
    }

    createComponents(): RunesComponents {
        const t = this.config.texts;
        const names = this.config.names;
        const cards = this.cardAssets();
        const badge = this.picture('countBadge');
        return {
            backdrop: this.create(Backdrop, {
                texts: { title: t.title, subtitle: t.subtitle },
                textY: 0.045,
                textAlpha: 0.95,
                assets: { background: { fill: RUNES_LOOK.table, radius: 0 }, board: this.picture('background') },
                boardFit: 'cover',
            }),
            seats: [1, 2, 3].map((i) => this.createSeat(names[i], i)),
            playerSeat: this.createSeat(names[0], 0),
            status: this.create(TextPlate, { width: 290, height: 42, texts: { text: '' }, fontScale: 0.42, color: RUNES_LOOK.text, assets: { background: this.plate(), icon: null } }).asHint(false),
            drawPile: this.create(PicturePile, { faceUp: false, cardWidth: PILE_CARD, texts: { label: t.drawPile }, badgeImage: badge, assets: cards }),
            discard: this.create(PicturePile, { faceUp: true, cardWidth: PILE_CARD, texts: { label: t.discard }, showCount: false, badgeImage: badge, assets: cards }),
            hand: this.create(PictureHand, { maxWidth: 380, cardWidth: HAND_CARD, spread: 0.8, lift: 12, outline: RUNES_LOOK.accent, disabled: true, assets: cards }),
            actions: this.create(ActionBar, {
                maxWidth: 260,
                buttonHeight: 48,
                fontSize: 17,
                actions: [
                    { id: ACTION.draw, label: t.draw, icon: null, variant: 'primary', assets: this.button('buttonMain') },
                    { id: ACTION.endTurn, label: t.endTurn, icon: null, variant: 'primary', assets: this.button('buttonMain') },
                    { id: ACTION.newRound, label: t.newRound, icon: 'refresh', variant: 'primary', assets: this.button('buttonMain') },
                ],
                visible: [ACTION.draw],
            }),
            menu: this.create(ActionBar, { maxWidth: 92, buttonHeight: 36, fontSize: 14, actions: [{ id: ACTION.menu, label: t.menu, variant: 'secondary', assets: this.button('button') }] }),
            banner: this.create(Banner, { width: 320, height: 92, textColor: RUNES_LOOK.text, assets: this.bannerLooks() }),
        };
    }

    /** Asset name of an optional picture of the design, or null when the pack lacks it. */
    private picture(role: string): string | null {
        return this.hasRole(role) ? this.asset(role) : null;
    }

    /** The plate picture (status, banner, dialogs; `tint` colours it), or the drawn plate. */
    private plate(tint?: number) {
        const plate = this.picture('plate');
        return plate ? picturePlate(plate, PILL_SLICE, { tint }) : PLATE;
    }

    /** A picture button (`buttonMain` amber with dark text, `button` navy with light text); {} = the theme's button. */
    private button(role: 'button' | 'buttonMain') {
        const picture = this.picture(role);
        return picture ? pictureButton(picture, PILL_SLICE, role === 'buttonMain' ? ON_AMBER : RUNES_LOOK.text, RUNES_LOOK.text) : {};
    }

    /** Banner per tone: the plate, tinted green / red for a good / bad end (the drawn plate keeps its colours). */
    private bannerLooks() {
        const drawn = !this.picture('plate');
        return {
            info: this.plate(),
            warning: this.plate(),
            success: drawn ? { ...PLATE, fill: 0x1f5a4c } : this.plate(0xb4f0d8),
            danger: drawn ? { ...PLATE, fill: 0x6a2635 } : this.plate(0xffb4c0),
        };
    }

    /** A dialog (menu, rules, the end of a round). */
    dialog(settings: { title: string; message?: string; dismiss?: string | null; buttons: { label: string; value: string; primary?: boolean }[] }): Modal {
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            rulesText: this.config.texts.rulesText.join('\n'),
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, variant: b.primary ? ('primary' as const) : ('secondary' as const), assets: this.button(b.primary ? 'buttonMain' : 'button') })),
            buttonLayout: 'column',
            dismissValue: settings.dismiss ?? null,
            width: 340,
            textColor: RUNES_LOOK.text,
            assets: { dialog: this.plate(), dim: 0.6 },
        });
    }

    /** Back and the 24 faces, keyed by face name („amber-sun“). */
    private cardAssets(): Partial<PictureCardAssets> {
        const faces: Record<string, string> = {};
        for (const f of FACE_ROLES) faces[faceOf(f)] = this.asset(f.role);
        return { back: this.asset('cardBack'), faces };
    }

    /** A seat; `index` 0 = you, 1 – 3 = the bots left to right (their portraits, when the pack has them). */
    private createSeat(name: string, index: number): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name, status: '' },
            avatarSize: 44,
            image: this.picture(AVATAR_ROLES[index]),
            cardCount: 0,
            formatScore: (v: number) => String(v),
            assets: { countBadge: this.picture('countBadge'), namePlate: this.hasRole('label') ? picturePlate(this.asset('label'), [38, 38, 38, 38]) : null },
        });
    }
}
