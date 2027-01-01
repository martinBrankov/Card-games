import { ActionBar, Dice, Modal, type PlayerScore, TextPlate, TrackBoard, type TrackSpace } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { EstatesLogic } from './EstatesLogic';
import type { EstatesConfig } from './config';
import { SPACES } from './rules';

export interface EstatesComponents extends PuzzleScreen {
    board: TrackBoard;
    dice: Dice;
    you: PlayerScore;
    bot: PlayerScore;
    round: TextPlate;
    info: TextPlate;
    status: TextPlate;
    actions: ActionBar;
}

const TOKENS = ['estatesTokenGold', 'estatesTokenBlue'] as const;
const TITLE = 'estatesTitle';
const BACKGROUND = GameFactory.backgroundRole('estates');

/** Creates the „Игра с имоти“ screen in the gold skin: the track with the dice in the middle, the money, the info line and the buttons. */
export class EstatesFactory extends GameFactory<EstatesConfig, EstatesComponents, EstatesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...TOKENS, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): EstatesLogic {
        return new EstatesLogic();
    }

    /** The spaces as the board shows them: names, prices or signs, the pairs' colours. */
    private spaces(): TrackSpace[] {
        const t = this.config.texts;
        return SPACES.map((s, i) => ({
            label: t.spaces[i] ?? '',
            sub: s.kind === 'town' ? String(s.price ?? '') : t.signs[s.kind],
            color: s.kind === 'town' ? this.config.groupColors[s.group ?? 0] ?? null : null,
        }));
    }

    createComponents(): EstatesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(TrackBoard, { perSide: 7, cell: 52, padding: 6, spaces: this.spaces(), assets: { tokenImages: TOKENS.map((r) => this.optionalAsset(r)) } });
        const dice = this.create(Dice, { size: 46, gap: 14, whiteResin: true });
        const [you, bot] = kit.players(t.you, t.bot, true);
        const round = kit.betweenPlayers();
        const info = kit.line('', 376, 24);
        const status = kit.line('', 376, 28);
        const actions = kit.bar(
            [
                { id: 'BUILD', label: t.build },
                { id: 'ROLL', label: t.roll, gold: true },
                { id: 'BUY', label: t.buy, gold: true },
                { id: 'SKIP', label: t.skip },
            ],
            { maxWidth: 340, height: 50, fontSize: 17 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, dice, you, round, bot, info, status, actions,
            plates: [],
            players: [you, round, bot],
            maximizeBoard: true,
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: status,
            body: [board, info, actions],
            overBoard: [dice],
            all: [backdrop, title, menu, you, round, bot, board, dice, info, status, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
