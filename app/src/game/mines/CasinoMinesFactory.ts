import { ActionBar, CellGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CasinoMinesLogic } from './CasinoMinesLogic';
import type { CasinoMinesConfig } from './config';
import { SIZE } from './rules';

export interface CasinoMinesComponents extends PuzzleScreen {
    grid: CellGrid;
    result: TextPlate;
    bank: TextPlate;
    win: TextPlate;
    field: ActionBar;
    bets: ActionBar;
    actions: ActionBar;
}

/** The tray, the tiles and the mines of „Миночистач“ (GPT pictures of the gold pack; without them drawn). */
const ART = ['minesTray', 'minesTile', 'minesTileOpen', 'minesMine', 'minesMineHit'] as const;
const TITLE = 'casinoMinesTitle';
const BACKGROUND = GameFactory.backgroundRole('mines');

/** Creates the „Мини“ screen in the gold skin: the resizable field, the result, the bet and play / take buttons. */
export class CasinoMinesFactory extends GameFactory<CasinoMinesConfig, CasinoMinesComponents, CasinoMinesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...ART, 'casinoMinesGem', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): CasinoMinesLogic {
        return new CasinoMinesLogic();
    }

    createComponents(): CasinoMinesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['minesTray', 'minesTile', 'minesTileOpen']);
        const grid = this.create(CellGrid, {
            rows: SIZE,
            cols: SIZE,
            cell: 62,
            textScale: 0.5,
            padding: art ? 14 : 6,
            lines: !art,
            frame: { edge: 28, border: 14 },
            assets: {
                background: 0xe9dcb6,
                text: 0xb8862c,
                frameImage: this.optionalAsset('minesTray'),
                raisedImage: this.optionalAsset('minesTile'),
                openImage: this.optionalAsset('minesTileOpen'),
                gemImage: this.optionalAsset('casinoMinesGem'),
                mineImage: this.optionalAsset('minesMine'),
                mineHitImage: this.optionalAsset('minesMineHit'),
            },
        });
        const result = kit.line('', 370, 26).asHint(t.idle);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const field = kit.bar([
            { id: 'SIZE', label: '5×5' }, { id: 'LESS', label: '−' },
            { id: 'COUNT', label: t.title }, { id: 'MORE', label: '+' },
        ], { maxWidth: 350, height: 40, fontSize: 14 });
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 10` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'PLAY', label: t.play, gold: true },
                { id: 'CASH', label: t.cash.replace('{n}', '0'), gold: true },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 300, height: 52, fontSize: 18 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, result, bank, win, field, bets, actions,
            plates: [bank, win],
            body: [grid, result, field, bets, actions],
            all: [backdrop, title, menu, bank, win, grid, result, field, bets, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
