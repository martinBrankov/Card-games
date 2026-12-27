import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Безкрайно бягане“: texts and the asset pack. */
export interface RunnerConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        metres: string;
        acorns: string;
        again: string;
        jump: string;
        duck: string;
        over: string;
        /** {score} {metres} {acorns} */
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
            'Лисичката тича през есенната гора по залез и бяга все по-бързо.',
            'Натисни „Скок“ веднъж за скок и втори път във въздуха за двоен скок.',
            'С „Клякане“ минаваш под клоните. Във въздуха бутонът те връща бързо на земята.',
            'Прескачай пъновете, дънерите и камъните. Всяко сърце добавя един живот, а ударът отнема един.',
            'Всеки метър носи точка, а всеки жълъд носи 5 точки.',
        ].join('\n'),
        metres: 'МЕТРИ',
        acorns: 'ЖЪЛЪДИ',
        again: 'Ново бягане',
        jump: '▲  Скок',
        duck: '▼  Клякане',
        over: 'Лисичката се спъна',
        overDetails: '{score} точки · {metres} м · {acorns} жълъда',
        record: ' · нов рекорд!',
    },
};
