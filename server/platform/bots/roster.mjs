// The crowd of personas (personas.mjs) at run time, kept by the bots' service: who is online now (schedule.mjs), in
// which game, who sits at a table – one table at a time, like a person (Martin: „един такъв бот не може да участва
// едновременно в няколко игри“) – and everyone's ratings (rating.mjs), people's too. While online and not seated with
// a person, personas play each other in the background (not move by move: a result by their true strength after a
// game's usual length), so their ratings and game counts move like anyone's and some of them are busy; a few stay free
// in every game that has a server, for the people who come.
import { randomUUID } from 'node:crypto';
import { CORE_GAMES, between, gameOf, makePersona, nameFor, nameKey, normal, ratingFor, weighted } from './personas.mjs';
import { planDay, sittingAt } from './schedule.mjs';
import { rate, START } from './rating.mjs';
import { SlowDown } from './accounts.mjs';

/** A seat a game server holds a persona for; renewed with every move. */
const LEASE_MS = 15 * 60_000;
const FLUSH_MS = 30_000;
/** How long the background games last (ms) and how many sit at a table. */
const LENGTH = { chess: [150_000, 600_000], belot: [600_000, 1_500_000], tabla: [240_000, 720_000], santase: [300_000, 720_000] };
const TABLE = { chess: 2, belot: 4, tabla: 2, santase: 2 };
/** A person counts as online this long after their last game event. */
const ACTIVE_MS = 10 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 50;

/** Free personas kept for people in a game with a server: enough for two people alone at a table, or a third of those online in it. */
const spare = (game, online) => Math.max(TABLE[game] === 4 ? 6 : 3, Math.ceil(online * 0.3));

/** A rating row from scratch. */
const fresh = (rating = START) => ({ rating, games: 0, wins: 0, draws: 0, losses: 0, leaves: 0, drops: 0 });
/** What the other players see before a game. */
const recordOf = ({ rating, wins, losses, leaves = 0, drops = 0 } = fresh()) => ({ rating, wins, losses, leaves, drops });

export class Roster {
    /**
     * `store`: players-store.mjs; `count` personas made from `seed`; at least `floor` of them online at any moment;
     * `live`: games with a server here (people can come); `operator`: the site's own (its players keep their account
     * id); `accounts(name)`: makes a persona's account (bots/accounts.mjs) – without it, ids are made here.
     */
    constructor({ store, seed = 'gamuko', count = 500, floor = 40, live = ['chess', 'belot'], operator = 'gamuko', accounts = null,
        now = Date.now, random = Math.random, log = console }) {
        Object.assign(this, { store, seed, count, floor, live, operator, accounts, now, random, log });
        /** id → { id, name, persona, ratings, online, game, until, busy } */
        this.bots = new Map();
        /** People seen lately: id → { id, name, game, at } */
        this.people = new Map();
        this.dirty = new Set();
        this.flushed = 0;
        this.today = null;
    }

    async start() {
        for (const row of await this.store.bots()) this.add(row);
        this.plan();
        this.making = this.make().catch((error) => this.log.error('personas', error.message));
    }

    add(row) {
        const ratings = { ...row.ratings };
        for (const game of row.profile.games) ratings[game.id] ??= fresh(game.rating);
        this.bots.set(row.id, { id: row.id, name: row.name, persona: row.profile, ratings, online: false, game: null, until: 0, busy: null });
    }

    /** Today's plan for the personas there are. */
    plan() {
        this.today = planDay([...this.bots.values()].map((b) => b.persona), this.now(), { floor: this.floor });
    }

