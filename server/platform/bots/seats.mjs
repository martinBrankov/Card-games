import { randomInt, randomUUID } from 'node:crypto';
import { address, post } from '../http.mjs';
import { isGuest } from '../guests.mjs';
import { TABLE_GAMES, engineRegistry } from '../games.mjs';

const call = (path, data, timeout) => post(address(process.env.BOT_PORT) + path, process.env.BOT_KEY, data, timeout);
/** A chess bot stays at a finished table this long for a new game, then leaves. */
const TABLE_MS = 60000;
/** Every wait of a persona is multiplied by this (tests make them quick). */
const ALONE_MS = 20000;
const PACE = Number(process.env.PERSONA_PACE || 1);
/** How long „looking for an opponent“ takes before a persona sits down (ms, from–to). */
const SEARCH_MS = (process.env.PERSONA_SEARCH_MS || '3000-9000').split('-').map(Number);

export async function allowed(game, members) {
    if (!process.env.BOT_PORT) return { enabled: false };
    try {
        return await call('/admit', { game, members });
    } catch {
        return { enabled: false };
    }
}

// A seat sees only its own public protocol projection. Decisions re-enter the regular command validator. `player`: the
// seat the engine keeps for this bot (an opponent left).
function seat(engine, game, botName, player = randomUUID()) {
    let timer,
        session,
        revision,
        closed = false;
    function stop() {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        session.close();
    }
    const peer = {
        send({ type, payload: v }) {
            if (closed) return;
            if (type === 'belot:expired') return stop();
            if (type !== game + ':view') return;
            clearTimeout(timer);
            revision = v.revision;
            if (game === 'chess') {
                // The player left the table: so does the bot. A finished game: it agrees to a new one when asked,
                // and leaves when none is asked for a while.
                if (v.opponentLeft) return stop();
                if (v.context?.result) {
                    const color = v.context.rules.playerColor;
                    if (v.rematch && v.rematch !== color) {
                        timer = setTimeout(() => !closed && session.receive({ type: 'chess:rematch', payload: { revision }, ts: Date.now() }), 400);
                    } else timer = setTimeout(stop, TABLE_MS);
                    return;
                }
            } else if (v.context?.result || v.phase === 'matchOver') return stop();
            let view = v;
            if (game === 'chess') {
                const color = v.context.rules.playerColor;
                if (v.context.position.turn !== color && (!v.offer || v.offer === color)) return;
                view = { position: v.context.position, color, offer: v.offer };
            } else if (v.turn !== 'south') return;
            async function act() {
                if (closed || revision !== v.revision) return;
                try {
                    const { action, ...move } = await call('/move', { game, view });
                    if (!action || closed || revision !== v.revision) return;
                    const valid = game === 'chess' ? ['move', 'draw'] : ['bid', 'play'];
                    if (valid.includes(action))
                        session.receive({ type: game + ':' + action, payload: { ...move, revision }, ts: Date.now() });
                } catch {
                    if (!closed && revision === v.revision) timer = setTimeout(act, 2000);
                }
            }
            timer = setTimeout(act, randomInt(650, 1750));
        },
    };
    session = engine.connect(peer, { operator: '', player, botName });
    session.receive({ type: game + ':join', ts: Date.now() });
}

const wait = (low, high) => randomInt(low, high + 1) * PACE;

/**
 * A persona at the table (bots/roster.mjs): it sits down like a player – its name and rating, no „Бот“ – and plays
 * like one: its thinking time comes with its move (`/move`), it reads a result before it does anything, it takes or
 * offers another game by its habits and its time left, and it leaves the table when it is done (`/release`).
 */
