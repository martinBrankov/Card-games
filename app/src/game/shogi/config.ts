import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Шоги“: texts (the piece letters too), Георги's strength, his pause, the asset pack. */
export interface ShogiConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        /** What is written on the pieces, by kind 1–16 (king … promoted pawn), for the player and for Георги. */
        pieces: { sente: string[]; gote: string[] };
        you: string;
        bot: string;
        botHand: string;
        none: string;
        yourTurn: string;
        chosen: string;
        dropping: string;
        check: string;
        botTurn: string;
        promoteTitle: string;
        promoteMessage: string;
        promote: string;
        keep: string;
        won: string;
        lost: string;
        draw: string;
        newGame: string;
    };
}

const LETTERS = ['', '王', '飛', '角', '金', '銀', '桂', '香', '歩', '', '龍', '馬', '', '全', '圭', '杏', 'と'];

export const DEFAULT_SHOGI_CONFIG: ShogiConfig = {
    level: 'medium',
    botDelay: 350,
    assetPack: 'gold',
    texts: {
        title: 'ШОГИ',
        menu: { title: 'Шоги', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Японски шах: твоите фигури сочат нагоре, на Георги – надолу. Започваш ти; печели който даде мат на царя.',
            '王 цар – едно поле навсякъде. 飛 топ – право колкото иска; 角 офицер – по диагонал. 金 злато – едно поле навсякъде без двете диагонали назад; 銀 сребро – едно поле напред или по диагонал.',
            '桂 кон – скача две напред и едно встрани (само напред); 香 копие – право напред колкото иска; 歩 пешка – едно поле напред (и бие напред).',
            'Взетата фигура минава при теб: вместо ход можеш да я „пуснеш“ на празно поле (бутоните отдолу). Две пешки в една колона не може, пешка не може да даде мат, като я пуснеш.',
            'В последните три реда фигурата може да се повиши (червен знак): 龍 и 馬 добавят ходовете на царя, останалите ходят като 金.',
        ].join('\n'),
        pieces: { sente: LETTERS, gote: LETTERS.map((l, i) => (i === 1 ? '玉' : l)) },
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        botHand: 'У ГЕОРГИ',
        none: '—',
        yourTurn: 'Твой ход',
        chosen: 'Докосни зелено поле',
        dropping: 'Къде да я пуснеш? Докосни празно поле',
        check: 'Шах! Пази царя',
        botTurn: 'Георги мисли…',
        promoteTitle: 'Повишаване',
        promoteMessage: 'Фигурата влиза в зоната – да я повиша ли?',
        promote: 'Повиши',
        keep: 'Не',
        won: 'Мат – победа!',
        lost: 'Георги ти даде мат',
        draw: 'Равенство – твърде дълго без край',
        newGame: 'Нова игра',
    },
};