    /** Makes the personas that are not there yet (their accounts one by one); the plan grows with them. */
    async make() {
        const keys = new Set([...this.bots.values()].map((b) => b.persona.key));
        const names = new Set([...this.bots.values()].map((b) => nameKey(b.name)));
        let made = 0;
        for (let index = 0; index < this.count; index++) {
            const persona = makePersona(this.seed, index);
            if (keys.has(persona.key)) continue;
            for (let attempt = 0; ; attempt++) {
                const name = nameFor(this.seed, persona, (n) => !names.has(nameKey(n)), attempt);
                names.add(nameKey(name));
                if (!(await this.store.nameFree(nameKey(name)))) continue;
                let id = randomUUID();
                if (this.accounts) {
                    const account = await this.createAccount(name);
                    if (account.taken) continue;
                    id = account.id;
                }
                await this.store.insert({ id, operator: this.operator, external: id, name, nameKey: nameKey(name), bot: true, profile: persona,
                    createdAt: new Date(this.now() - persona.age * 86_400_000).toISOString() });
                if (this.accounts) await this.store.markAccounts([id]);
                const ratings = Object.fromEntries(persona.games.map((g) => [g.id, this.history(g)]));
                await this.store.saveRatings(Object.entries(ratings).map(([game, r]) => ({ player: id, game, ...r })));
                this.add({ id, name, profile: persona, ratings });
                break;
            }
            if (++made % 25 === 0) this.plan();
        }
        if (made) this.plan();
        if (made) this.log.log('personas: ' + made + ' made, ' + this.bots.size + ' in all');
    }

    /**
     * An account, waiting as long as Supabase asks. If sign-ups keep failing (not „too many“: switched off, refused),
     * the rest of the personas get ids made here, so the crowd is there anyway.
     */
    async createAccount(name) {
        const sleep = (ms) => new Promise((done) => setTimeout(done, ms).unref?.());
        for (let failures = 0; ; ) {
            try {
                const account = await this.accounts(name);
                await sleep(12_000); // ~25 sign-ups in 5 minutes
                return account;
            } catch (error) {
                this.log.error('persona account', error.message);
                if (error instanceof SlowDown) {
                    await sleep(error.wait);
                    continue;
                }
                if (++failures >= 3) {
                    this.log.error('persona accounts: sign-ups fail, the remaining personas get local ids');
                    this.accounts = null;
                    return { id: randomUUID() };
                }
                await sleep(60_000);
            }
        }
    }

    /** The record a persona arrives with at a game: the games it played before, won by its skill. */
    history(game) {
        const won = Math.round(game.played * (0.3 + game.skill * 0.35));
        const drawn = Math.round(game.played * (game.id === 'chess' ? 0.08 : 0));
        return { rating: game.rating, games: game.played, wins: won, draws: drawn, losses: Math.max(0, game.played - won - drawn) };
    }

    /** One of the persona's games for a sitting, the favourite most often. */
    chooseGame(bot) {
        return weighted(this.random, Object.fromEntries(bot.persona.games.map((g) => [g.id, g.weight])));
    }

    // ---- time passes ---------------------------------------------------------------------------------------------

    /** Presence, the background games and saving: call every few seconds. */
    tick() {
        const now = this.now();
        if (!this.today || now >= this.today.day.end) this.plan();
        for (const bot of this.bots.values()) {
            const sitting = sittingAt(this.today, bot.persona.key, now);
            if (sitting) {
                if (!bot.online) bot.game = this.chooseGame(bot);
                bot.online = true;
                bot.until = sitting[1];
            }
            // A seat nobody renewed: its game server is gone.
            if (bot.busy?.kind === 'person' && bot.busy.lease < now) this.free(bot);
            if (bot.busy?.kind === 'crowd' && bot.busy.until <= now) this.finishCrowdGame(bot.busy.match);
            // Out of its sitting: it goes once its game is over.
            if (!sitting && bot.online && !bot.busy) {
                bot.online = false;
                bot.game = null;
            }
        }
        this.startCrowdGames(now);
        for (const [id, person] of this.people) if (now - person.at > ACTIVE_MS) this.people.delete(id);
        if (now - this.flushed >= FLUSH_MS) void this.flush();
    }

    /** Free personas online in each game sit down with each other, a few at a time, keeping some free for people. */
    startCrowdGames(now) {
        const byGame = new Map();
        for (const bot of this.bots.values()) {
            if (!bot.online || !bot.game) continue;
            const entry = byGame.get(bot.game) ?? { online: 0, free: [] };
            entry.online++;
            if (!bot.busy) entry.free.push(bot);
            byGame.set(bot.game, entry);
        }
        for (const [game, { online, free }] of byGame) {
            const keep = this.live.includes(game) ? spare(game, online) : 0;
            const size = TABLE[game] ?? 2;
            const players = free
                .map((bot) => ({ bot, order: bot.ratings[game]?.rating + normal(this.random, 0, 120) }))
                .sort((a, b) => a.order - b.order)
                .map((x) => x.bot);
            let available = players.length - keep;
            for (let i = 0; available >= size && i + size <= players.length; i += size) {
                if (this.random() > 0.3) continue; // not all at once
                const table = players.slice(i, i + size);
                const [low, high] = LENGTH[game] ?? [300_000, 600_000];
                const match = { game, players: table, until: now + between(this.random, low, high) };
                for (const bot of table) bot.busy = { kind: 'crowd', match, until: match.until };
                available -= size;
            }
        }
    }

