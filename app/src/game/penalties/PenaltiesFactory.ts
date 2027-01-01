import { ActionBar, Modal, PenaltyGoal, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { PenaltiesLogic } from './PenaltiesLogic';
import type { PenaltiesConfig } from './config';
import { GOAL, KEEPER } from './rules';

export interface PenaltiesComponents extends PuzzleScreen {
    pitch: PenaltyGoal;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'penaltiesTitle';
const BACKGROUND = GameFactory.backgroundRole('penalties');
const PICTURES = { keeper: 'penaltiesKeeper', shooter: 'penaltiesShooter', ball: 'penaltiesBall' };

/** Creates the „Дузпи“ screen in the gold skin: the goal from behind the spot, the two rows of kicks, the line and the tools. */
export class PenaltiesFactory extends GameFactory<PenaltiesConfig, PenaltiesComponents, PenaltiesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'penaltiesTurf', 'penaltiesStands', TITLE, BACKGROUND, ...Object.values(PICTURES)];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): PenaltiesLogic {
        return new PenaltiesLogic();
    }

    createComponents(): PenaltiesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const pitch = this.create(PenaltyGoal, {
            goal: { half: GOAL.half, height: GOAL.height },
            keeperY: KEEPER.y,
            assets: { penaltiesStandsImage: this.optionalAsset('penaltiesStands'), penaltiesTurfImage: this.optionalAsset('penaltiesTurf'),  keeperImage: this.optionalAsset(PICTURES.keeper), shooterImage: this.optionalAsset(PICTURES.shooter), ballImage: this.optionalAsset(PICTURES.ball) },
        });
        const [you, bot] = kit.players(t.you, t.opponent);
        const status = kit.line(t.shoot, 376, 26).asHint(t.shoot);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, pitch, you, bot, status, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            surround: (bounds) => pitch.commands.emit('setSurround', bounds),
            message: status,
            body: [pitch, tools],
            all: [backdrop, pitch, title, menu, you, bot, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
