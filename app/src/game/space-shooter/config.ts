import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Космически стрелец“: texts and the asset pack. */
export interface SpaceShooterConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        wave: string;
        again: string;
        sectors: string;
        nextSector: string;
        cleared: string;
        sectorNames: string[];
        start: string;
        /** {wave} */
        waveLine: string;
        wardenLine: string;
        lifeLost: string;
        shieldTaken: string;
        picked: { twin: string; shield: string; life: string };
        /** The line between messages: {lives}, then what the ship has. */
        lives: string;
        withShield: string;
        withTwin: string;
        over: string;
        /** {score} {wave} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_SPACE_SHOOTER_CONFIG: SpaceShooterConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'КОСМИЧЕСКИ СТРЕЛЕЦ',
        menu: { title: 'Космически стрелец', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Кадет', medium: 'Пилот', hard: 'Ас' },
        rules: [
            'Корабът стреля сам – ти само го водиш наляво и надясно: плъзни пръст където и да е по полето.',
            'Отгоре идват вълни: кристални сонди, които се вият и стрелят, и метеори, които падат след три попадения. Всяка пета вълна идва страж – голям кораб, който стреля ветрило от три до шест изстрела.',
            'Попадение в кораба или удар в него струва живот (в началото са три); след удар корабът мига и за миг е неуязвим.',
            'Сондите понякога дават двойно оръдие за 8 секунди, метеорите – щит за един удар. Стражът винаги дава живот.',
            'Избери сектор и победи стража в петата вълна. „Кадет“, „Пилот“ и „Ас“ са безкрайни режими.',
        ].join('\n'),
        score: 'ТОЧКИ',
        wave: 'ВЪЛНА',
        again: 'Нова игра',
        sectors: 'Сектори',
        nextSector: 'Следващ сектор',
        cleared: 'Секторът е защитен!',
        sectorNames: ['Океан', 'Поясът', 'Сияние', 'Близнаци', 'Ледена луна', 'Корона', 'Буря', 'Затъмнение', 'Спирала', 'Черна дупка'],
        start: 'Докосни и води кораба с пръст',
        waveLine: 'Вълна {wave}',
        wardenLine: 'Вълна {wave} – идва стражът!',
        lifeLost: 'Удар! Губиш живот',
        shieldTaken: 'Щитът пое удара',
        picked: { twin: 'Двойно оръдие!', shield: 'Щит!', life: 'Още един живот!' },
        lives: 'Животи: {lives}',
        withShield: ' · щит',
        withTwin: ' · двойно оръдие',
        over: 'Корабът е свален',
        overDetails: '{score} точки · стигна вълна {wave}',
        record: ' · нов рекорд!',
    },
};
