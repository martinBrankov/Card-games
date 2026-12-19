import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import type { Colour, FoulReason } from './rules';

/** Input layer of „Снукър“: texts (Bulgarian), the level (reds and Георги's play), the asset pack. */
export interface SnookerConfig extends PuzzleConfig {
    botName: string;
    /** Ms Георги aims before his shot. */
    botAimMs: number;
    texts: PuzzleTexts & {
        you: string;
        power: string;
        /** The three steps of a shot (the buttons under the table). */
        steps: Record<'aim' | 'spin' | 'power', string>;
        /** Under the table in the aim step before the first shot. */
        aimHint: string;
        /** Under the table in the spin step. */
        spinHint: string;
        /** Under the table in the power step. */
        hint: string;
        /** Under the table while no one pulls: the ball on and the points left („{on} · остават {n}“). */
        status: string;
        red: string;
        anyColour: string;
        colours: Record<Colour, string>;
        /** The break shown on the shooter's plate („серия {n}“). */
        breakText: string;
        fouls: Record<FoulReason, string>;
        /** The penalty under the foul („+{n} за {name}“). */
        penalty: string;
        respotted: string;
        won: string;
        lost: string;
        /** The final score and the highest breaks („{you} : {bot} · най-добра серия {best}“). */
        result: string;
    };
}

export const DEFAULT_SNOOKER_CONFIG: SnookerConfig = {
    level: 'medium',
    assetPack: 'gold',
    botName: 'ГЕОРГИ',
    botAimMs: 900,
    texts: {
        title: 'СНУКЪР',
        menu: { title: 'Снукър', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно · 6 червени', medium: 'Средно · 6 червени', hard: 'Трудно · 6 червени', full: 'Цял кадър · 15 червени' },
        rules: [
            'Ударът е на три стъпки (бутоните под масата). 1 · Посока: плъзни пръст по масата, за да завъртиш щеката, или докосни мястото, към което да е насочена. Пунктирът е пътят на бялата, а плътната линия е целият път на ударената топка до борда (зелена, ако влиза в джоб).',
            '2 · Фалц: премести точката по бялата топка – горе бялата продължава след удара, долу се връща, встрани отскача различно от борда.',
            '3 · Сила: натисни някъде по масата, дръпни назад и пусни. Колкото по-дълго дърпаш, толкова по-силен е ударът. Върни пръста обратно, за да не удариш.',
            'Вкарай червена (1 точка), после цветна: жълта 2, зелена 3, кафява 4, синя 5, розова 6, черна 7. Цветната се връща на мястото си, докато има червени. Играеш, докато вкарваш – това е серията.',
            'Когато червените свършат, цветните се вкарват по ред: от жълтата до черната.',
            'Нарушение: бялата в джоб, без докосната топка, първо докосната или вкарана топка, която не е на ред. Другият получава поне 4 точки (или стойността на топката, ако е повече). Ако бялата падне, другият я поставя в полукръга „D“.',
            'Кадърът свършва с черната. Печели този с повече точки; при равенство черната се връща на мястото си и първата точка или нарушение решава.',
            'Нивата: Лесно, Средно и Трудно (Георги е по-точен) с 6 червени и цял кадър с 15 червени.',
        ].join('\n'),
        you: 'ТИ',
        power: 'СИЛА',
        steps: { aim: '1 · Посока', spin: '2 · Фалц', power: '3 · Сила' },
        aimHint: 'Плъзни по масата – посока',
        spinHint: 'Къде щеката удря бялата',
        hint: 'Дръпни назад и пусни',
        status: 'Цел: {on} · остават {n}',
        red: 'червена',
        anyColour: 'цветна',
        colours: { yellow: 'жълта', green: 'зелена', brown: 'кафява', blue: 'синя', pink: 'розова', black: 'черна' },
        breakText: 'серия {n}',
        fouls: { inOff: 'Нарушение: бялата падна', noHit: 'Нарушение: не уцели топка', wrongFirst: 'Нарушение: първо топка не на ред', wrongPot: 'Нарушение: вкара топка не на ред' },
        penalty: '+{n} за {name}',
        respotted: 'Равенство – черната се връща',
        won: 'Победа!',
        lost: 'Георги печели',
        result: '{you} : {bot} · най-добра серия {best}',
    },
};
