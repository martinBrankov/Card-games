export const DEFAULT_ARROW_CUBE_CONFIG = {
    assetPack: 'gold',
    texts: {
        title: 'Стрелки', dimension: '3D', level: 'Ниво', left: 'Остават', hint: 'Подсказка',
        drag: 'Плъзни, за да завъртиш куба', tap: 'Докосни върха или линията на стрелката',
        blocked: 'Друга стрелка пречи!', clear: 'Страната е чиста!',
        won: 'Браво!', next: 'Следващо ниво', done: 'е завършено',
        restart: 'Отначало', home: 'Изглед',
    },
};
export type ArrowCubeConfig = typeof DEFAULT_ARROW_CUBE_CONFIG;
