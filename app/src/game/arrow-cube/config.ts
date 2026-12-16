export const DEFAULT_ARROW_CUBE_CONFIG = {
    assetPack: 'gold',
    texts: {
        title: 'Стрелки', dimension: '3D', level: 'Ниво', left: 'Остават', hint: 'Подсказка',
        drag: 'Изходът е на жълтата страна', tap: 'Плъзни за завъртане · Докосни стрелка',
        blocked: 'Друга стрелка пречи!', exit: 'ИЗХОД', moving: 'Към жълтия изход…',
        won: 'Браво!', next: 'Следващо ниво', done: 'е завършено',
        restart: 'Отначало', home: 'Изглед',
    },
};
export type ArrowCubeConfig = typeof DEFAULT_ARROW_CUBE_CONFIG;
