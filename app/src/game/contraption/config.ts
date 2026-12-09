import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Верижна машина“: texts (Bulgarian) and the asset pack. The menu's levels are the six puzzles. */
export interface ContraptionConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        level: string;
        parts: string;
        hint: string;
        start: string;
        reset: string;
        next: string;
        won: string;
        wonDetails: string;
        allDone: string;
        failed: string;
        fell: string;
        stopped: string;
    };
}

export const DEFAULT_CONTRAPTION_CONFIG: ContraptionConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'ВЕРИЖНА МАШИНА',
        menu: { title: 'Верижна машина', newGame: 'Задача', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Дъска', '1': '2 · Пружина', '2': '3 · Вятър', '3': '4 · Стъпала', '4': '5 · Нагоре', '5': '6 · Дълъг път' },
        rules: [
            'Топката пада от тръбата. Нареди частите така, че да стигне до кошницата.',
            'Влачи част от кутията долу в работилницата; докосни я, за да я завъртиш; върни я в кутията, за да я махнеш.',
            'Дъска – топката се търкаля по нея. Пружина – отскача силно. Вентилатор – духа топката по посоката си.',
            '„Старт“ пуска топката, „Отново“ я връща (частите остават). С по-малко части – повече звезди.',
            'Два пръста приближават и отдалечават полето и го местят – за по-точен строеж (на компютър: колелцето на мишката).',
        ].join('\n'),
        level: 'ЗАДАЧА',
        parts: 'ЧАСТИ {used}',
        hint: 'Влачи от кутията · докосни част – завърти',
        start: 'СТАРТ',
        reset: 'ОТНОВО',
        next: 'НАПРЕД',
        won: 'В кошницата!',
        wonDetails: '{stars}   {used} части',
        allDone: 'Всички машини работят!',
        failed: 'Не стигна',
        fell: 'Топката падна',
        stopped: 'Топката спря',
    },
};
