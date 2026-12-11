import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „По-висока / по-ниска“: texts (Bulgarian) and the asset pack. */
export interface HiLoConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        pot: string;
        bet: string;
        start: string;
        /** {x} – the multiplier. */
        higher: string;
        lower: string;
        /** {n} */
        cash: string;
        refill: string;
        idle: string;
        playing: string;
        /** {streak} */
        right: string;
        equal: string;
        wrong: string;
        /** {n} {streak} */
        cashed: string;
        denied: string;
        bigWin: string;
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_HI_LO_CONFIG: HiLoConfig = {
    level: 'one',
    assetPack: 'gold',
    texts: {
        title: 'ПО-ВИСОКА · ПО-НИСКА',
        menu: { title: 'По-висока / по-ниска', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Залагаш и излиза карта. Познай дали следващата е по-висока или по-ниска (2 е най-малката, А – най-голямата).',
            'Всяко познаване умножава печалбата – колкото по-малко вероятно е, толкова повече (бутоните показват по колко).',
            'Равна карта не променя нищо. Грешка губи печалбата.',
            '„Вземи“ прибира печалбата в банката по всяко време. Всяка карта е от пълно разбъркано тесте.',
        ].join('\n'),
        bank: 'БАНКА',
        pot: 'ПЕЧАЛБА',
        bet: 'Залог',
        start: 'ЗАЛОЖИ',
        higher: '▲ ПО-ВИСОКА ×{x}',
        lower: '▼ ПО-НИСКА ×{x}',
        cash: 'ВЗЕМИ {n}',
        refill: 'Нови жетони',
        idle: 'Избери залог и „Заложи“',
        playing: 'По-висока или по-ниска?',
        right: 'Позна! Серия {streak}',
        equal: 'Равна – продължаваш',
        wrong: 'Не позна – печалбата отиде',
        cashed: 'Прибра {n} след серия {streak}',
        denied: 'Нямаш толкова жетони',
        bigWin: 'Голяма серия!',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ – и пак',
    },
};
