import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Броене“: texts (Bulgarian), the first level, the asset pack. */
export interface CountingConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        newGame: string;
        won: string;
    };
}

export const DEFAULT_COUNTING_CONFIG: CountingConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БРОЕНЕ',
        menu: { title: 'Броене', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'На постелката има животинки, балони или форми. Преброй ги и докосни числото отдолу.',
            'Докоснеш ли нещо на постелката, на него се появява номерът му – така се брои по-лесно.',
            'Малки (3+): от 1 до 5; средни (4+): от 3 до 10; големи (5+): брой само вида, който е горе вдясно – другите не се броят.',
            'Грешното число само поклаща глава. След всички въпроси – „Браво!“, звезди и нов кръг.',
        ].join('\n'),
        newGame: 'НОВ КРЪГ',
        won: 'Браво!',
    },
};
