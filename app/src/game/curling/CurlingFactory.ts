import { ActionBar, Modal, PhysicsField, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CurlingLogic } from './CurlingLogic';
import type { CurlingConfig } from './config';
import { FIELD } from './sheet';

export interface CurlingComponents extends PuzzleScreen {
    field: PhysicsField;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

const ART = {
    ice: 'curlingIce',
    red: 'curlingRed',
    yellow: 'curlingYellow',
    hall: 'curlingHall',
} as const;
const TITLE = 'curlingTitle';
const BACKGROUND = GameFactory.backgroundRole('curling');

/** Creates the „Кърлинг“ screen in the gold skin: the sheet from above, the two scores, the line and the tools. */
export class CurlingFactory extends GameFactory<CurlingConfig, CurlingComponents, CurlingLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.picture('hall') ?? this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    picture(name: keyof typeof ART): string | null {
        return this.optionalAsset(ART[name]);
    }

    createLogic(): CurlingLogic {
        return new CurlingLogic();
    }

    createComponents(): CurlingComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, surface: false, guidesOnFloor: true });
        const [you, bot] = kit.players(t.you, t.bot);
        const status = kit.line(t.aim, 376, 26).asHint(t.aim);
        const tools = kit.bar(
            [
                { id: 'TURN', label: t.turns[0] },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 260, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, you, bot, status, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            message: status,
            body: [field, tools],
            all: [backdrop, title, menu, you, bot, field, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
