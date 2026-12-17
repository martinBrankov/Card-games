import { ActionBar, Modal, PairGrid, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { PairsLogic } from './PairsLogic';
import type { PairsConfig } from './config';
import { FACES, LAYOUTS } from './rules';

export interface PairsComponents extends PuzzleScreen {
    grid: PairGrid;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The animals (`gold/games/pairs/animal-<n>`): котка, куче, мече, жаба, прасе, пиле, зайче, лъв. */
export const PAIRS_FACES: readonly string[] = Array.from({ length: FACES }, (_, i) => `pairsAnimal${i + 1}`);
const ART = { back: 'pairsBack', front: 'pairsFront' } as const;
const TITLE = 'pairsTitle';
const BACKGROUND = GameFactory.backgroundRole('pairs');

/** Creates the „Двойки“ screen in the gold skin: the cards, the stars won and a new-deal button. */
export class PairsFactory extends GameFactory<PairsConfig, PairsComponents, PairsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...PAIRS_FACES, ...Object.values(ART), KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): PairsLogic {
        return new PairsLogic();
    }

    createComponents(): PairsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const level = LAYOUTS[this.config.level] ? this.config.level : 'easy';
        const grid = this.create(PairGrid, {
            ...LAYOUTS[level],
            card: this.config.cards[level] ?? 100,
            assets: { backImage: this.optionalAsset(ART.back), frontImage: this.optionalAsset(ART.front), faces: PAIRS_FACES.map((role) => this.optionalAsset(role)) },
        });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, stars, hint, tools,
            plates: [stars],
            body: [grid, hint, tools],
            all: [backdrop, title, menu, stars, grid, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
