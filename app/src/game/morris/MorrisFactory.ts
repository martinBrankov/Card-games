import { ActionBar, Backdrop, Banner, CapturedTray, Modal, PathBoard, Picture, Portrait, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin } from '../skins/GoldSkin';
import { MorrisLogic } from './MorrisLogic';
import type { MorrisConfig } from './config';
import { COORDS, PIECES } from './rules';

/** Everything on the „Дама“ screen. */
export interface MorrisComponents {
    backdrop: Backdrop;
    title: Picture;
    menu: ActionBar;
    botPortrait: Portrait;
    botName: TextPlate;
    botCaptures: CapturedTray;
    board: PathBoard;
    playerPortrait: Portrait;
    playerName: TextPlate;
    playerCaptures: CapturedTray;
    turn: TextPlate;
    buttons: ActionBar;
    banner: Banner;
}

/** Part of the board picture around the 7 × 7 grid of points (measured on the GPT board: studs at 83 … 941 of 1024 px). */
export const BOARD_MARGIN = 0.081;
/** Board fields: 0 … 23 the points, then 9 hand places for white (under the board) and 9 for black (above it). */
export const HAND_FIELD = { w: 24, b: 24 + PIECES } as const;

/** Field centres as parts of the board picture; the hand places lie just outside it. */
export function boardFields(): { x: number; y: number }[] {
    const step = (1 - 2 * BOARD_MARGIN) / 6;
    const points = COORDS.map(([c, r]) => ({ x: BOARD_MARGIN + c * step, y: BOARD_MARGIN + (6 - r) * step }));
    const hand = (y: number) => Array.from({ length: PIECES }, (_, i) => ({ x: 0.1 + i * 0.1, y }));
    return [...points, ...hand(1.085), ...hand(-0.085)];
}

/** Creates the components (the gold skin, like Шах and Шашки) and the logic. */
export class MorrisFactory extends GameFactory<MorrisConfig, MorrisComponents, MorrisLogic> {
    protected readonly assetRoles = ['morrisBoard', 'background', 'title', 'menuButton', 'avatarPlayer', 'avatarOpponent', 'buttonDark', 'buttonGold', 'label', 'pieceWhite', 'pieceBlack'];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): MorrisLogic {
        return new MorrisLogic();
    }

    createComponents(): MorrisComponents {
        const t = this.config.texts;
        const gold = this.gold;
        const pieces = this.pieceAssets;
        const plate = (text: string) => this.create(TextPlate, { width: 150, height: 38, texts: { text }, color: gold.cream, assets: { background: gold.namePlate(), icon: null } });
        const tray = (owner: string) => this.create(CapturedTray, { width: 150, height: 44, show: 'pieces', color: gold.cream, assets: { background: gold.plate('buttonDark'), pieces, icon: this.asset(owner) } });
        const portrait = (role: string) => this.create(Portrait, { size: 66, image: this.asset(role), showLabel: false, bubbleSide: 'right', assets: { glow: gold.glow } });
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x0a2e12, radius: 0 }, cover: this.asset('background'), board: null } }),
            title: this.create(Picture, { image: this.asset('title'), width: 210 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            botPortrait: portrait('avatarOpponent'),
            botName: plate(this.config.botName),
            botCaptures: tray('avatarOpponent'),
            board: this.create(PathBoard, { size: 340, fields: boardFields(), pieceSize: 0.088, assets: { board: this.asset('morrisBoard'), pieces } }),
            playerPortrait: portrait('avatarPlayer'),
            playerName: plate(this.config.playerName),
            playerCaptures: tray('avatarPlayer'),
            turn: this.create(TextPlate, { width: 300, height: 46, texts: { text: t.place }, color: gold.cream, fontScale: 0.44, assets: { background: gold.plate('buttonDark'), icon: pieces.w } }).asHint(false),
            buttons: this.create(ActionBar, {
                maxWidth: 380,
                buttonHeight: 46,
                gap: 12,
                font: 'serif',
                fontSize: 18,
                actions: [
                    { id: 'RESIGN', label: t.resign, assets: gold.button('dark') },
                    { id: 'DRAW', label: t.draw, assets: gold.button('dark') },
                    { id: 'NEW_GAME', label: t.newGame, assets: gold.button('gold') },
                ],
                visible: ['RESIGN', 'DRAW'],
            }),
            banner: this.create(Banner, { width: 320, height: 100, ...gold.banner() }),
        };
    }

    /** Colour → piece picture, for the board and the trays. */
    get pieceAssets(): Record<string, string> {
        return { w: this.asset('pieceWhite'), b: this.asset('pieceBlack') };
    }

    /** A dialog in the gold look (menu, „resign?“). */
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
