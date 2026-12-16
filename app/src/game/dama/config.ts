import type { DamaRules } from './types';
import type { EndReason } from './rules';

/** Input layer of Дама: rules, names, texts and the asset pack. */
export interface DamaConfig {
    rules: Partial<DamaRules>;
    playerName: string;
    botName: string;
    texts: {
        clock: string;
        yourTurn: string;
        mustCapture: string;
        botTurn: string;
        draw: string;
        resign: string;
        confirmResign: string;
        drawDeclined: string;
        won: string;
        lost: string;
        drawn: string;
        crowned: string;
        reasons: Record<EndReason, string>;
        newGame: string;
        menu: { title: string; newGame: string; rules: string; back: string; yes: string; no: string };
        rules: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_DAMA_CONFIG: DamaConfig = {
    rules: {},
    playerName: 'Ти',
    botName: 'Георги',
    texts: {
        clock: 'Време',
        yourTurn: 'Твой ход',
        mustCapture: 'Вземи!',
        botTurn: 'Георги мисли…',
        draw: 'Реми',
        resign: 'Предаване',
        confirmResign: 'Да се предадеш ли?',
        drawDeclined: 'Георги отказва реми',
        won: 'Печелиш!',
        lost: 'Георги печели',
        drawn: 'Реми',
        crowned: 'Дама!',
        reasons: {
            noMoves: 'Няма ходове',
            noPieces: 'Няма пулове',
            repetition: 'Три пъти една и съща позиция',
            quiet: '15 хода само с дами без вземане',
            timeout: 'Времето свърши',
            resign: 'Предаване',
            agreed: 'По съгласие',
        },
        newGame: 'Нова игра',
        menu: { title: 'Шашки', newGame: 'Нова игра', rules: 'Правила', back: 'Назад', yes: 'Да', no: 'Не' },
        rules: [
            'Ти си с белите пулове и започваш; Георги е с черните. Всеки има 5 минути за цялата игра.',
            'Пуловете вървят по тъмните полета, по диагонал напред с едно поле. Докосни пул – точките са ходовете му.',
            'Вземането е задължително: прескачаш чужд пул (напред или назад) и продължаваш да взимаш, докато можеш.',
            'Пул, стигнал последния ред, става дама (с корона): тя се движи и взима през колкото полета иска.',
            'Печели този, който вземе всички пулове на другия или го остави без ход. Реми – по съгласие, три пъти една позиция или 15 хода само с дами без вземане.',
        ].join('\n'),
    },
    assetPack: 'dama',
};
