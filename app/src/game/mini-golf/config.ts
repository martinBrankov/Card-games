import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Мини голф“: texts (Bulgarian) and the asset pack. */
export interface MiniGolfConfig extends PuzzleConfig {
    /** How long a hole's result shows before the next hole, ms. */
    holeDoneMs: number;
    texts: PuzzleTexts & {
        hole: string;
        par: string;
        strokes: string;
        total: string;
        hint: string;
        water: string;
        maxed: string;
        over: string;
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_MINI_GOLF_CONFIG: MiniGolfConfig = {
    level: 'normal',
    assetPack: 'gold',
    holeDoneMs: 1900,
    texts: {
        title: 'МИНИ ГОЛФ',
        menu: { title: 'Мини голф', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Дръпни пръст назад (от която и да е точка) и пусни – топката тръгва на обратната страна. Колкото по-дълго дърпаш, толкова по-силно.',
            'Пясъкът я спира, наклонът я бута (стрелките), водата е +1 удар и топката се връща.',
            'На дупка има най-много 8 удара. 9 дупки; по-малко удари е по-добре.',
        ].join('\n'),
        hole: 'ДУПКА',
        par: 'ПАР',
        strokes: 'УДАРИ',
        total: 'ОБЩО',
        hint: 'Дръпни назад и пусни',
        water: 'Във водата! +1',
        maxed: 'Осем удара – следваща дупка',
        over: '9 дупки: {total} удара',
        overDetails: 'Пар {par} · рекорд {best}',
        record: 'Нов рекорд! {total} удара',
    },
};
