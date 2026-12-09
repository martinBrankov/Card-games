import type { BuildConfig } from '../build-kit/BuildFactory';

/** Input layer of „Земетресение“: texts (Bulgarian) and the asset pack. The menu's levels are the six towers. */
export interface QuakeConfig extends BuildConfig {
    texts: BuildConfig['texts'] & {
        tooLow: string;
        calm: string;
        quake: string;
        wind: string;
    };
}

export const DEFAULT_QUAKE_CONFIG: QuakeConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'ЗЕМЕТРЕСЕНИЕ',
        menu: { title: 'Земетресение', newGame: 'Ниво', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Къща', '1': '2 · Кула', '2': '3 · Тесен фундамент', '3': '4 · Висока кула', '4': '5 · Въжета', '5': '6 · Небостъргач' },
        rules: [
            'Построй кула до златната линия. На върха ѝ слагат водна кула.',
            'Дръпни с пръст от болт (или от котва в земята) – така слагаш греда. Докосни греда, за да я махнеш.',
            'Дърво – евтино. Стомана – здрава и скъпа. Въже – само дърпа (обтяга кулата към земята).',
            '„Тест“: земята се люлее все по-силно, после духа вятър. Кулата трябва да издържи с водната кула на линията.',
            'Триъгълниците държат, квадратите се огъват. Вмести се в бюджета: колкото по-малко похарчиш, толкова повече звезди.',
            'Два пръста приближават и отдалечават полето и го местят – за по-точен строеж (на компютър: колелцето на мишката).',
        ].join('\n'),
        level: 'НИВО',
        budget: '{cost} / {budget} лв',
        materials: { road: 'Път', wood: 'Дърво', steel: 'Стомана', cable: 'Въже' },
        undo: '↶ Назад',
        clear: 'Изчисти',
        test: 'ТЕСТ',
        stop: 'СПРИ',
        edit: 'ПОПРАВИ',
        next: 'НАПРЕД',
        hint: 'Дръпни от болт – греда · докосни греда – махни я',
        overBudget: 'Надхвърли бюджета',
        empty: 'Първо построй кулата',
        won: 'Кулата издържа!',
        wonDetails: '{stars}   {cost} от {budget} лв',
        allDone: 'Построи всички кули!',
        failed: 'Кулата падна',
        failedDetails: 'Поправи я и опитай пак',
        tooLow: 'Кулата не стига до линията',
        calm: 'Слагат водната кула…',
        quake: 'Земетресение!',
        wind: 'Вятър!',
    },
};
