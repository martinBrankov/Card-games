import { randomUUID } from 'node:crypto';
import { address, post, secret } from './http.mjs';

import { settlementOutbox } from './settlement-outbox.mjs';
const store = process.env.SETTLEMENT_DB ? settlementOutbox(process.env.SETTLEMENT_DB) : null;
const boot = randomUUID();
const exposures = new Set();

export function flightWallet(identity, send) {
    const { operator, player, pool, game } = identity;
    const url = address(process.env.CASINO_PORT);
    const key = secret('GAME_KEY');
    const call = (path, data) => post(url + path, key, { operator, player, game, ...data });
    let view,
        seat,
        pending,
        detached = false,
        release,
        syncing = false,
        last;
    const stakes = new Map();
    if (!store) throw Error('Missing settlement database');
    function sync() {
        if (syncing || detached) return;
        syncing = true;
        call('/balance', {})
            .then((snapshot) => {
                const change = JSON.stringify(snapshot);
                if (change !== last && !detached) send({ type: 'wallet:balance', payload: snapshot, ts: Date.now() });
                last = change;
            })
            .catch(() => {
                last = null;
            })
            .finally(() => {
                syncing = false;
            });
    }
    const timer = setInterval(sync, 750);
    sync();

    function settle(bet, action, paid, detail) {
        store(bet.id, { operator, player, game, reference: bet.reference, action, paid, detail }).then(() => {
            last = null;
            sync();
        });
    }

    function onFrame({ type, payload, error, replyTo }) {
        if (type === 'flight:join' && payload?.you) seat = payload.you;
        if (type === 'flight:bet' && pending && replyTo === pending.request) {
            if (error) settle(pending, 'refund', pending.amount, { reason: error });
            else stakes.set(pending.slot, pending);
            pending = null;
            last = null;
            sync();
        }
        if (type === 'flight:cancel' && !error) {
            const bet = stakes.get(payload?.slot);
            if (bet && bet.round === payload.round && bet.room === view?.room) {
                stakes.delete(bet.slot);
                exposures.delete(bet.exposure);
                settle(bet, 'refund', bet.amount, { reason: 'cancelled before takeoff' });
            }
        }
        if (type !== 'flight:view') return;
        view = payload;
        for (const [slot, bet] of stakes) {
            if (bet.round !== view.round || bet.room !== view.room) continue;
            const mine = view.seats.find((s) => (s.owner ?? s.id) === seat && (s.slot ?? 0) === slot);
            const multiplier = mine?.cashedAt;
            if (multiplier == null && mine?.crashedAt == null && view.phase !== 'crashed') continue;
            stakes.delete(slot);
            settle(bet, 'settle', Math.floor(bet.amount * (multiplier ?? 0)), {
                slot,
                multiplier: multiplier ?? 0,
                crash: mine?.crashedAt ?? null,
                elapsed: view.ms,
                round: view.round,
                room: view.room,
            });
        }
        if (detached && !stakes.size && release) {
            queueMicrotask(release);
            release = null;
        }
    }

    async function before(frame) {
        const { id, type, payload } = frame;
        const reject = () => {
            if (!detached) send({ type, replyTo: id, error: 'bet', ts: Date.now() });
            return false;
        };
        if (type === 'flight:join' || type === 'flight:leave') return stakes.size || pending ? reject() : true;
        if (type === 'flight:cancel') {
            const bet = stakes.get(payload?.slot);
            return id && bet && bet.round === payload.round && view?.phase === 'betting' ? true : reject();
        }
        if (type !== 'flight:bet') return true;
        const slot = payload?.slot ?? 0;
        if (!Number.isInteger(slot) || slot < 0 || slot >= 3 || (payload?.round != null && payload.round !== view?.round)) return reject();
        if (!id || !seat || view?.phase !== 'betting' || pending || stakes.has(slot) || ![10, 20, 50, 100, 200, 500].includes(payload?.amount))
            return reject();
        if (payload.auto != null && (!Number.isFinite(payload.auto) || payload.auto < 0 || payload.auto > 1000)) return reject();
        const key = [boot, pool, view.room, view.round, slot].join(':');
        const reference = key + ':' + randomUUID();
        const exposure = JSON.stringify([operator, player, key]);
        if (exposures.has(exposure)) return reject();
        exposures.add(exposure);
        setTimeout(() => exposures.delete(exposure), 120000).unref();
        const round = view.round;
        // The game refuses the bet without knowing whether the stake was taken: the casino gives it back, or never takes it.
        const giveUp = () => settle({ id: reference, reference }, 'refund', payload.amount, { reason: 'no answer in time' });
        try {
            const receipt = await call('/bet', {
                reference,
                stake: payload.amount,
                metadata: {
                    room: view.room,
                    round,
                    auto: payload.auto ?? 0,
                    slot,
                    version: 2,
                },
            });
            if (receipt.status !== 'open') {
                if (receipt.status !== 'rejected') giveUp();
                return reject();
            }
            pending = { id: receipt.id, exposure, reference, request: id, amount: payload.amount, round, room: view.room, slot };
            if (detached || view.round !== round || view.phase !== 'betting') {
                settle(pending, 'refund', pending.amount, { reason: 'window closed' });
                pending = null;
                return reject();
            }
            return true;
        } catch {
            giveUp();
            return reject();
        }
    }

    return {
        before,
        onFrame,
        disconnect(close) {
            detached = true;
            clearInterval(timer);
            // Keep the seat for all open aircraft, including separate auto cash-outs.
            if (stakes.size) release = close;
            else close();
        },
    };
}
