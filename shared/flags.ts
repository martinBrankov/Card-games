/**
 * Feature flags: switch features of the platform on or off for all games and everyone, with explicit values for
 * groups of players, lobby categories and single games (e.g. no ads in the children's games).
 *
 * The data is `shared/flags.json`, edited in the backoffice (`/lobby/backoffice/`, tab „Флагове“) and published
 * with the site as `flags.json`. The same rules run in the browser (`app/src/featureFlags.ts`) and in the Node
 * servers (`server/flags.mjs`), so frontend and backend always agree on who has which feature.
 *
 * Only erasable TypeScript here (no enums, no imports): Node 24 imports this file as it is.
 */

/** What the backoffice shows for a flag, and its value while the data has no entry for it. */
export interface FeatureInfo {
    /** Name in the backoffice (Bulgarian). */
    name: string;
    /** What the flag switches, for the backoffice. */
    description: string;
    /** Value for everyone while flags.json has no entry for the flag (a new flag, an unreadable file). */
    default: boolean;
}

/**
 * Every flag the code reads. A new flag: add it here, then read it with `features.<id>` in a page
 * (`loadFeatures`) or `flags.isOn('<id>', player)` in a server (`readFlags`); the backoffice lists it by itself.
 */
export const FEATURES = {
    multiplayer: {
        name: 'Мултиплеър',
        description: 'Онлайн маси, автоматично търсене и покани. При изключване играта започва с бот.',
        default: true,
    },
    ads: {
        name: 'Google реклами',
        description: 'Реклама на цял екран преди игра и при „Нова игра“ (play.html) и рекламите в лобито. Спряна = нищо не се зарежда от Google.',
        default: true,
    },
    coins: {
        name: 'Gamuko Coins',
        description: 'Монети за гледана реклама, с които се взимат визии, игра без реклами и подсказки. Докато е спрян, подсказките са безплатни.',
        default: false,
    },
} satisfies Record<string, FeatureInfo>;

export type FeatureId = keyof typeof FEATURES;
/** The value of every flag for one player. */
export type Features = Record<FeatureId, boolean>;
export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];

/**
 * A flag's state: `all` for every game and everyone; explicit values for groups of players, lobby categories and games.
 * A game's own value replaces its category's.
 */
export interface FlagRule {
    all: boolean;
    /** Group id → value for its members. A group not listed follows `all`. */
    groups: Record<string, boolean>;
    /** Lobby category id (`kids`, `casino` … in lobby/data/lobby.json) → value for its games. */
    categories: Record<string, boolean>;
    /** Game id → value in that game; replaces the value of the game's category. */
    games: Record<string, boolean>;
    /**
     * Only in the global flags (all operators): operator id → the value for everything of that operator, instead of
     * `all`. The global flags are the outer limit: what they switch off for an operator its own flags cannot switch on.
     */
    operators?: Record<string, boolean>;
}

/** A named list of players: lobby usernames, letter case does not matter. */
export interface UserGroup {
    name: string;
    members: string[];
}

/**
 * The skins of the games: the Emerald table in black and gold (every game's default; its id is the old name), glass controls, the classic gold ones.
 * Chosen in the backoffice („Скинове“), for all games, a lobby category or a single game.
 */
export const SKINS = { emerald: 'Оникс', glass: 'Стъкло', classic: 'Класически' } as const;
export type Skin = keyof typeof SKINS;
export const DEFAULT_SKIN: Skin = 'emerald';

/** The skin of all games, with a category's and a game's own instead of it. */
export interface SkinRule {
    all: Skin;
    categories: Record<string, Skin>;
    games: Record<string, Skin>;
}

/** `shared/flags.json`. */
export interface FlagsConfig {
    /** Flag id → its rule. Ids not in FEATURES are kept (a newer file) but not evaluated. */
    flags: Record<string, FlagRule>;
    /** Group id → group. */
    groups: Record<string, UserGroup>;
    /** The skins of the games; none = the default skin everywhere. An operator's own: the global flags have none. */
    skins?: SkinRule;
    /**
     * Game id → its lobby category, for the category rules. Not edited: added from lobby/data/lobby.json by whoever
     * serves the flags (`withCategories`: the published flags.json, the pages, the servers).
     */
    categoryOf?: Record<string, string>;
    /**
     * Limits that must also allow a flag (an operator's flags carry the global flags as they apply to that operator:
     * `forOperator`). A flag is on only if it is on here and in every extra layer. They use this config's `categoryOf`.
     */
    extra?: FlagsConfig[];
}

/** What `withCategories` needs of lobby/data/lobby.json. */
export interface LobbyCategories {
    categories: { id: string; rest?: boolean; games: { id: string }[] }[];
}

