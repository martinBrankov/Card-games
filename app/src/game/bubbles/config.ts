import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Балончета“: texts and the asset pack. */
export interface BubblesConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        best: string;
        swap: string;
        newGame: string;
        start: string;
        /** {n} */
        untilRow: string;
        rowCame: string;
        won: string;
        /** {score} {shots} */
        wonDetails: string;
        over: string;
        /** {score} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_BUBBLES_CONFIG: BubblesConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БАЛОНЧЕТА',
        menu: { title: 'Балончета', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: '4 цвята', medium: '5 цвята', hard: '6 цвята' },
        rules: [
            'Плъзни пръст по полето, за да се прицелиш (точките показват пътя и отскока от стената), и го пусни – балончето полита.',
            'Три или повече еднакви балончета, които се допират, се пукат; тези, които вече не висят от тавана, падат (и носят двойно).',
            'Докосни оръдието, за да размениш балончето със следващото.',
            'Ако няколко изстрела поред не пукнат нищо, отгоре идва нов ред. Стигне ли балонче червената линия – край. Изчистиш ли всичко – победа.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        swap: 'Смени',
        newGame: 'Нова игра',
        start: 'Плъзни пръст нагоре, за да се прицелиш, и пусни',
        untilRow: 'Нов ред след {n} празни изстрела',
        rowCame: 'Дойде нов ред!',
        won: 'Всички балончета са пукнати!',
        wonDetails: 'Точки {score} · изстрели {shots}',
        over: 'Балончетата стигнаха линията',
        overDetails: 'Точки {score}',
        record: ' · нов рекорд!',
    },
};
