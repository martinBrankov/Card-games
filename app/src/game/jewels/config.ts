import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Скъпоценности“: texts and the asset pack (levels follow one another, no choice). */
export interface JewelsConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        level: string;
        score: string;
        moves: string;
        hint: string;
        next: string;
        retry: string;
        shuffled: string;
        won: string;
        /** {level} {score} */
        wonDetails: string;
        lost: string;
        /** {score} {target} */
        lostDetails: string;
        /** {chains} */
        cascade: string;
    };
}

export const DEFAULT_JEWELS_CONFIG: JewelsConfig = {
    level: '1',
    assetPack: 'gold',
    texts: {
        title: 'СКЪПОЦЕННОСТИ',
        menu: { title: 'Скъпоценности', newGame: 'Нова игра (ниво 1)', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Размени два съседни камъка (плъзни единия към другия или докосни двата), така че да се наредят 3 или повече еднакви в ред или колона.',
            'Наредените се пръсват, горните падат, отгоре идват нови. Нови редици веднага – още точки (×2, ×3…).',
            'Точки: 10 на камък, +20 за четири, +50 за пет. Събери целта на нивото, преди да свършат ходовете.',
            'Всеки камък има своя форма и цвят: рубин ◆, изумруд, сапфир ●, топаз ▲, аметист и златна звезда ★.',
        ].join('\n'),
        level: 'НИВО',
        score: 'ТОЧКИ',
        moves: 'ХОДОВЕ',
        hint: 'Подсказка',
        next: 'Следващо ниво',
        retry: 'Опитай пак',
        shuffled: 'Няма ходове – разбърквам',
        won: 'Ниво {level}!',
        wonDetails: '{score} точки',
        lost: 'Свършиха ходовете',
        lostDetails: '{score} от {target} точки',
        cascade: 'Каскада ×{chains}!',
    },
};