/** Ids of flags and groups: lower-case Latin letters, digits and dashes. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
/** Operator ids of the platform (server/settings). */
export const OPERATOR_PATTERN = /^[a-z0-9][a-z0-9_-]{0,47}$/i;
/** A lobby username (as `lobby/src/model/account.ts` accepts it). */
const MEMBER_PATTERN = /^[\p{L}\p{N}_-]{3,24}$/u;
export const MAX_GROUP_NAME = 32;
export const MAX_MEMBERS = 500;

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** `{ id: true | false }` of untrusted JSON: valid ids (and `keep(id)`) only. */
function switches(input: unknown, keep: (id: string) => boolean = () => true, pattern = ID_PATTERN): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    if (!isObject(input)) return out;
    for (const [id, on] of Object.entries(input)) if (pattern.test(id) && keep(id) && typeof on === 'boolean') out[id] = on;
    return out;
}

export function isSkin(value: unknown): value is Skin {
    return typeof value === 'string' && Object.hasOwn(SKINS, value);
}

/** The skins of untrusted JSON: unknown skins and bad ids are dropped; undefined when only the default is left. */
export function parseSkins(input: unknown): SkinRule | undefined {
    if (!isObject(input)) return undefined;
    const own = (values: unknown) => Object.fromEntries(Object.entries(isObject(values) ? values : {})
        .filter((entry): entry is [string, Skin] => ID_PATTERN.test(entry[0]) && isSkin(entry[1])));
    const rule = { all: isSkin(input.all) ? input.all : DEFAULT_SKIN, categories: own(input.categories), games: own(input.games) };
    const plain = rule.all === DEFAULT_SKIN && !Object.keys(rule.categories).length && !Object.keys(rule.games).length;
    return plain ? undefined : rule;
}

/** The skin of a game: its own, else its category's, else the one for all. */
export function skinFor(config: FlagsConfig, game?: string | null): Skin {
    const { skins, categoryOf } = config;
    if (!skins) return DEFAULT_SKIN;
    if (game && Object.hasOwn(skins.games, game)) return skins.games[game];
    const category = game && categoryOf && Object.hasOwn(categoryOf, game) ? categoryOf[game] : undefined;
    return category !== undefined && Object.hasOwn(skins.categories, category) ? skins.categories[category] : skins.all;
}

/** A username as the lobby keeps it: trimmed, NFC. */
export function memberName(name: string): string {
    return name.trim().normalize('NFC');
}

/** The case-insensitive key of a username – the lobby reserves one profile per key. */
export function memberKey(name: string): string {
    return memberName(name).toLowerCase();
}

/** True for a name that can be a lobby username. */
export function validMember(name: string): boolean {
    return MEMBER_PATTERN.test(memberName(name));
}

/** No flags, no groups: every flag has its default. */
export function emptyFlags(): FlagsConfig {
    return { flags: {}, groups: {} };
}

/**
 * Reads untrusted JSON (the file, a server answer, a draft) into a clean config. Never throws:
 * malformed entries are dropped, members are trimmed and de-duplicated, overrides of unknown groups removed.
 */
export function parseFlags(input: unknown, depth = 0): FlagsConfig {
    const config = emptyFlags();
    const source = isObject(input) ? input : {};
    const groups = isObject(source.groups) ? source.groups : {};
    for (const [id, group] of Object.entries(groups)) {
        if (!ID_PATTERN.test(id) || !isObject(group) || typeof group.name !== 'string') continue;
        const name = group.name.trim().slice(0, MAX_GROUP_NAME);
        if (!name) continue;
        const members: string[] = [];
        const seen = new Set<string>();
        for (const member of Array.isArray(group.members) ? group.members : []) {
            if (typeof member !== 'string' || !validMember(member) || seen.has(memberKey(member))) continue;
            seen.add(memberKey(member));
            members.push(memberName(member));
        }
        config.groups[id] = { name, members: members.slice(0, MAX_MEMBERS) };
    }
    const flags = isObject(source.flags) ? source.flags : {};
    for (const [id, rule] of Object.entries(flags)) {
        if (!ID_PATTERN.test(id) || !isObject(rule)) continue;
        config.flags[id] = {
            all: typeof rule.all === 'boolean' ? rule.all : defaultOf(id),
            groups: switches(rule.groups, (group) => Object.hasOwn(config.groups, group)),
            categories: switches(rule.categories),
            games: switches(rule.games),
        };
        const operators = switches(rule.operators, () => true, OPERATOR_PATTERN);
        if (Object.keys(operators).length) config.flags[id].operators = operators;
    }
    const skins = parseSkins(source.skins);
    if (skins) config.skins = skins;
    if (depth === 0 && Array.isArray(source.extra)) config.extra = source.extra.slice(0, 4).map((layer) => parseFlags(layer, 1));
    if (isObject(source.categoryOf)) {
        const map: Record<string, string> = {};
        for (const [game, category] of Object.entries(source.categoryOf)) {
            if (ID_PATTERN.test(game) && typeof category === 'string' && ID_PATTERN.test(category)) map[game] = category;
        }
        config.categoryOf = map;
    }
    return config;
}

