import { ActionBar, Backdrop, BackgammonBoard, Banner, Dice, Modal, Picture, Portrait, TextPlate, type ButtonAssets, type DeepPartial, type SkinAsset } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin, type Slice } from '../skins/GoldSkin';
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
    yourTurn: TextPlate;
    rollBar: ActionBar;
    answerBar: ActionBar;
    undoBar: ActionBar;
    commitBar: ActionBar;
    endBar: ActionBar;
    banner: Banner;
}

/** Point bases and hinge centre measured on the 1440 × 1092 board, excluding the mitred rim. */
const BOARD_GEOMETRY = {
    left: [91 / 1440, 671 / 1440] as [number, number],
    right: [809 / 1440, 1386 / 1440] as [number, number],
    bar: 739 / 1440,
    top: 59 / 1092,
    bottom: 1027 / 1092,
};
/** The framed plate (plate@2x, 216 × 82 pt): its corner. */
const PLATE_SLICE: Slice = [18, 18, 18, 18];

/** Creates the tabla components (the GPT tabla design) and its logic. */
export class TablaFactory extends GameFactory<TablaConfig, TablaComponents, TablaLogic> {
    protected readonly assetRoles = [
        'tablaBoard', 'felt', 'title', 'plate', 'yourTurn', 'checkerWhite', 'checkerBlack',
        'buttonDark', 'buttonGold', 'menuButton', 'avatarPlayer', 'avatarOpponent',
    ];
    /** The themed background over the felt (cover-fit; without it the felt alone). */
    protected readonly optionalAssetRoles = ['background'];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): TablaLogic {
        return new TablaLogic();
    }

    createComponents(): TablaComponents {
        const picture = (role: string): DeepPartial<ButtonAssets> => this.gold.pictureButton(role);
        const plate = this.plate;
        const text = (value: string, width: number, height = 36) => this.create(TextPlate, { width, height, texts: { text: value }, color: this.gold.cream, assets: { background: plate } });
        const portrait = (role: string) => this.create(Portrait, { texts: { name: role === 'avatarPlayer' ? 'Ти' : this.config.botName }, size: 60, image: this.asset(role), showLabel: false, bubbleSide: 'right', assets: { glow: this.gold.glow } });
        // every button of a bar shows; the game hides whole bars
        const bar = (maxWidth: number, height: number, actions: { id: string; label?: string; assets: DeepPartial<ButtonAssets> }[]) =>
            this.create(ActionBar, { maxWidth, buttonHeight: height, gap: 12, font: 'serif', fontSize: 18, actions: actions.map((a) => ({ label: '', ...a })), visible: actions.map((a) => a.id) });
        return {
            backdrop: this.create(Backdrop, { assets: { background: { texture: this.asset('felt') }, cover: this.optionalAsset('background') } }),
            title: this.create(Picture, { image: this.asset('title'), width: 230 }),
            score: this.create(TextPlate, { width: 136, height: 36, texts: { text: '0 : 0' }, fontScale: 0.56, color: this.gold.glow, assets: { background: plate } }),
            menu: bar(42, 34, [{ id: 'MENU', assets: picture('menuButton') }]),
            settings: bar(62, 34, [{ id: 'SETTINGS', label: '⚙︎', assets: this.gold.button('dark') }]),
            botPortrait: portrait('avatarOpponent'),
            botName: text(this.config.botName, 166),
            board: this.create(BackgammonBoard, {
                width: 398,
                height: 560,
                geometry: BOARD_GEOMETRY,
                assets: { board: this.asset('tablaBoard'), checkers: { w: this.checkers[0], b: this.checkers[1] } },
            }),
            dice: this.create(Dice, { size: 40, gap: 8, whiteResin: true }),
            playerPortrait: portrait('avatarPlayer'),
            playerName: text(this.config.playerName, 136),
            yourTurn: text(this.config.texts.yourTurn, 152, 36),
            rollBar: bar(2 * 92 + 12, 58, [{ id: 'ROLL', label: this.config.texts.controls.roll, assets: this.gold.button('gold') }, { id: 'DOUBLE', label: this.config.texts.controls.double, assets: this.gold.button('dark') }]),
            answerBar: bar(2 * 92 + 12, 58, [{ id: 'TAKE', label: this.config.texts.controls.accept, assets: this.gold.button('gold') }, { id: 'DROP', label: this.config.texts.controls.decline, assets: this.gold.button('dark') }]),
            undoBar: bar(48, 56, [{ id: 'UNDO', label: this.config.texts.controls.undo, assets: this.gold.button('dark') }]),
            commitBar: bar(150, 50, [{ id: 'COMMIT', label: this.config.texts.commit, assets: this.gold.button('gold') }]),
            endBar: bar(220, 52, [{ id: 'NEXT_GAME', label: this.config.texts.controls.next, assets: this.gold.button('gold') }, { id: 'NEW_MATCH', label: this.config.texts.controls.rematch, assets: this.gold.button('dark') }]),
            banner: this.create(Banner, { width: 320, height: 100, font: 'serif', textColor: this.gold.cream, assets: { info: plate, success: plate, warning: plate, danger: plate } }),
        };
    }

    /** The checkers of the player and the opponent, as against the computer. */
    get checkers(): [string, string] {
        return [this.asset('checkerWhite'), this.asset('checkerBlack')];
    }

    /** The framed plate as a 9-slice background. */
    get plate(): SkinAsset {
        return this.gold.plate('plate', PLATE_SLICE);
    }

    /** A dialog (menu) in the design's look. */
    dialog(settings: { title: string; message?: string; buttons: { label: string; value: string }[] }): Modal {
        const button = this.gold.button('dark');
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b, i) => ({ label: b.label, value: b.value, assets: i === 0 ? this.gold.button('gold') : button })),
            buttonLayout: 'column',
            font: 'serif',
            textColor: this.gold.cream,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: this.plate, dim: 0.6 },
        });
    }
}
