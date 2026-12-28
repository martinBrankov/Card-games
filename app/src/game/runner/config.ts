import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Безкрайно бягане“: texts and the asset pack. */
export interface RunnerConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        stage: string;
        caught: string;
        nextStage: string;
        confirm: string;
        metres: string;
        again: string;
        jump: string;
        duck: string;
        over: string;
        /** {score} {metres} {coins} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_RUNNER_CONFIG: RunnerConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БЕЗКРАЙНО БЯГАНЕ',
        menu: { title: 'Безкрайно бягане', newGame: 'Ново бягане', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Разходка', medium: 'Бягане', hard: 'Спринт' },
        rules: [
            'Лисичката гони заек. На всеки 1000 м го хваща. Потвърди, за да започнеш следващото, по-бързо ниво.',
            'Натисни ▲ вдясно веднъж за скок и втори път във въздуха за двоен скок.',
            'С ▼ вляво минаваш под клоните. Във въздуха бутонът те връща бързо на земята.',
            'Прескачай пъновете, дънерите и камъните. Всяко сърце добавя един живот, а ударът отнема един.',
            'Всеки метър носи точка, а всяка монета носи 5 точки.',
        ].join('\n'),
        stage: 'Ниво',
        caught: 'Хвана зайчето!',
        nextStage: 'Преминаваш на ниво {stage}.',
        confirm: 'Продължи',
        metres: 'м.',
        again: 'Ново бягане',
        jump: 'Скок',
        duck: 'Клякане',
        over: 'Лисичката се спъна',
        overDetails: '{score} точки · {metres} м · {coins} монети',
        record: ' · нов рекорд!',
    },
};
