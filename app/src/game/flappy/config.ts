import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Летящо птиче“: texts and the asset pack. */
export interface FlappyConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        best: string;
        again: string;
        start: string;
        flying: string;
        over: string;
        /** {score} {coins} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_FLAPPY_CONFIG: FlappyConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ЛЕТЯЩО ПТИЧЕ',
        menu: { title: 'Летящо птиче', newGame: 'Нов полет', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Широки проходи', medium: 'Тесни проходи', hard: 'Подвижни проходи' },
        rules: [
            'Лястовицата лети покрай колоните на старата крепост. Всяко докосване на екрана я подхвърля нагоре; иначе тя пада.',
            'Мини през процепите между колоните – всяка колона е точка, а златна монета в процепа – още една.',
            'Докоснеш ли колона, земята или горния край – полетът свършва.',
            '„Подвижни проходи“ – процепите бавно се движат нагоре и надолу.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        again: 'Нов полет',
        start: 'Докосни, за да полетиш',
        flying: 'Докосвай, за да се издигаш',
        over: 'Лястовицата се удари',
        overDetails: '{score} точки · {coins} монети',
        record: ' · нов рекорд!',
    },
};
