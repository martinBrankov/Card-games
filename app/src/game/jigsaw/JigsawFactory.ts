import { ActionBar, JigsawTable, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { JigsawLogic } from './JigsawLogic';
import type { JigsawConfig } from './config';
import { PICTURES } from './rules';

export interface JigsawComponents extends PuzzleScreen {
    table: JigsawTable;
    pieces: TextPlate;
    time: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'jigsawTitle';
const BACKGROUND = GameFactory.backgroundRole('jigsaw');
/** The picture roles, `jigsawPicture1` … */
export const JIGSAW_PICTURES = Array.from({ length: PICTURES }, (_, i) => `jigsawPicture${i + 1}`);

/** Creates the „Пъзел с парчета“ screen in the gold skin: the table (frame + tray), the counters and the tools. */
export class JigsawFactory extends PuzzleFactory<JigsawConfig, JigsawComponents, JigsawLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...JIGSAW_PICTURES];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): JigsawLogic {
        return new JigsawLogic();
    }

    /** The asset alias of picture `index` (null when the pack has none). */
    picture(index: number): string | null {
        return this.optionalAsset(JIGSAW_PICTURES[index % JIGSAW_PICTURES.length]);
    }

    createComponents(): JigsawComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(JigsawTable, { width: 376, boardSize: 300, trayHeight: 200 });
        const pieces = kit.plate('', 170);
        const time = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'GHOST', label: t.ghost },
                { id: 'SCATTER', label: t.scatter },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 376, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, pieces, time, status, tools,
            plates: [pieces, time],
            message: status,
            body: [table, tools],
            all: [backdrop, title, menu, pieces, time, table, status, tools, banner],
        };
    }
}
