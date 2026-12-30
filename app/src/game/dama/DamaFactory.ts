import { ActionBar, Backdrop, Banner, CapturedTray, ChessBoard, Modal, Picture, Portrait, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin } from '../skins/GoldSkin';
import { DamaLogic } from './DamaLogic';
import type { DamaConfig } from './config';
import type { Piece } from './rules';

/** Everything on the Дама screen. */
export interface DamaComponents {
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
    playerCaptures: CapturedTray;
    botCaptures: CapturedTray;
    turn: TextPlate;
    buttons: ActionBar;
    banner: Banner;
}

const PIECES: Piece[] = ['wM', 'wK', 'bM', 'bK'];
/** Piece code → its role in the pack (wM → pieceWM, a man; wK → pieceWK, a king). */
const pieceRole = (p: Piece) => `piece${p[0].toUpperCase()}${p[1]}`;

/** The board's squares inside board@2x.webp (the chess board, 1254 px: they start at x 74, y 71 and take 1108 px). */
const BOARD_INNER = { x: 74 / 1254, y: 71 / 1254, size: 1108 / 1254 };

/** Plates, buttons, the menu button and the portraits are the gold skin's (Belot's) pictures – the dama pack carries copies. */
const SKIN_ROLES = ['buttonDark', 'buttonGold', 'label', 'scorePlate'];

/** Creates the Шашки components (the chess screen with the drawn draughts pieces of the `dama` pack, AT-5) and its logic. */
export class DamaFactory extends GameFactory<DamaConfig, DamaComponents, DamaLogic> {
    protected readonly assetRoles = ['chessBoard', 'background', 'title', 'menuButton', 'avatarPlayer', 'avatarOpponent', ...SKIN_ROLES, ...PIECES.map(pieceRole)];
    protected override readonly optionalAssetRoles = ['chessBoardBlack'];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): DamaLogic {
        return new DamaLogic();
    }

    createComponents(): DamaComponents {
        const t = this.config.texts;
        const pieces = this.pieceAssets;
        const plate = (text: string, extra: object = {}) => this.create(TextPlate, { width: 170, height: 40, texts: { text }, color: this.gold.cream, assets: { background: this.gold.namePlate(), icon: null }, ...extra });
        const clock = () => this.create(TextPlate, { width: 112, height: 46, heading: t.clock, texts: { text: '05:00' }, color: this.gold.glow, fontScale: 0.42, assets: { background: this.gold.plate('buttonDark'), icon: null } });
        // pictures only: whose they are (a small portrait) and every piece taken
        const tray = (owner: string) => this.create(CapturedTray, { width: 192, height: 52, show: 'pieces', color: this.gold.cream, assets: { background: this.gold.plate('buttonDark'), pieces, icon: this.asset(owner) } });
        const portrait = (role: string) => this.create(Portrait, { size: 60, image: this.asset(role), showLabel: false, bubbleSide: 'right', assets: { glow: this.gold.glow } });
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x0a2e12, radius: 0 }, cover: this.asset('background'), board: null } }),
            title: this.create(Picture, { image: this.asset('title'), width: 210 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] }),
            botPortrait: portrait('avatarOpponent'),
            botName: plate(this.config.botName),
            botClock: clock(),
            board: this.create(ChessBoard, { size: 392, inner: BOARD_INNER, pieceScale: 0.84, assets: { board: this.asset('chessBoard'), pieces } }),
            playerPortrait: portrait('avatarPlayer'),
            playerName: plate(this.config.playerName),
            playerClock: clock(),
            playerCaptures: tray('avatarPlayer'),
            botCaptures: tray('avatarOpponent'),
            turn: this.create(TextPlate, { width: 300, height: 46, texts: { text: t.yourTurn }, color: this.gold.cream, fontScale: 0.46, assets: { background: this.gold.plate('buttonDark'), icon: pieces.wM } }).asHint(false),
            buttons: this.create(ActionBar, {
                maxWidth: 380,
                buttonHeight: 46,
                gap: 12,
                font: 'serif',
                fontSize: 18,
                actions: [
                    { id: 'RESIGN', label: t.resign, assets: this.gold.button('dark') },
                    { id: 'DRAW', label: t.draw, assets: this.gold.button('dark') },
                    { id: 'NEW_GAME', label: t.newGame, assets: this.gold.button('gold') },
                ],
                visible: ['RESIGN', 'DRAW'],
            }),
            banner: this.create(Banner, { width: 320, height: 100, ...this.gold.banner() }),
        };
    }

    /** The board picture (its letters and numbers) for the side at the bottom. */
    boardPicture(whiteBottom: boolean): string {
        return whiteBottom ? this.asset('chessBoard') : this.optionalAsset('chessBoardBlack') ?? this.asset('chessBoard');
    }

    /** Piece code → picture alias, for the board and the trays. */
    get pieceAssets(): Record<string, string> {
        return Object.fromEntries(PIECES.map((p) => [p, this.asset(pieceRole(p))]));
    }

    /** A dialog in the design's look (menu, „resign?“). */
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
