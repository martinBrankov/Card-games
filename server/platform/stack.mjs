import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

export function casinoStack(base, operators, run, dir = '.local') {
    const key = () => randomBytes(32).toString('hex');
    const config = (name) => readFileSync(dir + '/' + name + '.json', 'utf8');
    const WALLET_PORT = base + 4,
        FINANCE_PORT = base + 5,
        CASINO_PORT = base + 6,
        REPLAY_PORT = base + 7;
    const WALLET_KEY = key(),
        FINANCE_KEY = key(),
        GAME_KEY = key(),
        REPORT_KEY = key(),
        REPLAY_KEY = key();
    run('finance/simulator.mjs', { WALLET_PORT, WALLET_KEY, SIM_DB: dir + '/sim.sqlite' });
    run('finance/main.mjs', {
        FINANCE_PORT,
        FINANCE_KEY,
        REPORT_KEY,
        WALLET_PORT,
        WALLET_KEY,
        DB_CONFIG: config('finance'),
        OPERATORS: JSON.stringify(Object.keys(operators)),
    });
    run('casino/main.mjs', { FINANCE_PORT, FINANCE_KEY, CASINO_PORT, GAME_KEY, REPLAY_KEY, DB_CONFIG: config('casino') });
    run('replay/main.mjs', { REPLAY_PORT, REPLAY_KEY, REPORT_KEY, CASINO_PORT });
    return {
        game: { CASINO_PORT, GAME_KEY, SETTLEMENT_DB: dir + '/flight-outbox.sqlite' },
        report: { FINANCE_PORT, REPLAY_PORT, REPORT_KEY },
    };
}
