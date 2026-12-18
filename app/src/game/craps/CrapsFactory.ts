import { ActionBar, Dice, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, fillHeight, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CrapsLogic } from './CrapsLogic';
import type { CrapsConfig } from './config';

export interface CrapsComponents extends PuzzleScreen {
    /** The felt the dice land on (the dice over its middle). */
    table: TextPlate;
    dice: Dice;
    result: TextPlate;
    bank: TextPlate;
    point: TextPlate;
    bets: ActionBar;
    sizes: ActionBar;
    actions: ActionBar;
}

/** The dice faces of the gold pack (GPT, from Змии и стълби); without them drawn. */
const DICE = [1, 2, 3, 4, 5, 6].map((n) => `die${n}`);
const TITLE = 'crapsTitle';
const BACKGROUND = GameFactory.backgroundRole('craps');
/** The felt: its own size and how tall it may grow on a tall phone; the dice: their size and how much they grow with it. */
const TABLE = { width: 340, height: 170, most: 340, die: 76, dieGrow: 1.4 };

/** Creates the „Зарове“ screen in the gold skin: the felt with the dice, the result, the three bets, the stake and „Хвърли“. */
export class CrapsFactory extends GameFactory<CrapsConfig, CrapsComponents, CrapsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DICE, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): CrapsLogic {
        return new CrapsLogic();
    }

    createComponents(): CrapsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(TextPlate, { width: TABLE.width, height: TABLE.height, texts: { text: '' }, color: kit.gold.cream, fontScale: 0.2, assets: { background: kit.gold.plate(), icon: null } });
        const dice = this.create(Dice, { size: TABLE.die, gap: 22, assets: { faces: Object.fromEntries(DICE.map((role, i) => [i + 1, this.optionalAsset(role) ?? ''])) } });
        const result = kit.line('', 370, 26).asHint(t.comeOut);
        const bank = kit.plate('', 170);
        const point = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'pass', label: t.bets.pass },
                { id: 'dontPass', label: t.bets.dontPass },
                { id: 'field', label: t.bets.field },
            ],
            { maxWidth: 380, height: 50, fontSize: 16 },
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
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 300, height: 52, fontSize: 19 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, dice, result, bank, point, bets, sizes, actions,
            plates: [bank, point],
            body: [table, result, bets, sizes, actions],
            overBoard: [dice],
            // the felt takes the height the rows leave, up to a square, and the dice grow with it
            fitBoard: (aspect) => {
                const height = aspect === null ? TABLE.height : fillHeight(aspect, TABLE.width, TABLE.height, TABLE.most);
                table.commands.emit('setHeight', height);
                dice.commands.emit('setSize', Math.round(TABLE.die * Math.min(TABLE.dieGrow, height / TABLE.height)));
            },
            all: [backdrop, title, menu, bank, point, table, dice, result, bets, sizes, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
