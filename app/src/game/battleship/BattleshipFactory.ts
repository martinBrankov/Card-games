import { ExpeditionView } from '../../components/ExpeditionView';
import { VoyageLogic } from './voyage';
import { ActionBar, Backdrop, Banner, BattleshipBoard, NavalShot, Modal, Portrait, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GoldSkin } from '../skins/GoldSkin';
import { BattleshipLogic } from './BattleshipLogic';
import type { BattleshipConfig } from './config';

/** Everything on the „Морска битка“ screen. */
export interface BattleshipComponents {
    backdrop: Backdrop;
    sea: Backdrop;
    title: TextPlate;
    menu: ActionBar;
    botPortrait: Portrait;
    botName: TextPlate;
    status: TextPlate;
    enemyBoard: BattleshipBoard;
    fleetHeading: TextPlate;
    fleetBoard: BattleshipBoard;
    playerPortrait: Portrait;
    fire: ActionBar;
    tools: ActionBar;
    voyage: ActionBar;
    salvo: NavalShot;
    banner: Banner;
}

/**
 * The 9-slice edges of the GPT pictures (texture points: the files are @2x), measured on them by
 * `app/scripts/battleship/import.py`'s output: the frame's moulding is ≈ 15 points wide (corner ornaments
 * inside 16), drawn at `scale` so it stays ≈ 11 px, inside the board's padding.
 */
export const BATTLESHIP_FRAME = { slice: [16, 16, 16, 16] as [number, number, number, number], scale: 0.72 };

/** Creates the components (the gold skin plus the sea pictures of the pack) and the logic. */
export class BattleshipFactory extends GameFactory<BattleshipConfig, BattleshipComponents, BattleshipLogic> {
    protected readonly assetRoles = ['background', 'menuButton', 'avatarPlayer', 'avatarOpponent', 'buttonDark', 'buttonGold', 'label', 'ocean', 'boardFrame', 'hit', 'miss', 'target', 'ship2', 'ship3', 'ship4', 'ship5'];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): BattleshipLogic {
        return new BattleshipLogic();
    }

    createComponents(): BattleshipComponents {
        const t = this.config.texts;
        const gold = this.gold;
        const plate = (text: string, width: number, height = 34, fontScale = 0.5) => this.create(TextPlate, { width, height, texts: { text }, color: gold.cream, fontScale, assets: { background: gold.namePlate(), icon: null } });
        const darkPlate = (text: string, width: number, height: number, fontScale = 0.4, color = gold.cream) => this.create(TextPlate, { width, height, texts: { text }, color, fontScale, assets: { background: gold.plate('buttonDark'), icon: null } });
        const portrait = (role: string) => this.create(Portrait, { size: 66, image: this.asset(role), showLabel: false, bubbleSide: 'right', assets: { glow: gold.glow } });
        const board = () => this.create(BattleshipBoard, { labelSize: 0, assets: this.boardAssets() });
        const actionStyle = { buttonHeight: 42, font: 'serif', fontSize: 14 } as const;
        const toolsWidth = 380;
        const gap = 8;
        const button = (id: string, label: string, kind: 'dark' | 'gold') => ({ id, label, assets: gold.button(kind) });
        return {
            backdrop: this.create(Backdrop, { assets: { background: { fill: 0x0a2e12, radius: 0 }, cover: this.asset('background'), board: null } }),
            sea: this.create(Backdrop, { themed: false, assets: { background: { fill: 0x041c33, radius: 0 }, cover: this.asset('ocean'), board: null } }),
            title: darkPlate(t.title, 198, 40, 0.5, gold.glow),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: gold.pictureButton('menuButton') }] }),
            botPortrait: portrait('avatarOpponent'),
            botName: plate(this.config.botName, 110, 30),
            status: darkPlate(t.enemyWaits, 200, 40).asHint(false),
            enemyBoard: board(),
            fleetHeading: darkPlate(t.fleet, 180, 24, 0.55, gold.glow),
            fleetBoard: board(),
            playerPortrait: portrait('avatarPlayer'),
            fire: this.create(ActionBar, {
                ...actionStyle,
                maxWidth: (toolsWidth - 2 * gap) / 3,
                actions: [button('FIRE', t.fire, 'gold')],
            }),
            voyage: this.create(ActionBar, {
                ...actionStyle, maxWidth: 222, actions: [button('VOYAGE', t.voyage.title, 'dark')],
            }),
            tools: this.create(ActionBar, {
                ...actionStyle,
                maxWidth: toolsWidth,
                gap,
                actions: [button('ROTATE', t.rotate, 'dark'), button('RANDOM', t.random, 'dark'), button('START', t.start, 'gold'), button('NEW_GAME', t.newGame, 'gold')],
                visible: ['ROTATE', 'RANDOM', 'START'],
            }),
            salvo: this.create(NavalShot, {}),
            banner: this.create(Banner, { width: 300, height: 90, ...gold.banner() }),
        };
    }

    /** Construct the full-screen expedition only on demand. */
    createVoyage() {
        return { view: this.create(ExpeditionView, { voyage: this.config.texts.voyage }), logic: new VoyageLogic() };
    }

    /** The pictures of one sea chart. */
    private boardAssets() {
        return {
            ocean: this.asset('ocean'),
            frame: { texture: this.asset('boardFrame'), ...BATTLESHIP_FRAME },
            ships: { 2: this.asset('ship2'), 3: this.asset('ship3'), 4: this.asset('ship4'), 5: this.asset('ship5') },
            hit: this.asset('hit'),
            miss: this.asset('miss'),
            target: this.asset('target'),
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
