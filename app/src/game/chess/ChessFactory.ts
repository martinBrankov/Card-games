import { ActionBar, Backdrop, Banner, ChessBoard, Modal, Picture, Portrait, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin } from '../skins/GoldSkin';
import { ChessLogic } from './ChessLogic';
import type { ChessConfig } from './config';
import type { Piece } from './rules';

/** Everything on the chess screen. */
export interface ChessComponents {
    backdrop: Backdrop;
    title: Picture;
    menu: ActionBar;
    botPortrait: Portrait;
    botName: TextPlate;
    botClock: TextPlate;
    board: ChessBoard;
    playerPortrait: Portrait;
    playerName: TextPlate;
    playerClock: TextPlate;
    turn: TextPlate;
    buttons: ActionBar;
    banner: Banner;
}

const PIECES: Piece[] = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
/** Piece code → its role in the pack (wK → pieceWK). */
const pieceRole = (p: Piece) => `piece${p[0].toUpperCase()}${p[1]}`;

/** The board's squares inside board@2x.webp (1254 px: they start at x 74, y 71 and take 1108 px). */
const BOARD_INNER = { x: 74 / 1254, y: 71 / 1254, size: 1108 / 1254 };

/** Plates, buttons, the menu button and the portraits are the gold skin's (Belot's) pictures – the chess pack carries copies. */
const SKIN_ROLES = ['buttonDark', 'buttonGold', 'label', 'scorePlate'];

/** Creates the chess components (the GPT chess design) and its logic. */
export class ChessFactory extends GameFactory<ChessConfig, ChessComponents, ChessLogic> {
    protected readonly assetRoles = ['chessBoard', 'background', 'title', 'menuButton', 'avatarPlayer', 'avatarOpponent', ...SKIN_ROLES, ...PIECES.map(pieceRole)];
    /** The board from black's side (online chess); without it the white side's picture is used. */
    protected override readonly optionalAssetRoles = ['chessBoardBlack'];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): ChessLogic {
        return new ChessLogic();
    }

    createComponents(): ChessComponents {
        const t = this.config.texts;
        const pieces = this.pieceAssets;
        const plate = (text: string, extra: object = {}) => this.create(TextPlate, { width: 170, height: 40, texts: { text }, color: this.gold.cream, assets: { background: this.gold.namePlate(), icon: null }, ...extra });
        const clock = () => this.create(TextPlate, { width: 112, height: 46, heading: t.clock, texts: { text: '05:00' }, color: this.gold.glow, fontScale: 0.42, assets: { background: this.gold.plate('buttonDark'), icon: null } });
        // pictures only: whose they are (a small portrait) and every piece taken
        const portrait = (role: string) => this.create(Portrait, { texts: { name: role === 'avatarPlayer' ? 'Ти' : '' }, size: 60, image: this.asset(role), showLabel: false, bubbleSide: 'right', assets: { glow: this.gold.glow } });
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x2d180c, radius: 0 }, cover: this.asset('background'), board: null } }),
            title: this.create(Picture, { image: this.asset('title'), width: 210 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] }),
            botPortrait: portrait('avatarOpponent'),
            botName: plate(this.config.botName),
            botClock: clock(),
            board: this.create(ChessBoard, { size: 392, inner: BOARD_INNER, assets: { board: this.asset('chessBoard'), pieces } }),
            playerPortrait: portrait('avatarPlayer'),
            playerName: plate(this.config.playerName),
            playerClock: clock(),
            turn: this.create(TextPlate, { width: 300, height: 46, texts: { text: t.yourTurn }, color: this.gold.cream, fontScale: 0.46, assets: { background: this.gold.plate('buttonDark'), icon: pieces.wN } }).asHint(false),
            buttons: this.create(ActionBar, {
                maxWidth: 260,
                buttonHeight: 46,
                gap: 12,
                font: 'serif',
                fontSize: 18,
                actions: [
                    { id: 'NEW_GAME', label: t.newGame, assets: this.gold.button('gold') },
                ],
                visible: [],
            }),
            banner: this.create(Banner, { width: 320, height: 100, ...this.gold.banner() }),
        };
    }

    /**
     * The board picture for the side at the bottom: online, the player with the black pieces sees the board from their
     * side (the labels h … a and 1 … 8; the squares are the same).
     */
    boardPicture(whiteBottom: boolean): string {
        return whiteBottom ? this.asset('chessBoard') : this.optionalAsset('chessBoardBlack') ?? this.asset('chessBoard');
    }

    /** Piece code → picture alias, for the board. */
    get pieceAssets(): Record<string, string> {
        return Object.fromEntries(PIECES.map((p) => [p, this.asset(pieceRole(p))]));
    }

    /** A dialog in the design's look (menu and rules). */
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
