// The rules of Gamuko Coins: what a player has, earns and buys. The prices are in offers.mjs, the keeping in store.mjs.
import { randomBytes } from 'node:crypto';
import { requireThat } from '../platform/http.mjs';
import { AD, FREE_SKIN, OFFERS } from './offers.mjs';

const DAY_MS = 86_400_000;
/** The day of the limit is the players': it begins at midnight in Sofia. */
const dayOf = (() => {
    const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' });
    return (ms) => format.format(ms);
})();

export class Coins {
    constructor({ store, now = Date.now }) {
        Object.assign(this, { store, now });
    }

    /** What the pages show. */
    view({ balance, state }) {
        const now = this.now();
        const today = state.ad?.day === dayOf(now) ? state.ad.count : 0;
        return {
            balance,
            adsUntil: state.adsUntil > now ? state.adsUntil : 0,
            owned: state.owned ?? [],
            skin: state.skin ?? null,
            ad: { coins: AD.coins, left: Math.max(0, AD.perDay - today) },
            offers: OFFERS,
            now,
        };
    }

    async state(player) {
        return this.view(await this.store.read(player));
    }

    /** An ad begins: its number is good for one reward. A new one replaces it. */
    async adStart(player) {
        const id = randomBytes(18).toString('base64url');
        await this.store.update(player, null, ({ balance, state }) => {
            const day = dayOf(this.now());
            const count = state.ad?.day === day ? state.ad.count : 0;
            requireThat(count < AD.perDay, 429);
            return { balance, state: { ...state, ad: { day, count, id, at: this.now() } } };
        });
        return { id };
    }

    /** The ad was watched to its end. */
    async adDone(player, id) {
        requireThat(typeof id === 'string' && /^[\w-]{24}$/.test(id));
        return this.view(await this.store.update(player, 'ad:' + id, ({ balance, state }) => {
            const lasted = this.now() - (state.ad?.at ?? 0);
            requireThat(state.ad?.id === id && lasted >= AD.leastMs && lasted <= AD.longestMs, 409);
            const day = dayOf(this.now());
            const count = state.ad.day === day ? state.ad.count : 0;
            requireThat(count < AD.perDay, 429);
            return { balance: balance + AD.coins, state: { ...state, ad: { day, count: count + 1 } }, move: { amount: AD.coins, reason: 'ad' } };
        }));
    }

    /** Buys `item`; `key` is the page's own number of the purchase. 402: not enough coins, 409: a skin they have. */
    async buy(player, item, key) {
        requireThat(typeof item === 'string' && Object.hasOwn(OFFERS, item) && typeof key === 'string' && /^[\w-]{16,64}$/.test(key));
        const { price, days, skin } = OFFERS[item];
        return this.view(await this.store.update(player, 'buy:' + key, ({ balance, state }) => {
            requireThat(!skin || !(state.owned ?? []).includes(skin), 409);
            requireThat(balance >= price, 402);
            const next = { ...state };
            // days bought again are added to those left
            if (days) next.adsUntil = Math.max(this.now(), state.adsUntil ?? 0) + days * DAY_MS;
            if (skin) Object.assign(next, { owned: [...(state.owned ?? []), skin], skin });
            return { balance: balance - price, state: next, move: { amount: -price, reason: item } };
        }));
    }

    /** Puts on a skin they have; null: the site's own choice. */
    async wear(player, skin) {
        requireThat(skin === null || typeof skin === 'string');
        return this.view(await this.store.update(player, null, ({ balance, state }) => {
            requireThat(skin === null || skin === FREE_SKIN || (state.owned ?? []).includes(skin), 403);
            return { balance, state: { ...state, skin } };
        }));
    }
}
