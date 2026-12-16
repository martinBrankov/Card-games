import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Рулетка“: texts (Bulgarian), the spin time, the asset pack. */
export interface RouletteConfig extends PuzzleConfig {
    spinMs: number;
    texts: PuzzleTexts & {
        bank: string;
        bet: string;
        win: string;
        chip: string;
        spin: string;
        clear: string;
        rebet: string;
        refill: string;
        place: string;
        spinning: string;
        result: string;
        lost: string;
        colors: { red: string; black: string; green: string };
        table: { dozens: string[]; low: string; high: string; even: string; odd: string; red: string; black: string; column: string };
        empty: string;
        limit: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
    };
}

export const DEFAULT_ROULETTE_CONFIG: RouletteConfig = {
    level: '',
    assetPack: 'gold',
    spinMs: 5200,
    texts: {
        title: 'РУЛЕТКА',
        menu: { title: 'Рулетка', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Избери жетон с „−“ и „+“ и докосни полета на масата – всяко докосване слага жетон.',
            'Число плаща 35 към 1; колона (2:1) и дузина – 2 към 1; червено, черно, четно, нечетно, 1–18 и 19–36 – 1 към 1.',
            'Заложи върху граница за две числа (Split, 17 към 1) или върху пресечка за четири (Corner, 8 към 1). Нулата участва и в залог с 1, 2 или 3. „Повтори“ слага пак миналите залози.',
            'Банката се пази на устройството; свърши ли, „Нови жетони“ я пълни с 1000.',
        ].join('\n'),
        bank: 'БАНКА',
        bet: 'НА МАСАТА',
        win: 'ПЕЧАЛБА',
        chip: 'ЖЕТОН',
        spin: 'ВЪРТИ',
        clear: 'ИЗЧИСТИ',
        rebet: 'ПОВТОРИ',
        refill: 'НОВИ ЖЕТОНИ',
        place: 'Сложи жетони на масата',
        spinning: 'Залозите са направени…',
        result: '{number} · {color} · +{win}',
        lost: '{number} · {color} · без печалба',
        colors: { red: 'червено', black: 'черно', green: 'зелено' },
        table: { dozens: ['1–12', '13–24', '25–36'], low: '1–18', high: '19–36', even: 'ЧЕТ', odd: 'НЕЧЕТ', red: 'ЧЕРВ', black: 'ЧЕРНО', column: '2:1' },
        empty: 'Първо сложи жетон',
        limit: 'До 2000 на едно поле',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'Число! +{win}',
    },
};
