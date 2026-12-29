/**
 * The games in real time at a table of the server (`online/ArcadeTable`): whole games played by simulated fingers,
 * without waiting for the clock. Checked: a game ends, both sides see the same game, turning it twice changes nothing,
 * and a table with real connections starts, streams and gives a lost player's place to the bot.
 */
import { online as airHockey } from '../../../src/game/air-hockey/online';
import { online as tableTennis } from '../../../src/game/table-tennis/online';
import { TableServer } from '../../../src/game/online/TableServer';

let failed = 0;
const check = (ok: boolean, text: string) => {
    if (!ok) failed++;
    console.log((ok ? '✓ ' : '✗ ') + text);
};
/** Seconds of the game played now. */
let clock = 0;
const near = (a: number, b: number) => Math.abs(a - b) < 0.2;

/** Where a finger goes: to the puck or the ball on the player's own screen, not always exactly. */
const FINGERS: Record<string, (c: any) => any[]> = {
    'air-hockey': (c) => {
        // draws back behind the puck, then hits through it
        const swing = clock % 0.6 > 0.3;
        const [x, y] = c.ice.puck;
        return [{ type: 'AIM', x: x + 70 * Math.sin(clock * 1.7) * Math.sin(clock * 0.9 + x), y: y > 260 && swing ? y - 20 : Math.max(430, y + 50) }];
    },
    'table-tennis': (c) => {
        const [b, t] = [c.ball, c.ball.vy > 0 ? Math.max(0, (505 - c.ball.y) / c.ball.vy) : 0];
        return [{ type: 'AIM', x: b.x + b.vx * t + (Math.random() - 0.5) * 60, y: 505 }, ...(c.waiting && c.server === 'player' ? [{ type: 'SERVE' }] : [])];
    },
};

for (const { arcade: rules } of [airHockey, tableTennis] as { arcade: any }[]) {
    for (const rival of [true, false]) {
        let state = rules.create(Math.random);
        let seconds = 0;
        let points = 0;
        let same = true;
        const go = (step: { state: any; events: any[] }) => {
            state = step.state;
            points += step.events.filter((e) => e.type === 'goal' || e.type === 'point').length;
        };
        for (; seconds < 1500 && !rules.over(state); seconds += 1 / 60) {
            clock = seconds;
            for (const side of rival ? ([0, 1] as const) : ([0] as const)) {
                const { context } = rules.view(state, side === 1);
                for (const event of FINGERS[rules.id](context)) go(rules.input(state, event, side));
            }
            go(rules.tick(state, 1 / 60, rival));
            if (Math.random() < 0.02) {
                const [one, two] = [rules.view(rules.turn(state), false).context, rules.view(state, true).context];
                const [p, q] = [one.ice?.puck ?? [one.ball.x, one.ball.y], two.ice?.puck ?? [two.ball.x, two.ball.y]];
                same &&= near(p[0], q[0]) && near(p[1], q[1]);
                if (Math.random() < 0.1) state = rules.turn(rules.turn(state));
            }
        }
        check(rules.over(state), `${rules.id} ${rival ? 'of two people' : 'against the bot'}: over after ${Math.round(seconds)} s and ${points} points`);
        check(same, `${rules.id}: the same game from the other side`);
    }
}

async function table(game: typeof airHockey | typeof tableTennis): Promise<void> {
    // nobody touches the screen here: the time without a touch may not run out
    const server = new TableServer(game, { pace: 0.02, turnMs: 60_000_000, private: true });
    const got: any[][] = [[], []];
    const sessions = [0, 1].map((i) => {
        const session = server.connect({ send: (m) => void got[i].push(m) }, { operator: '', player: String(i), name: 'Играч' + i });
        session.receive({ type: 'table:join', ts: 0 });
        return session;
    });
    await new Promise((r) => setTimeout(r, 700));
    const views = (i: number) => got[i].filter((m) => m.type === 'table:view').length;
    check(views(0) > 10 && views(1) > 10, `${game.id}: both screens get pictures (${views(0)} and ${views(1)} in 0,7 s)`);
    sessions[0].receive({ type: 'table:leave', ts: 0 });
    const still = views(1);
    await new Promise((r) => setTimeout(r, 100));
    check(got[1].some((m) => m.type === 'match:left' && m.payload.won) && views(1) === still, `${game.id}: the one who stays has won and is asked about a bot`);
    sessions[1].receive({ type: 'match:bot', payload: { yes: true }, ts: 0 });
    const before = views(1);
    await new Promise((r) => setTimeout(r, 400));
    check(got[1].some((m) => m.type === 'table:left') && views(1) > before + 5, `${game.id}: the game goes on with a bot when one leaves`);
    sessions[1].receive({ type: 'table:leave', ts: 0 });
    check(server.roomCount === 0, `${game.id}: nobody left, no table`);
    server.dispose();
}

void Promise.all([table(airHockey), table(tableTennis)]).then(() => {
    console.log(failed ? `✗ ${failed} failures` : '✓ the games in real time');
    process.exit(failed ? 1 : 0);
});