    /** A background game ends: the result by the players' true strength (their skill), ratings as for anyone. */
    finishCrowdGame(match) {
        const { game, players } = match;
        const strength = (bot) => ratingFor(game, gameOf(bot.persona, game)?.skill ?? 0.5);
        const sides = players.length === 4 ? [[players[0], players[2]], [players[1], players[3]]] : [[players[0]], [players[1]]];
        const [a, b] = sides.map((side) => side.reduce((sum, bot) => sum + strength(bot), 0) / side.length);
        const odds = 1 / (1 + 10 ** ((b - a) / 400));
        const score = game === 'chess' && this.random() < 0.1 ? 0.5 : this.random() < odds ? 1 : 0;
        this.apply(game, sides.map((side) => side.map((bot) => ({ bot, entry: (bot.ratings[game] ??= fresh()) }))), score);
        for (const bot of players) {
            bot.busy = null;
            if (bot.online && this.random() < 0.2) bot.game = this.chooseGame(bot);
        }
    }

    /** Applies a result to the players' rating rows (people saved at once, personas with the next flush). */
    apply(game, sides, score) {
        const changes = rate(sides.map((side) => side.map((p) => p.entry)), score);
        sides.forEach((side, i) => {
            const result = i === 0 ? score : 1 - score;
            side.forEach((p, j) => {
                p.entry.rating += changes[i][j];
                p.entry.games++;
                if (result === 1) p.entry.wins++;
                else if (result === 0) p.entry.losses++;
                else p.entry.draws++;
                if (p.bot) this.dirty.add(p.bot.id + '\n' + game);
            });
        });
        return changes;
    }

    async flush() {
        this.flushed = this.now();
        const rows = [...this.dirty].map((key) => {
            const [id, game] = key.split('\n');
            return { player: id, game, ...this.bots.get(id).ratings[game] };
        });
        this.dirty.clear();
        if (!rows.length) return;
        await this.store.saveRatings(rows).catch((error) => {
            this.log.error('save ratings', error.message);
            for (const r of rows) this.dirty.add(r.player + '\n' + r.game);
        });
    }

    // ---- the game servers --------------------------------------------------------------------------------------

    /**
     * `count` free personas online for people waiting at a table of `game` (rated near `rating`), or none if there are
     * not that many. Chess and Belot get those who play them; any other game prefers those who do, else anybody.
     * `avoid`: ids that are not wanted now. They are seated: no other table gets them until `release`.
     */
    seat(game, count = 1, rating = START, avoid = []) {
        const now = this.now();
        const own = CORE_GAMES.includes(game);
        const candidates = [...this.bots.values()].filter(
            (bot) => bot.online && !bot.busy && !avoid.includes(bot.id) && bot.until - now > 90_000 && (!own || gameOf(bot.persona, game)),
        );
        if (candidates.length < count) return [];
        const chosen = [];
        for (let n = 0; n < count; n++) {
            const weights = candidates.map((bot) => {
                if (chosen.includes(bot)) return 0;
                const like = bot.game === game ? 3 : 0.2 + (gameOf(bot.persona, game)?.weight ?? 0);
                return like * Math.exp(-Math.abs((bot.ratings[game]?.rating ?? START) - rating) / 180);
            });
            const pickIndex = Number(weighted(this.random, Object.fromEntries(weights.map((w, i) => [i, w]))));
            chosen.push(candidates[pickIndex]);
        }
        for (const bot of chosen) {
            bot.busy = { kind: 'person', game, lease: now + LEASE_MS };
            bot.game = game;
        }
        return chosen.map((bot) => ({ id: bot.id, name: bot.name, rating: bot.ratings[game]?.rating ?? START, record: recordOf(bot.ratings[game]) }));
    }

    /** The persona left its table. */
    release(id) {
        const bot = this.bots.get(id);
        if (bot?.busy?.kind === 'person') this.free(bot);
    }

