import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Го“: texts, Георги's strength, his pause, the asset pack. */
export interface GoConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        captured: string;
        yourTurn: string;
        botTurn: string;
        pass: string;
        /** {who} */
        passed: string;
        illegal: string;
        won: string;
        lost: string;
        /** {black} {white} */
        score: string;
        newGame: string;
    };
}

export const DEFAULT_GO_CONFIG: GoConfig = {
    level: 'easy',
    botDelay: 350,
    assetPack: 'gold',
    texts: {
        title: 'ГО',
        menu: { title: 'Го', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Дъска 9 × 9. Черните започват (срещу компютъра това си ти); белите получават 6,5 точки компенсация (коми).',
            'Камъните се слагат на пресичанията. Група без свободно съседно пресичане се взима от дъската.',
            'Не можеш да оставиш собствената си група без свободно пресичане, нито да върнеш позицията отпреди хода на Георги (ко).',
            '„Пас“ – когато няма смислен ход. Два паса подред свършват играта.',
            'Точки: твоите камъни плюс празните области, оградени само от тях. Мъртвите камъни трябва да се вземат преди паса.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        captured: 'взети',
        yourTurn: 'Твой ход',
        botTurn: 'Георги мисли…',
        pass: 'Пас',
        passed: '{who} – пас',
        illegal: 'Там не може (самоубийство или ко)',
        won: 'Победа!',
        lost: 'Георги печели',
        score: 'Черни {black} : Бели {white}',
        newGame: 'Нова игра',
    },
};