function personaSeat(engine, game, persona) {
    let timer,
        session,
        revision,
        closed = false,
        /** The finished game it already decided about (by revision). */
        decided = -1;
    const keepAlive = setInterval(() => call('/touch', { id: persona.id, game }).catch(() => undefined), 120000);
    keepAlive.unref?.();
    function stop() {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        clearInterval(keepAlive);
        session.close();
        call('/release', { id: persona.id }).catch(() => undefined);
    }
    const later = (ms, work) => {
        clearTimeout(timer);
        timer = setTimeout(() => !closed && work(), ms);
    };
    const send = (action, payload = {}) => session.receive({ type: game + ':' + action, payload: { ...payload, revision }, ts: Date.now() });

    /** Asks for its move and plays it when its thinking time is over (counted from when the turn came). */
    async function act(view, current) {
        const since = Date.now();
        try {
            const { action, think = 0, ...move } = await call('/move', { game, view, persona: persona.id }, 8000);
            if (!action || closed || revision !== current) return;
            const valid = game === 'chess' ? ['move', 'draw', 'resign'] : ['bid', 'play'];
            if (!valid.includes(action)) return;
            later(Math.max(0, think * PACE - (Date.now() - since)), () => revision === current && send(action, move));
        } catch {
            if (!closed && revision === current) later(2000, () => act(view, current));
        }
    }

    /** After a game: another one with the same opponent, or up and away. */
    async function afterGame(v, color) {
        if (decided === v.revision) return;
        decided = v.revision;
        const asked = v.rematch && v.rematch !== color;
        if (v.rematch === color) return later(wait(15000, 35000), stop); // it asked: waits a while for an answer
        let accept = false;
        try {
            accept = (await call('/rematch', { id: persona.id })).accept;
        } catch {
            /* no answer: it goes */
        }
        if (closed || decided !== v.revision) return;
        if (accept && (asked || Math.random() < 0.45)) later(wait(asked ? 1500 : 3000, asked ? 5000 : 9000), () => send('rematch'));
        else later(wait(asked ? 2500 : 4000, asked ? 8000 : 15000), stop);
    }

    const peer = {
        send({ type, payload: v }) {
            if (closed) return;
            if (type === 'belot:expired' || type === 'match:off' || type === 'match:end') return stop();
            // It looks at the others like a person, and plays with everybody.
            if (type === 'match:found') {
                clearTimeout(searching);
                return later(Math.min(wait(1200, 5000), v.ms * 0.7), () => session.receive({ type: 'match:answer', payload: { yes: true }, ts: Date.now() }));
            }
            // Somebody's time ran out: like a person it sometimes gives them more, and sometimes not.
            if (type === 'match:late') {
                if (!v.own) later(Math.min(wait(2000, 9000), v.ms * 0.7), () => session.receive({ type: 'match:more', payload: { yes: Math.random() < 0.5 }, ts: Date.now() }));
                return;
            }
            if (type !== game + ':view') return;
            clearTimeout(searching);
            const current = (revision = v.revision);
            if (game === 'chess') {
                const color = v.context.rules.playerColor;
                if (v.opponentLeft) return later(wait(1500, 5000), stop);
                if (v.context.result) return void afterGame(v, color);
                const ctx = v.context;
                if (ctx.position.turn !== color && (!v.offer || v.offer === color)) return;
                // What is left of this move's minute (the clock starts again after every move).
                const clock = ctx.position.turn === color ? Math.max(0, ctx.clocks[color] - (v.now - ctx.turnStartedAt)) : undefined;
                return void act({ position: ctx.position, color, offer: v.offer, clock, lastMove: ctx.lastMove }, current);
            }
            if (v.phase === 'matchOver') return later(wait(2000, 6000), stop);
            // Between deals somebody deals the next one: a person reads the score first.
            if (v.phase === 'handOver') return later(wait(3000, 9000), () => revision === current && send('next'));
            if (v.turn !== 'south') return;
            void act(v, current);
        },
    };
    session = engine.connect(peer, { operator: '', player: persona.id, contact: persona.id, name: persona.name, rating: persona.rating, record: persona.record });
    // Whoever waited went away meanwhile: it does not hold a place in the queue.
    const searching = setTimeout(stop, ALONE_MS);
    session.receive({ type: game + ':join', ts: Date.now() });
}

/** The personas one of these players has just looked away from. */
const shunned = (engine, ids, key = ['', undefined]) =>
    [...met].filter((id) => ids.some((other) => engine.avoids?.(other, JSON.stringify([key[0], id, ...key.slice(1)]))));
/** The personas seated lately (few: they are asked about only while somebody avoids them). */
const met = new Set();
function remember({ id }) {
    met.add(id);
    setTimeout(() => met.delete(id), 600000).unref();
}
/** The usual rating of the people who wait. */
function ratingOf(engine, ids) {
    const known = ids.map((id) => engine.ratingOf?.(id)).filter(Number.isFinite);
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : undefined;
}