/**
 * The global flags as they apply to one operator: each flag's value for all is the operator's own value if it has one.
 * The result is the `extra` layer of that operator's flags.
 */
export function forOperator(global: FlagsConfig, operator: string): FlagsConfig {
    const flags: Record<string, FlagRule> = {};
    for (const [id, rule] of Object.entries(global.flags)) {
        const { operators, ...rest } = rule;
        flags[id] = { ...rest, all: operators && Object.hasOwn(operators, operator) ? operators[operator] : rule.all };
    }
    return { flags, groups: global.groups };
}

/**
 * The config with `categoryOf` from the lobby: every listed game → its category, and `rest` (the category of
 * games the lobby does not list) for the games of `others`.
 */
export function withCategories(config: FlagsConfig, lobby: LobbyCategories, others: readonly string[] = []): FlagsConfig {
    const map: Record<string, string> = {};
    for (const category of lobby.categories) for (const game of category.games) map[game.id] ??= category.id;
    const rest = lobby.categories.find((c) => c.rest) ?? lobby.categories.at(-1);
    if (rest) for (const id of others) map[id] ??= rest.id;
    return { ...config, categoryOf: map };
}

function defaultOf(id: string): boolean {
    const info = (FEATURES as Record<string, FeatureInfo>)[id];
    return info ? info.default : true;
}

/** Ids of the groups `user` belongs to; none for a guest (null / empty name). */
export function groupsOf(config: FlagsConfig, user?: string | null): string[] {
    if (!user) return [];
    const key = memberKey(user);
    return Object.keys(config.groups).filter((id) => config.groups[id].members.some((m) => memberKey(m) === key));
}

/** The explicit value of a flag in one game: the game's own, else its category's; undefined = none. */
export function gameValue(config: FlagsConfig, rule: FlagRule, game?: string | null): boolean | undefined {
    if (!game) return undefined;
    if (Object.hasOwn(rule.games, game)) return rule.games[game];
    const category = config.categoryOf && Object.hasOwn(config.categoryOf, game) ? config.categoryOf[game] : undefined;
    return category !== undefined && Object.hasOwn(rule.categories, category) ? rule.categories[category] : undefined;
}

/**
 * The value of one flag for a player in `groups`, in `game`: the explicit values that apply (the player's groups,
 * the game or its category) decide, and when they disagree off wins; with none, `all`.
 */
function decide(config: FlagsConfig, id: string, groups: string[], game?: string | null): boolean {
    const rule = Object.hasOwn(config.flags, id) ? config.flags[id] : undefined;
    if (!rule) return defaultOf(id);
    const values = groups.filter((g) => Object.hasOwn(rule.groups, g)).map((g) => rule.groups[g]);
    const inGame = gameValue(config, rule, game);
    if (inGame !== undefined) values.push(inGame);
    if (values.length) return !values.includes(false);
    return rule.all;
}

/**
 * Whether feature `id` is on for `user` (a lobby username; null = a guest) in `game` (null = outside a game).
 * Explicit values – a group the player is in, the game, its lobby category – override the value for all; when they
 * disagree, off wins (a flag exists to switch things off: ads off in children's games stay off for every group).
 */
export function isOn(config: FlagsConfig, id: FeatureId, user?: string | null, game?: string | null): boolean {
    // Each layer with its own groups; the extra layers (the global limits) with the categories of the config.
    // A limit that says nothing of a flag does not limit it (a flag off by default can be tried by one operator).
    return decide(config, id, groupsOf(config, user), game) && (config.extra ?? []).every((layer) => !Object.hasOwn(layer.flags, id) ||
        decide({ ...layer, categoryOf: layer.categoryOf ?? config.categoryOf }, id, groupsOf(layer, user), game));
}

/** Every flag of FEATURES for one player in one game. */
export function featuresFor(config: FlagsConfig, user?: string | null, game?: string | null): Features {
    return Object.fromEntries(FEATURE_IDS.map((id) => [id, isOn(config, id, user, game)])) as Features;
}

/** The known flags of an untrusted answer (`{ ads: false }` from a server); anything else is dropped. */
export function pickFeatures(input: unknown): Partial<Features> {
    if (!isObject(input)) return {};
    return Object.fromEntries(FEATURE_IDS.filter((id) => typeof input[id] === 'boolean').map((id) => [id, input[id]])) as Partial<Features>;
}
