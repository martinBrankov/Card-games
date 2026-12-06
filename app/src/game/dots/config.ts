import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Точки и квадратчета“: texts, Георги's strength, his pause, the asset pack. */
export interface DotsConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & { you: string; bot: string; yourTurn: string; botTurn: string; again: string; won: string; lost: string; draw: string; score: string; newGame: string };
}

export const DEFAULT_DOTS_CONFIG: DotsConfig = {
    level: 'medium',
    botDelay: 550,
    assetPack: 'gold',
    texts: {
        title: 'ТОЧКИ И КВАДРАТЧЕТА',
        menu: { title: 'Точки и квадратчета', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Редувате се да свързвате две съседни точки с линия (докосни мястото между тях).',
            'Който затвори квадратче (четвъртата му страна), го взима и тегли още една линия.',
            'Внимавай да не оставиш квадратче с три страни – другият ще го вземе.',
            'Когато всички линии са теглени, печели този с повече квадратчета (Т – твои, Г – на Георги).',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        yourTurn: 'Твой ход – тегли линия',
        botTurn: 'Георги мисли…',
        again: 'Затвори – тегли още една!',
        won: 'Победа!',
        lost: 'Георги печели',
        draw: 'Равенство',
        score: '{you} : {bot}',
        newGame: 'Нова игра',
    },
};
