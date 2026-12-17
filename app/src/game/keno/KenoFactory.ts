import { ActionBar, BallTray, Modal, NumberBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { KenoLogic } from './KenoLogic';
import { NUMBERS } from './rules';
import type { KenoConfig } from './config';

export interface KenoComponents extends PuzzleScreen {
    board: NumberBoard;
    balls: BallTray;
    bank: TextPlate;
    win: TextPlate;
    result: TextPlate;
    pays: TextPlate;
    bets: ActionBar;
    actions: ActionBar;
}

/** GPT pictures of „Кено“ in the gold pack (`gold/games/keno/…`; without them: drawn). */
export const KENO_ART = {
    frame: 'kenoFrame',
    ball: 'kenoBall',
    idle: 'kenoTileIdle',
    selected: 'kenoTileSelected',
    hit: 'kenoTileHit',
} as const;

const TITLE = 'kenoTitle';
const BACKGROUND = GameFactory.backgroundRole('keno');

/** Creates the „Кено“ screen in the gold skin: the 80 numbers in their frame, the balls, the result and the buttons. */
export class KenoFactory extends GameFactory<KenoConfig, KenoComponents, KenoLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(KENO_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    private art(key: keyof typeof KENO_ART): string | null {
        return this.optionalAsset(KENO_ART[key]);
    }

    createLogic(): KenoLogic {
        return new KenoLogic();
    }

    createComponents(): KenoComponents {
        const t = this.config.texts;
        const kit = this.kit;
        // the frame picture: 900 × 536 px (= 450 × 268 points), its window from 30,5 / 34,5 / 31 / 35 points in;
        // the corners (with their fans) are 46 × 44 points
        const board = this.create(NumberBoard, {
            columns: 10,
            rows: 8,
            numbers: Array.from({ length: NUMBERS }, (_, i) => i + 1),
            cell: 32,
            gap: 2,
            padding: 4,
            frame: { picture: this.art('frame'), slice: [46, 44, 46, 44], window: [30.5, 34.5, 31, 35], scale: 0.55 },
            assets: { tiles: { idle: this.art('idle'), picked: this.art('selected'), hit: this.art('hit') }, back: 0x060a1c },
        });
        const balls = this.create(BallTray, { width: 372, size: 50, small: 30, gap: 3, assets: { ball: this.art('ball'), back: 0x141c44, edge: 0xc9a24b } });
        const result = kit.plate(t.pick, 340).asHint(t.pick);
        const pays = kit.line('', 380, 22);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 0` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 40, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'QUICK', label: t.quick },
                { id: 'PLAY', label: t.play, gold: true },
                { id: 'CLEAR', label: t.clear },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 372, height: 48, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, balls, bank, win, result, pays, bets, actions,
            plates: [bank, win],
            body: [board, balls, result, pays, bets, actions],
            all: [backdrop, title, menu, bank, win, board, balls, result, pays, bets, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
