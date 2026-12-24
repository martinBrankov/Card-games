import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { connect, first, lock, transaction } from '../database.mjs';
import { address, listen, matches, post, requireThat, secret } from '../http.mjs';

const db = await connect('casino');
const finance = secret('FINANCE_KEY'),
    gameKey = secret('GAME_KEY'),
    replayKey = secret('REPLAY_KEY');
const move = (path, data) => post(address(process.env.FINANCE_PORT) + path, finance, data);
function identity({ operator, player, game, reference }) {
    for (const value of [operator, player, game, reference]) requireThat(typeof value === 'string' && /^[\w:.-]{1,160}$/.test(value));
    const hash = createHash('sha256')
        .update(JSON.stringify([operator, player, game, reference]))
        .digest('hex');
    return [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20, 32)].join('-');
}
const event = (c, id, kind, data) => c.query('INSERT INTO events(round_id,kind,details) VALUES($1,$2,$3)', [id, kind, data]);

async function reserve(body) {
    const id = identity(body);
    const { operator, player, game, reference, stake, metadata = {} } = body;
    requireThat(Number.isSafeInteger(stake) && stake > 0 && stake <= 100000);
    await transaction(db, async (c) => {
        await lock(c, id);
        const old = await first(c, 'SELECT stake,status FROM rounds WHERE id=$1', [id]);
        if (old?.status === 'cancelled') return; // given up before it came
        if (old) {
            const original = await first(c, 'SELECT details FROM events WHERE round_id=$1 ORDER BY seq LIMIT 1', [id]);
            requireThat(Number(old.stake) === stake && isDeepStrictEqual(original.details.metadata, metadata), 409);
            return;
        }
        const intent = { id, operator, player, game, stake, action: 'bet' };
        await c.query(
            `INSERT INTO rounds(id,operator,player,game,reference,stake,status,intent)
            VALUES($1,$2,$3,$4,$5,$6,'pending',$7)`,
            [id, operator, player, game, reference, stake, intent]
        );
        await event(c, id, 'requested', { stake, metadata });
    });
    return dispatch(id);
}

async function finish(body) {
    const id = identity(body);
    const { action, paid, detail = {} } = body;
    requireThat(['refund', 'settle'].includes(action) && Number.isSafeInteger(paid) && paid >= 0 && paid <= 100000000);
    await transaction(db, async (c) => {
        await lock(c, id);
        const current = await first(c, 'SELECT * FROM rounds WHERE id=$1', [id]);
        requireThat(current || action === 'refund', 404);
        const intent = { id, action, paid };
        if (!current) return giveUp(c, id, body, intent);
        requireThat(action !== 'refund' || Number(current.stake) === paid);
        if (action === 'refund' && ['rejected', 'cancelled'].includes(current.status)) return; // no stake was taken
        if (action === 'refund' && current.status === 'pending') {
            // Whether the stake is taken is not known yet: dispatch() gives it back when it is.
            if (current.cancelled) return;
            await c.query('UPDATE rounds SET cancelled=true WHERE id=$1', [id]);
            await event(c, id, 'cancelled', { detail });
            return;
        }
        if (current.status !== 'open') {
            requireThat(isDeepStrictEqual(current.intent, intent), 409);
            return;
        }
        await c.query("UPDATE rounds SET intent=$2,status='closing' WHERE id=$1", [id, intent]);
        await event(c, id, 'result', { action, paid, detail });
    });
    return dispatch(id);
}

/** A refund of a bet that never came: the round is closed for it, in case it is still on its way. */
async function giveUp(c, id, { operator, player, game, reference, detail = {} }, intent) {
    requireThat(intent.paid > 0 && intent.paid <= 100000);
    await c.query(
        `INSERT INTO rounds(id,operator,player,game,reference,stake,status,intent,cancelled)
        VALUES($1,$2,$3,$4,$5,$6,'cancelled',$7,true)`,
        [id, operator, player, game, reference, intent.paid, intent]
    );
    await event(c, id, 'cancelled', { detail });
}

// Retry the exact persisted command after a timeout or crash, never a new reference.
async function dispatch(id) {
    const row = await first(db, 'SELECT status,intent,provider FROM rounds WHERE id=$1', [id]);
    if (!['pending', 'closing'].includes(row.status)) return { id, status: row.status, provider: row.provider };
    const receipt = await move('/move', row.intent);
    const done = await transaction(db, async (c) => {
        await lock(c, id);
        const { cancelled, stake, ...current } = await first(c, 'SELECT status,provider,cancelled,stake FROM rounds WHERE id=$1', [id]);
        if (current.status !== row.status) return { id, ...current };
        const status = row.status === 'closing' ? 'closed' : receipt.accepted ? 'open' : 'rejected';
        await c.query('UPDATE rounds SET status=$2,provider=$3 WHERE id=$1', [id, status, receipt.provider]);
        await event(c, id, status, receipt);
        if (status !== 'open' || !cancelled) return { id, status, provider: receipt.provider };
        const refund = { id, action: 'refund', paid: Number(stake) };
        await c.query("UPDATE rounds SET intent=$2,status='closing' WHERE id=$1", [id, refund]);
        await event(c, id, 'result', { action: 'refund', paid: refund.paid, detail: { reason: 'cancelled' } });
        return { id, status: 'closing', refund: true };
    });
    return done.refund ? dispatch(id) : done;
}

let scanning = false;
setInterval(async () => {
    if (scanning) return;
    scanning = true;
    try {
        const { rows } = await db.query("SELECT * FROM rounds WHERE status IN ('pending','closing') ORDER BY created LIMIT 20");
        for (const r of rows) {
            try {
                await dispatch(r.id);
            } catch (e) {
                console.warn('Pending', r.id, e.message);
            }
        }
    } catch (e) {
        console.error('Recovery unavailable', e.code);
    } finally {
        scanning = false;
    }
}, 3000).unref();

listen(Number(process.env.CASINO_PORT), async (route, auth, body) => {
    if (route === 'POST /history') {
        requireThat(matches(auth, 'Bearer ' + replayKey), 401);
        const round = await first(db, 'SELECT * FROM rounds WHERE id=$1', [body.id]);
        requireThat(round, 404);
        const { rows } = await db.query('SELECT seq,kind,details,at FROM events WHERE round_id=$1 ORDER BY seq', [body.id]);
        return { round, events: rows };
    }
    requireThat(matches(auth, 'Bearer ' + gameKey), 401);
    if (route === 'POST /bet') return reserve(body);
    if (route === 'POST /close') return finish(body);
    if (route === 'POST /balance') return move('/balance', { operator: body.operator, player: body.player });
    requireThat(false, 404);
});
