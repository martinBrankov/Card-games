import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Начертай пътя“: texts (Bulgarian) and the asset pack. The menu's levels are the eight pages. */
export interface DrawPathConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        level: string;
        ink: string;
        hint: string;
        undo: string;
        clear: string;
        go: string;
        retry: string;
        next: string;
        empty: string;
        won: string;
        wonDetails: string;
        allDone: string;
        failed: string;
        spikes: string;
        fell: string;
        stopped: string;
    };
}

export const DEFAULT_DRAW_PATH_CONFIG: DrawPathConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'НАЧЕРТАЙ ПЪТЯ',
        menu: { title: 'Начертай пътя', newGame: 'Страница', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Улей', '1': '2 · Отсреща', '2': '3 · Стена', '3': '4 · Шипове', '4': '5 · Нагоре', '5': '6 · Проход', '6': '7 · Зигзаг', '7': '8 · Скок' },
        rules: [
            'Начертай с пръст линии, по които топката да стигне до чашата.',
            'Мастилото е ограничено. Докосни линия, за да я изтриеш; „↶“ маха последната.',
            '„Пусни“ – топката тръгва. Шиповете и падането са загуба; „Отново“ я връща, линиите остават.',
            'Колкото по-малко мастило, толкова повече звезди.',
            'Два пръста приближават и отдалечават полето и го местят – за по-точен строеж (на компютър: колелцето на мишката).',
        ].join('\n'),
        level: 'СТРАНИЦА',
        ink: 'МАСТИЛО {left}%',
        hint: 'Рисувай с пръст · докосни линия – изтрий я',
        undo: '↶ Назад',
        clear: 'Изчисти',
        go: 'ПУСНИ',
        retry: 'ОТНОВО',
        next: 'НАПРЕД',
        empty: 'Първо начертай линия',
        won: 'В чашата!',
        wonDetails: '{stars}   мастило {used}%',
        allDone: 'Всички страници са решени!',
        failed: 'Не стигна',
        spikes: 'Топката се спука в шиповете',
        fell: 'Топката падна',
        stopped: 'Топката спря',
    },
};
