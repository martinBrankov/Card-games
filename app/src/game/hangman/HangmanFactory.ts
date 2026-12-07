import { ActionBar, Gallows, LetterPicker, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { HangmanLogic } from './HangmanLogic';
import type { HangmanConfig } from './config';

export interface HangmanComponents extends PuzzleScreen {
    gallows: Gallows;
    word: TextPlate;
    letters: LetterPicker;
    category: TextPlate;
    wrong: TextPlate;
    streak: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the scene after 0 … 7 wrong letters, the freed figure, the keys (without them: drawn). */
const STAGES = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => `hangmanStage${n}`);
const HANGMAN_ART: readonly string[] = [...STAGES, 'hangmanWon', 'hangmanKey', 'hangmanKeyHit', 'hangmanKeyMiss'];

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('hangman');

/** Creates the „Бесеница“ screen in the gold skin: the gallows, the word, the letter keys, a new-word button. */
export class HangmanFactory extends GameFactory<HangmanConfig, HangmanComponents, HangmanLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...HANGMAN_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): HangmanLogic {
        return new HangmanLogic();
    }

    createComponents(): HangmanComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const scene = this.hasSkin(GOLD, ['hangmanStage0']);
        const gallows = this.create(Gallows, {
            // the painted scene is square
            width: scene ? 206 : 200,
            height: scene ? 206 : 190,
            parts: this.config.maxWrong,
            assets: { stageImages: STAGES.slice(0, this.config.maxWrong + 1).map((role) => this.asset(role)), wonImage: this.asset('hangmanWon') },
        });
        const word = this.create(TextPlate, { width: 384, height: 60, texts: { text: '' }, color: kit.gold.cream, fontScale: 0.5, assets: { background: kit.gold.plate(), icon: null } });
        const letters = this.create(LetterPicker, {
            keyWidth: 42,
            keyHeight: 46,
            gap: 5,
            assets: { keyImage: this.asset('hangmanKey'), hitImage: this.asset('hangmanKeyHit'), missImage: this.asset('hangmanKeyMiss') },
        });
        const category = kit.plate('', 140);
        const wrong = kit.plate('', 116);
        const streak = kit.plate('', 104);
        const tools = kit.bar([{ id: 'NEW', label: t.nextWord, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner(300, 96);
        return {
            backdrop, title, menu, banner, gallows, word, letters, category, wrong, streak, tools,
            plates: [category, wrong, streak],
            body: [gallows, word, letters, tools],
            all: [backdrop, title, menu, category, wrong, streak, gallows, word, letters, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