export function matchmaker(game, pools, resolve) {
    if (!process.env.BOT_PORT || !['belot', 'chess'].includes(game)) return;
    const size = game === 'belot' ? 4 : 2;
    async function poll(pool, group) {
        const ids = group.engine.waitingIds;
        if (group.private) {
            // Wait for every invited human. Only the exact number requested by the host may be filled.
            if (group.privateBots && ids.length === size - group.privateBots) {
                for (let i=0; i<group.privateBots; i++) seat(group.engine,game,['Алекс','Сами','Дани'][i]);
            }
            return;
        }
        if (!ids.length) {
            group.queue = null;
            return;
        }
        const snapshot = JSON.stringify(ids);
        if (group.queue !== snapshot) {
            group.queue = snapshot;
            group.since = Date.now();
            // „Looking for an opponent“ takes a few seconds, as it would with people online.
            group.search = randomInt(SEARCH_MS[0], (SEARCH_MS[1] ?? SEARCH_MS[0]) + 1);
            group.tried = 0;
        }
        if (group.checking || Date.now() - group.since < 1000) return;
        group.checking = true;
        try {
            const members = [...new Set(ids.map((id) => JSON.parse(id)[0]))];
            const policy = await allowed(game, members);
            if (!policy.enabled) return;
            // The delay counts from the last „keep waiting“ too (the players are asked first).
            const since = Math.max(group.since, group.engine.waitingSince ?? 0);
            const stillHere = async () => {
                const current = await Promise.all(members.map((operator) => resolve(operator)));
                return !current.some((r) => r.pool !== pool) && pools.get(pool) === group && snapshot === JSON.stringify(group.engine.waitingIds);
            };
            // First a persona, if a free one plays this game now: it sits down like a person who was looking too.
            if (policy.persona && Date.now() - since >= group.search && Date.now() - group.tried >= 3000) {
                group.tried = Date.now();
                const { personas = [] } = await call('/seat', { game, count: size - ids.length, rating: ratingOf(group.engine, ids), avoid: shunned(group.engine, ids) }).catch(() => ({}));
                if (personas.length && personas.length === size - ids.length && (await stillHere())) {
                    for (const persona of personas) {
                        remember(persona);
                        personaSeat(group.engine, game, persona);
                    }
                    group.queue = null;
                    return;
                }
                for (const persona of personas) call('/release', { id: persona.id }).catch(() => undefined);
            }
            if (Date.now() - since < policy.delay * 1000) return;
            // Only players who agreed get bots (offerBot → chess:bot, belot:bot).
            if (group.engine.offerBot && !group.engine.botWanted) {
                group.engine.offerBot();
                return;
            }
            if (!(await stillHere())) return;
            // Belot: beside those who agreed; who would rather wait for people goes on waiting.
            const free = group.engine.botSeats ?? size - ids.length;
            for (let i = 0; i < free; i++) seat(group.engine, game, policy.names[i]);
            group.queue = null;
        } finally {
            group.checking = false;
        }
    }
    setInterval(() => {
        for (const [pool, group] of pools)
            if (!group.private || group.privateBots) poll(pool, group).catch(() => {
                /* A revoked pool cannot receive new seats. */
            });
    }, 1000).unref();
}

/**
 * The common tables (app/src/game/online): whoever has looked for a few seconds gets free personas at the empty seats. The
 * game's own bot plays for them at the table, so all there is to do here is to hold them (`/touch`) until they are free
 * again (`/release`: somebody looked for other players, or the table is gone). Without enough free ones the table asks about plain bots, as before.
 */
