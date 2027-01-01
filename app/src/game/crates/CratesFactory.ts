import { ActionBar, RoomBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CratesLogic } from './CratesLogic';
import type { CratesConfig } from './config';

export interface CratesComponents extends PuzzleScreen {
    board: RoomBoard;
    room: TextPlate;
    moves: TextPlate;
    status: TextPlate;
    /** The arrows. */
    pad: ActionBar;
    tools: ActionBar;
}

/** Pictures of the gold pack for the room (optional; without them: drawn). */
const ART = { wall: 'cratesWall', floor: 'cratesFloor', goal: 'cratesGoal', crate: 'cratesCrate', crateDone: 'cratesCrateDone', worker: 'cratesWorker', motion: 'cratesMotion' } as const;
const TITLE = 'cratesTitle';
const BACKGROUND = GameFactory.backgroundRole('crates');

/** Creates the „Бутни сандъците“ screen in the gold skin: the room, the arrows and the tools. */
export class CratesFactory extends PuzzleFactory<CratesConfig, CratesComponents, CratesLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(ART), TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): CratesLogic {
        return new CratesLogic();
    }

    createComponents(): CratesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = (k: keyof typeof ART) => this.optionalAsset(ART[k]);
        const board = this.create(RoomBoard, {
            maxWidth: 376,
            maxHeight: 340,
            assets: { wallImage: art('wall'), floorImage: art('floor'), goalImage: art('goal'), crateImage: art('crate'), crateDoneImage: art('crateDone'), workerImage: art('worker'), motionImage: art('motion') },
        });
        const room = kit.plate('', 140);
        const moves = kit.plate('', 160);
        const status = kit.line(t.start, 370, 26).asHint(t.start);
        const pad = kit.bar(
            [
                { id: 'left', label: '◀︎' },
                { id: 'up', label: '▲' },
                { id: 'down', label: '▼' },
                { id: 'right', label: '▶︎' },
            ],
            { maxWidth: 330, height: 52, fontSize: 22 },
        );
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'RESET', label: t.reset },
                { id: 'HINT', label: t.hint },
                { id: 'NEXT', label: t.next, gold: true },
            ],
            { maxWidth: 384, height: 44, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, room, moves, status, pad, tools,
            plates: [room, moves],
            message: status,
            body: [board, pad, tools],
            all: [backdrop, title, menu, room, moves, board, status, pad, tools, banner],
        };
    }
}
