import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import type { BetId } from './rules';

/** Input layer of „Сик бо“: texts (Bulgarian) and the asset pack. */
export interface SicBoConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        roll: string;
        clear: string;
        refill: string;
        bets: Record<BetId, string>;
        /** {n} – the stake on the table. */
        idle: string;
        /** {dice} {sum} {result} */
        rolled: string;
        /** {n} – returned, {s} – staked. */
        won: string;
        lost: string;
        triple: string;
        noBet: string;
        denied: string;
        bigWin: string;
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_SIC_BO_CONFIG: SicBoConfig = {
    level: 'one',
    assetPack: 'gold',
    texts: {
        title: 'СИК БО',
        menu: { title: 'Сик бо', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Хвърлят се три зара. Слагаш залози с бутоните (✓ = сложен); всеки е колкото „Залог“ и остава за следващото хвърляне, докато не го махнеш.',
            '„Малко“: сбор 4 – 10, „Голямо“: 11 – 17 – плащат 1:1, но губят при три еднакви.',
            'Число 1 – 6: 1:1 за всеки зар с него (на два – 2:1, на три – 3:1).',
            '„Тройка“: три еднакви зара – 30:1.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'Залог',
        roll: 'ХВЪРЛИ',
        clear: 'Махни всички',
        refill: 'Нови жетони',
        bets: { small: 'МАЛКО 4–10', big: 'ГОЛЯМО 11–17', triple: 'ТРОЙКА ×30', n1: '1', n2: '2', n3: '3', n4: '4', n5: '5', n6: '6' },
        idle: 'Сложи залози · на масата {n}',
        rolled: '{dice} = {sum} · {result}',
        won: 'получаваш {n} от {s}',
        lost: 'губиш {s}',
        triple: 'тройка!',
        noBet: 'Първо сложи залог',
        denied: 'Нямаш жетони за всички залози',
        bigWin: 'Голяма печалба!',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ – и пак',
    },
};
