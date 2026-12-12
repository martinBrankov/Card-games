// Read-only projection. Neither wallet credentials nor game command credentials are available here.
import { address, listen, matches, post, requireThat, secret } from '../http.mjs';
const readKey = secret('REPLAY_KEY'),
    admin = secret('REPORT_KEY');
listen(Number(process.env.REPLAY_PORT), async (route, auth, { id }) => {
    requireThat(matches(auth, 'Bearer ' + admin), 401);
    requireThat(route === 'POST /replay' && typeof id === 'string', 400);
    const { round, events } = await post(address(process.env.CASINO_PORT) + '/history', readKey, { id });
    const result = events.find((e) => e.kind === 'result')?.details;
    const final = round.status === 'closed';
    const net = final ? result.paid - Number(round.stake) : null;
    const verified =
        final && round.game === 'flight' && result.action === 'settle'
            ? result.paid === Math.floor(Number(round.stake) * (result.detail.multiplier ?? 0))
            : null;
    return { round, events, net, verified };
});
