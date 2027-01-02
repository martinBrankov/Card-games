// Bot players that pass for people (Martin, 21.12.2026: „ботове, които да се представят за хора … не трябва да се
// различават от реални потребители“). A persona is made once, from a seed, and then kept in the players' store
// (server/players/store.mjs): its name, the 2–3 online games it plays (one favourite, played most), how good it is at each
// (better at some, weaker at others), the rating it starts with there, how fast it thinks and when in the day it plays.
// Nothing here is random at run time: the same seed and index give the same persona, so a lost profile can be made
// again, and the tests can check the whole crowd.

/** The online games personas play, with how many of them have each as their favourite (a share). */
export const PERSONA_GAMES = { chess: 0.45, belot: 0.33, tabla: 0.14, santase: 0.08 };
/** Games of which every persona plays at least one (their servers and bots exist today). */
export const CORE_GAMES = ['chess', 'belot'];
/** The rating everybody starts with (server/players/rating.mjs). */
export const START = 1200;
/** A lobby username: letters, digits, _ and -, 3–24 characters (the lobby's own rule). */
export const NAME_RULE = /^[\p{L}\p{N}_-]{3,24}$/u;

/** The key that makes two names the same (the lobby's: trimmed, NFC, lower case). */
export const nameKey = (name) => name.trim().normalize('NFC').toLowerCase();

// ---- seeded randomness -----------------------------------------------------------------------------------------------

/** A number from a string (FNV-1a), the seed of `seeded`. */
export function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
}

