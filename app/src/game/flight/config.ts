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
            'По време на отброяването избери сума с − и +. Докосни номер, за да заложиш за този самолет. Можеш да избереш до пет.',
            'Всеки самолет влиза отляво и има собствен момент на падане. Когато падне, губиш само неговия залог.',
            'С „Вземи“ прибираш залога по текущия множител. Самолетът излита нагоре и напред.',
            'Можеш да зададеш различна цел за автоматично вземане преди всеки залог.',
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
        betNow: 'Избери сума и номер на самолет',
        inFlight: 'Вземи за всеки самолет поотделно',
        cashedOut: 'Взе при ×{multiplier} · +{win}',
        flewAway: 'КРАЙ НА РУНДА',
        youWon: 'Спечели +{win}',
        youLost: 'Загуби {stake}',
        roster: 'ДРУГИ ИГРАЧИ',
        rosterEmpty: 'Още никой не е заложил',
        status: { bet: 'залог', flying: 'лети', lost: 'падна' },
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
    },
};
