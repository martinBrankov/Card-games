import { memberKey, isSkin, type Skin } from './flags';
import { PLATFORM_API } from './siteApi';
import { supabaseAccessToken } from './supabaseAuth';

/**
 * Gamuko Coins in the pages: what the coins' service (server/coins) says and the perks the pages use at once, before it
 * answers. The balance, the prices and the limits are the server's; nothing here decides them.
 */

export interface CoinOffer { price: number; days?: number; skin?: string; help?: boolean }
export interface CoinsState {
    balance: number;
    /** Until when the player has no ads (ms); 0 = has them. */
    adsUntil: number;
    owned: string[];
    /** The skin they chose; null = the site's own choice. */
    skin: string | null;
    ad: { coins: number; left: number };
    offers: Record<string, CoinOffer>;
    now: number;
}

const MESSAGES: Record<number, string> = {
    401: 'Влез отново в профила си.', 402: 'Нямаш достатъчно монети.', 403: 'Gamuko Coins сега не са достъпни.',
    409: 'Това вече е обработено.', 429: 'Изгледа всички реклами за днес. Ела пак утре.',
};
/** A refusal of the service (`status`) or no connection (0). */
export class CoinsError extends Error {
    constructor(readonly status: number, message = MESSAGES[status] ?? 'Няма връзка. Опитай пак.') { super(message); }
}

async function ask<T>(action: string, data: object = {}): Promise<T> {
    const token = await supabaseAccessToken();
    if (!token) throw new CoinsError(401);
    const response = await fetch(PLATFORM_API + 'coins', {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...data }), signal: AbortSignal.timeout(12000),
    }).catch(() => { throw new CoinsError(0); });
    if (!response.ok) throw new CoinsError(response.status);
    return response.json();
}

/** The player's coins; `name` = whose perks this browser keeps. */
export class Coins {
    state: CoinsState | null = null;
    constructor(private readonly name: string) {}

    private async take(answer: Promise<CoinsState>): Promise<CoinsState> {
        this.state = await answer;
        keepPerks(this.name, this.state);
        return this.state;
    }

    load = () => this.take(ask('state'));
    wear = (skin: string | null) => this.take(ask('wear', { skin }));

    /** One purchase: a lost answer is asked for once more with the same number, so it is never paid twice. */
    buy(item: string): Promise<CoinsState> {
        const key = crypto.randomUUID();
        const once = () => ask<CoinsState>('buy', { item, key });
        return this.take(once().catch((error) => {
            if (error instanceof CoinsError && error.status === 0) return once();
            throw error;
        }));
    }

    /** Coins for an ad; `show` resolves to true when it was watched to its end. */
    async watch(show: () => Promise<boolean>): Promise<CoinsState> {
        const began = ask<{ id: string }>('adStart');
        began.catch(() => undefined); // told below, after the ad that the press opened
        const seen = await show();
        const { id } = await began;
        if (!seen) throw new CoinsError(-1, 'Рекламата трябва да се изгледа докрай.');
        const done = () => ask<CoinsState>('adDone', { id });
        return this.take(done().catch((error) => {
            if (error instanceof CoinsError && error.status === 0) return done();
            throw error;
        }));
    }
}

const PERKS = 'gamuko.perks';
/** What a page may use before the server answers: no ads, the player's own skin. */
export interface Perks { noAds: boolean; skin: Skin | null }

function keepPerks(name: string, { adsUntil, skin }: CoinsState): void {
    try {
        localStorage.setItem(PERKS, JSON.stringify({ name: memberKey(name), adsUntil, skin }));
    } catch {
        // Without storage every page waits for the server.
    }
}

/** The perks of the signed-in player `name` as this browser heard them last; none for a guest. */
export function perks(name?: string | null, now = Date.now()): Perks {
    try {
        const saved = JSON.parse(localStorage.getItem(PERKS) ?? 'null');
        if (name && saved?.name === memberKey(name)) return { noAds: saved.adsUntil > now, skin: isSkin(saved.skin) ? saved.skin : null };
    } catch {
        // nothing kept
    }
    return { noAds: false, skin: null };
}
