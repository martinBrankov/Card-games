import type { BuildConfig } from '../build-kit/BuildFactory';

/** Input layer of „Мостостроител“: texts (Bulgarian) and the asset pack. The menu's levels are the six crossings. */
export interface BridgeBuilderConfig extends BuildConfig {
    texts: BuildConfig['texts'] & {
        /** Why a test failed. */
        fell: string;
        tipped: string;
        stuck: string;
    };
}

export const DEFAULT_BRIDGE_BUILDER_CONFIG: BridgeBuilderConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'МОСТОСТРОИТЕЛ',
        menu: { title: 'Мостостроител', newGame: 'Ниво', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Поток', '1': '2 · Река', '2': '3 · Каньон', '3': '4 · Скала', '4': '5 · Скални кули', '5': '6 · Тежък товар' },
        rules: [
            'Построй мост, по който камионът да стигне до флага.',
            'Дръпни с пръст от болт (или от котва в скалата) – така слагаш греда. Докосни греда, за да я махнеш.',
            'Път – по него минава камионът. Дърво – евтино. Стомана – здрава и скъпа. Въже – само дърпа, но е дълго и евтино.',
            '„Тест“ пуска камиона. Гредите почервеняват от товара и се чупят, ако е твърде голям.',
            'Вмести се в бюджета: колкото по-малко похарчиш, толкова повече звезди.',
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
        empty: 'Първо построй моста',
        won: 'Камионът мина!',
        wonDetails: '{stars}   {cost} от {budget} лв',
        allDone: 'Построи всички мостове!',
        failed: 'Мостът не издържа',
        failedDetails: 'Поправи го и опитай пак',
        fell: 'Камионът падна',
        tipped: 'Камионът се преобърна',
        stuck: 'Камионът заседна',
    },
};
