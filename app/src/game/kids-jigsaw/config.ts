import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Пъзел от 4–9 парчета“: texts (Bulgarian), the first level, the asset pack. */
export interface KidsJigsawConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        skip: string;
        hint: string;
        /** Pieces left: {n}. */
        left: string;
        lastOne: string;
        missed: string;
        won: string;
    };
}

export const DEFAULT_KIDS_JIGSAW_CONFIG: KidsJigsawConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ПЪЗЕЛ ЗА ДЕЦА',
        menu: { title: 'Пъзел от 4–9 парчета', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Хвани парче отдолу с пръст и го пренеси в рамката, на неговото място – там то остава.',
            'На чуждо място парчето се връща обратно в кутията.',
            'Малки (3+): 4 парчета и бледа картинка в рамката; средни (4+): 9 парчета с бледа картинка; големи (5+): 9 парчета без нея.',
            'Цялата картинка – „Браво!“, звезди и нова картинка.',
        ].join('\n'),
        skip: 'ДРУГА КАРТИНКА',
        hint: 'Сложи парчетата в рамката',
        left: 'Още {n} парчета',
        lastOne: 'Последното парче!',
        missed: 'Не е тук – опитай другаде',
        won: 'Браво!',
    },
};
