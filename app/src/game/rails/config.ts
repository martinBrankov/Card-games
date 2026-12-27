import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Релси“: texts (Bulgarian) and the asset pack. The menu's levels are the three modes. */
export interface RailsConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        puzzle: string;
        moves: string;
        hint: string;
        retry: string;
        next: string;
        won: string;
        wonDetails: string;
    };
}

export const DEFAULT_RAILS_CONFIG: RailsConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'РЕЛСИ',
        menu: { title: 'Релси', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { '0': 'Малка гара', '1': 'Голяма гара', '2': 'Възел' },
        rules: [
            'Влакът идва отляво и трябва да стигне до гарата вдясно.',
            'Докосни плочка – завърта се на четвърт. Плочките с болт не се въртят: те са част от пътя.',
            'Свържи гарите. Релсите по маршрута стават златни и влакът тръгва.',
            'Колкото по-малко завъртания, толкова повече звезди. Всеки режим има безброй задачи.',
        ].join('\n'),
        puzzle: '{mode} · №{number}',
        moves: 'ХОДОВЕ {moves}',
        hint: 'Докосни плочка, за да я завъртиш',
        retry: 'ОТНАЧАЛО',
        next: 'НАПРЕД',
        won: 'Влакът пристигна!',
        wonDetails: '{stars}   {moves} хода (най-малко {par})',
    },
};
