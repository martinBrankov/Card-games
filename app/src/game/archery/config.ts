import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Стрелба с лък“: texts and the asset pack. */
export interface ArcheryConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        end: string;
        score: string;
        next: string;
        newGame: string;
        aim: string;
        /** {list} {sum} */
        arrows: string;
        wind: string;
        calm: string;
        over: string;
        /** {score} {tens} {xs} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_ARCHERY_CONFIG: ArcheryConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'СТРЕЛБА С ЛЪК',
        menu: { title: 'Стрелба с лък', newGame: 'Нов кръг', rules: 'Правила', back: 'Назад' },
        levels: { easy: '30 метра', medium: '50 метра', hard: '70 метра' },
        rules: [
            'Задръж пръст – лъкът се опъва (лентата вдясно се пълни), а над пръста се появява мерник, който леко се люшка. Пусни – стрелата лети към мерника.',
            'Ако пуснеш, преди лентата да се напълни, стрелата пада ниско. Ако държиш прекалено дълго, ръцете се уморяват и мерникът се люшка повече.',
            'Вятърът (знамето горе) отнася стрелата встрани – цели малко срещу него.',
            'Шест серии по три стрели. Пръстените носят от 1 до 10 точки; X е най-вътрешното кръгче на десетката.',
        ].join('\n'),
        end: 'СЕРИЯ',
        score: 'ТОЧКИ',
        next: 'Следваща серия',
        newGame: 'Нов кръг',
        aim: 'Задръж пръст, изчакай лентата и пусни',
        arrows: '{list} = {sum}',
        wind: 'Вятър {v} m/s',
        calm: 'Тихо',
        over: 'Кръгът свърши',
        overDetails: '{score} точки · десетки {tens} · X {xs}',
        record: ' · нов рекорд!',
    },
};
