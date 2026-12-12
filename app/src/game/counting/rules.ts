/**
 * Rules of „Броене“ (counting for small children): a mat with a few things on it – animals, balloons, shapes (the
 * pictures of Двойки, Балони and Форми) – and big number tiles under it. The child counts (a tap on a thing puts
 * its number on it) and taps the number. Ages: the small ones count 1–5, the middle ones 3–10, the big ones count
 * only one kind among two. A wrong tile only shakes; a round gives „Браво!“ with stars and the next round comes.
 */

/** The mat where the things lie, px. */
export const MAT = { width: 340, height: 280 };

export interface Kind {
    /** The picture's role in the pack and a colour to draw it without one. */
    role: string;
    colour: number;
    /** The plural for the question („Колко са …?“). */
    name: string;
}

export const KINDS: Kind[] = [
    { role: 'pairsAnimal1', colour: 0xf5a623, name: 'котетата' },
    { role: 'pairsAnimal2', colour: 0xa0522d, name: 'кученцата' },
    { role: 'pairsAnimal3', colour: 0x8d6e63, name: 'мечетата' },
    { role: 'pairsAnimal4', colour: 0x43a047, name: 'жабките' },
    { role: 'pairsAnimal5', colour: 0xf48fb1, name: 'прасенцата' },
    { role: 'pairsAnimal6', colour: 0xfdd835, name: 'пиленцата' },
    { role: 'pairsAnimal7', colour: 0xeeeeee, name: 'зайчетата' },
    { role: 'pairsAnimal8', colour: 0xfb8c00, name: 'лъвчетата' },
    { role: 'balloonsRed', colour: 0xe53935, name: 'червените балони' },
    { role: 'balloonsYellow', colour: 0xfdd835, name: 'жълтите балони' },
    { role: 'balloonsGreen', colour: 0x43a047, name: 'зелените балони' },
    { role: 'balloonsBlue', colour: 0x1e88e5, name: 'сините балони' },
    { role: 'balloonsPurple', colour: 0x8e24aa, name: 'лилавите балони' },
    { role: 'balloonsOrange', colour: 0xfb8c00, name: 'оранжевите балони' },
    { role: 'shapesCircle', colour: 0xe53935, name: 'кръговете' },
    { role: 'shapesSquare', colour: 0x1e88e5, name: 'квадратите' },
    { role: 'shapesTriangle', colour: 0x43a047, name: 'триъгълниците' },
    { role: 'shapesStar', colour: 0xfdd835, name: 'звездите' },
    { role: 'shapesHeart', colour: 0xec407a, name: 'сърцата' },
    { role: 'shapesHexagon', colour: 0xfb8c00, name: 'шестоъгълниците' },
];

/** Which family a kind is of (two kinds in one question are from different families, so they are easy to tell apart). */
export const familyOf = (kind: number): number => (kind < 8 ? 0 : kind < 14 ? 1 : 2);

export interface Level {
    /** How many to count. */
    min: number;
    max: number;
    choices: number;
    /** Another kind among them (count only the asked one): how many of it. */
    others: [number, number] | null;
    round: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { min: 1, max: 5, choices: 3, others: null, round: 6 },
    medium: { min: 3, max: 10, choices: 3, others: null, round: 6 },
    hard: { min: 2, max: 9, choices: 4, others: [2, 5], round: 6 },
};

export interface Item {
    kind: number;
    x: number;
    y: number;
    /** It is one of those to count. */
    target: boolean;
}

export interface Question {
    kind: number;
    count: number;
    /** The other kind on the mat (big ones), or null. */
    other: number | null;
    items: Item[];
    size: number;
    choices: number[];
    answer: number;
}

/** The size of a thing on the mat for how many lie there, px. */
export const sizeFor = (n: number): number => (n <= 5 ? 76 : n <= 8 ? 64 : n <= 11 ? 56 : 50);

/** Stars of a round: three for at most one wrong tap, two for at most three, else one. */
export const starsFor = (mistakes: number): number => (mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1);

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** Places for n things of a size on the mat, none touching another (seeded; a jittered grid when chance fails). */
export function scatter(n: number, size: number, rnd: () => number): { x: number; y: number }[] {
    const r = size / 2;
    const gap = size * 1.08;
    for (let attempt = 0; attempt < 60; attempt++) {
        const out: { x: number; y: number }[] = [];
        for (let tries = 0; out.length < n && tries < 400; tries++) {
            const p = { x: r + 4 + rnd() * (MAT.width - size - 8), y: r + 4 + rnd() * (MAT.height - size - 8) };
            if (out.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) out.push(p);
        }
        if (out.length === n) return out;
    }
    const cols = Math.ceil(Math.sqrt((n * MAT.width) / MAT.height));
    const rows = Math.ceil(n / cols);
    return Array.from({ length: n }, (_, k) => ({ x: ((k % cols) + 0.5) * (MAT.width / cols), y: (Math.floor(k / cols) + 0.5) * (MAT.height / rows) }));
}

/** A round of questions for a level: what to count, how many, the other kind, the places, the number tiles. */
export function makeRound(level: string, seed: number): { questions: Question[]; seed: number } {
    const lv = LEVELS[level] ?? LEVELS.easy;
    let s = seed;
    const rnd = () => {
        const r = nextRandom(s);
        s = r.seed;
        return r.value;
    };
    const pickInt = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
    const questions: Question[] = [];
    let last = -1;
    for (let k = 0; k < lv.round; k++) {
        let count = pickInt(lv.min, lv.max);
        if (count === last) count = count === lv.max ? lv.min : count + 1;
        last = count;
        const kind = Math.floor(rnd() * KINDS.length);
        let other: number | null = null;
        let otherCount = 0;
        if (lv.others) {
            do other = Math.floor(rnd() * KINDS.length);
            while (familyOf(other) === familyOf(kind));
            otherCount = pickInt(lv.others[0], lv.others[1]);
        }
        const size = sizeFor(count + otherCount);
        const places = scatter(count + otherCount, size, rnd);
        const order = places.map((_, i) => i);
        for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
        }
        const items: Item[] = order.map((p, i) => ({ kind: i < count ? kind : (other as number), x: places[p].x, y: places[p].y, target: i < count }));
        // a run of numbers in order with the right one somewhere in it
        const start = Math.max(1, count - Math.floor(rnd() * lv.choices));
        const choices = Array.from({ length: lv.choices }, (_, i) => start + i);
        questions.push({ kind, count, other, items, size, choices, answer: choices.indexOf(count) });
    }
    return { questions, seed: s };
}
