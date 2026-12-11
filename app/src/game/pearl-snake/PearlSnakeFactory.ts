import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import type { PearlSnakeConfig } from './config';
import { PearlSnakeLogic } from './PearlSnakeLogic';
import { COLOURS } from './snake';
import { FIELD } from './track';

export interface PearlSnakeComponents extends PuzzleScreen {
    field: PhysicsField;
    stage: TextPlate;
    score: TextPlate;
    left: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** Pictures of „Бисерна змия“ in the gold pack (`gold/games/pearl-snake/…`; Claude's placeholders until GPT's; without them: drawn). */
export const PEARL_SNAKE_ART = {
    /** The field's floor (stretched to it) and the groove's inside (repeats both ways). */
    board: 'pearlSnakeBoard',
    groove: 'pearlSnakeGroove',
    /** The snake's head (snout to the right) and the tip of its tail (tip to the left), seen from above. */
    head: 'pearlSnakeHead',
    tail: 'pearlSnakeTail',
    /** The shooter seen from above, its mouth up; the burrow the snake comes out of; the treasure at the track's end. */
    shooter: 'pearlSnakeShooter',
    burrow: 'pearlSnakeBurrow',
    treasure: 'pearlSnakeTreasure',
} as const;

/** The pearls' pictures by colour (0 … 5): ruby, amber, emerald, sapphire, amethyst, pearl. */
export const PEARL_ROLES = Array.from({ length: COLOURS }, (_, i) => `pearlSnakePearl${i + 1}`);
/** Drawn pearls (without pictures), by colour. */
export const PEARL_COLOURS = [0xc8323c, 0xe8a628, 0x2f9e5c, 0x2f6fd6, 0x8e4bb8, 0xece6d8] as const;

const TITLE = 'pearlSnakeTitle';
const BACKGROUND = GameFactory.backgroundRole('pearl-snake');

/** Creates the „Бисерна змия“ screen in the gold skin: the field (a physics field), the track / score / pearls plates, the hint line, „Смени“ / „Напред“ / „Отново“. */
export class PearlSnakeFactory extends GameFactory<PearlSnakeConfig, PearlSnakeComponents, PearlSnakeLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(PEARL_SNAKE_ART), ...PEARL_ROLES, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof PEARL_SNAKE_ART): string | null {
        return this.optionalAsset(PEARL_SNAKE_ART[key]);
    }

    pearl(colour: number): string | null {
        return this.optionalAsset(PEARL_ROLES[colour]);
    }

    createLogic(): PearlSnakeLogic {
        return new PearlSnakeLogic();
    }

    createComponents(): PearlSnakeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, radius: 16, assets: { background: this.art('board'), color: 0x16261c, edge: 0xc9a24b } });
        const stage = kit.plate('', 112);
        const score = kit.plate('', 150);
        const left = kit.plate('', 112);
        const hint = kit.line('', 370, 24);
        const tools = kit.bar([{ id: 'SWAP', label: t.swap }, { id: 'NEXT', label: t.next, gold: true }, { id: 'RETRY', label: t.retry, gold: true }], { maxWidth: 220, fontSize: 17, height: 44 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, stage, score, left, hint, tools,
            plates: [stage, score, left],
            body: [field, hint, tools],
            all: [backdrop, title, menu, stage, score, left, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
