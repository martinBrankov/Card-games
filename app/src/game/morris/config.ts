import type { MorrisRules } from './types';
import type { EndReason } from './rules';

/** Input layer of „Дама“ (nine men's morris): rules, names, texts and the asset pack. */
export interface MorrisConfig {
    rules: Partial<MorrisRules>;
    playerName: string;
    botName: string;
    texts: {
        place: string;
        move: string;
        fly: string;
        take: string;
        botTurn: string;
        inHand: string;
        mill: string;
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

export const DEFAULT_MORRIS_CONFIG: MorrisConfig = {
    rules: {},
    playerName: 'Ти',
    botName: 'Георги',
    texts: {
        place: 'ПОСТАВИ ПУЛ',
        move: 'ПРЕМЕСТИ ПУЛ',
        fly: 'ПРЕСКОЧИ С ПУЛ',
        take: 'ВЗЕМИ ПУЛ!',
        botTurn: 'Георги мисли…',
        inHand: 'в ръка',
        mill: 'Дама!',
        draw: 'РЕМИ',
        resign: 'ПРЕДАВАНЕ',
        confirmResign: 'Да се предадеш ли?',
        drawDeclined: 'Георги отказва реми',
        won: 'Печелиш!',
        lost: 'Георги печели',
        drawn: 'Реми',
        reasons: {
            fewPieces: 'Останаха 2 пула',
            blocked: 'Няма ход',
            repetition: 'Три пъти една и съща позиция',
            quiet: '50 хода без вземане',
            resign: 'Предаване',
            agreed: 'По съгласие',
        },
        newGame: 'НОВА ИГРА',
        menu: { title: 'Дама', newGame: 'Нова игра', rules: 'Правила', back: 'Назад', yes: 'Да', no: 'Не' },
        rules: [
            'Всеки има по 9 пула; ти си с белите и започваш, Георги – с черните.',
            'Първо редувате да поставяте пуловете по точките (докосни празна точка).',
            'Три твои пула на една линия правят „дама“: взимаш един пул на Георги, който не е в дама (ако всички са – който и да е).',
            'Когато пуловете свършат, местиш пул по линия до съседна празна точка. С 3 пула можеш да скачаш на всяка празна точка.',
            'Губи този, който остане с 2 пула или няма ход. Реми – по съгласие, три пъти една позиция или 50 хода без вземане.',
        ].join('\n'),
    },
    assetPack: 'morris',
};
