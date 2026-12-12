import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Тенис на маса“: texts and the asset pack. */
export interface TableTennisConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        you: string;
        opponent: string;
        serve: string;
        newGame: string;
        yourServe: string;
        theirServe: string;
        /** {wins} */
        rally: string;
        pointYou: string;
        pointThem: string;
        out: string;
        missed: string;
        own: string;
        won: string;
        lost: string;
        /** {you} {them} */
        score: string;
        /** {n} */
        wins: string;
    };
}

export const DEFAULT_TABLE_TENNIS_CONFIG: TableTennisConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ТЕНИС НА МАСА',
        menu: { title: 'Тенис на маса', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Срещу начинаещ', medium: 'Срещу любител', hard: 'Срещу шампион' },
        rules: [
            'Играеш срещу Петьо. Хилката ти следва пръста в твоята половина – застани там, където ще дойде топката след отскока.',
            'Топката трябва да отскочи веднъж от масата на другата страна. Аут, отскок на твоята страна или втори отскок – точка за другия.',
            'Мястото на удара по хилката решава накъде отива топката: ръбът я праща встрани (и може в аут); движението на хилката напред я праща надълбоко.',
            'Сянката показва къде е топката, а самата топка се вдига над нея, когато лети високо. Игра до 11 точки с разлика 2; сервисът се сменя на всеки 2 точки.',
        ].join('\n'),
        you: 'ТИ',
        opponent: 'ПЕТЬО',
        serve: 'Сервирай',
        newGame: 'Нова игра',
        yourServe: 'Твой сервис – докосни масата или „Сервирай“',
        theirServe: 'Сервира Петьо',
        rally: 'Разиграване: {wins} удара',
        pointYou: 'Точка за теб!',
        pointThem: 'Точка за Петьо',
        out: 'Аут!',
        missed: 'Изпусната топка',
        own: 'Отскок на собствената страна',
        won: 'Победа!',
        lost: 'Петьо печели',
        score: 'Ти {you} : {them} Петьо',
        wins: ' · победи на това ниво: {n}',
    },
};
