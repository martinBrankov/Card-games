import { ActionBar, Modal, SlotReels, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { pictureButton } from '../skins/pictureLooks';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SlotsLogic } from './SlotsLogic';
import { REELS, ROWS } from './rules';
import type { SlotsConfig } from './config';

export interface SlotsComponents extends PuzzleScreen {
    reels: SlotReels;
    bank: TextPlate;
    win: TextPlate;
    result: TextPlate;
    bets: ActionBar;
    spins: ActionBar;
}

/** GPT pictures of „Слот“ in the gold pack (`gold/games/slots/…`; without them: drawn). */
export const SLOTS_ART = {
    cabinet: 'slotsCabinet',
    spin: 'slotsSpin',
} as const;
/** The symbol pictures, in the order of the rules' `SYMBOLS`. */
export const SLOTS_SYMBOLS = ['slotsCherry', 'slotsLemon', 'slotsBell', 'slotsStar', 'slotsDiamond', 'slotsCrown'] as const;

const TITLE = 'slotsTitle';
const BACKGROUND = GameFactory.backgroundRole('slots');
/** The window of the cabinet picture (measured: x 75–1123 of 1200, y 159–697 of 765), a little inside its gold edge. */
const WINDOW = { left: 0.068, top: 0.214, right: 0.07, bottom: 0.094 };
const BUTTON_SLICE: [number, number, number, number] = [36, 30, 36, 30];

/** Creates the „Слот“ screen in the gold skin: the reels in their cabinet, the result, the bets and the spin buttons. */
export class SlotsFactory extends GameFactory<SlotsConfig, SlotsComponents, SlotsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(SLOTS_ART), ...SLOTS_SYMBOLS, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): SlotsLogic {
        return new SlotsLogic();
    }

    createComponents(): SlotsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const reels = this.create(SlotReels, {
            reels: REELS,
            rows: ROWS,
            width: 384,
            assets: { cabinet: this.optionalAsset(SLOTS_ART.cabinet), window: WINDOW, symbols: SLOTS_SYMBOLS.map((role) => this.optionalAsset(role)) },
        });
        const result = kit.plate('', 340).asHint(false);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 0` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const spinPicture = this.optionalAsset(SLOTS_ART.spin);
        const spins = this.create(ActionBar, {
            maxWidth: 360,
            buttonHeight: 54,
            gap: 8,
            font: 'serif',
            fontSize: 18,
            actions: [
                { id: 'SPIN', label: t.spin, assets: spinPicture ? pictureButton(spinPicture, BUTTON_SLICE, kit.gold.darkBrown, kit.gold.cream) : kit.gold.button('gold') },
                { id: 'AUTO', label: t.auto, assets: kit.gold.button('dark') },
                { id: 'REFILL', label: t.refill, assets: kit.gold.button('gold') },
            ],
        });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, reels, bank, win, result, bets, spins,
            plates: [bank, win],
            body: [reels, result, bets, spins],
            all: [backdrop, title, menu, bank, win, reels, result, bets, spins, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
