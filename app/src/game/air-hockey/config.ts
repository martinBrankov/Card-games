import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Аерохокей“: texts (Bulgarian), Георги's level (a level of the menu), the asset pack. */
export interface AirHockeyConfig extends PuzzleConfig {
    botName: string;
    /** The player's mallet's top speed, px/s. */
    playerSpeed: number;
    /** Pause after a goal, ms. */
    goalPauseMs: number;
    texts: PuzzleTexts & {
        you: string;
        hint: string;
        goal: string;
        goalAgainst: string;
        won: string;
        lost: string;
        final: string;
    };
}

export const DEFAULT_AIR_HOCKEY_CONFIG: AirHockeyConfig = {
    level: 'medium',
    assetPack: 'gold',
    botName: 'ГЕОРГИ',
    playerSpeed: 2600,
    goalPauseMs: 1100,
    texts: {
        title: 'АЕРОХОКЕЙ',
        menu: { title: 'Аерохокей', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Плъзгай пръст в долната половина – бухалката те следва.',
            'Удряй шайбата към горната врата; по-бързо движение – по-силен удар.',
            'Който е получил гол, започва с шайбата. Първият със 7 гола печели.',
        ].join('\n'),
        you: 'ТИ',
        hint: 'Плъзгай пръст в долната половина',
        goal: 'ГОЛ!',
        goalAgainst: 'Гол за Георги',
        won: 'Победа!',
        lost: 'Георги печели',
        final: '{player} : {bot}',
    },
};
