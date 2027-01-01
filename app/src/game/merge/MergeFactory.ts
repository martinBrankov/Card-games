import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { JAR } from './jar';
import { MergeLogic } from './MergeLogic';
import type { MergeConfig } from './config';
import { LEVELS } from './rules';

export interface MergeComponents extends PuzzleScreen {
    field: PhysicsField;
    score: TextPlate;
    best: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** GPT pictures of „Сливане“ in the gold pack (`gold/games/merge/…`; without them: drawn). */
export const MERGE_ITEM_ROLES: readonly string[] = Array.from({ length: LEVELS }, (_, i) => `mergeItem${i + 1}`);
export const MERGE_ART = { chest: 'mergeChest', dropper: 'mergeDropper' } as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'mergeTitle';
const BACKGROUND = GameFactory.backgroundRole('merge');

/** Creates the „Сливане“ screen in the gold skin: the chest (physics field), score, record and a new-game button. */
export class MergeFactory extends GameFactory<MergeConfig, MergeComponents, MergeLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...MERGE_ITEM_ROLES, ...Object.values(MERGE_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The picture of a treasure level (1…11), or null (drawn). */
    item(level: number): string | null {
        return this.optionalAsset(MERGE_ITEM_ROLES[level - 1]);
    }

    art(key: keyof typeof MERGE_ART): string | null {
        return this.optionalAsset(MERGE_ART[key]);
    }

    createLogic(): MergeLogic {
        return new MergeLogic();
    }

    createComponents(): MergeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, {
            width: JAR.width,
            height: JAR.height,
            assets: { background: this.art('chest'), color: 0x1a120c, edge: 0xc9a24b, body: 0xe2b85a, bodyEdge: 0x5a3a18 },
        });
        const score = kit.plate('', 160);
        const best = kit.plate('', 160);
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, best, hint, tools,
            plates: [score, best],
            message: hint,
            body: [field, tools],
            all: [backdrop, title, menu, score, best, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
