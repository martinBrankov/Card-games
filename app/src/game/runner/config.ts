import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Безкрайно бягане“: texts and the asset pack. */
export interface RunnerConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        metres: string;
        acorns: string;
        again: string;
        start: string;
        hint: string;
        leaf: string;
        ouch: string;
        over: string;
        /** {score} {metres} {acorns} */
        overDetails: string;
        record: string;
        best: string;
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
            'Докосни (или плъзни нагоре) – скача; още едно докосване във въздуха – скача още веднъж.',
            'Плъзни надолу – снишава се под ниските клони; във въздуха – пада бързо и се снишава, щом стъпи.',
            'Пънове, дънери и камъни се прескачат, клоните – с приклякане. Удар слага край на бягането („Разходка“ дава три сърца).',
            'Точки: всеки метър, по 5 за жълъд и 25 за златно листо (то виси високо – стига се с два скока).',
        ].join('\n'),
        metres: 'МЕТРИ',
        acorns: 'ЖЪЛЪДИ',
        again: 'Ново бягане',
        start: 'Докосни, за да тръгне лисичката',
        hint: 'Докосни – скок · плъзни надолу – приклякане',
        leaf: 'Златно листо! +25',
        ouch: 'Ох! Пази сърцата',
        over: 'Лисичката се спъна',
        overDetails: '{score} точки · {metres} м · {acorns} жълъда',
        record: ' · нов рекорд!',
        best: 'Рекорд: {best} точки',
    },
};
