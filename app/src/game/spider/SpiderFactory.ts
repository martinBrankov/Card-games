import { ActionBar, Modal, SolitaireTable, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SpiderLogic } from './SpiderLogic';
import type { SpiderConfig } from './config';

/** The table's size and its card, px (ten columns across the 400 px frame). */
export const SPIDER_TABLE = { width: 392, height: 600, cardWidth: 36, gap: 3.5 };

export interface SpiderComponents extends PuzzleScreen {
    table: SolitaireTable;
    score: TextPlate;
    moves: TextPlate;
    time: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const DECK = deckCards('full');
/** The picture of an empty place (shared by the patience games), the title, the themed background. */
const SLOT = 'solitaireSlot';
const TITLE = 'spiderTitle';
const BACKGROUND = GameFactory.backgroundRole('spider');

/** Creates the „Паяк“ screen in the gold skin: the table, points / moves / time, the hint line and ↶ ВЪРНИ · ПОДСКАЗКА · РАЗДАЙ. */
export class SpiderFactory extends GameFactory<SpiderConfig, SpiderComponents, SpiderLogic> {
    protected readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), SLOT, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): SpiderLogic {
        return new SpiderLogic();
    }

    createComponents(): SpiderComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(SolitaireTable, {
            width: SPIDER_TABLE.width,
            height: SPIDER_TABLE.height,
            cardWidth: SPIDER_TABLE.cardWidth,
            step: { hidden: 5, shown: 15, right: 6 },
            assets: { cards: { back: this.asset('cardBack'), faces: this.cardFaces(DECK) }, slot: this.optionalAsset(SLOT) },
        });
        const score = kit.plate('', 120);
        const moves = kit.plate('', 120);
        const time = kit.plate('', 120);
        const hint = kit.line('', 370, 24).asHint();
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'HINT', label: t.hintButton },
                { id: 'DEAL', label: t.deal.replace('{n}', '5'), gold: true },
            ],
            { maxWidth: 370, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            restartButton: kit.restartButton(this.config.texts.menu.newGame),
            backdrop, title, menu, banner, table, score, moves, time, hint, tools,
            plates: [score, moves, time],
            body: [table, hint, tools],
            all: [backdrop, title, menu, score, moves, time, table, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
