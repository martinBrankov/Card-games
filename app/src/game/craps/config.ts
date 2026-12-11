import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import type { BetKind, Outcome } from './rules';

/** Input layer of „Зарове“: texts (Bulgarian) and the asset pack. */
export interface CrapsConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        /** {n} – the point, or „—“. */
        point: string;
        bet: string;
        roll: string;
        refill: string;
        bets: Record<BetKind, string>;
        /** {n} – the sum. */
        comeOut: string;
        /** {n} */
        pointSet: string;
        /** {n} {point} */
        rolledPoint: string;
        outcomes: Record<Outcome, string>;
        /** {sum} {results} */
        rolled: string;
        noBet: string;
        locked: string;
        denied: string;
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_CRAPS_CONFIG: CrapsConfig = {
    level: 'one',
    assetPack: 'gold',
    texts: {
        title: 'ЗАРОВЕ',
        menu: { title: 'Зарове', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Хвърляш два зара. Залозите се слагат с бутоните (✓ = сложен) и всеки е колкото „Залог“.',
            '„Пас“: на първото хвърляне 7 или 11 печели, 2, 3 или 12 губи. Друго число става „точка“ – после точката печели, а 7 губи.',
            '„Не пас“ е обратното (12 на първото хвърляне връща залога).',
            '„Пас“ и „Не пас“ се слагат само преди точка и остават до решаването си.',
            '„Поле“ е за едно хвърляне (докато е включено, се слага на всяко): 3, 4, 9, 10, 11 плащат 1:1, 2 – 2:1, 12 – 3:1, другите губят.',
        ].join('\n'),
        bank: 'БАНКА',
        point: 'ТОЧКА {n}',
        bet: 'Залог',
        roll: 'ХВЪРЛИ',
        refill: 'Нови жетони',
        bets: { pass: 'ПАС', dontPass: 'НЕ ПАС', field: 'ПОЛЕ' },
        comeOut: 'Сложи залог и хвърли',
        pointSet: 'Точка {n}! Сега точката печели „Пас“, а 7 – „Не пас“',
        rolledPoint: 'Хвърли пак – точката е {point}',
        outcomes: { win: 'печели', lose: 'губи', push: 'връща' },
        rolled: '{sum}: {results}',
        noBet: 'Първо сложи залог',
        locked: '„Пас“ и „Не пас“ се сменят само преди точка',
        denied: 'Нямаш толкова жетони',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ – и пак',
    },
};
