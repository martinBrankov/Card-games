import { connect, first, lock, transaction } from '../database.mjs';
import { listen, matches, requireThat, secret } from '../http.mjs';
import { accountId, internalBalance, internalMove, external } from './wallets.mjs';

const db = await connect('finance');
const service = secret('FINANCE_KEY');
const admin = secret('REPORT_KEY');
for (const op of JSON.parse(process.env.OPERATORS)) {
    await db.query("INSERT INTO routes VALUES ($1,'internal',true,1) ON CONFLICT DO NOTHING", [op]);
}

async function ensureRoute(db, operator) {
    await db.query("INSERT INTO routes VALUES ($1,'internal',false,1) ON CONFLICT DO NOTHING", [operator]);
}

function validate({ operator, player }) {
    for (const id of [operator, player]) requireThat(typeof id === 'string' && /^[\w-]{1,80}$/.test(id));
}

async function prepare(db, command) {
    const { id, operator, player, game, stake, action, paid } = command;
    await lock(db, id);
    let wager = await first(db, 'SELECT * FROM wagers WHERE id=$1', [id]);
    if (action === 'bet') {
        validate(command);
        requireThat(
            typeof game === 'string' && /^[\w-]{1,80}$/.test(game) && Number.isSafeInteger(stake) && stake > 0 && stake <= 100000,
        );
        if (!wager) {
            await ensureRoute(db, operator);
            const route = await first(db, 'SELECT * FROM routes WHERE operator=$1 FOR SHARE', [operator]);
            requireThat(route, 403);
            wager = await first(
                db,
                `INSERT INTO wagers(id,operator,player,game,provider,stake,status)
                VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
                [id, operator, player, game, route.provider, stake, route.enabled ? 'pending' : 'rejected'],
            );
        }
        requireThat(
            wager.operator === operator && wager.player === player && wager.game === game && Number(wager.stake) === stake,
            409,
        );
        if (wager.status !== 'pending') return { result: { accepted: wager.status !== 'rejected', provider: wager.provider } };
    } else {
        requireThat(wager && ['refund', 'settle'].includes(action), 409);
        requireThat(
            Number.isSafeInteger(paid) && paid >= 0 && paid <= 100000000 && (action !== 'refund' || paid === Number(wager.stake)),
        );
        if (wager.status !== 'open') {
            requireThat(
                wager.paid !== null && Number(wager.paid) === paid && (action === 'refund') === (wager.status === 'refund'),
                409,
            );
            return { result: { accepted: true, provider: wager.provider } };
        }
    }
    const account = accountId(wager.provider, wager.operator, wager.player);
    const move = { account, reference: id + (action === 'bet' ? ':bet' : ':close'), delta: action === 'bet' ? -stake : paid };
    if (wager.provider === 'external' && !move.delta) {
        const pending = await first(db, 'SELECT 1 FROM remote_operations WHERE reference=$1', [move.reference]);
        requireThat(!pending, 409);
    }
    if (wager.provider === 'internal' || !move.delta) {
        const receipt = move.delta ? await internalMove(db, account, move.delta) : { ok: true };
        return { result: await postReceipt(db, wager, action, move, receipt) };
    }
    const intent = await first(
        db,
        `INSERT INTO remote_operations(reference,wager,request) VALUES($1,$2,$3)
        ON CONFLICT(reference) DO UPDATE SET reference=excluded.reference RETURNING request`,
        [move.reference, id, { ...move, action }],
    );
    requireThat(intent.request.action === action && intent.request.delta === move.delta, 409);
    return { move };
}

async function postReceipt(db, wager, action, move, receipt) {
    const { id, provider } = wager;
    const { reference, delta, account } = move;
    const escrow = 'escrow:' + id;
    const house = 'house:' + wager.operator;
    const transfer = (ref, from, to, amount, balance = null) =>
        db.query(
            'INSERT INTO journal(reference,wager,source,destination,amount,balance_after,external_ref) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [ref, id, from, to, amount, balance, receipt.reference ?? null],
        );
    let status;
    if (action === 'bet') {
        status = receipt.ok ? 'open' : 'rejected';
        if (receipt.ok) await transfer(reference, account, escrow, -delta, receipt.balance);
    } else {
        requireThat(receipt.ok, 502);
        status = action === 'refund' ? 'refund' : delta ? 'win' : 'loss';
        await transfer(id + ':release', escrow, house, wager.stake);
        if (delta) await transfer(reference, house, account, delta, receipt.balance);
    }
    await db.query('UPDATE wagers SET status=$2,paid=$3 WHERE id=$1', [id, status, action === 'bet' ? null : delta]);
    return { accepted: receipt.ok, provider };
}

async function execute(command) {
    const { result, move } = await transaction(db, (c) => prepare(c, command));
    if (result) return result;
    // Provider I/O is outside the database transaction. A lost reply leaves a durable intent.
    const receipt = await external('move', move);
    return transaction(db, async (c) => {
        await lock(c, command.id);
        const row = await first(c, 'SELECT response FROM remote_operations WHERE reference=$1', [move.reference]);
        if (row.response) return row.response;
        const wager = await first(c, 'SELECT * FROM wagers WHERE id=$1', [command.id]);
        const response = await postReceipt(c, wager, command.action, move, receipt);
        await c.query('UPDATE remote_operations SET response=$2 WHERE reference=$1', [move.reference, response]);
        return response;
    });
}

async function reconcile(operator) {
    // All totals are read in one statement, so a concurrent commit cannot split the comparison.
    return first(
        db,
        `WITH totals AS (
          SELECT account,sum(delta) AS amount FROM postings GROUP BY account
        ), scoped AS (
          SELECT * FROM wagers WHERE ($1::text IS NULL OR operator=$1)
        ) SELECT
          (SELECT count(*) FROM accounts a LEFT JOIN totals t USING(account)
             WHERE ($1::text IS NULL OR split_part(a.account,':',2)=$1)
             AND a.balance<>coalesce(t.amount,0)) AS balance_mismatches,
          (SELECT count(*) FROM scoped w LEFT JOIN totals t ON t.account='escrow:'||w.id
             WHERE coalesce(t.amount,0)<>CASE WHEN w.status='open' THEN w.stake ELSE 0 END) AS escrow_mismatches,
          (SELECT count(*) FROM scoped WHERE status='open' AND created<now()-interval '2 minutes') AS overdue,
          (SELECT count(*) FROM remote_operations r JOIN scoped w ON w.id=r.wager WHERE r.response IS NULL) AS unknown,
          (SELECT coalesce(sum(stake),0) FROM scoped WHERE status IN ('win','loss')) AS staked,
          (SELECT coalesce(sum(paid),0) FROM scoped WHERE status IN ('win','loss')) AS paid`,
        [operator],
    );
}

async function report({ operator, id, player, directory, limit = 100, offset = 0 }) {
    requireThat(Number.isInteger(limit) && limit > 0 && limit <= 200 && Number.isInteger(offset) && offset >= 0);
    const routes = (await db.query('SELECT * FROM routes WHERE ($1::text IS NULL OR operator=$1) ORDER BY operator', [operator])).rows;
    if (directory) {
        requireThat(routes.length === 1 && routes[0].operator === operator);
        const players = (
            await db.query(
                `SELECT player, count(*) AS attempts, max(created) AS latest, a.balance
             FROM wagers w LEFT JOIN accounts a ON a.account='internal:'||w.operator||':'||w.player
             WHERE w.operator=$1 GROUP BY player, a.balance ORDER BY latest DESC, player LIMIT $2 OFFSET $3`,
                [operator, limit, offset],
            )
        ).rows;
        return { players };
    }
    const wagers = (
        await db.query(
            `SELECT w.*, COALESCE((SELECT json_agg(j ORDER BY j.created) FROM journal j WHERE j.wager=w.id),'[]') entries,
        EXISTS(SELECT 1 FROM remote_operations r WHERE r.wager=w.id AND response IS NULL) AS unknown
        FROM wagers w WHERE ($1::text IS NULL OR w.operator=$1) AND ($2::uuid IS NULL OR w.id=$2)
        AND ($5::text IS NULL OR w.player=$5)
        ORDER BY w.created DESC, w.id LIMIT $3 OFFSET $4`,
            [operator, id, limit, offset, player],
        )
    ).rows;
    return { routes, wagers, reconciliation: await reconcile(operator) };
}

listen(Number(process.env.FINANCE_PORT), async (route, auth, body) => {
    if (route.startsWith('POST /admin/')) {
        requireThat(matches(auth, 'Bearer ' + admin), 401);
        if (route === 'POST /admin/report') {
            if (body.operator) await ensureRoute(db, body.operator);
            return report(body);
        }
        if (route === 'POST /admin/configure') {
            const { operator, provider, enabled, version } = body;
            requireThat(['internal', 'external'].includes(provider) && typeof enabled === 'boolean' && Number.isInteger(version));
            return transaction(db, async (c) => {
                const next = await first(
                    c,
                    `UPDATE routes SET provider=$2,enabled=$3,version=version+1
                    WHERE operator=$1 AND version=$4 RETURNING *`,
                    [operator, provider, enabled, version],
                );
                requireThat(next, 409);
                await c.query('INSERT INTO route_history(operator,provider,enabled) VALUES($1,$2,$3)', [operator, provider, enabled]);
                return next;
            });
        }
    }
    requireThat(matches(auth, 'Bearer ' + service), 401);
    if (route === 'POST /move') return execute(body);
    if (route === 'POST /balance') {
        validate(body);
        const { operator, player } = body;
        await ensureRoute(db, operator);
        const route = await first(db, 'SELECT * FROM routes WHERE operator=$1', [operator]);
        requireThat(route, 403);
        const account = accountId(route.provider, operator, player);
        const snapshot =
            route.provider === 'external'
                ? await external('balance', { account })
                : await transaction(db, (c) => internalBalance(c, account));
        return { ...snapshot, enabled: route.enabled, provider: route.provider, currency: 'CHIP' };
    }
    requireThat(false, 404);
});
