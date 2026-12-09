import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Билярд“: texts (Bulgarian), Георги's level (a level of the menu), the asset pack. */
export interface BilliardsConfig extends PuzzleConfig {
    botName: string;
    /** Ms Георги aims before his shot. */
    botAimMs: number;
    texts: PuzzleTexts & {
        you: string;
        solids: string;
        stripes: string;
        power: string;
        /** Under the table while no one pulls. */
        hint: string;
        yourTurn: string;
        botTurn: string;
        fouls: Record<'scratch' | 'noHit' | 'wrongFirst', string>;
        won: string;
        lost: string;
        reasons: Record<'eight' | 'eightEarly' | 'eightFoul', string>;
    };
}

export const DEFAULT_BILLIARDS_CONFIG: BilliardsConfig = {
    level: 'medium',
    assetPack: 'gold',
    botName: 'ГЕОРГИ',
    botAimMs: 900,
    texts: {
        title: 'БИЛЯРД',
        menu: { title: 'Билярд', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Натисни някъде по масата, дръпни назад и пусни – бялата тръгва на обратната страна (като щеката). Колкото по-дълго дърпаш, толкова по-силен е ударът (лентата „Сила“). Върни пръста обратно, за да не удариш.',
            'Първата вкарана топка след разбиването решава: плътни (1–7) или с ивица (9–15).',
            'Докато вкарваш свои, играеш пак. Нарушение (бялата в джоб, без докосната топка, първо чужда) – бялата е на другия.',
            'Осмицата е последна: след своите печели, по-рано или с нарушение – губи.',
        ].join('\n'),
        you: 'ТИ',
        solids: 'плътни',
        stripes: 'ивици',
        power: 'СИЛА',
        hint: 'Дръпни назад и пусни',
        yourTurn: 'Твой удар',
        botTurn: 'Георги цели…',
        fouls: { scratch: 'Нарушение: бялата падна', noHit: 'Нарушение: не уцели топка', wrongFirst: 'Нарушение: първо чужда топка' },
        won: 'Победа!',
        lost: 'Георги печели',
        reasons: { eight: 'осмицата влезе последна', eightEarly: 'осмицата влезе преждевременно', eightFoul: 'осмицата влезе с нарушение' },
    },
};