/** A small seeded generator (mulberry32): the same seed, the same numbers. */
export function seeded(seed) {
    let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const between = (random, low, high) => low + random() * (high - low);
export const pick = (random, list) => list[Math.floor(random() * list.length)];
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** A normally distributed number (Box–Muller). */
export function normal(random, mean = 0, deviation = 1) {
    const u = 1 - random();
    return mean + deviation * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** One of `weights`' keys, each as likely as its weight. */
export function weighted(random, weights) {
    const entries = Object.entries(weights).filter(([, w]) => w > 0);
    let left = random() * entries.reduce((sum, [, w]) => sum + w, 0);
    for (const [key, w] of entries) if ((left -= w) <= 0) return key;
    return entries.at(-1)[0];
}

// ---- names -----------------------------------------------------------------------------------------------------------

const BG_MEN = ['Георги', 'Иван', 'Димитър', 'Николай', 'Петър', 'Христо', 'Стоян', 'Тодор', 'Васил', 'Александър', 'Калоян',
    'Мартин', 'Бойко', 'Красимир', 'Пламен', 'Росен', 'Стефан', 'Цветан', 'Емил', 'Валентин', 'Владимир', 'Здравко', 'Любомир',
    'Йордан', 'Радослав', 'Светослав', 'Борислав', 'Никола', 'Ангел', 'Кирил', 'Илия', 'Атанас', 'Венцислав', 'Огнян', 'Симеон'];
const BG_WOMEN = ['Мария', 'Елена', 'Иванка', 'Петя', 'Десислава', 'Гергана', 'Радост', 'Цветелина', 'Виктория', 'Надежда', 'Яна',
    'Силвия', 'Теодора', 'Галина', 'Ралица', 'Зорница', 'Милена', 'Николета', 'Стефка', 'Йоана', 'Деница', 'Велина', 'Анелия',
    'Борислава', 'Росица', 'Даниела', 'Светла', 'Нели', 'Камелия', 'Емилия'];
const BG_NICKS = ['Гошо', 'Пешо', 'Ицо', 'Тошо', 'Митко', 'Кольо', 'Сашо', 'Бобо', 'Ники', 'Ваньо', 'Жоро', 'Ачо', 'Краси',
    'Мими', 'Ваня', 'Деси', 'Гери', 'Цеци', 'Ели', 'Наско', 'Чочо', 'Кико', 'Ради', 'Ванчо', 'Стенли', 'Тони', 'Пепи', 'Ина',
    'Боби', 'Дидо', 'Цеко', 'Лъчо', 'Ценко', 'Миро', 'Свети'];
const LATIN_NICKS = ['Gogata', 'Peshaka', 'Mitaka', 'Toshko', 'Kolyo', 'Sashkata', 'Bobby', 'Niki', 'Joro', 'Vanko', 'Ico',
    'Stenli', 'Krasi', 'Mimi', 'Desi', 'Geri', 'Ceci', 'Nasko', 'Chocho', 'Kiko', 'Rado', 'Tsetso', 'Lyubo', 'Stancho', 'Ivo',
    'Kalin', 'Bojko', 'Valio', 'Emo', 'Zdravko', 'Pepi', 'Vesko', 'Hristo', 'Mitko', 'Kosio', 'Bisi', 'Dido', 'Toni', 'Plamen',
    'Gosho', 'Pesho', 'Tisho', 'Misho', 'Svetlio', 'Vili', 'Dani', 'Ani', 'Poli', 'Rosi', 'Teddy', 'Yoyo', 'Nikolina', 'Marto'];
const SURNAMES = ['ivanov', 'petrov', 'georgiev', 'dimitrov', 'nikolov', 'stoyanov', 'todorov', 'kolev', 'angelov', 'hristov',
    'yordanov', 'mihaylov', 'popov', 'marinov', 'vasilev', 'iliev', 'atanasov', 'pavlov', 'stefanov', 'kostov'];
const CITIES = ['Sofia', 'Varna', 'Plovdiv', 'Burgas', 'Ruse', 'Pleven', 'Sliven', 'Shumen', 'Haskovo', 'Dobrich', 'Gabrovo',
    'Vratsa', 'Pernik', 'Yambol', 'Lovech', 'Blagoevgrad', 'Kazanlak', 'Bansko', 'Sozopol', 'Tarnovo', 'Pomorie', 'Svishtov'];
const BG_CITIES = ['Варна', 'Пловдив', 'Бургас', 'Русе', 'Плевен', 'Шумен', 'Габрово', 'Ямбол', 'Смолян', 'Банско', 'Сливен',
    'Търново', 'Видин', 'Казанлък', 'Созопол', 'София'];
const ADJECTIVES = ['Super', 'Mega', 'Ultra', 'Dark', 'Silent', 'Crazy', 'Lucky', 'Golden', 'Iron', 'Red', 'Blue', 'Black',
    'White', 'Wild', 'Brave', 'Little', 'Big', 'Old', 'Young', 'Fast', 'Lazy', 'Sneaky', 'Happy', 'Grumpy', 'Cool', 'Mighty',
    'Royal', 'Mad', 'Sleepy', 'Night', 'Frozen', 'Electric', 'Cosmic', 'Rusty', 'Clever', 'Quiet', 'Hungry', 'Funky', 'Lonely'];
const NOUNS = ['Player', 'Knight', 'Rook', 'Bishop', 'King', 'Queen', 'Pawn', 'Ace', 'Joker', 'Wolf', 'Tiger', 'Falcon',
    'Eagle', 'Fox', 'Bear', 'Shark', 'Panda', 'Dragon', 'Phoenix', 'Storm', 'Ghost', 'Ninja', 'Viking', 'Pirate', 'Wizard',
    'Captain', 'Doctor', 'Professor', 'Master', 'Boss', 'Hunter', 'Rider', 'Rocket', 'Hero', 'Legend', 'Monk', 'Owl', 'Raven',
    'Badger', 'Lion', 'Gamer', 'Tactician', 'Cat', 'Hawk', 'Bull', 'Sailor', 'Pilot'];
const ALONE = ['Shadow', 'Maverick', 'Nomad', 'Zenith', 'Orion', 'Atlas', 'Nova', 'Blaze', 'Echo', 'Vortex', 'Spectre', 'Cipher',
    'Ronin', 'Merlin', 'Titan', 'Apollo', 'Kraken', 'Bandit', 'Comet', 'Lynx', 'Sphinx', 'Gryphon', 'Pegasus', 'Mirage'];
const BG_TITLES = ['Бай', 'Чичо', 'Кака', 'Бате', 'Леля', 'Дядо', 'Батко'];
const BG_NOUNS = ['Майстора', 'Шефа', 'Царя', 'Професора', 'Капитана', 'Тигъра', 'Вълка', 'Орела', 'Лисицата', 'Звяра', 'Хитреца'];
const GAME_WORDS = {
    chess: ['Gambit', 'Rook', 'Bishop', 'Pawn', 'Knight', 'Checkmate', 'Castle', 'Endgame', 'Blitz', 'Sicilian', 'Zugzwang',
        'Fianchetto', 'Mat', 'Гамбит', 'Топа', 'Офицер', 'Пешката', 'Мат', 'Шахмат', 'Рокадата'],
    belot: ['Belot', 'Kapo', 'Valeto', 'Devetka', 'Asa', 'Kontra', 'Rekontra', 'Terca', 'Kvinta', 'Белот', 'Капо', 'Валето',
        'Деветката', 'Контра', 'Терца', 'Асото', 'Кента'],
    tabla: ['Tabla', 'Zar', 'Dyushes', 'Shesh', 'Gyulbara', 'Табла', 'Зар', 'Дюшеш', 'Шешбеш', 'Гюлбара', 'Плакото'],
    santase: ['Santase', 'Sixty6', 'Dvayset', 'Chetirdeset', 'Сантасе', 'Двайсет', 'Четирсет', 'Затворено'],
};

const year = (random) => String(Math.floor(between(random, 60, 110)) % 100).padStart(2, '0');
const digits = (random, n) => String(Math.floor(random() * 10 ** n)).padStart(n, '0');
const lower = (text, random, share) => (random() < share ? text.toLowerCase() : text);

/** A username as people make them: names, nicknames, cities, game words, gamer tags; Cyrillic and Latin. */
export function makeName(random, favourite = 'chess') {
    const shapes = {
        nickYear: () => pick(random, LATIN_NICKS) + '_' + year(random), // Gogata_83
        nickDigits: () => lower(pick(random, LATIN_NICKS), random, 0.5) + year(random), // mitaka91
        adjNoun: () => pick(random, ADJECTIVES) + '_' + pick(random, NOUNS), // Super_Player
        adjNounJoined: () => pick(random, ADJECTIVES) + pick(random, NOUNS) + (random() < 0.4 ? digits(random, random() < 0.5 ? 2 : 3) : ''),
        bgNick: () => pick(random, BG_NICKS) + (random() < 0.6 ? '_' : '') + year(random), // Гошо_77
        bgFirstCity: () => pick(random, random() < 0.55 ? BG_MEN : BG_WOMEN) + '_' + pick(random, BG_CITIES), // Мария_Варна
        bgFirstYear: () => pick(random, random() < 0.55 ? BG_MEN : BG_WOMEN) + year(random), // Елена84
        bgTitle: () => pick(random, BG_TITLES) + '_' + pick(random, BG_NICKS), // Бай_Пешо
        bgNoun: () => pick(random, BG_NOUNS) + (random() < 0.5 ? '_' + pick(random, BG_CITIES) : digits(random, 2)), // Царя_Русе
        cityNoun: () => pick(random, CITIES) + (random() < 0.5 ? '_' : '') + pick(random, NOUNS), // Varna_Boss
        cityYear: () => lower(pick(random, CITIES), random, 0.4) + year(random), // plovdiv74
        gameWord: () => {
            const word = pick(random, GAME_WORDS[favourite] ?? GAME_WORDS.chess);
            const cyrillic = /\p{Script=Cyrillic}/u.test(word);
            return random() < 0.5
                ? word + '_' + (cyrillic ? pick(random, BG_NOUNS) : pick(random, [...NOUNS, ...LATIN_NICKS]))
                : (cyrillic ? pick(random, BG_NICKS) : pick(random, LATIN_NICKS)) + '_' + word;
        },
        gamer: () => 'xX_' + pick(random, [...NOUNS, ...ALONE]) + '_Xx', // xX_Ghost_Xx
        alone: () => pick(random, ALONE) + (random() < 0.7 ? digits(random, random() < 0.6 ? 2 : 3) : ''),
        surname: () => (random() < 0.5 ? pick(random, 'abdegiklmnprstvyz') + '_' : '') + pick(random, SURNAMES) + (random() < 0.5 ? 'a' : '') + (random() < 0.6 ? year(random) : ''),
        the: () => (random() < 0.5 ? 'The_' : 'Mr_') + pick(random, [...NOUNS, ...LATIN_NICKS]),
    };
    const kind = weighted(random, {
        nickYear: 10, nickDigits: 8, adjNoun: 7, adjNounJoined: 6, bgNick: 9, bgFirstCity: 5, bgFirstYear: 6, bgTitle: 4,
        bgNoun: 4, cityNoun: 5, cityYear: 4, gameWord: 7, gamer: 2, alone: 5, surname: 7, the: 3,
    });
    return shapes[kind]();
}

// ---- personas --------------------------------------------------------------------------------------------------------

/** When in the day a persona likes to play (Sofia time). */
export const CHRONOTYPES = { evening: 0.4, afternoon: 0.15, midday: 0.1, morning: 0.12, night: 0.13, any: 0.1 };

/** The rating a persona of this skill (0–1) has at a game. Chess spans a club's range; card and board games a narrower one. */
export function ratingFor(game, skill) {
    return game === 'chess' ? 750 + skill * 1250 : 900 + skill * 900;
}

/** The persona's games: the favourite first, 2 or 3 in all, at least one of CORE_GAMES; weights add up to 1. */
function chooseGames(random) {
    const favourite = weighted(random, PERSONA_GAMES);
    const count = random() < 0.6 ? 2 : 3;
    const chosen = [favourite];
    while (chosen.length < count) {
        const rest = Object.fromEntries(Object.entries(PERSONA_GAMES).filter(([id]) => !chosen.includes(id)));
        chosen.push(weighted(random, rest));
    }
    if (!chosen.some((id) => CORE_GAMES.includes(id))) chosen[chosen.length - 1] = pick(random, CORE_GAMES);
    const top = between(random, 0.55, 0.8);
    const others = chosen.slice(1).map(() => 0.2 + random());
    const sum = others.reduce((a, b) => a + b, 0);
    return chosen.map((id, i) => ({ id, weight: i === 0 ? top : ((1 - top) * others[i - 1]) / sum }));
}

/**
 * Persona number `index` of the crowd made from `seed` (without a name: `makeName` picks one, the store keeps it unique).
 * Skills: one talent per persona, moved up or down per game, a little better at the favourite.
 */
export function makePersona(seed, index) {
    const random = seeded(seed + ':' + index);
    const games = chooseGames(random);
    const talent = clamp(normal(random, 0.5, 0.2), 0.03, 0.97);
    for (const [i, game] of games.entries()) {
        game.skill = Math.round(clamp(talent + normal(random, 0, 0.17) + (i === 0 ? 0.07 : -0.03), 0.02, 0.98) * 100) / 100;
        game.rating = Math.round(ratingFor(game.id, game.skill) + normal(random, 0, 45));
        // Games already played: many at the favourite, fewer elsewhere (log-uniform).
        game.played = Math.round(Math.exp(between(random, Math.log(i === 0 ? 120 : 15), Math.log(i === 0 ? 2500 : 600))));
    }
    return {
        key: 'p' + String(index).padStart(4, '0'),
        games,
        // How long it thinks (×), how often it moves at once, its longest think (ms, 15–20 s).
        pace: Math.round(clamp(Math.exp(normal(random, 0, 0.28)), 0.55, 1.7) * 100) / 100,
        instant: Math.round(between(random, 0.04, 0.18) * 100) / 100,
        maxThink: Math.round(between(random, 15000, 20000) / 100) * 100,
        // A day: 1–4 hours in 1–3 sittings, mostly at its time of day.
        minutes: Math.round(between(random, 60, 240)),
        sessions: Number(weighted(random, { 1: 0.35, 2: 0.45, 3: 0.2 })),
        chrono: weighted(random, CHRONOTYPES),
        // At the table: another game with the same opponent, resigning lost games, agreeing to draws.
        rematch: Math.round(between(random, 0.25, 0.85) * 100) / 100,
        resign: Math.round(between(random, 0.15, 0.9) * 100) / 100,
        draws: Math.round(between(random, 0.3, 1) * 100) / 100,
        // How long ago the account was made (days).
        age: Math.round(Math.exp(between(random, Math.log(5), Math.log(900)))),
    };
}

/** The persona's game, or undefined if it does not play it. */
export const gameOf = (persona, game) => persona.games.find((g) => g.id === game);

/**
 * A free name for a persona: tries the generator until `free(name)` (not taken by anyone, a valid lobby name); `attempt`
 * makes another choice for the same persona after a name turned out taken.
 */
export function nameFor(seed, persona, free, attempt = 0) {
    const random = seeded(seed + ':' + persona.key + ':name:' + attempt);
    for (let i = 0; i < 200; i++) {
        const name = makeName(random, persona.games[0].id).normalize('NFC');
        if (NAME_RULE.test(name) && free(name)) return name;
    }
    throw Error('No free name for ' + persona.key);
}
