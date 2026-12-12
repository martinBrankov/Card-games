import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Боулинг“: texts and the asset pack. */
export interface BowlingConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        frame: string;
        score: string;
        /** The hook button's three labels. */
        curves: [string, string, string];
        newGame: string;
        aim: string;
        faster: string;
        strike: string;
        spare: string;
        /** {n} */
        down: string;
        gutter: string;
        over: string;
        /** {score} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_BOWLING_CONFIG: BowlingConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БОУЛИНГ',
        menu: { title: 'Боулинг', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'С бордюри', medium: 'Нормално', hard: 'Мазна писта' },
        rules: [
            'Плъзни пръст встрани долу, за да преместиш топката; после плъзни бързо нагоре, за да я хвърлиш – посоката и бързината на плъзгането са посоката и силата.',
            'Бутонът „Дъга“ завърта топката: тя завива към края на пистата. Ударът между първата и втората кегла (в „джоба“) събаря най-много.',
            'Десет фрейма по две хвърляния. Страйк (всички 10 с първото) – 10 + следващите 2 хвърляния; спеър (всички с двете) – 10 + следващото. В десетия фрейм бонусите се хвърлят веднага.',
            '„С бордюри“ – топката не пада в улука; „Мазна писта“ – маслото я отклонява надясно.',
        ].join('\n'),
        frame: 'ФРЕЙМ',
        score: 'ТОЧКИ',
        curves: ['Дъга: права', 'Дъга: наляво', 'Дъга: надясно'],
        newGame: 'Нова игра',
        aim: 'Плъзни встрани – мястото; плъзни бързо нагоре – хвърляне',
        faster: 'Плъзни по-дълго нагоре, за да хвърлиш',
        strike: 'СТРАЙК!',
        spare: 'Спеър!',
        down: 'Съборени: {n}',
        gutter: 'В улука…',
        over: 'Играта свърши',
        overDetails: 'Точки {score}',
        record: ' · нов рекорд!',
    },
};
