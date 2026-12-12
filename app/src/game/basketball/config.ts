import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Баскетбол“: texts and the asset pack. */
export interface BasketballConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        time: string;
        newGame: string;
        aim: string;
        /** {points} */
        scored: string;
        clean: string;
        far: string;
        fire: string;
        missed: string;
        buzzer: string;
        over: string;
        /** {score} {made} {shots} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_BASKETBALL_CONFIG: BasketballConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БАСКЕТБОЛ',
        menu: { title: 'Баскетбол', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'С пътечка', medium: 'Кратка пътечка', hard: 'Подвижен кош' },
        rules: [
            'Вкарай колкото можеш повече за 60 секунди (часовникът тръгва с първия изстрел).',
            'Хвани топката и дръпни пръста назад, като прашка; пусни – топката полита натам, накъдето е обратното на дърпането, и толкова силно, колкото е дълго.',
            'Кош – 2 точки, отдалеч – 3; чист кош (без да докосне ринга и таблото) – още 1. От третия кош подред си „на огън“ – точките се удвояват.',
            'Всеки изстрел е от ново място. „С пътечка“ – точки показват полета; „Кратка пътечка“ – само началото; „Подвижен кош“ – без точки, а кошът се движи.',
        ].join('\n'),
        score: 'ТОЧКИ',
        time: 'ВРЕМЕ',
        newGame: 'Нова игра',
        aim: 'Дръпни топката назад и пусни',
        scored: 'Кош! +{points}',
        clean: ' · чист',
        far: ' · отдалеч',
        fire: ' · НА ОГЪН',
        missed: 'Не влезе',
        buzzer: 'Сирена!',
        over: 'Времето свърши',
        overDetails: '{score} точки · {made} от {shots} коша',
        record: ' · нов рекорд!',
    },
};
