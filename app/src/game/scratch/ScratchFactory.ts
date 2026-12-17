import { ActionBar, Modal, ScratchCard, TextPlate, type ScratchSymbol } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ScratchLogic } from './ScratchLogic';
import type { ScratchConfig } from './config';

export interface ScratchComponents extends PuzzleScreen {
    card: ScratchCard;
    bank: TextPlate;
    win: TextPlate;
    result: TextPlate;
    legend: TextPlate;
    bets: ActionBar;
    actions: ActionBar;
}

/** GPT pictures of „Скратч“ in the gold pack (`gold/games/scratch/…`; without them: drawn). */
export const SCRATCH_ART = {
    ticket: 'scratchTicket',
    foil: 'scratchFoil',
    coin: 'scratchCoin',
} as const;
/** The symbol pictures in the order of the rules' `SYMBOLS` (the gold coin is the scraper's picture). */
export const SCRATCH_SYMBOLS = ['scratchClover', 'scratchStar', 'scratchGem', 'scratchCoin'] as const;
const SYMBOL_LOOKS = [
    { label: '♣', color: 0x2a9a4a },
    { label: '★', color: 0xe8c040 },
    { label: '♦', color: 0x30c0c8 },
    { label: '◎', color: 0xd4a020 },
];

const TITLE = 'scratchTitle';
const BACKGROUND = GameFactory.backgroundRole('scratch');
/** The ticket's window (measured: x 92–907 of 1000, y 113–531 of 632), a little inside its gold edge. */
const WINDOW = { left: 0.098, top: 0.188, right: 0.099, bottom: 0.168 };

/** Creates the „Скратч“ screen in the gold skin: the ticket, the result, the legend, the price and the buttons. */
export class ScratchFactory extends GameFactory<ScratchConfig, ScratchComponents, ScratchLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(SCRATCH_ART), ...SCRATCH_SYMBOLS, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ScratchLogic {
        return new ScratchLogic();
    }

    /** What a symbol of the rules looks like under the foil. */
    symbol(index: number): ScratchSymbol {
        const look = SYMBOL_LOOKS[index] ?? SYMBOL_LOOKS[0];
        return { picture: this.optionalAsset(SCRATCH_SYMBOLS[index] ?? SCRATCH_SYMBOLS[0]), label: look.label, color: look.color };
    }

    createComponents(): ScratchComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const card = this.create(ScratchCard, {
            width: 384,
            columns: 3,
            rows: 2,
            gap: 8,
            brush: 16,
            assets: { ticket: this.optionalAsset(SCRATCH_ART.ticket), window: WINDOW, foil: this.optionalAsset(SCRATCH_ART.foil), coin: this.optionalAsset(SCRATCH_ART.coin) },
        });
        const result = kit.plate(t.ready, 360).asHint(t.ready);
        const legend = kit.line(t.legend, 384, 22);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.price} 0` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 40, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'BUY', label: t.buy, gold: true },
                { id: 'REVEAL', label: t.reveal },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 300, height: 52, fontSize: 18 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, card, bank, win, result, legend, bets, actions,
            plates: [bank, win],
            body: [card, result, legend, bets, actions],
            all: [backdrop, title, menu, bank, win, card, result, legend, bets, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
