import { ActionBar, DominoHand, DominoLine, Modal, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, fillHeight, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { DominoesLogic } from './DominoesLogic';
import type { DominoesConfig } from './config';

export interface DominoesComponents extends PuzzleScreen {
    line: DominoLine;
    hand: DominoHand;
    you: PlayerScore;
    bot: PlayerScore;
    pile: TextPlate;
    status: TextPlate;
    actions: ActionBar;
}

/** Pictures of the gold pack: the blank face of a tile (the pips are drawn on it) and the title. */
const FACE = 'dominoesTile';
const TITLE = 'dominoesTitle';
const BACKGROUND = GameFactory.backgroundRole('dominoes');
/** The line's felt: as wide as the column; on a tall phone it grows up to this height (bigger tiles, more rows). */
const LINE = { width: 376, most: 460 };

/** Creates the „Домино“ screen in the gold skin: the line on felt, the player's tiles, the score and the buttons. */
export class DominoesFactory extends GameFactory<DominoesConfig, DominoesComponents, DominoesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, FACE, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): DominoesLogic {
        return new DominoesLogic();
    }

    createComponents(): DominoesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const face = this.optionalAsset(FACE);
        const line = this.create(DominoLine, { width: LINE.width, rows: 4, tile: 42, assets: { faceImage: face } });
        const ownHeight = line.layoutHeight;
        const hand = this.create(DominoHand, { maxWidth: 376, rows: 2, tile: 74, assets: { faceImage: face } });
        const [you, bot] = kit.players(t.you, t.bot, true);
        const pile = kit.betweenPlayers();
        const status = kit.line('', 370, 28);
        const actions = kit.bar(
            [
                { id: 'DRAW', label: t.draw, gold: true },
                { id: 'PASS', label: t.pass, gold: true },
                { id: 'NEXT', label: t.next, gold: true },
                { id: 'NEW', label: t.newMatch, gold: true },
            ],
            { maxWidth: 300, height: 48, fontSize: 17 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, line, hand, you, pile, bot, status, actions,
            plates: [],
            players: [you, pile, bot],
            maximizeBoard: true,
            message: status,
            body: [line, hand, actions],
            fitBoard: (aspect) => line.commands.emit('setHeight', aspect === null ? null : fillHeight(aspect, LINE.width, ownHeight, LINE.most)),
            all: [backdrop, title, menu, you, pile, bot, line, status, hand, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
