import type { ChessRules } from './types';
import type { EndReason } from './rules';

/** Input layer of the chess game: rules, names, texts and the asset pack. */
export interface ChessConfig {
    rules: Partial<ChessRules>;
    playerName: string;
    botName: string;
    texts: {
        yourTurn: string;
        botTurn: string;
        check: string;
        yourCaptures: string;
        botCaptures: string;
        draw: string;
        resign: string;
        confirmResign: string;
        drawDeclined: string;
        won: string;
        lost: string;
        drawn: string;
        reasons: Record<EndReason, string>;
        newGame: string;
        menu: { title: string; newGame: string; rules: string; back: string; yes: string; no: string };
        rules: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_CHESS_CONFIG: ChessConfig = {
    rules: {},
    playerName: 'Ти',
    botName: 'Георги',
    texts: {
        yourTurn: 'ТВОЙ ХОД',
        botTurn: 'Георги мисли…',
        check: 'Шах!',
        yourCaptures: 'Твоите пленени фигури',
        botCaptures: 'Пленени от противника фигури',
        draw: 'РЕМИ',
        resign: 'ПРЕДАВАНЕ',
        confirmResign: 'Да се предадеш ли?',
        drawDeclined: 'Георги отказва реми',
        won: 'Печелиш!',
        lost: 'Георги печели',
        drawn: 'Реми',
        reasons: {
            checkmate: 'Мат',
            stalemate: 'Пат',
            fiftyMoves: '50 хода без вземане и пешка',
            material: 'Няма фигури за мат',
            repetition: 'Три пъти една и съща позиция',
            timeout: 'Времето свърши',
            resign: 'Предаване',
            agreed: 'По съгласие',
        },
        newGame: 'НОВА ИГРА',
        menu: { title: 'Шах', newGame: 'Нова игра', rules: 'Правила', back: 'Назад', yes: 'Да', no: 'Не' },
        rules: [
            'Ти си с белите и започваш; Георги е с черните. Всеки има 5 минути за цялата игра.',
            'Докосни фигура: зелените точки са ходовете ѝ; докосни точка, за да я преместиш.',
            'Рокада: премести царя с две полета. Взимане ан пасан и произвеждане (в дама) – както в правилата.',
            'Мат печели; пат, 50 хода без вземане и пешка, три пъти една позиция и липса на фигури за мат са реми.',
            'Ако времето ти свърши, губиш. „Реми“ предлага реми (Георги приема, ако не е по-добре); „Предаване“ – губиш.',
        ].join('\n'),
    },
    assetPack: 'chess',
};
