/** Simulate a trusted operator server. Never embed the operator key in a client. */
import { readFileSync } from 'node:fs';
import { launchUrl } from './games.mjs';
import { address, post } from './http.mjs';

const [operator, player, game] = process.argv.slice(2);
const { operators } = JSON.parse(readFileSync(new URL('./.local/keys.json', import.meta.url)));
if (!Object.hasOwn(operators, operator) || !player || !game) {
    throw Error('Usage: node server/platform/launch.mjs X player42 associations');
}
const base = Number(process.env.BASE_PORT || 9120);
const { ticket } = await post(address(base + 1) + '/v1/launch', operators[operator], { player, game });
if (['roulette', 'slots'].includes(game)) {
    const provider = game === 'roulette' ? 'alpha' : 'beta';
    const keys = JSON.parse(readFileSync(new URL('./.local/providers.json', import.meta.url)));
    console.log(await post(address(base + 8) + '/launch', keys[provider], { ticket }));
} else console.log(launchUrl(base, game, ticket));
