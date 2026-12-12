import { first } from '../database.mjs';
import { address, post, requireThat, secret } from '../http.mjs';

export const accountId = (provider, operator, player) => [provider, operator, player].join(':');

// The initial 1000 chips are sandbox funds. Opening them creates a balanced transfer too.
export async function internalBalance(db, account) {
    const made = await first(db, 'INSERT INTO accounts(account,balance) VALUES ($1,1000) ON CONFLICT DO NOTHING RETURNING account', [
        account,
    ]);
    if (made)
        await db.query("INSERT INTO journal(reference,source,destination,amount,balance_after) VALUES($1,'demo:mint',$2,1000,1000)", [
            'initial:' + account,
            account,
        ]);
    const row = await first(db, 'SELECT balance,version FROM accounts WHERE account=$1', [account]);
    return { balance: Number(row.balance), version: Number(row.version) };
}

export async function internalMove(db, account, delta) {
    await internalBalance(db, account);
    const row = await first(
        db,
        `UPDATE accounts SET balance=balance+$2, version=version+1
        WHERE account=$1 AND balance+$2>=0 RETURNING balance, version`,
        [account, delta]
    );
    return row ? { ok: true, balance: Number(row.balance), version: Number(row.version) } : { ok: false };
}

// A provider must guarantee a stable response for every retry of the same reference.
export async function external(action, data) {
    const result = await post(address(process.env.WALLET_PORT) + '/' + action, secret('WALLET_KEY'), data);
    requireThat(
        typeof result.ok === 'boolean' &&
            Number.isSafeInteger(result.balance) &&
            result.balance >= 0 &&
            Number.isSafeInteger(result.version) &&
            result.version >= 0 &&
            (!data.reference || result.reference === data.reference),
        502
    );
    return result;
}
