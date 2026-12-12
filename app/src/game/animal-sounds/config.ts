import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Звуци на животни“: texts (Bulgarian), the first level, the asset pack. */
export interface AnimalSoundsConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        newGame: string;
        hint: string;
        /** After the right card: {name}. */
        right: string;
        won: string;
    };
}

export const DEFAULT_ANIMAL_SOUNDS_CONFIG: AnimalSoundsConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ЗВУЦИ НА ЖИВОТНИ',
        menu: { title: 'Звуци на животни', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Чуй звука (докосни златния говорител, за да го чуеш пак) и докосни животното, което казва така.',
            'Под говорителя звукът е написан – „Мяу!“, „Бау-бау!“, „Муу!“…',
            'Грешното животно казва своя звук и поклаща глава – чуй разликата!',
            'Малки (3+): 2 животни; средни (4+): 3; големи (5+): 4. След всички въпроси – „Браво!“, звезди и нов кръг.',
            'Звуците са весели, нарисувани със звук гласчета, не истински записи.',
        ].join('\n'),
        newGame: 'НОВ КРЪГ',
        hint: 'Кое животно казва така?',
        right: 'Да, {name}!',
        won: 'Браво!',
    },
};
