import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Думи на дъска“: texts, the bonus squares' labels and colours, Георги's pause. */
export interface WordBoardConfig extends PuzzleConfig {
    botDelay: number;
    /** Label and colour of each kind of bonus square, and the start square. */
    premiums: Record<'DL' | 'TL' | 'DW' | 'TW' | 'START', { label: string; color: number }>;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        bag: string;
        play: string;
        recall: string;
        shuffle: string;
        exchange: string;
        pass: string;
        yourTurn: string;
        placing: string;
        /** {words} {score} */
        youPlayed: string;
        botPlayed: string;
        botExchanged: string;
        botPassed: string;
        bingo: string;
        faults: Record<string, string>;
        unknownTitle: string;
        /** {words} */
        unknownMessage: string;
        accept: string;
        reject: string;
        won: string;
        lost: string;
        draw: string;
        /** {you} {bot} */
        final: string;
    };
}

export const DEFAULT_WORD_BOARD_CONFIG: WordBoardConfig = {
    level: 'medium',
    botDelay: 700,
    assetPack: 'gold',
    premiums: {
        DL: { label: '2Б', color: 0x3c86a8 },
        TL: { label: '3Б', color: 0x2b4c9b },
        DW: { label: '2Д', color: 0xc0607a },
        TW: { label: '3Д', color: 0xb8262e },
        START: { label: '★', color: 0xc0607a },
    },
    texts: {
        title: 'ДУМИ НА ДЪСКА',
        menu: { title: 'Думи на дъска', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Подреждаш думи от своите 7 букви: докосни буква отдолу и после празно поле. Докоснеш ли сложена буква, тя се връща.',
            'Новите букви са в един ред или една колона, без празно между тях, и се свързват с думите на дъската (първата дума минава през ★).',
            'Точките са сумата на буквите; „2Б“ / „3Б“ удвоява / утроява буквата, „2Д“ / „3Д“ – цялата дума (само под нови букви). И кръстосаните думи се броят; всичките 7 букви наведнъж – още 30.',
            'Думата я няма в речника на играта? Ще те попитам дали да я приема. „Смени“ дава 7 нови букви, но губиш хода.',
            'Краят: торбата и стойката на един от двама са празни, или четири хода подред без точки. Буквите, останали на стойката, се изваждат.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        bag: 'ТОРБА',
        play: 'ИГРАЙ',
        recall: 'ВЪРНИ',
        shuffle: 'РАЗБЪРКАЙ',
        exchange: 'СМЕНИ',
        pass: 'ПАС',
        yourTurn: 'Твой ход – докосни буква, после поле',
        placing: 'Сложи още или „Играй“',
        youPlayed: 'Ти: {words} +{score}',
        botPlayed: 'Георги: {words} +{score}',
        botExchanged: 'Георги смени буквите си',
        botPassed: 'Георги пасува',
        bingo: ' (всички 7!)',
        faults: {
            empty: 'Сложи поне една буква',
            taken: 'Полето е заето',
            line: 'Буквите трябва да са в един ред или колона',
            gap: 'Между буквите няма празно',
            center: 'Първата дума минава през ★',
            connect: 'Думата трябва да се свързва с другите',
            short: 'Думата е поне от две букви',
            rack: 'Нямаш тези букви',
        },
        unknownTitle: 'Непозната дума',
        unknownMessage: '„{words}“ я няма в речника на играта. Да я приема ли?',
        accept: 'Приеми',
        reject: 'Върни',
        won: 'Победа!',
        lost: 'Георги печели',
        draw: 'Равенство',
        final: 'ти {you} · Георги {bot}',
    },
};
