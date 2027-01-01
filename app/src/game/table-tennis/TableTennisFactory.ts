import { ActionBar, Modal, PhysicsField, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { TableTennisLogic } from './TableTennisLogic';
import type { TableTennisConfig } from './config';
import { FIELD } from './rules';

export interface TableTennisComponents extends PuzzleScreen {
    field: PhysicsField;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

const ART = {
    red: 'tableTennisRed',
    black: 'tableTennisBlack',
    ball: 'tableTennisBall',
    table: 'tableTennisTable',
    floor: 'tableTennisFloor',
} as const;
const TITLE = 'tableTennisTitle';
const BACKGROUND = GameFactory.backgroundRole('table-tennis');

/** Creates the „Тенис на маса“ screen in the gold skin: the table seen from above, the two scores and the tools. */
export class TableTennisFactory extends GameFactory<TableTennisConfig, TableTennisComponents, TableTennisLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.picture('floor') ?? this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    picture(name: keyof typeof ART): string | null {
        return this.optionalAsset(ART[name]);
    }

    createLogic(): TableTennisLogic {
        return new TableTennisLogic();
    }

    createComponents(): TableTennisComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, surface: false });
        const [you, bot] = kit.players(t.you, t.opponent);
        const status = kit.line('', 376, 26).asHint(t.yourServe);
        const tools = kit.bar(
            [
                { id: 'SERVE', label: t.serve, gold: true },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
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
