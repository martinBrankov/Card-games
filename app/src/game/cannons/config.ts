import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Канонада“: texts (Bulgarian), the pauses, the asset pack. The menu's levels are Георги's strength and „Двама играчи“. */
export interface CannonsConfig extends PuzzleConfig {
    /** Георги thinks this long before he turns his barrel, and turns it this long, ms. */
    botThinkMs: number;
    botTurnMs: number;
    /** After a blast the next turn waits this long, ms. */
    blastPauseMs: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        player1: string;
        player2: string;
        wind: string;
        /** The hint while you aim. */
        hint: string;
        /** {angle} {power} */
        aiming: string;
        botTurn: string;
        /** {who} */
        playerTurn: string;
        fire: string;
        /** The buttons that drive the cannon left and right. */
        back: string;
        forward: string;
        newGame: string;
        won: string;
        wonDetails: string;
        lost: string;
        lostDetails: string;
        /** {who} */
        playerWon: string;
        draw: string;
        drawDetails: string;
    };
}

export const DEFAULT_CANNONS_CONFIG: CannonsConfig = {
    level: 'medium',
    assetPack: 'gold',
    botThinkMs: 650,
    botTurnMs: 600,
    blastPauseMs: 900,
    texts: {
        title: 'КАНОНАДА',
        menu: { title: 'Канонада', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно', two: 'Двама играчи' },
        rules: [
            'Две оръдия на хълмовете стрелят едно по друго на ред. Ти си отляво, Георги – отдясно (или двама играчи на един телефон).',
            'Дръпни с пръст от оръдието: посоката е ъгълът, а колкото по-далеч дръпнеш, толкова по-силен е изстрелът. Точките показват началото на дъгата. После – „Огън“.',
            'След всеки изстрел откатът разклаща мерника – провери го, преди да стреляш пак.',
            'С ← и → местиш оръдието назад и напред: до 4 крачки на ход (пунктирът по земята показва докъде), само на твоята половина и не по стръмна стена.',
            'Гюлето лети по парабола, а вятърът (горе, със стрелка) го носи настрани. Всеки ход вятърът е друг.',
            'Където падне, гюлето прави дупка в земята, а пръстта над нея се свлича – оръдието слиза надолу заедно със земята.',
            'Близо до оръдието взривът го поврежда; пряко попадение взима най-много. Оръдие без здраве губи.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        player1: 'ИГРАЧ 1',
        player2: 'ИГРАЧ 2',
        wind: 'ВЯТЪР',
        hint: 'Дръпни от оръдието – прицел · ← → местят · „Огън“',
        aiming: 'Ъгъл {angle}° · сила {power} %',
        botTurn: 'Георги се цели…',
        playerTurn: '{who}: твой ред – прицел, ← →, „Огън“',
        fire: 'ОГЪН',
        back: '←',
        forward: '→',
        newGame: 'НОВА ИГРА',
        won: 'Победа!',
        wonDetails: 'Оръдието на Георги е разбито',
        lost: 'Георги печели',
        lostDetails: 'Опитай пак',
        playerWon: '{who} печели!',
        draw: 'Равенство',
        drawDetails: 'И двете оръдия са разбити',
    },
};
