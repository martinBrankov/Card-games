import { ActionBar, BetTable, Modal, SpinWheel, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { RouletteLogic } from './RouletteLogic';
import { RED, WHEEL_ORDER } from './rules';
import { TABLE, tableSpots } from './table';
import type { RouletteConfig } from './config';

export interface RouletteComponents extends PuzzleScreen {
    wheel: SpinWheel;
    table: BetTable;
    bank: TextPlate;
    stake: TextPlate;
    win: TextPlate;
    result: TextPlate;
    chips: ActionBar;
    actions: ActionBar;
}

/** GPT pictures of „Рулетка“ in the gold pack (`gold/games/roulette/…`; without them: drawn). */
export const ROULETTE_ART = {
    wheel: 'rouletteWheel',
    felt: 'rouletteFelt',
    ball: 'rouletteBall',
    chip: 'rouletteChip',
    dolly: 'rouletteDolly',
} as const;

const TITLE = 'rouletteTitle';
const BACKGROUND = GameFactory.backgroundRole('roulette');
const WHEEL_SIZE = 236;

/** Creates the „Рулетка“ screen in the gold skin: the wheel, the result, the betting table, the chip and the buttons. */
export class RouletteFactory extends GameFactory<RouletteConfig, RouletteComponents, RouletteLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(ROULETTE_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    private art(key: keyof typeof ROULETTE_ART): string | null {
        return this.optionalAsset(ROULETTE_ART[key]);
    }

    createLogic(): RouletteLogic {
        return new RouletteLogic();
    }

    createComponents(): RouletteComponents {
        const t = this.config.texts;
        const kit = this.kit;
        // the pocket ring of the picture: radius 305–405 of its 470 (GPT's 1024 px picture, cut to the wheel)
        const wheel = this.create(SpinWheel, {
            size: WHEEL_SIZE,
            sectors: WHEEL_ORDER.map((n) => ({ label: String(n), color: n === 0 ? 0x1a7a3a : RED.has(n) ? 0xa8202a : 0x161616 })),
            band: { inner: 0.65, outer: 0.86 },
            labelRadius: 0.8,
            labelSize: 8.5,
            labelTurn: 'tangent',
            divider: 0xd4a84a,
            pointer: false,
            ball: { track: 0.9, rest: 0.7, size: 10 },
            assets: { wheel: this.art('wheel'), ball: this.art('ball'), hubSize: 0 },
        });
        const table = this.create(BetTable, {
            width: TABLE.width,
            height: TABLE.height,
            spots: tableSpots(t.table),
            chipSize: 26,
            assets: { felt: this.art('felt'), chip: this.art('chip'), dolly: this.art('dolly') },
        });
        const result = kit.plate(t.place, 330).asHint(t.place);
        const bank = kit.plate('', 124);
        const stake = kit.plate('', 124);
        const win = kit.plate('', 124);
        const chips = kit.bar(
            [
                { id: 'CHIP_DOWN', label: '−' },
                { id: 'CHIP', label: `${t.chip} 0` },
                { id: 'CHIP_UP', label: '+' },
            ],
            { maxWidth: 300, height: 40, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'CLEAR', label: t.clear },
                { id: 'SPIN', label: t.spin, gold: true },
                { id: 'REBET', label: t.rebet },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 372, height: 48, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, wheel, table, bank, stake, result, chips, actions,
            win,
            plates: [bank, stake, win],
            body: [wheel, result, table, chips, actions],
            all: [backdrop, title, menu, bank, stake, win, wheel, result, table, chips, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