    /** Up from the table; after a game that is not in its profile it goes back to one of its own. */
    free(bot) {
        bot.busy = null;
        if (!gameOf(bot.persona, bot.game)) bot.game = this.chooseGame(bot);
    }

    /** The persona still sits at a table (a move, or a game server that outlived a restart of this service). */
    touch(id, game) {
        const bot = this.bots.get(id);
        if (!bot) return;
        bot.busy = { kind: 'person', game: game ?? bot.game, lease: this.now() + LEASE_MS };
        bot.online = true;
        bot.game = game ?? bot.game;
    }

    /** Does the persona play another game with the same opponent? Not when its sitting is about to end. */
    rematch(id) {
        const bot = this.bots.get(id);
        return !!bot && bot.until - this.now() > 4 * 60_000 && this.random() < bot.persona.rematch;
    }

    persona(id) {
        return this.bots.get(id)?.persona ?? null;
    }

    /**
     * A person at a game: their player row (made on their first game; the site's players keep their account id) and
     * rating there.
     */
    async player({ operator, external, name, game }) {
        let row = await this.store.find(operator, external);
        if (!row) {
            const id = operator === this.operator && UUID.test(external) ? external.toLowerCase() : randomUUID();
            await this.store.insert({ id, operator, external, name: name ?? null, nameKey: name ? nameKey(name) : null, bot: false });
            row = await this.store.find(operator, external);
        }
        await this.store.seen(row.id);
        this.people.set(row.id, { id: row.id, name: row.name, game, at: this.now() });
        return { id: row.id, rating: row.ratings[game]?.rating ?? START, record: recordOf(row.ratings[game]), row };
    }

    /** The rating row of a player of a game server: a persona by its id, a person by the operator's own; null: nobody. */
    async entry(game, { operator, player, name }) {
        const bot = operator === '' ? this.bots.get(player) : null;
        if (bot) return { bot, entry: (bot.ratings[game] ??= fresh()) };
        if (operator === '') return null;
        const { row } = await this.player({ operator, external: player, name, game });
        return { row, entry: row.ratings[game] ?? fresh() };
    }

    async saveEntries(game, players) {
        for (const p of players) if (p.bot) this.dirty.add(p.bot.id + '\n' + game);
        await this.store.saveRatings(players.filter((p) => p.row).map((p) => ({ player: p.row.id, game, ...p.entry })));
    }

    /**
     * A game with a result for some of its people: `won`, `lost`, `drew`, and `against` = the opponents of somebody who
     * lost while the others play on. Everybody's games are counted; the ratings move only where both sides are known
     * (`rated`: no guest took part). Returns the new records in the order won, lost, drew. One after another: two
     * results of the same player may not read the same row.
     */
    outcome(game, result) {
        const work = (this.counting ?? Promise.resolve()).then(() => this.settle(game, result));
        this.counting = work.catch(() => undefined);
        return work;
    }

    async settle(game, { won, lost, drew, against = [], rated = true }) {
        const read = async (list) => Promise.all(list.map((p) => this.entry(game, p)));
        const [winners, losers, equal, rivals] = [await read(won), await read(lost), await read(drew), await read(against)];
        const entries = (list) => list.filter(Boolean).map((p) => p.entry);
        const whole = (...lists) => rated && lists.every((list) => list.length && list.every(Boolean));
        const move = (list, changes) => list.forEach((p, i) => (p.entry.rating += changes[i]));
        if (whole(winners, losers)) {
            const [up, down] = rate([entries(winners), entries(losers)], 1);
            move(winners, up);
            move(losers, down);
        } else if (whole(losers, rivals)) move(losers, rate([entries(losers), entries(rivals)], 0)[0]);
        else if (equal.length === 2 && whole(equal)) {
            const [[a], [b]] = rate(equal.map((p) => [p.entry]), 0.5);
            move(equal, [a, b]);
        }
        for (const [list, kind] of [[winners, 'wins'], [losers, 'losses'], [equal, 'draws']])
            for (const p of list.filter(Boolean)) {
                p.entry.games++;
                p.entry[kind]++;
            }
        const all = [...winners, ...losers, ...equal];
        await this.saveEntries(game, all.filter(Boolean));
        const seen = (list) => list.filter(Boolean).map((p) => ({ id: (p.bot ?? p.row).id, name: (p.bot ?? p.row).name, bot: !!p.bot }));
        if (all.some((p) => p?.row)) await this.store.addMatch(game, [seen(winners), seen(losers), seen(equal)], { won: winners.length, lost: losers.length, drew: equal.length });
        return all.map((p) => p && recordOf(p.entry));
    }

