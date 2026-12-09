import type { BuildConfig } from '../build-kit/BuildFactory';

/** Input layer of „Рампа“: texts (Bulgarian) and the asset pack. The menu's levels are the six jumps. */
export interface RampConfig extends BuildConfig {
    texts: BuildConfig['texts'] & {
        fell: string;
        tipped: string;
        stuck: string;
    };
}

export const DEFAULT_RAMP_CONFIG: RampConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'РАМПА',
        menu: { title: 'Рампа', newGame: 'Ниво', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Първи скок', '1': '2 · Река', '2': '3 · По-високо', '3': '4 · Стена', '4': '5 · Нисък таван', '5': '6 · Две пропасти' },
        rules: [
            'Количката се спуска от хълма. Построй рампа, от която да прескочи пропастта и да спре зад флага.',
            'Дръпни с пръст от болт (или от котва в скалата) – така слагаш греда. Докосни греда, за да я махнеш.',
            'Път – по него кара количката. Дърво – евтино. Стомана – здрава и скъпа.',
            'Наклонът на рампата решава скока: по-стръмна – по-високо, по-полегата – по-ниско. Ударът при качването е силен – подпри я добре.',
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
        empty: 'Първо построй рампата',
        won: 'Скокът успя!',
        wonDetails: '{stars}   {cost} от {budget} лв',
        allDone: 'Прескочи всичко!',
        failed: 'Не успя',
        failedDetails: 'Поправи рампата и опитай пак',
        fell: 'Количката падна',
        tipped: 'Количката се преобърна',
        stuck: 'Количката заседна',
    },
};
