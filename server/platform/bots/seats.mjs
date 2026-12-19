import { randomInt, randomUUID } from 'node:crypto';
import { address, post } from '../http.mjs';

const call = (path, data) => post(address(process.env.BOT_PORT) + path, process.env.BOT_KEY, data);
/** A chess bot stays at a finished table this long for a new game, then leaves. */
const TABLE_MS = 60000;

export async function allowed(game, members) {
    if (!process.env.BOT_PORT) return { enabled: false };
    try {
        return await call('/admit', { game, members });
    } catch {
        return { enabled: false };
    }
}

// A seat sees only its own public protocol projection. Decisions re-enter the regular command validator.
function seat(engine, game, botName) {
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
    session = engine.connect(peer, { operator: '', player: randomUUID(), botName });
    session.receive({ type: game + ':join', ts: Date.now() });
}

export function matchmaker(game, pools, resolve) {
    if (!process.env.BOT_PORT || !['belot', 'chess'].includes(game)) return;
    const size = game === 'belot' ? 4 : 2;
    async function poll(pool, group) {
        const ids = group.engine.waitingIds;
        if (!ids.length) {
            group.queue = null;
            return;
        }
        const snapshot = JSON.stringify(ids);
        if (group.queue !== snapshot) {
            group.queue = snapshot;
            group.since = Date.now();
        }
        if (group.checking || Date.now() - group.since < 1000) return;
        group.checking = true;
        try {
            const members = [...new Set(ids.map((id) => JSON.parse(id)[0]))];
            const policy = await allowed(game, members);
            // The delay counts from the last „keep waiting“ too (chess asks the player first).
            const since = Math.max(group.since, group.engine.waitingSince ?? 0);
            if (!policy.enabled || Date.now() - since < policy.delay * 1000) return;
            // Chess: only a player who agreed gets a bot (ChessServer.offerBot → chess:bot).
            if (group.engine.offerBot && !group.engine.botWanted) {
                group.engine.offerBot();
                return;
            }
            const current = await Promise.all(members.map((operator) => resolve(operator)));
            if (
                current.some((r) => r.pool !== pool) ||
                pools.get(pool) !== group ||
                snapshot !== JSON.stringify(group.engine.waitingIds)
            )
                return;
            for (let i = 0; i < size - ids.length; i++) seat(group.engine, game, policy.names[i]);
            group.queue = null;
        } finally {
            group.checking = false;
        }
    }
    setInterval(() => {
        for (const [pool, group] of pools)
            poll(pool, group).catch(() => {
                /* A revoked pool cannot receive new seats. */
            });
    }, 1000).unref();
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
