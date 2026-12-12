/**
 * Rules of „Звуци на животни“ (for small children): a voice sounds – „Мяу!“ – and the child taps the animal that
 * makes it among big picture cards. A wrong card plays its own voice and shakes (so the two can be told apart);
 * the right one glows and answers. Ages: 2, 3 or 4 cards. A round gives „Браво!“ with stars and the next round.
 * The voices are cartoon voices synthesized by the app (core's `Sound`), the word under the speaker says it too.
 */
import type { AnimalVoice } from '../base/GameEntry';

export interface Animal {
    /** The picture's role in the pack; a sign shown until a new picture comes (null = the picture exists already). */
    role: string;
    sign: string | null;
    /** Who it is („Да, котето!“), its voice and how it is written. */
    name: string;
    voice: AnimalVoice;
    says: string;
}

export const ANIMALS: Animal[] = [
    { role: 'pairsAnimal1', sign: null, name: 'котето', voice: 'meow', says: 'Мяу!' },
    { role: 'pairsAnimal2', sign: null, name: 'кученцето', voice: 'woof', says: 'Бау-бау!' },
    { role: 'pairsAnimal4', sign: null, name: 'жабката', voice: 'croak', says: 'Ква-ква!' },
    { role: 'pairsAnimal5', sign: null, name: 'прасенцето', voice: 'oink', says: 'Грух-грух!' },
    { role: 'pairsAnimal6', sign: null, name: 'пиленцето', voice: 'cheep', says: 'Пиу-пиу!' },
    { role: 'pairsAnimal8', sign: null, name: 'лъвчето', voice: 'roar', says: 'Рррр!' },
    { role: 'animalSoundsCow', sign: '🐮', name: 'кравата', voice: 'moo', says: 'Муу!' },
    { role: 'animalSoundsSheep', sign: '🐑', name: 'овцата', voice: 'baa', says: 'Бее!' },
    { role: 'animalSoundsDuck', sign: '🦆', name: 'патето', voice: 'quack', says: 'Па-па-па!' },
    { role: 'animalSoundsHorse', sign: '🐴', name: 'кончето', voice: 'neigh', says: 'Иии-хи-хи!' },
    { role: 'animalSoundsRooster', sign: '🐓', name: 'петлето', voice: 'crow', says: 'Кукуригу!' },
];

export interface Level {
    cards: number;
    round: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { cards: 2, round: 6 },
    medium: { cards: 3, round: 6 },
    hard: { cards: 4, round: 8 },
};

export interface Question {
    animal: number;
    cards: number[];
    answer: number;
}

/** Stars of a round: three for at most one wrong tap, two for at most three, else one. */
export const starsFor = (mistakes: number): number => (mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1);

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A round: animals to find (none twice in a row), each among other animals, in a seeded order. */
export function makeRound(level: string, seed: number): { questions: Question[]; seed: number } {
    const lv = LEVELS[level] ?? LEVELS.easy;
    let s = seed;
    const rnd = () => {
        const r = nextRandom(s);
        s = r.seed;
        return r.value;
    };
    const shuffle = <T,>(list: T[]): T[] => {
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
    };
    const questions: Question[] = [];
    let order: number[] = [];
    for (let k = 0; k < lv.round; k++) {
        if (!order.length) order = shuffle(ANIMALS.map((_, i) => i));
        let animal = order.pop()!;
        if (questions.length && questions[questions.length - 1].animal === animal && order.length) [animal, order[0]] = [order[0], animal];
        const others = shuffle(ANIMALS.map((_, i) => i).filter((i) => i !== animal)).slice(0, lv.cards - 1);
        const cards = shuffle([animal, ...others]);
        questions.push({ animal, cards, answer: cards.indexOf(animal) });
    }
    return { questions, seed: s };
}
