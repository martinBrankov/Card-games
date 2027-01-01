import { ActionBar, LevelChain, MergeGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SlideMergeLogic } from './SlideMergeLogic';
import type { SlideMergeConfig } from './config';
import { SIZES, TOP_LEVEL } from './rules';

export interface SlideMergeComponents extends PuzzleScreen {
    grid: MergeGrid;
    chain: LevelChain;
    score: TextPlate;
    best: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The treasures are the ones of „Сливане“ (`gold/games/merge/item-<n>`): the same eleven, smallest first. */
const PIECES: readonly string[] = Array.from({ length: TOP_LEVEL }, (_, i) => `mergeItem${i + 1}`);
/** The board's own pictures (`gold/games/slide-merge/…`; without them: drawn). */
const ART = { tray: 'slideMergeTray', cell: 'slideMergeCell' } as const;
/** Where the places lie in `slideMergeTray`: inside its gold inner line (measured on GPT's tray, 8.12.2026). */
const TRAY_FLOOR = { left: 0.064, top: 0.069, right: 0.068, bottom: 0.068 };
/** The title picture (the name on a walnut plate). */
const TITLE = 'slideMergeTitle';
const BACKGROUND = GameFactory.backgroundRole('slide-merge');
/** Drawn treasures until the pictures load (the colours of „Сливане“). */
const COLORS = [0xb87333, 0xc4c6ce, 0xe2b85a, 0xf2ece0, 0xe08a1e, 0x3f9a6a, 0xb2223a, 0x2a4fa8, 0x1f8a4a, 0xd9a43a, 0xdff4ff];

/** Creates the „Плъзни и слей“ screen in the gold skin: the grid of treasures, the ladder of levels, score, record and a new-game button. */
export class SlideMergeFactory extends GameFactory<SlideMergeConfig, SlideMergeComponents, SlideMergeLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...PIECES, ...Object.values(ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): SlideMergeLogic {
        return new SlideMergeLogic();
    }

    createComponents(): SlideMergeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const size = SIZES[this.config.level] ?? 4;
        const pieces = PIECES.map((role) => this.optionalAsset(role));
        const grid = this.create(MergeGrid, {
            size,
            tile: this.config.tiles[size] ?? 78,
            inset: TRAY_FLOOR,
            assets: { colors: COLORS, pieces, trayImage: this.optionalAsset(ART.tray), cellImage: this.optionalAsset(ART.cell) },
        });
        const chain = this.create(LevelChain, { levels: TOP_LEVEL, width: 340, assets: { colors: COLORS, pieces } });
        const score = kit.plate('', 160);
        const best = kit.plate('', 160);
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, chain, score, best, hint, tools,
            plates: [score, best],
            message: hint,
            body: [grid, chain, tools],
            all: [backdrop, title, menu, score, best, grid, chain, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
