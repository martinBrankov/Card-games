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
        stake,
        detached = false,
        release,
        syncing = false,
        last;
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
            else stake = pending;
            pending = null;
            last = null;
            sync();
        }
        if (type !== 'flight:view') return;
        view = payload;
        if (!stake) return;
        const mine = view.seats.find((s) => s.id === seat);
        const multiplier = mine?.cashedAt;
        if (multiplier == null && view.phase !== 'crashed') return;
        const bet = stake;
        stake = null;
        settle(bet, 'settle', Math.floor(bet.amount * (multiplier ?? 0)), {
            multiplier: multiplier ?? 0,
            crash: view.crash,
            elapsed: view.ms,
            round: view.round,
            room: view.room,
        });
        if (detached) queueMicrotask(release);
    }

    async function before(frame) {
        const { id, type, payload } = frame;
        const reject = () => {
            if (!detached) send({ type, replyTo: id, error: 'bet', ts: Date.now() });
            return false;
        };
        if (type === 'flight:join' || type === 'flight:leave') return stake || pending ? reject() : true;
        if (type !== 'flight:bet') return true;
        if (!id || !seat || view?.phase !== 'betting' || pending || stake || ![10, 20, 50, 100, 200, 500].includes(payload?.amount))
            return reject();
        if (payload.auto != null && (!Number.isFinite(payload.auto) || payload.auto < 0 || payload.auto > 1000)) return reject();
        const reference = [boot, pool, view.room, view.round].join(':');
        const exposure = JSON.stringify([operator, player, reference]);
        if (exposures.has(exposure)) return reject();
        exposures.add(exposure);
        setTimeout(() => exposures.delete(exposure), 120000).unref();
        const round = view.round;
        try {
            const receipt = await call('/bet', {
                reference,
                stake: payload.amount,
                metadata: {
                    room: view.room,
                    round,
                    auto: payload.auto ?? 0,
                    version: 1,
                },
            });
            if (receipt.status !== 'open') return reject();
            pending = { id: receipt.id, reference, request: id, amount: payload.amount };
            if (detached || view.round !== round || view.phase !== 'betting') {
                settle(pending, 'refund', pending.amount, { reason: 'window closed' });
                pending = null;
                return reject();
            }
            return true;
        } catch {
            return reject();
        }
    }

    return {
        before,
        onFrame,
        disconnect(close) {
            detached = true;
            clearInterval(timer);
            // Keep the seat until the accepted bet ends, including its scheduled auto cash-out.
            if (stake) release = close;
            else close();
        },
    };
}
