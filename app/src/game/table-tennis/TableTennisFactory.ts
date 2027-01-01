import { ActionBar, PhysicsField, type PlayerScore, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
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
export class TableTennisFactory extends PuzzleFactory<TableTennisConfig, TableTennisComponents, TableTennisLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];

    protected override get backgroundPicture(): string | null {
        return this.picture('floor') ?? this.optionalAsset(BACKGROUND);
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
}
