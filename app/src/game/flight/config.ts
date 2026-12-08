import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Полет“: the server (null = a room with bots in the page), texts (Bulgarian), the asset pack. */
export interface FlightConfig extends PuzzleConfig {
    /** `wss://…` of a real server; null = the demo room in the page. */
    serverUrl: string | null;
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        auto: string;
        autoOff: string;
        place: string;
        placed: string;
        cash: string;
        wait: string;
        refill: string;
        you: string;
        connecting: string;
        offline: string;
        countdown: string;
        betNow: string;
        inFlight: string;
        cashedOut: string;
        flewAway: string;
        youWon: string;
        youLost: string;
        roster: string;
        rosterEmpty: string;
        status: { bet: string; flying: string; lost: string };
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_FLIGHT_CONFIG: FlightConfig = {
    level: '',
    assetPack: 'gold',
    serverUrl: null,
    texts: {
        title: 'ПОЛЕТ',
        menu: { title: 'Полет', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Заложи, докато тече отброяването. Самолетите излитат и множителят расте: ×1,00, ×1,50, ×2…',
            '„Вземи“ – и печелиш залога по множителя в този миг. Отлети ли самолетът преди това, губиш залога.',
            'Никой не знае докъде ще стигне полетът: понякога до ×1,2, понякога до ×50.',
            '„Авто“ взема сам при избрания множител. Другите в стаята летят до теб – виж кой кога е взел.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        auto: 'АВТО ×{auto}',
        autoOff: 'АВТО: НЕ',
        place: 'ЗАЛОЖИ',
        placed: 'ЗАЛОЖЕНО',
        cash: 'ВЗЕМИ +{win}',
        wait: 'СЛЕДВАЩИЯ ПОЛЕТ',
        refill: 'НОВИ ЖЕТОНИ',
        you: 'Ти',
        connecting: 'Влизане в стаята…',
        offline: 'Няма връзка със стаята',
        countdown: 'Излитане след {seconds}',
        betNow: 'Заложи за този полет',
        inFlight: 'Вземи, преди да отлети!',
        cashedOut: 'Взе при ×{multiplier} · +{win}',
        flewAway: 'ОТЛЕТЯ ×{multiplier}',
        youWon: 'Спечели +{win}',
        youLost: 'Загуби {stake}',
        roster: 'В СТАЯТА',
        rosterEmpty: 'Още никой не е заложил',
        status: { bet: 'залог', flying: 'лети', lost: 'отлетя' },
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
    },
};
