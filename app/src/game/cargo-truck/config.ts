import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Камион с товар“: texts (Bulgarian) and the asset pack. The menu's levels are the six roads. */
export interface CargoTruckConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        level: string;
        crates: string;
        hint: string;
        retry: string;
        next: string;
        won: string;
        wonDetails: string;
        allDone: string;
        failed: string;
        crashed: string;
        sank: string;
        empty: string;
    };
}

export const DEFAULT_CARGO_TRUCK_CONFIG: CargoTruckConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'КАМИОН С ТОВАР',
        menu: { title: 'Камион с товар', newGame: 'Път', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Поляна', '1': '2 · Хълмове', '2': '3 · Мостче', '3': '4 · Камъни', '4': '5 · Стръмно', '5': '6 · Висящ мост' },
        rules: [
            'Закарай кашоните до флага.',
            'Дръж пръст в дясната половина – газ; в лявата – назад. Пуснеш ли – камионът спира.',
            'Кашоните се плъзгат и подскачат: по хълмовете, камъните и мостчетата карай по-бавно.',
            'Всички кашони – три звезди; изгубени до два – две; иначе една. Ако камионът се преобърне или падне във водата – отначало.',
        ].join('\n'),
        level: 'ПЪТ',
        crates: 'КАШОНИ {left} / {total}',
        hint: 'Дръж вдясно – газ · вляво – назад',
        retry: 'ОТНОВО',
        next: 'НАПРЕД',
        won: 'Товарът стигна!',
        wonDetails: '{stars}   {left} от {total} кашона',
        allDone: 'Всички пътища са минати!',
        failed: 'Не стигна',
        crashed: 'Камионът се преобърна',
        sank: 'Камионът падна във водата',
        empty: 'Всички кашони паднаха',
    },
};
