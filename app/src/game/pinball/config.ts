import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Пинбол“: texts (Bulgarian) and the asset pack. */
export interface PinballConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        ball: string;
        best: string;
        launch: string;
        play: string;
        bonus: string;
        lost: string;
        over: string;
        record: string;
    };
}

export const DEFAULT_PINBALL_CONFIG: PinballConfig = {
    level: 'normal',
    assetPack: 'gold',
    texts: {
        title: 'ПИНБОЛ',
        menu: { title: 'Пинбол', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Докосни, за да изстреляш топчето.',
            'Задръж лявата половина на екрана – вдига се левият флипер, дясната – десният.',
            'Бъмперите дават 100, кикерите 50, мишените отляво 250; трите мишени заедно – още 1000.',
            '3 топчета на игра; рекордът се пази на устройството.',
        ].join('\n'),
        score: 'ТОЧКИ',
        ball: 'ТОПЧЕ',
        best: 'РЕКОРД',
        launch: 'Докосни, за да изстреляш',
        play: 'Задръж ляво / дясно – флиперите',
        bonus: 'Бонус +1000!',
        lost: 'Топчето падна',
        over: 'Край · {score} точки',
        record: 'Нов рекорд! {score}',
    },
};
