import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Полет“: the server (null = a private local round), texts (Bulgarian), the asset pack. */
export interface FlightConfig extends PuzzleConfig {
    /** `wss://…` of a real server; null = the demo room in the page. */
    serverUrl: string | null;
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        cancel: string;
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
            'Летиш сам. Избери сума с − и + и докосни номер. От първия залог имаш 10 секунди да добавиш още самолети, общо до три. „Откажи“ връща отделен залог преди излитане.',
            'Всеки самолет влиза отляво и има собствен момент на падане. Когато падне, губиш само неговия залог.',
            'С „Вземи“ прибираш залога по текущия множител. Самолетът излита нагоре и напред.',
            'Можеш да зададеш различна цел за автоматично вземане преди всеки залог.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        cancel: 'Откажи',
        bet: 'ЗАЛОГ',
        auto: 'АВТО ×{auto}',
        autoOff: 'АВТО ИЗКЛ.',
        place: 'ЗАЛОЖИ',
        placed: 'ЗАЛОГ',
        cash: 'ВЗЕМИ +{win}',
        wait: 'СВОБОДЕН',
        refill: 'НОВИ ЖЕТОНИ',
        you: 'Ти',
        connecting: 'Подготовка на полета…',
        offline: 'Няма връзка със сървъра',
        countdown: 'Излитане след {seconds}',
        betNow: 'Избери сума и номер на самолет',
        inFlight: 'Вземи за всеки самолет поотделно',
        cashedOut: 'Взе при ×{multiplier} · +{win}',
        flewAway: 'КРАЙ НА РУНДА',
        youWon: 'Спечели +{win}',
        youLost: 'Загуби {stake}',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
    },
};