    /** Somebody left an unfinished game (`leave`) or lost the connection during it (`drop`). */
    quit(game, player, how) {
        const work = (this.counting ?? Promise.resolve()).then(async () => {
            const p = await this.entry(game, player);
            if (!p) return null;
            p.entry[how === 'drop' ? 'drops' : 'leaves'] = (p.entry[how === 'drop' ? 'drops' : 'leaves'] ?? 0) + 1;
            await this.saveEntries(game, [p]);
            return recordOf(p.entry);
        });
        this.counting = work.catch(() => undefined);
        return work;
    }

    // ---- the backoffice ------------------------------------------------------------------------------------------

    /** A persona as the main admins see it. */
    botView(bot) {
        return {
            id: bot.id, name: bot.name, bot: true, online: bot.online, game: bot.online ? bot.game : null,
            busy: bot.busy ? (bot.busy.kind === 'person' ? 'person' : 'crowd') : null, ratings: bot.ratings,
            games: bot.persona.games.map(({ id, weight, skill }) => ({ id, weight: Math.round(weight * 100), skill })),
            sittings: this.today?.sittings.get(bot.persona.key) ?? [], chrono: bot.persona.chrono,
        };
    }

    /** The list of the backoffice: `filter` all | bots | people | online, a name `query`, a page. */
    async list({ filter = 'all', query = '', page = 0 } = {}) {
        const q = query.trim().normalize('NFC').toLowerCase();
        const match = (name) => !q || (name ?? '').toLowerCase().includes(q);
        const offset = page * PAGE;
        let total, rows;
        if (filter === 'bots' || filter === 'online') {
            const bots = [...this.bots.values()].filter((b) => match(b.name) && (filter === 'bots' || b.online)).map((b) => this.botView(b));
            const people = filter === 'online'
                ? [...this.people.values()].filter((p) => match(p.name)).map((p) => ({ id: p.id, name: p.name, bot: false, online: true, game: p.game }))
                : [];
            const all = [...people, ...bots].sort((a, b) => Number(b.online) - Number(a.online) || String(a.name).localeCompare(String(b.name)));
            total = all.length;
            rows = all.slice(offset, offset + PAGE);
            if (filter === 'online' && people.length) {
                const stored = await this.store.list({ ids: rows.filter((r) => !r.bot).map((r) => r.id), limit: PAGE });
                for (const row of rows) if (!row.bot) row.ratings = stored.rows.find((s) => s.id === row.id)?.ratings ?? {};
            }
        } else {
            const result = await this.store.list({ bot: filter === 'people' ? false : null, query: q, offset, limit: PAGE });
            total = result.total;
            rows = result.rows.map((row) => {
                const bot = this.bots.get(row.id);
                if (bot) return this.botView(bot);
                const seen = this.people.get(row.id);
                return { id: row.id, name: row.name, bot: row.bot, operator: row.operator, online: !!seen, game: seen?.game ?? null,
                    ratings: row.ratings, createdAt: row.createdAt, lastSeen: row.lastSeen };
            });
        }
        const bots = [...this.bots.values()];
        const online = bots.filter((b) => b.online);
        const games = {};
        for (const b of online) {
            games[b.game] ??= { online: 0, person: 0, crowd: 0, people: 0 };
            games[b.game].online++;
            if (b.busy) games[b.game][b.busy.kind]++;
        }
        for (const p of this.people.values()) if (p.game) (games[p.game] ??= { online: 0, person: 0, crowd: 0, people: 0 }).people++;
        const { total: humans } = await this.store.list({ bot: false, limit: 0 });
        return {
            stats: {
                bots: bots.length, wanted: this.count, botsOnline: online.length, withPeople: online.filter((b) => b.busy?.kind === 'person').length,
                people: this.people.size, humans, floor: this.floor, low: this.today?.low ?? 0, high: this.today?.high ?? 0, games,
                store: this.store.kind,
            },
            total, page, size: PAGE, rows,
        };
    }
}
