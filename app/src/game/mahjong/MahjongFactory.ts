import { ActionBar, Backdrop, Banner, Modal, Picture, TextPlate, TileBoard } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin } from '../skins/GoldSkin';
import { MahjongLogic } from './MahjongLogic';
import type { MahjongConfig } from './config';
import { layoutExtent, layoutSpots } from './layouts';
import { DEFAULT_MAHJONG_RULES } from './moves';
import { FACES } from './rules';

/** Everything on the „Маджонг“ screen. */
export interface MahjongComponents {
    backdrop: Backdrop;
    title: Picture;
    menu: ActionBar;
    tilesLeft: TextPlate;
    pairs: TextPlate;
    time: TextPlate;
    board: TileBoard;
    buttons: ActionBar;
    banner: Banner;
}

/** Asset role of a face: „d5“ → „tileD5“. */
export const faceRole = (face: string) => `tile${face[0].toUpperCase()}${face.slice(1)}`;

/** Creates the components (the gold skin, like Дама and Шах) and the logic. */
export class MahjongFactory extends GameFactory<MahjongConfig, MahjongComponents, MahjongLogic> {
    protected readonly assetRoles = ['background', 'title', 'menuButton', 'buttonDark', 'buttonGold', 'label', 'tile', ...FACES.map(faceRole)];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): MahjongLogic {
        return new MahjongLogic();
    }

    createComponents(): MahjongComponents {
        const t = this.config.texts;
        const gold = this.gold;
        const plate = (text: string) => this.create(TextPlate, { width: 122, height: 40, texts: { text }, color: gold.cream, fontScale: 0.42, assets: { background: gold.namePlate(), icon: null } });
        const extent = layoutExtent(layoutSpots(this.config.rules.layout ?? DEFAULT_MAHJONG_RULES.layout));
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x0a2e12, radius: 0 }, board: this.asset('background') }, boardFit: 'cover' }),
            title: this.create(Picture, { image: this.asset('title'), width: 210 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            tilesLeft: plate(t.tiles),
            pairs: plate(t.pairs),
            time: plate(t.time),
            board: this.create(TileBoard, {
                // the GPT tile: an ivory face 909 × 1320 with a thin jade side (≈ 5 % right, 4 % below)
                tileWidth: 42,
                tileHeight: 61,
                thickness: 2.5,
                lift: 6,
                ...extent,
                assets: { tile: this.asset('tile'), faces: Object.fromEntries(FACES.map((f) => [f, this.asset(faceRole(f))])) },
            }),
            buttons: this.create(ActionBar, {
                maxWidth: 384,
                buttonHeight: 46,
                gap: 8,
                font: 'serif',
                fontSize: 15,
                actions: [
                    { id: 'HINT', label: t.hint, assets: gold.button('dark') },
                    { id: 'SHUFFLE', label: t.shuffle, assets: gold.button('dark') },
                    { id: 'UNDO', label: t.undo, assets: gold.button('dark') },
                    { id: 'NEW_GAME', label: t.newGame, assets: gold.button('gold') },
                ],
                visible: ['HINT', 'SHUFFLE', 'UNDO'],
            }),
            banner: this.create(Banner, { width: 320, height: 100, ...gold.banner() }),
        };
    }

    /** A dialog in the gold look (menu, rules). */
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
