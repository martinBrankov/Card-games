import { ActionBar, AnimalCards, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { AnimalSoundsLogic } from './AnimalSoundsLogic';
import type { AnimalSoundsConfig } from './config';
import { ANIMALS } from './rules';

export interface AnimalSoundsComponents extends PuzzleScreen {
    cards: AnimalCards;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const TITLE = 'animalSoundsTitle';
const BACKGROUND = GameFactory.backgroundRole('animal-sounds');

/** Creates the „Звуци на животни“ screen in the gold skin: the speaker and the animal cards, the stars won, the line and a new-round button. */
export class AnimalSoundsFactory extends GameFactory<AnimalSoundsConfig, AnimalSoundsComponents, AnimalSoundsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...ANIMALS.map((a) => a.role), KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** An animal's card: its picture (asset alias) or, until GPT's picture comes, its sign. */
    card(animal: number): { image: string | null; sign: string | null } {
        const a = ANIMALS[animal];
        const image = this.optionalAsset(a.role);
        return { image, sign: image ? null : (a.sign ?? '?') };
    }

    createLogic(): AnimalSoundsLogic {
        return new AnimalSoundsLogic();
    }

    createComponents(): AnimalSoundsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const cards = this.create(AnimalCards, { width: 360, bandHeight: 118, cardsHeight: 330 });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, cards, stars, hint, tools,
            plates: [stars],
            body: [cards, hint, tools],
            all: [backdrop, title, menu, stars, cards, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
