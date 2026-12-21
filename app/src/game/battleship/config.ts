import type { VoyageText } from '../../components/expeditions/voyage';
import type { BattleshipRules } from './types';

/** Input layer of „Морска битка“: rules, names, texts (Bulgarian) and the asset pack. */
export interface BattleshipConfig {
    rules: Partial<BattleshipRules>;
    playerName: string;
    botName: string;
    texts: {
        title: string;
        voyage: VoyageText;
        fleet: string;
        enemyWaits: string;
        enemyThinks: string;
        incoming: string;
        place: string;
        placeHint: string;
        placedCount: string;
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
        voyage: {
            title: 'Пиратски морета · 3D', back: 'Назад', hint: 'Докосни целта за автоматичен курс', goal: 'Вземи съкровището',
            course: 'Автоматичен курс', drop: 'Спусни котва', raise: 'Вдигни',
            anchored: 'Котвата е спусната', collected: 'Съкровище на борда', failure: 'Грешка при зареждане',
        },
        fleet: 'Твоят флот',
        enemyWaits: 'Изчаква хода ти',
        enemyThinks: 'Георги е на ход',
        incoming: 'Георги стреля!',
        place: 'Подреди флота',
        placeHint: 'Влачи корабите и използвай „Завърти“ за избрания кораб.',
        placedCount: 'Поставени',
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
            'В „Пиратски морета · 3D“ вземи четири сандъка. Управлявай с джойстика или докосни маркера за автоматичен курс. До 6 м натисни „Котва“. „Назад“ връща подредбата.',
            'Всеки има флот от 5 кораба: 5, 4, 3, 3 и 2 клетки на поле 10 × 10.',
            'Корабите могат да се допират по страна и по диагонал. Всеки кораб трябва да заема отделни клетки.',
            'Влачи корабите или избери кораб и докосни свободна клетка. „Завърти“ го завърта около средата. „Разбъркай“ предлага нова подредба.',
            'Червените кораби се застъпват. Премести ги, за да можеш да започнеш.',
            'После докосваш клетка от полето на противника – появява се мерник; „Стреляй“ потвърждава изстрела.',
            'Стрелят само неповредени кораби. Ако всеки останал кораб е улучен, огънят продължава от брега.',
            'Всеки изстрел сменя хода. Бяла точка е пропуск, червен кръст – попадение.',
            'Печели този, който пръв потопи всички кораби на другия.',
        ].join('\n'),
    },
    assetPack: 'battleship',
};
