// Everybody who plays online, people and bots alike, and how they did: who they are, their rating and record at every
// game, the games people played. The only place where a rating changes: the results of the game servers and those of
// the games the bots play among themselves (bots/roster.mjs) are counted here, one after another.
import { randomUUID } from 'node:crypto';
import { rate, START } from './rating.mjs';

/** A person counts as online this long after their last game event. */
const ACTIVE_MS = 10 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A name as the lobby compares it. */
export const nameKey = (name) => name.trim().normalize('NFC').toLowerCase();

/** A rating row from scratch. */
const fresh = (rating = START) => ({ rating, games: 0, wins: 0, draws: 0, losses: 0, leaves: 0, drops: 0 });
/** What the other players see before a game. */
const recordOf = ({ rating, wins, losses, leaves = 0, drops = 0 } = fresh()) => ({ rating, wins, losses, leaves, drops });

export class Players {
    /** `store`: store.mjs; `operator`: the site's own – its players keep their account id, and the bots are its players. */
    constructor({ store, operator = 'gamuko', now = Date.now }) {
        Object.assign(this, { store, operator, now });
        /** People seen lately: id → { id, name, game, at } */
        this.people = new Map();
        /** The results wait for each other: two of the same player may not read the same row. */
        this.counting = Promise.resolve();
    }

    /** A person at a game: their row (made on their first game) and their rating there. */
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

    /** People who played in the last minutes: `{ id, name, game }`. */
    online() {
        for (const [id, person] of this.people) if (this.now() - person.at > ACTIVE_MS) this.people.delete(id);
        return [...this.people.values()].map(({ id, name, game }) => ({ id, name, game }));
    }

    /** The rating row of a player of a game server: a bot by its id (operator ''), a person by the operator's own; null: nobody. */
    async entry(game, { operator, player, name }) {
        const row = operator === '' ? await this.store.find(this.operator, player) : (await this.player({ operator, external: player, name, game })).row;
        if (!row || (operator === '' && !row.bot)) return null;
        return { row, entry: row.ratings[game] ?? fresh(row.profile?.games?.find((g) => g.id === game)?.rating) };
    }

    save(game, players) {
        return this.store.saveRatings(players.map(({ row, entry }) => ({ player: row.id, game, ...entry })));
    }

    /** `work` after everything that was counted before it. */
    inTurn(work) {
        const turn = this.counting.then(work);
        this.counting = turn.catch(() => undefined);
        return turn;
    }

    /**
     * A game with a result for some of its people: `won`, `lost`, `drew`, and `against` = the opponents of somebody who
     * lost while the others play on. Everybody's games are counted; the ratings move only where both sides are known
     * (`rated`: no guest took part). Returns the new records in the order won, lost, drew.
     */
    outcome(game, result) {
        return this.inTurn(() => this.settle(game, result));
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
        await this.save(game, all.filter(Boolean));
        const seen = (list) => list.filter(Boolean).map(({ row }) => ({ id: row.id, name: row.name, bot: row.bot }));
        // the games the bots play among themselves are not kept one by one
        if (all.some((p) => p && !p.row.bot)) await this.store.addMatch(game, [seen(winners), seen(losers), seen(equal)], { won: winners.length, lost: losers.length, drew: equal.length });
        return all.map((p) => p && recordOf(p.entry));
    }

    /** Somebody left an unfinished game (`leave`) or lost the connection during it (`drop`). */
    quit(game, player, how) {
        return this.inTurn(async () => {
            const p = await this.entry(game, player);
            if (!p) return null;
            const kind = how === 'drop' ? 'drops' : 'leaves';
            p.entry[kind] = (p.entry[kind] ?? 0) + 1;
            await this.save(game, [p]);
            return recordOf(p.entry);
        });
    }

    // ---- for the bots' service -----------------------------------------------------------------------------------

    /** Every bot with its profile and ratings. */
    async bots() {
        return (await this.store.bots()).map(({ id, name, profile, ratings }) => ({ id, name, profile, ratings }));
    }

    async nameFree(name) {
        return this.store.nameFree(nameKey(name));
    }

    /** A new bot with the record it comes with (`ratings`: game → row); `account`: it has one in Supabase. */
    async addBot({ id, name, profile, createdAt, ratings, account }) {
        await this.store.insert({ id, operator: this.operator, external: id, name, nameKey: nameKey(name), bot: true, profile, createdAt });
        if (account) await this.store.markAccounts([id]);
        await this.store.saveRatings(Object.entries(ratings).map(([game, r]) => ({ player: id, game, ...r })));
    }

    /** What is known of these players, or a page of all of them: `{ total, rows }`. */
    list(options) {
        return this.store.list(options);
    }
}
