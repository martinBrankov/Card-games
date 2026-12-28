/**
 * Rules of „Азбука“ (the Bulgarian alphabet for small children): a card with a picture and its word, and big letter
 * tiles under it. The small ones find the same letter as the big one on the card; the middle ones the first letter
 * missing from the word; the big ones the first letter of the picture's word (the word is not shown). A wrong tile
 * only shakes; a round of questions gives „Браво!“ with stars (fewer for wrong taps) and the next round comes.
 */

/** The alphabet; Ъ and Ь begin no word for children, so they have no card (they are only shown in the help). */
export const ALPHABET = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЬЮЯ';

export interface Word {
    letter: string;
    word: string;
    /** The picture's role in the pack (`alphabet<Key>`, ordered from GPT) and the sign shown until it comes. */
    key: string;
    sign: string;
}

export const WORDS: Word[] = [
    { letter: 'А', word: 'АВТОБУС', key: 'Bus', sign: '🚌' },
    { letter: 'Б', word: 'БАНАН', key: 'Banana', sign: '🍌' },
    { letter: 'В', word: 'ВЛАК', key: 'Train', sign: '🚂' },
    { letter: 'Г', word: 'ГЪБА', key: 'Mushroom', sign: '🍄' },
    { letter: 'Д', word: 'ДИНЯ', key: 'Watermelon', sign: '🍉' },
    { letter: 'Е', word: 'ЕЛХА', key: 'Fir', sign: '🎄' },
    { letter: 'Ж', word: 'ЖАБА', key: 'Frog', sign: '🐸' },
    { letter: 'З', word: 'ЗАЙЧЕ', key: 'Bunny', sign: '🐰' },
    { letter: 'И', word: 'ИГРАЧКА', key: 'Toy', sign: '🧸' },
    { letter: 'Й', word: 'ЙО-ЙО', key: 'YoYo', sign: '🪀' },
    { letter: 'К', word: 'КОТКА', key: 'Cat', sign: '🐱' },
    { letter: 'Л', word: 'ЛЪВ', key: 'Lion', sign: '🦁' },
    { letter: 'М', word: 'МОРКОВ', key: 'Carrot', sign: '🥕' },
    { letter: 'Н', word: 'НОЖИЦА', key: 'Scissors', sign: '✂️' },
    { letter: 'О', word: 'ОБЛАК', key: 'Cloud', sign: '☁️' },
    { letter: 'П', word: 'ПИЛЕ', key: 'Chick', sign: '🐤' },
    { letter: 'Р', word: 'РИБА', key: 'Fish', sign: '🐟' },
    { letter: 'С', word: 'СЛЪНЦЕ', key: 'Sun', sign: '☀️' },
    { letter: 'Т', word: 'ТОРТА', key: 'Cake', sign: '🎂' },
    { letter: 'У', word: 'УХО', key: 'Ear', sign: '👂' },
    { letter: 'Ф', word: 'ФЛАМИНГО', key: 'Flamingo', sign: '🦩' },
    { letter: 'Х', word: 'ХЛЯБ', key: 'Bread', sign: '🍞' },
    { letter: 'Ц', word: 'ЦВЕТЕ', key: 'Flower', sign: '🌸' },
    { letter: 'Ч', word: 'ЧАДЪР', key: 'Umbrella', sign: '☂️' },
    { letter: 'Ш', word: 'ШОКОЛАД', key: 'Chocolate', sign: '🍫' },
    { letter: 'Щ', word: 'ЩИТ', key: 'Shield', sign: '🛡️' },
    { letter: 'Ю', word: 'ЮТИЯ', key: 'Iron', sign: 'Ю' },
    { letter: 'Я', word: 'ЯБЪЛКА', key: 'Apple', sign: '🍎' },
];

/** The picture role of a word. */
const sharedPictures: Record<string, string> = { Frog: 'pairsAnimal4', Cat: 'pairsAnimal1', Lion: 'pairsAnimal8' };
export const pictureRole = (w: Word): string => sharedPictures[w.key] ?? `alphabet${w.key}`;

/** What the card shows: the big letter (find the same), the word with its first letter missing, or only the picture. */
export type CardMode = 'letter' | 'blank' | 'picture';

export interface Level {
    mode: CardMode;
    choices: number;
    /** Questions in a round. */
    round: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { mode: 'letter', choices: 3, round: 6 },
    medium: { mode: 'blank', choices: 3, round: 8 },
    hard: { mode: 'picture', choices: 4, round: 8 },
};

export interface Question {
    word: number;
    choices: string[];
    answer: number;
}

/** Stars of a round: three for at most one wrong tap, two for at most three, else one. */
export const starsFor = (mistakes: number): number => (mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1);

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A round: `round` different words, each with its letter and other letters (of the words' letters) in a seeded order. */
export function makeRound(level: string, seed: number): { questions: Question[]; seed: number } {
    const lv = LEVELS[level] ?? LEVELS.easy;
    let s = seed;
    const rnd = () => {
        const r = nextRandom(s);
        s = r.seed;
        return r.value;
    };
    const order = WORDS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    const letters = WORDS.map((w) => w.letter);
    const questions = order.slice(0, lv.round).map((word) => {
        const right = WORDS[word].letter;
        const others = letters.filter((l) => l !== right);
        const choices = [right];
        while (choices.length < lv.choices) {
            const l = others[Math.floor(rnd() * others.length)];
            if (!choices.includes(l)) choices.push(l);
        }
        for (let i = choices.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [choices[i], choices[j]] = [choices[j], choices[i]];
        }
        return { word, choices, answer: choices.indexOf(right) };
    });
    return { questions, seed: s };
}
