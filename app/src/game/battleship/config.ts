import type { BattleshipRules } from './types';

/** Input layer of „Морска битка“: rules, names, texts (Bulgarian) and the asset pack. */
export interface BattleshipConfig {
    rules: Partial<BattleshipRules>;
    playerName: string;
    botName: string;
    texts: {
        title: string;
        enemy: string;
        fleet: string;
        enemyWaits: string;
        enemyThinks: string;
        incoming: string;
        yourTurn: string;
        place: string;
        placeHint: string;
        placedCount: string;
        invalidPlace: string;
        rotate: string;
        random: string;
        start: string;
        fire: string;
        newGame: string;
        miss: string;
        hit: string;
        sunk: string;
        botMiss: string;
        botHit: string;
        botSunk: string;
        won: string;
        lost: string;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_BATTLESHIP_CONFIG: BattleshipConfig = {
    rules: {},
    playerName: 'Ти',
    botName: 'Георги',
    texts: {
        title: 'Морска битка',
        enemy: 'Противник',
        fleet: 'Твоят флот',
        enemyWaits: 'Изчаква хода ти',
        enemyThinks: 'Георги е на ход',
        incoming: 'Георги стреля!',
        yourTurn: 'Твой ход',
        place: 'Подреди флота',
        placeHint: 'Избери кораб и докосни мястото му; сложен кораб се мести с влачене и се завърта с докосване',
        placedCount: 'Поставени',
        invalidPlace: 'Тук не става – корабите не се допират',
        rotate: 'Завърти',
        random: 'Разбъркай',
        start: 'Започни',
        fire: 'Стреляй',
        newGame: 'Нова игра',
        miss: 'Пропуск',
        hit: 'Попадение!',
        sunk: 'Потопен кораб!',
        botMiss: 'Георги пропуска',
        botHit: 'Георги те улучи',
        botSunk: 'Георги потопи кораб',
        won: 'Победа!',
        lost: 'Загуба',
        menu: { title: 'Морска битка', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Всеки има флот от 5 кораба: 5, 4, 3, 3 и 2 клетки на поле 10 × 10.',
            'Корабите са прави и не се допират – нито по страна, нито по диагонал.',
            'Подреди ги: избери кораб, „Завърти“ и докосни клетката, където започва; „Разбъркай“ ги слага сам.',
            'Сложен кораб се мести, като го влачиш с пръст (сянката е зелена, където може, и червена, където не може), и се завърта с едно докосване.',
            'После докосваш клетка на „Противник“ – появява се мерник; „Стреляй“ потвърждава изстрела.',
            'Стрелят само неповредени кораби. Ако всеки останал кораб е улучен, огънят продължава от брега.',
            'Всеки изстрел сменя хода. Бяла точка е пропуск, червен кръст – попадение.',
            'Печели този, който пръв потопи всички кораби на другия.',
        ].join('\n'),
    },
    assetPack: 'battleship',
};
