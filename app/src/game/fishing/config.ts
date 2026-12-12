import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Риболов“: texts and the asset pack. */
export interface FishingConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        time: string;
        score: string;
        newGame: string;
        cast: string;
        wait: string;
        nibble: string;
        bite: string;
        fight: string;
        /** {name} {points} */
        caught: string;
        boot: string;
        snapped: string;
        escaped: string;
        early: string;
        late: string;
        over: string;
        /** {score} {count} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_FISHING_CONFIG: FishingConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'РИБОЛОВ',
        menu: { title: 'Риболов', newGame: 'Нов излет', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Тихо езеро', medium: 'Бързи риби', hard: 'Силни риби' },
        rules: [
            'Имаш две минути. Докосни водата – куката отива точно там. Хвърляй пред риба на нейната дълбочина.',
            'Рибата идва, кълве (плувката потрепва), после захапва – плувката потъва. Докосни тогава, за да засечеш. Рано – рибата бяга, късно – изпуска стръвта.',
            'Борбата: задръж пръст – навиваш, но влакното се опъва (най-много, когато рибата дърпа). Пусни – отпускаш, а рибата взима малко влакно. Скъса ли се – рибата я няма; остане ли влакното дълго хлабаво – бяга.',
            'Цаца 1, костур 3, шаран 6, щука 10, сом 15 точки. Понякога на дъното има и стара обувка…',
        ].join('\n'),
        time: 'ВРЕМЕ',
        score: 'УЛОВ',
        newGame: 'Нов излет',
        cast: 'Докосни водата, където да хвърлиш',
        wait: 'Чакай кълване…',
        nibble: 'Кълве… още не!',
        bite: 'ЗАСЕЧИ!',
        fight: 'Дръж – навиваш; пусни, когато се опъне',
        caught: 'Хвана {name}! +{points}',
        boot: 'Стара обувка… +0',
        snapped: 'Влакното се скъса!',
        escaped: 'Рибата се откачи',
        early: 'Рано – рибата избяга',
        late: 'Късно – изпусна стръвта',
        over: 'Времето свърши',
        overDetails: '{score} точки · {count} улова',
        record: ' · нов рекорд!',
    },
};
