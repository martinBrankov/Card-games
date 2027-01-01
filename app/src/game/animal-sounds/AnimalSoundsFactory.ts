import { ActionBar, AnimalCards, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { AnimalSoundsLogic } from './AnimalSoundsLogic';
import type { AnimalSoundsConfig } from './config';
import { ANIMALS } from './rules';

export interface AnimalSoundsComponents extends PuzzleScreen {
    cards: AnimalCards;
    stars: TextPlate;
    tools: ActionBar;
}

const TITLE = 'animalSoundsTitle';
const BACKGROUND = GameFactory.backgroundRole('animal-sounds');

/** Creates the „Звуци на животни“ screen in the gold skin: the speaker and the animal cards, the stars won and a new-round button. */
export class AnimalSoundsFactory extends PuzzleFactory<AnimalSoundsConfig, AnimalSoundsComponents, AnimalSoundsLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...ANIMALS.map((a) => a.role), KIDS_STAR, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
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
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, cards, stars, tools,
            plates: [stars],
            body: [cards, tools],
            all: [backdrop, title, menu, stars, cards, tools, banner],
        };
    }
}
