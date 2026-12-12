import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Оцветяване“: texts (Bulgarian), the first level, the asset pack. */
export interface ColouringConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        undo: string;
        skip: string;
        hint: string;
        sampleHint: string;
        /** Under the stars of a finished picture: {name}. */
        won: string;
    };
}

export const DEFAULT_COLOURING_CONFIG: ColouringConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ОЦВЕТЯВАНЕ',
        menu: { title: 'Оцветяване', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Избери боя отдолу и докосни част от картинката – тя се оцветява.',
            'Когато всичко е оцветено – „Браво!“, звезда и идва нова картинка.',
            '„Назад“ връща последното оцветяване, „Друга картинка“ сменя картинката.',
            'Малки (3+): прости картинки; средни (4+): всички картинки; големи (5+): оцвети като малката картинка в ъгъла – само нейните цветове я завършват.',
        ].join('\n'),
        undo: '↶ Назад',
        skip: 'Друга картинка',
        hint: 'Избери боя и докосни картинката',
        sampleHint: 'Оцвети като малката картинка',
        won: 'Браво! {name}',
    },
};