export function tablePersonas(game, pools) {
    if (!process.env.BOT_PORT || !engineRegistry[game]?.personas) return;
    async function poll(pool, group) {
        const { engine } = group;
        const ids = engine.waitingIds;
        const snapshot = JSON.stringify(ids);
        if (!ids.length || group.queue !== snapshot) {
            group.queue = ids.length ? snapshot : null;
            group.next = Date.now() + randomInt(SEARCH_MS[0], (SEARCH_MS[1] ?? SEARCH_MS[0]) + 1);
            return;
        }
        if (group.checking || !group.bots.enabled || !group.bots.persona || Date.now() < group.next) return;
        group.checking = true;
        try {
            const { personas = [] } = await call('/seat', { game, count: engine.game.seats - ids.length, rating: ratingOf(engine, ids), avoid: shunned(engine, ids, ['']) }).catch(() => ({}));
            const release = () => {
                for (const { id } of personas) call('/release', { id }).catch(() => undefined);
            };
            let keep;
            const same = pools.get(pool) === group && snapshot === JSON.stringify(engine.waitingIds);
            const seated = same && engine.seatPlayers(personas, () => {
                clearInterval(keep);
                release();
            });
            if (!seated) {
                release();
                group.next = Date.now() + 3000;
                return;
            }
            personas.forEach(remember);
            keep = setInterval(() => {
                for (const { id } of personas) call('/touch', { id, game }).catch(() => undefined);
            }, 120000);
            keep.unref();
            group.queue = null;
        } finally {
            group.checking = false;
        }
    }
    setInterval(() => {
        for (const [pool, group] of pools) if (!group.private) poll(pool, group).catch(() => undefined);
    }, 1000).unref();
}

/**
 * Every player's games at one game, counted by the bots' service: people and personas alike, guests and plain bots
 * („Бот …“) not. The engine says who won, lost, left or lost the connection and gets the new records back.
 */
export function ratings(game) {
    const counted = process.env.BOT_PORT && ['chess', 'belot', ...TABLE_GAMES].includes(game);
    /** The rating and the record of a player who connects ({}: not counted or the service is away). */
    async function of(identity) {
        if (!counted || isGuest(identity.player)) return {};
        try {
            const { rating, record } = await call('/player', { game, operator: identity.operator, player: identity.player, name: identity.name }, 5000);
            return { rating, record };
        } catch {
            return {};
        }
    }
    /** Hooks the engine to the service (once per engine). */
    function watch(engine) {
        if (!counted || engine.watched) return;
        engine.watched = true;
        const read = (seatId) => {
            const [operator, player, botName] = JSON.parse(seatId);
            return { seatId, operator, player, plain: !!botName, guest: isGuest(player) };
        };
        const known = (list) => list.filter((p) => !p.guest);
        const send = (list) => list.map(({ operator, player }) => ({ operator, player }));
        const keep = (seatId, record) => {
            if (!record) return;
            engine.setRecord(seatId, record);
            engine.setRating?.(seatId, record.rating);
        };
        async function report(result) {
            const [won, lost, drew, against] = [result.won, result.lost, result.drew, result.against ?? []].map((list) => list.map(read));
            const everybody = [...won, ...lost, ...drew, ...against];
            if (everybody.some((p) => p.plain)) return;
            const players = [won, lost, drew].flatMap(known);
            if (!players.length) return;
            try {
                const rated = !everybody.some((p) => p.guest);
                const { records } = await call('/outcome', { game, won: send(known(won)), lost: send(known(lost)), drew: send(known(drew)), against: send(known(against)), rated }, 8000);
                players.forEach((p, i) => keep(p.seatId, records[i]));
            } catch (error) {
                console.error('result of ' + game + ' not counted', error.message);
            }
        }
        engine.onOutcome = report;
        if (game === 'chess') {
            engine.onResult = ({ white, black, winner }) =>
                void report(winner === null ? { won: [], lost: [], drew: [white, black] } : { won: [winner === 'w' ? white : black], lost: [winner === 'w' ? black : white], drew: [] });
            engine.onBotSeat = ({ player, botName }) => seat(engine, game, botName, player);
        } else if (game === 'belot') engine.onResult = ({ teams, winner }) => void report({ won: teams[winner], lost: teams[1 - winner], drew: [] });
        engine.onQuit = (seatId, how) => {
            const who = read(seatId);
            if (who.plain || who.guest) return;
            call('/quit', { game, who: { operator: who.operator, player: who.player }, how }, 8000)
                .then(({ record }) => keep(seatId, record))
                .catch((error) => console.error('player who left ' + game + ' not counted', error.message));
        };
    }
    return { of, watch };
}

export function fillLobby(room, player, operator, active) {
    const start = Date.now();
    async function check() {
        if (!active() || !room.hasPeople || room.phase !== 'lobby' || room.info.players >= room.rules.minPlayers) return;
        const policy = await allowed('associations', [operator]);
        if (!active()) return;
        if (policy.enabled && Date.now() - start >= policy.delay * 1000) return room.fillLobby(player);
        setTimeout(check, 1500).unref();
    }
    setTimeout(check, 1000).unref();
}
