import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Китайска дама“: texts, Георги's strength (the level), his pause, the asset pack. */
export interface HalmaConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        moves: string;
        yourTurn: string;
        chosen: string;
        botTurn: string;
        /** {n} – jumps in Георги's last move. */
        botJumped: string;
        won: string;
        lost: string;
        draw: string;
        newGame: string;
    };
}

export const DEFAULT_HALMA_CONFIG: HalmaConfig = {
    level: 'medium',
    botDelay: 600,
    assetPack: 'gold',
    texts: {
        title: 'КИТАЙСКА ДАМА',
        menu: { title: 'Китайска дама', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Твоите 10 златни топчета са в долния връх на звездата, сините на Георги – в горния. Прекарай всичките си в отсрещния връх.',
            'Ход: докосни свое топче и после едно от светналите места – съседна дупка или скок през топче (твое или на Георги) в празната дупка зад него. Скоковете продължават един след друг.',
            'Печели първият, който запълни отсрещния връх (топче на другия, останало там, не те спира).',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        moves: 'ХОД',
        yourTurn: 'Твой ход – докосни свое топче',
        chosen: 'Докосни светнало място',
        botTurn: 'Георги мисли…',
        botJumped: 'Георги скочи {n} пъти',
        won: 'Всичките ти топчета са у дома – победа!',
        lost: 'Георги стигна пръв',
        draw: 'Равенство – твърде много ходове',
        newGame: 'Нова игра',
    },
};
