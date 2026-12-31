import { ActionBar, Backdrop, Banner, Dice, Modal, Picture, PathBoard, Portrait, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin } from '../skins/GoldSkin';
import { LudoLogic } from './LudoLogic';
import type { LudoConfig } from './config';
import { fieldPoints } from './geometry';
import { FLY_MS, STEP_MS } from './moves';

/** Everything on the „Не се сърди, човече“ screen; seat arrays go 0 (you) … 3. */
export interface LudoComponents {
    backdrop: Backdrop;
    title: Picture;
    menu: ActionBar;
    portraits: Portrait[];
    names: TextPlate[];
    board: PathBoard;
    /** The wooden box the die is thrown in; there only for the throw. */
    tray: Picture;
    dice: Dice;
    turn: TextPlate;
    buttons: ActionBar;
    banner: Banner;
}

/** Pawn colour of each seat (also the piece kind on the board). */
export const KINDS = ['red', 'blue', 'green', 'yellow'] as const;
const PAWN_ROLES = ['pawnRed', 'pawnBlue', 'pawnGreen', 'pawnYellow'];
const AVATARS = ['avatarPlayer', 'avatarLeft', 'avatarPartner', 'avatarRight'];
/** Part of the board picture around the 11 × 11 grid (scripts/ludo/build.py uses the same number). */
const BOARD_MARGIN = 0.045;

/** Creates the components (the gold skin, like Шах and Табла) and the logic. */
export class LudoFactory extends GameFactory<LudoConfig, LudoComponents, LudoLogic> {
    protected readonly assetRoles = ['ludoBoard', 'background', 'diceTray', 'title', 'menuButton', 'buttonDark', 'buttonGold', 'label', ...AVATARS, ...PAWN_ROLES];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    /** The pictures of the pawns, by seat. */
    get pawns(): string[] {
        return PAWN_ROLES.map((role) => this.asset(role));
    }

    createLogic(): LudoLogic {
        return new LudoLogic();
    }

    createComponents(): LudoComponents {
        const t = this.config.texts;
        const gold = this.gold;
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x0a2e12, radius: 0 }, cover: this.asset('background'), board: null } }),
            title: this.create(Picture, { image: this.asset('title'), width: 230 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            portraits: AVATARS.map((role, seat) => this.create(Portrait, { texts: { name: this.config.names[seat] }, size: 58, image: this.asset(role), showLabel: false, bubbleSide: seat === 0 || seat === 1 ? 'right' : 'left', assets: { glow: gold.glow } })),
            names: this.config.names.map((name, seat) => this.create(TextPlate, { width: 112, height: 34, texts: { text: name }, color: gold.cream, fontScale: 0.5, assets: { background: gold.namePlate(), icon: this.asset(PAWN_ROLES[seat]) } })),
            board: this.create(PathBoard, {
                size: 392,
                fields: fieldPoints(BOARD_MARGIN),
                pieceSize: 0.066,
                stepMs: STEP_MS,
                flyMs: FLY_MS,
                assets: { board: this.asset('ludoBoard'), pieces: Object.fromEntries(KINDS.map((k, i) => [k, this.asset(PAWN_ROLES[i])])) },
            }),
            tray: this.create(Picture, { image: this.asset('diceTray'), width: 172, height: 172 }),
            dice: this.create(Dice, { size: 54, gap: 8, whiteResin: true }),
            turn: this.create(TextPlate, { width: 300, height: 42, texts: { text: t.yourRoll }, color: gold.cream, fontScale: 0.44, assets: { background: gold.plate('buttonDark'), icon: this.asset(PAWN_ROLES[0]) } }).asHint(false),
            buttons: this.create(ActionBar, {
                maxWidth: 260,
                buttonHeight: 50,
                font: 'serif',
                fontSize: 18,
                actions: [
                    { id: 'ROLL', label: t.roll, assets: gold.button('gold') },
                    { id: 'NEW_GAME', label: t.newGame, assets: gold.button('gold') },
                ],
                visible: ['ROLL'],
            }),
            banner: this.create(Banner, { width: 320, height: 100, ...gold.banner() }),
        };
    }

    /** A dialog in the gold look (the menu). */
    dialog(settings: { title: string; message?: string; buttons: { label: string; value: string; gold?: boolean }[] }): Modal {
        const look = this.gold.dialog();
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, assets: b.gold ? look.gold : look.dark })),
            buttonLayout: 'column',
            font: 'serif',
            textColor: look.text,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
    }
}
