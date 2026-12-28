import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Бисерна змия“: texts (Bulgarian) and the asset pack. The menu's levels are how hard (colours, speed, length). */
export interface PearlSnakeConfig extends PuzzleConfig {
    /** A chain's banner stays this long, ms. */
    chainMs: number;
    texts: PuzzleTexts & {
        /** {n} – the track's number. */
        stage: string;
        /** {n} */
        score: string;
        /** {n} – the pearls left in the snake. */
        left: string;
        /** The hint while playing. */
        hint: string;
        /** When the head is near the treasure. */
        danger: string;
        /** {n} – a chain of pops. */
        chain: string;
        /** Under the field after a cleared track ({name} – the next one) and after a lost one. */
        upNext: string;
        again: string;
        swap: string;
        next: string;
        retry: string;
        cleared: string;
        /** {name} {points} */
        clearedDetails: string;
        lost: string;
        /** {points} {best} */
        lostDetails: string;
    };
}

export const DEFAULT_PEARL_SNAKE_CONFIG: PearlSnakeConfig = {
    level: 'medium',
    assetPack: 'gold',
    chainMs: 1400,
    texts: {
        title: 'БИСЕРНА ЗМИЯ',
        menu: { title: 'Бисерна змия', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Змия с цветни люспи пълзи по каменния улей към съкровището. Не я пускай до него!',
            'Стрелецът в средата изстрелва бисери: докосни и дръпни – прицел, пусни – изстрел. При попадение бисерът става част от тялото.',
            'Три или повече съседни сегмента от един цвят изчезват и змията става по-къса.',
            'Ако от двете страни на дупката останат бисери от един цвят, предната част се връща назад към тях – ако станат три, се пукат и те (верига: двойни, тройни точки).',
            'Долу вдясно на стрелеца е следващият бисер. Тап върху стрелеца или „Смени“ ги разменя.',
            'Всеки бисер носи 10 точки (по веригата), а изчистената писта – още 1000. Следващата писта е по-дълга и по-бърза.',
            'Лесно – 4 цвята, Средно – 5, Трудно – 6 и по-бърза змия.',
        ].join('\n'),
        stage: 'ПИСТА {n}',
        score: 'ТОЧКИ {n}',
        left: 'ЛЮСПИ {n}',
        hint: 'Дръпни – прицел, пусни – изстрел · тап на стрелеца – смяна',
        danger: 'Внимание – змията е до съкровището!',
        chain: 'Верига ×{n}!',
        upNext: 'Следва: {name} – „Напред“',
        again: 'Същата писта отначало – „Отново“',
        swap: '↻ СМЕНИ',
        next: 'НАПРЕД',
        retry: 'ОТНОВО',
        cleared: 'Пистата е чиста!',
        clearedDetails: '{name} · {points} точки',
        lost: 'Змията стигна съкровището',
        lostDetails: '{points} точки · рекорд {best}',
    },
};
