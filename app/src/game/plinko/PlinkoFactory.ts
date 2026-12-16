import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BOARD } from './board';
import { PlinkoLogic } from './PlinkoLogic';
import type { PlinkoConfig } from './config';

export interface PlinkoComponents extends PuzzleScreen {
    field: PhysicsField;
    bank: TextPlate;
    win: TextPlate;
    bets: ActionBar;
    drops: ActionBar;
}

/** GPT pictures of „Плинко“ in the gold pack (`gold/games/plinko/…`; without them: drawn). */
export const PLINKO_ART = {
    board: 'plinkoBoard',
    peg: 'plinkoPeg',
    ball: 'plinkoBall',
    slotLow: 'plinkoSlotLow',
    slotMid: 'plinkoSlotMid',
    slotHigh: 'plinkoSlotHigh',
    dropper: 'plinkoDropper',
} as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'plinkoTitle';
const BACKGROUND = GameFactory.backgroundRole('plinko');

/** Creates the „Плинко“ screen in the gold skin: the board (physics field), the bank, the bets and the drop buttons. */
export class PlinkoFactory extends GameFactory<PlinkoConfig, PlinkoComponents, PlinkoLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(PLINKO_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** A picture of the game, or null while the pack has none (the field draws it). */
    art(key: keyof typeof PLINKO_ART): string | null {
        return this.optionalAsset(PLINKO_ART[key]);
    }

    createLogic(): PlinkoLogic {
        return new PlinkoLogic();
    }

    createComponents(): PlinkoComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, {
            width: BOARD.width,
            height: BOARD.height,
            surface: false,
            assets: { background: null, color: 0x3a0f18, edge: 0xc9a24b, body: 0xe2b85a, bodyEdge: 0x7a5a20, label: 0x1a1208 },
        });
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} ${0}` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const drops = kit.bar(
            [
                { id: 'DROP', label: t.drop, gold: true },
                { id: 'AUTO', label: t.auto },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 360, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, bank, win, bets, drops,
            plates: [bank, win],
            expandBoard: true,
            body: [field, bets, drops],
            all: [backdrop, title, menu, bank, win, field, bets, drops, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
