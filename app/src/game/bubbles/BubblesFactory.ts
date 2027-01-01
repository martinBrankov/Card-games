import { ActionBar, BubbleField, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BubblesLogic } from './BubblesLogic';
import type { BubblesConfig } from './config';
import { CANNON, COLS, MAX_ANGLE, ROWS } from './rules';

export interface BubblesComponents extends PuzzleScreen {
    field: BubbleField;
    score: TextPlate;
    best: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'bubblesTitle';
const BACKGROUND = GameFactory.backgroundRole('bubbles');

/** Creates the „Балончета“ screen in the gold skin: the field with the cannon, the counters and the tools. */
export class BubblesFactory extends GameFactory<BubblesConfig, BubblesComponents, BubblesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'bubblesOrb', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): BubblesLogic {
        return new BubblesLogic();
    }

    createComponents(): BubblesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(BubbleField, { assets: { bubblesOrbImage: this.optionalAsset('bubblesOrb') }, cols: COLS, rows: ROWS, unit: 32, cannon: CANNON, maxAngle: MAX_ANGLE });
        const score = kit.plate('', 170);
        const best = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'SWAP', label: t.swap },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, best, status, tools,
            plates: [score, best],
            message: status,
            body: [field, tools],
            all: [backdrop, title, menu, score, best, field, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
