import { ActionBar, LetterGrid, LetterRack, Modal, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { WordBoardLogic } from './WordBoardLogic';
import type { WordBoardConfig } from './config';
import { CENTER, PREMIUMS, RACK, SIZE } from './rules';

export interface WordBoardComponents extends PuzzleScreen {
    board: LetterGrid;
    rack: LetterRack;
    you: PlayerScore;
    bot: PlayerScore;
    bag: TextPlate;
    status: TextPlate;
    actions: ActionBar;
    tools: ActionBar;
}

const TILE = 'wordBoardTile';
const TITLE = 'wordBoardTitle';
const BACKGROUND = GameFactory.backgroundRole('word-board');

/** Creates the „Думи на дъска“ screen in the gold skin: the 11 × 11 board, the rack, the scores and the buttons. */
export class WordBoardFactory extends GameFactory<WordBoardConfig, WordBoardComponents, WordBoardLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TILE, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): WordBoardLogic {
        return new WordBoardLogic();
    }

    createComponents(): WordBoardComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const prem = this.config.premiums;
        const tile = this.optionalAsset(TILE);
        const board = this.create(LetterGrid, {
            size: SIZE,
            cell: 33,
            padding: 5,
            premiums: PREMIUMS.map((p, i) => (i === CENTER ? prem.START.label : p ? prem[p].label : null)),
            premiumColors: Object.fromEntries(Object.values(prem).map((v) => [v.label, v.color])),
            assets: { tileImage: tile },
        });
        const rack = this.create(LetterRack, { slots: RACK, tile: 44, gap: 6, assets: { tileImage: tile } });
        const [you, bot] = kit.players(t.you, t.bot, true);
        const bag = kit.betweenPlayers();
        const status = kit.line('', 376, 26);
        const actions = kit.bar(
            [
                { id: 'RECALL', label: t.recall },
                { id: 'PLAY', label: t.play, gold: true },
                { id: 'SHUFFLE', label: t.shuffle },
            ],
            { maxWidth: 376, height: 46, fontSize: 16 },
        );
        const tools = kit.bar(
            [
                { id: 'EXCHANGE', label: t.exchange },
                { id: 'PASS', label: t.pass },
            ],
            { maxWidth: 260, height: 38, fontSize: 14 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, rack, you, bag, bot, status, actions, tools,
            plates: [],
            players: [you, bag, bot],
            maximizeBoard: true,
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: status,
            body: [board, rack, actions, tools],
            all: [backdrop, title, menu, you, bag, bot, board, status, rack, actions, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
