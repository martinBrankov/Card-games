/**
 * Feature flags: switch features of the platform on or off for everyone or for groups of players.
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
    ads: {
        name: 'Google реклами',
        description: 'Реклама на цял екран преди игра и при „Нова игра“ (play.html). Спряна = нищо не се зарежда от Google.',
        default: true,
    },
} satisfies Record<string, FeatureInfo>;

export type FeatureId = keyof typeof FEATURES;
/** The value of every flag for one player. */
export type Features = Record<FeatureId, boolean>;
export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];

/** A flag's state: `all` for everyone; `groups` overrides it for the members of those groups. */
export interface FlagRule {
    all: boolean;
    /** Group id → value for its members. A group not listed follows `all`. */
    groups: Record<string, boolean>;
}

/** A named list of players: lobby usernames, letter case does not matter. */
export interface UserGroup {
    name: string;
    members: string[];
}

/** `shared/flags.json`. */
export interface FlagsConfig {
    /** Flag id → its rule. Ids not in FEATURES are kept (a newer file) but not evaluated. */
    flags: Record<string, FlagRule>;
    /** Group id → group. */
    groups: Record<string, UserGroup>;
}

/** Ids of flags and groups: lower-case Latin letters, digits and dashes. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
/** A lobby username (as `lobby/src/model/account.ts` accepts it). */
const MEMBER_PATTERN = /^[\p{L}\p{N}_-]{3,24}$/u;
export const MAX_GROUP_NAME = 32;
export const MAX_MEMBERS = 500;

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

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
export function parseFlags(input: unknown): FlagsConfig {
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
        const overrides: Record<string, boolean> = {};
        const given = isObject(rule.groups) ? rule.groups : {};
        for (const [group, on] of Object.entries(given)) {
            if (Object.hasOwn(config.groups, group) && typeof on === 'boolean') overrides[group] = on;
        }
        config.flags[id] = { all: typeof rule.all === 'boolean' ? rule.all : defaultOf(id), groups: overrides };
    }
    return config;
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

/** The value of one flag for a player in `groups`: an override of one of them, else `all`; when they disagree, off wins. */
function decide(config: FlagsConfig, id: string, groups: string[]): boolean {
    const rule = Object.hasOwn(config.flags, id) ? config.flags[id] : undefined;
    if (!rule) return defaultOf(id);
    const values = groups.filter((g) => Object.hasOwn(rule.groups, g)).map((g) => rule.groups[g]);
    if (values.length) return !values.includes(false);
    return rule.all;
}

/**
 * Whether feature `id` is on for `user` (a lobby username; null = a guest). A group the player is in
 * overrides the value for everyone; when the player's groups disagree, off wins – a flag exists to switch things off.
 */
export function isOn(config: FlagsConfig, id: FeatureId, user?: string | null): boolean {
    return decide(config, id, groupsOf(config, user));
}

/** Every flag of FEATURES for one player. */
export function featuresFor(config: FlagsConfig, user?: string | null): Features {
    const groups = groupsOf(config, user);
    return Object.fromEntries(FEATURE_IDS.map((id) => [id, decide(config, id, groups)])) as Features;
}

/** The known flags of an untrusted answer (`{ ads: false }` from a server); anything else is dropped. */
export function pickFeatures(input: unknown): Partial<Features> {
    if (!isObject(input)) return {};
    return Object.fromEntries(FEATURE_IDS.filter((id) => typeof input[id] === 'boolean').map((id) => [id, input[id]])) as Partial<Features>;
}
