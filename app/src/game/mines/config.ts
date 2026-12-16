import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Мини“: texts (Bulgarian) and the asset pack. The menu's levels are how many mines hide. */
export interface CasinoMinesConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        play: string;
        /** {n} */
        cash: string;
        refill: string;
        idle: string;
        /** {next} – the multiplier after one more safe tile. */
        playing: string;
        /** {x} {next} */
        safe: string;
        exploded: string;
        /** {n} {x} */
        cashed: string;
        cleared: string;
        denied: string;
        bigWin: string;
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_CASINO_MINES_CONFIG: CasinoMinesConfig = {
    level: 'three',
    assetPack: 'gold',
    texts: {
        title: 'МИНИ',
        menu: { title: 'Мини', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { three: '3 мини', five: '5 мини', ten: '10 мини' },
        rules: [
            'Докосни размера за поле от 3×3 до 9×9. Избери с − и + от една мина до всички полета без едно. Залагаш и отваряш плочки една по една.',
            'Всяка безопасна плочка вдига множителя – колкото повече мини, толкова по-бързо.',
            'Мина губи залога. „Вземи“ прибира залога × множителя по всяко време.',
            'Отвориш ли всички безопасни плочки, печалбата се прибира сама.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'Залог',
        play: 'ИГРАЙ',
        cash: 'ВЗЕМИ {n}',
        refill: 'Нови жетони',
        idle: 'Размер и мини · избери залог',
        playing: 'Отвори плочка · следваща ×{next}',
        safe: 'Чисто! ×{x} · следваща ×{next}',
        exploded: 'Мина! Залогът отиде',
        cashed: 'Прибра {n} (×{x})',
        cleared: 'Всички чисти плочки!',
        denied: 'Нямаш толкова жетони',
        bigWin: 'Голяма печалба!',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ – и пак',
    },
};
