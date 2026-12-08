import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Двойки“: texts (Bulgarian), the first level, the card size per level, the asset pack. */
export interface PairsConfig extends PuzzleConfig {
    /** Level → size of one card (px of the phone frame). */
    cards: Record<string, number>;
    texts: PuzzleTexts & {
        newGame: string;
        hint: string;
        /** Under the stars of a finished round. */
        won: string;
    };
}

export const DEFAULT_PAIRS_CONFIG: PairsConfig = {
    level: 'easy',
    assetPack: 'gold',
    cards: { easy: 112, medium: 98, hard: 82 },
    texts: {
        title: 'ДВОЙКИ',
        menu: { title: 'Двойки', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Докосни карта – тя се обръща и показва животно.',
            'Обърни още една. Ако животните са еднакви, двойката остава и свети.',
            'Ако са различни, картите се обръщат обратно – запомни къде са!',
            'Намери всички двойки. Колкото по-малко опити, толкова повече звезди.',
            'Малки: 6 карти, средни: 12, големи: 16.',
        ].join('\n'),
        newGame: 'НОВИ КАРТИ',
        hint: 'Намери еднаквите животни',
        won: 'Браво!',
    },
};
