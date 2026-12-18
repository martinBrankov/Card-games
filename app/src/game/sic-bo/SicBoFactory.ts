import { ActionBar, Dice, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, fillHeight, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SicBoLogic } from './SicBoLogic';
import type { SicBoConfig } from './config';
import { NUMBER_BETS } from './rules';

export interface SicBoComponents extends PuzzleScreen {
    table: TextPlate;
    dice: Dice;
    result: TextPlate;
    bank: TextPlate;
    win: TextPlate;
    /** Малко · Голямо · Тройка. */
    mains: ActionBar;
    /** The numbers 1 … 6. */
    numbers: ActionBar;
    sizes: ActionBar;
    actions: ActionBar;
}

const DICE = [1, 2, 3, 4, 5, 6].map((n) => `die${n}`);
const TITLE = 'sicBoTitle';
const BACKGROUND = GameFactory.backgroundRole('sic-bo');
/** The felt: its own size and how tall it may grow on a tall phone; the dice: their size and how much they grow with it. */
const TABLE = { width: 340, height: 140, most: 340, die: 64, dieGrow: 1.4 };

/** Creates the „Сик бо“ screen in the gold skin: the three dice on the felt, the bets, the stake and „Хвърли“. */
export class SicBoFactory extends GameFactory<SicBoConfig, SicBoComponents, SicBoLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DICE, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): SicBoLogic {
        return new SicBoLogic();
    }

    createComponents(): SicBoComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(TextPlate, { width: TABLE.width, height: TABLE.height, texts: { text: '' }, color: kit.gold.cream, fontScale: 0.2, assets: { background: kit.gold.plate(), icon: null } });
        const dice = this.create(Dice, { size: TABLE.die, gap: 16, assets: { faces: Object.fromEntries(DICE.map((role, i) => [i + 1, this.optionalAsset(role) ?? ''])) } });
        const result = kit.line('', 370, 26).asHint(t.idle.replace('{n}', '0'));
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const mains = kit.bar(
            (['small', 'big', 'triple'] as const).map((id) => ({ id, label: t.bets[id] })),
            { maxWidth: 384, height: 48, fontSize: 14 },
        );
        const numbers = kit.bar(
            NUMBER_BETS.map((id) => ({ id, label: t.bets[id] })),
            { maxWidth: 384, height: 46, fontSize: 18, gap: 6 },
        );
        const sizes = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 10` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'ROLL', label: t.roll, gold: true },
                { id: 'CLEAR', label: t.clear },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 340, height: 50, fontSize: 17 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, dice, result, bank, win, mains, numbers, sizes, actions,
            plates: [bank, win],
            body: [table, result, mains, numbers, sizes, actions],
            overBoard: [dice],
            // the felt takes the height the rows leave, up to a square, and the dice grow with it
            fitBoard: (aspect) => {
                const height = aspect === null ? TABLE.height : fillHeight(aspect, TABLE.width, TABLE.height, TABLE.most);
                table.commands.emit('setHeight', height);
                dice.commands.emit('setSize', Math.round(TABLE.die * Math.min(TABLE.dieGrow, height / TABLE.height)));
            },
            all: [backdrop, title, menu, bank, win, table, dice, result, mains, numbers, sizes, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
