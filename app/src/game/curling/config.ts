import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Кърлинг“: texts and the asset pack. */
export interface CurlingConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        /** The turn button's two labels. */
        turns: [string, string];
        newGame: string;
        /** {end} {ends} {you} {bot} {hammer} */
        state: string;
        hammerYou: string;
        hammerBot: string;
        aim: string;
        sweeping: string;
        botThrows: string;
        /** {points} */
        endYou: string;
        endBot: string;
        blank: string;
        won: string;
        lost: string;
        /** {you} {bot} */
        score: string;
    };
}

export const DEFAULT_CURLING_CONFIG: CurlingConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'КЪРЛИНГ',
        menu: { title: 'Кърлинг', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'С пътечка', medium: 'Само посока', hard: 'Срещу майстор' },
        rules: [
            'Плъзгаш камъни по леда към кръговете („къщата“). По четири камъка на всеки в един край, на ред; четири края.',
            'Хвани камъка долу и дръпни пръста назад: накъдето е обратното на дърпането, натам отива; колкото по-дълго дърпаш, толкова по-силно. Бутонът избира завъртането – камъкът завива натам към края на пътя си.',
            'Докато камъкът ти се плъзга, задръж пръст върху леда – метеш: той стига по-далеч и завива по-малко.',
            'След края точки взима страната с най-близкия до центъра камък: по една за всеки свой камък, по-близък от най-близкия на другия. Камък извън къщата не се брои; камък, спрял преди червената линия, излиза.',
            'Последният камък в края („чукът“) е на страната, която не е взела точки в предишния.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'БОТ',
        turns: ['Завъртане ↻', 'Завъртане ↺'],
        newGame: 'Нова игра',
        state: 'Край {end}/{ends} · камъни: ти {you}, бот {bot} · чук: {hammer}',
        hammerYou: 'ти',
        hammerBot: 'бот',
        aim: 'Дръпни камъка назад и пусни',
        sweeping: 'Метеш!',
        botThrows: 'Ботът хвърля…',
        endYou: 'Краят е твой: +{points}',
        endBot: 'Краят е на бота: +{points}',
        blank: 'Празен край',
        won: 'Победа!',
        lost: 'Ботът печели',
        score: 'Ти {you} : {bot} бот',
    },
};
