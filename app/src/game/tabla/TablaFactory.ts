import { ActionBar, Backdrop, BackgammonBoard, Banner, Dice, Modal, Picture, Portrait, TextPlate, type ActionBarItem, type SkinAsset } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GLASS_ROLES, GoldSkin, type Slice } from '../skins/GoldSkin';
import { TablaLogic } from './TablaLogic';
import type { TablaConfig } from './config';

/** Everything on the tabla screen. */
export interface TablaComponents {
    backdrop: Backdrop;
    title: Picture;
    score: TextPlate;
    menu: ActionBar;
    settings: ActionBar;
    botPortrait: Portrait;
    botName: TextPlate;
    board: BackgammonBoard;
    dice: Dice;
    playerPortrait: Portrait;
    playerName: TextPlate;
    yourTurn: Picture;
    rollBar: ActionBar;
    answerBar: ActionBar;
    undoBar: ActionBar;
    commitBar: ActionBar;
    endBar: ActionBar;
    banner: Banner;
}

/** Where the points are in board.webp (747 × 567): the two fields, the bar, the points' edges. */
const BOARD_GEOMETRY = { left: [43 / 747, 351 / 747] as [number, number], right: [416 / 747, 709 / 747] as [number, number], bar: 384 / 747, top: 30 / 567, bottom: 537 / 567 };
/** The framed plate (plate@2x, 216 × 82 pt): its corner. */
const PLATE_SLICE: Slice = [18, 18, 18, 18];

/** Creates the tabla components (the GPT tabla design) and its logic. */
export class TablaFactory extends GameFactory<TablaConfig, TablaComponents, TablaLogic> {
    protected readonly assetRoles = [
        'tablaBoard', 'felt', 'title', 'plate', 'yourTurn', 'checkerWhite', 'checkerBlack', 'die1', 'die2', 'die3', 'die4', 'die5', 'die6',
        'avatarPlayer', 'avatarOpponent', ...Object.values(GLASS_ROLES),
    ];
    /** The themed background over the felt (cover-fit; without it the felt alone). */
    protected readonly optionalAssetRoles = ['background'];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): TablaLogic {
        return new TablaLogic();
    }

    createComponents(): TablaComponents {
        const b = this.config.texts.buttons;
        // the glass buttons (AT-62): the words and signs their old pictures had painted on
        const glass = (id: string, label: string, icon: string | null = null, main = false): ActionBarItem => ({ id, label, icon, iconSize: 20, assets: this.gold.glass(main) });
        const plate = this.plate;
        const text = (value: string, width: number, height = 36) => this.create(TextPlate, { width, height, texts: { text: value }, color: this.gold.cream, assets: { background: plate } });
        const portrait = (role: string) => this.create(Portrait, { size: 60, image: this.asset(role), showLabel: false, bubbleSide: 'right', assets: { glow: this.gold.glow } });
        // every button of a bar shows; the game hides whole bars
        const bar = (maxWidth: number, height: number, actions: ActionBarItem[], fontSize = 18) => this.create(ActionBar, { maxWidth, buttonHeight: height, gap: 12, font: 'serif', fontSize, actions, visible: actions.map((a) => a.id) });
        return {
            backdrop: this.create(Backdrop, { assets: { background: { texture: this.asset('felt') }, cover: this.optionalAsset('background') } }),
            title: this.create(Picture, { image: this.asset('title'), width: 230 }),
            score: this.create(TextPlate, { width: 110, height: 34, texts: { text: '0 : 0' }, fontScale: 0.58, color: this.gold.cream, assets: { background: plate } }),
            menu: bar(42, 34, [this.gold.menuAction()]),
            settings: bar(62, 34, [glass('SETTINGS', '', 'settings')]),
            botPortrait: portrait('avatarOpponent'),
            botName: text(this.config.botName, 200),
            board: this.create(BackgammonBoard, {
                width: 392,
                height: 560,
                geometry: BOARD_GEOMETRY,
                assets: { board: this.asset('tablaBoard'), checkers: { w: this.asset('checkerWhite'), b: this.asset('checkerBlack') } },
            }),
            dice: this.create(Dice, { size: 40, gap: 8, assets: { faces: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, this.asset(`die${n}`)])) } }),
            playerPortrait: portrait('avatarPlayer'),
            playerName: text(this.config.playerName, 136),
            yourTurn: this.create(Picture, { image: this.asset('yourTurn'), width: 160 }),
            // words only on the narrow ones (an icon beside them shrank the words); the undo is its sign
            rollBar: bar(2 * 92 + 12, 58, [glass('ROLL', b.roll, null, true), glass('DOUBLE', b.double)], 16),
            answerBar: bar(2 * 92 + 12, 58, [glass('TAKE', b.accept, null, true), glass('DROP', b.decline)], 16),
            undoBar: bar(48, 56, [glass('UNDO', '', 'undo')]),
            commitBar: bar(150, 50, [glass('COMMIT', this.config.texts.commit, null, true)]),
            endBar: bar(220, 52, [glass('NEXT_GAME', b.newGame), glass('NEW_MATCH', b.rematch, null, true)], 15),
            banner: this.create(Banner, { width: 320, height: 100, font: 'serif', textColor: this.gold.cream, assets: { info: plate, success: plate, warning: plate, danger: plate } }),
        };
    }

    /** The framed plate as a 9-slice background. */
    get plate(): SkinAsset {
        return this.gold.plate('plate', PLATE_SLICE);
    }

    /** A dialog (menu) in the design's look. */
    dialog(settings: { title: string; message?: string; buttons: { label: string; value: string }[] }): Modal {
        const button = this.gold.glass();
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, assets: button })),
            buttonLayout: 'column',
            font: 'serif',
            textColor: this.gold.cream,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: this.plate, dim: 0.6 },
        });
    }
}
