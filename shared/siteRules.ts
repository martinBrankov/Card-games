/**
 * The global limits of the platform (the backoffice's „Глобални настройки“): which games and lobby categories each
 * operator may have. Every game and category is on for all operators unless its rule says otherwise; a rule has a value
 * for all and exceptions for single operators. An operator's own lobby (its games, categories, banners, spotlight)
 * never shows what the global limits switch off for it, and the platform does not launch such a game for it.
 * Shared by the backoffice (shows, edits), the platform's server (serves the operator's lobby, refuses launches) and
 * the tests.
 */

/** A switch for all operators with exceptions for single operators. */
export interface Availability {
    all: boolean;
    /** Operator id → its own value instead of `all`. */
    operators: Record<string, boolean>;
}

/** The global limits: by game id and by lobby category id. */
export interface SiteRules {
    games: Record<string, Availability>;
    categories: Record<string, Availability>;
}

/** What the limits need of a lobby configuration (lobby/data/lobby.json and an operator's own). */
export interface RuleLobby {
    categories: { id: string; name?: string; hidden?: boolean; rest?: boolean; games: { id: string; hidden?: boolean }[] }[];
    spotlight?: { games?: string[] };
}

const ID = /^[a-z0-9][a-z0-9_-]{0,47}$/i;
const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

export function emptyRules(): SiteRules {
    return { games: {}, categories: {} };
}

function availability(input: unknown): Availability | null {
    if (!isObject(input)) return null;
    const operators: Record<string, boolean> = {};
    if (isObject(input.operators)) {
        for (const [id, on] of Object.entries(input.operators)) if (ID.test(id) && typeof on === 'boolean') operators[id] = on;
    }
    return { all: typeof input.all === 'boolean' ? input.all : true, operators };
}

/** Reads untrusted JSON into clean limits; never throws. Rules equal to the default (on for all, no exceptions) are dropped. */
export function parseRules(input: unknown): SiteRules {
    const rules = emptyRules();
    const source = isObject(input) ? input : {};
    for (const kind of ['games', 'categories'] as const) {
        const list = isObject(source[kind]) ? source[kind] : {};
        for (const [id, value] of Object.entries(list)) {
            const rule = availability(value);
            if (ID.test(id) && rule && (!rule.all || Object.keys(rule.operators).length)) rules[kind][id] = rule;
        }
    }
    return rules;
}

/** The value of a rule for one operator (no rule: on). */
export function availableFor(rule: Availability | undefined, operator: string): boolean {
    if (!rule) return true;
    return Object.hasOwn(rule.operators, operator) ? rule.operators[operator] : rule.all;
}

/**
 * Game id → its category in the template lobby (the global one): the category limits follow the game wherever an
 * operator puts it. Games the lobby does not list belong to its `rest` category.
 */
export function categoryMap(template: RuleLobby, games: readonly string[] = []): Record<string, string> {
    const map: Record<string, string> = {};
    for (const category of template.categories) for (const game of category.games) map[game.id] ??= category.id;
    const rest = template.categories.find((c) => c.rest) ?? template.categories.at(-1);
    if (rest) for (const id of games) map[id] ??= rest.id;
    return map;
}

/** True if `operator` may have `game` (its own rule and the rule of its category in the template). */
export function gameAllowed(rules: SiteRules, operator: string, game: string, categoryOf: Record<string, string>): boolean {
    const category = categoryOf[game];
    return availableFor(rules.games[game], operator) && (category === undefined || availableFor(rules.categories[category], operator));
}

/** True if `operator` may have the lobby category `category`. */
export function categoryAllowed(rules: SiteRules, operator: string, category: string): boolean {
    return availableFor(rules.categories[category], operator);
}

/** The games of the catalog that the limits switch off for `operator`. */
export function bannedGames(rules: SiteRules, operator: string, games: readonly string[], categoryOf: Record<string, string>): string[] {
    return games.filter((id) => !gameAllowed(rules, operator, id, categoryOf));
}

/**
 * An operator's lobby as its players get it: its own configuration with the games and categories the limits switch
 * off for it hidden (also out of the spotlight). A catalog game that the configuration does not list would appear in
 * its `rest` category by itself, so a switched-off one is added there, hidden. The configuration itself is not changed.
 */
export function operatorView<T extends RuleLobby>(lobby: T, rules: SiteRules, operator: string, categoryOf: Record<string, string>,
    catalog: readonly string[] = []): T {
    const view = structuredClone(lobby);
    const listed = new Set(view.categories.flatMap((category) => category.games.map((game) => game.id)));
    const rest = view.categories.find((category) => category.rest) ?? view.categories.at(-1);
    for (const id of catalog) if (!listed.has(id) && !gameAllowed(rules, operator, id, categoryOf)) rest?.games.push({ id, hidden: true });
    for (const category of view.categories) {
        if (!categoryAllowed(rules, operator, category.id)) category.hidden = true;
        for (const game of category.games) if (!gameAllowed(rules, operator, game.id, categoryOf)) game.hidden = true;
    }
    if (view.spotlight?.games) view.spotlight = { ...view.spotlight, games: view.spotlight.games.filter((id) => gameAllowed(rules, operator, id, categoryOf)) };
    return view;
}

// Only move entries that are still in their former default category. A later backoffice save
// keeps the revision, so an explicit operator move (even back to the old category) wins.
const categoryMoves = [
    ['bulls-cows', 'board', 'puzzles'],
    ['forest-sprint', 'physics', 'adventures'],
    ['wild', 'physics', 'adventures'],
    ['tank-guard', 'physics', 'adventures'],
    ['snake', 'physics', 'more'],
    ['runner', 'physics', 'more'],
    ['space-shooter', 'physics', 'more'],
    ['laurel-pass', 'more', 'build'],
    ['snooker', 'more', 'physics'],
    ['sky-bridges', 'more', 'adventures'],
] as const;

export function currentCategories<T extends RuleLobby & { categoryRevision?: number }>(config: T): T {
    if ((config.categoryRevision ?? 0) >= 1) return config;
    const categories = config.categories.map(c => ({ ...c, games: [...c.games] }));
    for (const [id, from, to] of categoryMoves) {
        const source = categories.find(c => c.id === from);
        const target = categories.find(c => c.id === to);
        if (!source || !target || target.games.some(g => g.id === id)) continue;
        const index = source.games.findIndex(g => g.id === id);
        if (index < 0) continue;
        const [game] = source.games.splice(index, 1);
        target.games.push(source.hidden ? { ...game, hidden: true } : game);
    }
    return { ...config, categories, categoryRevision: 1 };
}
