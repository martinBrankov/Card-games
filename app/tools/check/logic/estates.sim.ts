/** „Игра с имоти“: rents, houses, the pot, cards, bankruptcy, whole games against a fixed player, the machine. Run with `node tools/check/logic.mjs estates`. */
import { EstatesLogic } from '../../../src/game/estates/EstatesLogic';
import { botTurn, build, buy, createContext, mayBuild, roll, skip } from '../../../src/game/estates/moves';
import { CARDS, PASS_START, ROUNDS, SPACES, START_MONEY, TAX, canBuild, houseCost, rentOf } from '../../../src/game/estates/rules';
import type { EstatesContext } from '../../../src/game/estates/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

{
    check('24 spaces, 16 towns in 8 pairs, 10 cards', SPACES.length === 24 && SPACES.filter((s) => s.kind === 'town').length === 16 && CARDS.length === 10);
    const owners = SPACES.map(() => null) as ('player' | 'bot' | null)[];
    const houses = SPACES.map(() => 0);
    owners[1] = 'bot';
    check('rent: a tenth of the price', rentOf(1, owners, houses) === 6);
    owners[3] = 'bot';
    check('… double with the whole pair', rentOf(1, owners, houses) === 12);
    check('houses only on a whole pair, evenly', canBuild(1, 'bot', owners, houses) && !canBuild(4, 'bot', owners, houses));
    houses[1] = 1;
    check('… one house: ×5', rentOf(1, owners, houses) === 30 && !canBuild(1, 'bot', owners, houses) && canBuild(3, 'bot', owners, houses));
}
{
    let ctx = createContext({ random: seeded(1) });
    ctx = roll(ctx, 'player', [2, 3]).context;
    check('5 from the start: a tax into the pot', ctx.at.player === 5 && ctx.pot === TAX && ctx.money.player === START_MONEY - TAX && ctx.turn === 'bot');
    ctx = { ...ctx, turn: 'player', phase: 'roll', at: { ...ctx.at, player: 20 } };
    ctx = roll(ctx, 'player', [3, 4]).context;
    check('round past the start: +200, then the offer', ctx.at.player === 3 && ctx.money.player === START_MONEY - TAX + PASS_START && ctx.phase === 'buy');
    ctx = buy(ctx, 'player').context;
    check('bought', ctx.owners[3] === 'player' && ctx.turn === 'bot');
    const fair = roll({ ...ctx, turn: 'bot', phase: 'roll', at: { ...ctx.at, bot: 9 } }, 'bot', [1, 2]).context;
    check('the fair pays the pot out', fair.at.bot === 12 && fair.pot === 0 && fair.money.bot === START_MONEY + TAX);
    const poor: EstatesContext = { ...createContext({ random: seeded(2) }), money: { player: 10, bot: 1500 }, owners: SPACES.map((_, i) => (i === 23 || i === 22 ? 'bot' : null)), houses: SPACES.map((_, i) => (i >= 22 ? 3 : 0)), at: { player: 20, bot: 0 } };
    const broke = roll(poor, 'player', [1, 2]).context;
    check('a rent beyond all you have: bankrupt, the game is lost', broke.result === 'lost' && broke.reason === 'bankrupt');
    check('a house costs half a town', houseCost(23) === 200 && houseCost(1) === 30);
}

/** The test player: buys keeping 150, builds keeping 300. */
function playerTurn(ctx: EstatesContext, random: () => number): EstatesContext {
    let c = ctx;
    for (let i = 0; i < SPACES.length; i++) if (mayBuild(c, 'player', i) && c.money.player - houseCost(i) >= 300) c = build(c, 'player', i).context;
    const die = () => 1 + Math.floor(random() * 6);
    c = roll(c, 'player', [die(), die()]).context;
    if (!c.result && c.phase === 'buy' && c.turn === 'player') {
        const price = SPACES[c.at.player].price ?? 0;
        c = (c.money.player - price >= 150 ? buy(c, 'player') : skip(c, 'player')).context;
    }
    return c;
}
function game(level: string, seed: number): EstatesContext {
    const random = seeded(seed);
    let ctx = createContext({ level, random });
    let guard = 0;
    while (!ctx.result && guard++ < 500) ctx = ctx.turn === 'player' ? playerTurn(ctx, random) : botTurn(ctx).context;
    return ctx;
}
{
    const tally = (level: string) => {
        const r = { won: 0, lost: 0, draw: 0, bankrupt: 0, rounds: 0 };
        for (let i = 0; i < 60; i++) {
            const ctx = game(level, 1000 + i);
            r[ctx.result ?? 'draw']++;
            if (ctx.reason === 'bankrupt') r.bankrupt++;
            r.rounds += ctx.round;
        }
        return { ...r, rounds: Math.round(r.rounds / 60) };
    };
    const easy = tally('easy');
    const hard = tally('hard');
    check('every game ends (a bankruptcy or the last round)', easy.won + easy.lost + easy.draw === 60 && easy.rounds <= ROUNDS, `easy ${JSON.stringify(easy)}`);
    check('hard Георги beats the same player more often than easy', hard.lost > easy.lost, `hard ${JSON.stringify(hard)}`);
}
async function machine(): Promise<void> {
    const logic = new EstatesLogic();
    logic.start({ level: 'medium', botDelay: 0, random: seeded(6) });
    check('the player rolls first', logic.snapshot?.hasTag('playerRoll') === true);
    logic.send({ type: 'ROLL', dice: [7, 0] as unknown as [number, number] });
    check('dice off 1–6 are refused', logic.snapshot?.context.at.player === 0);
    logic.send({ type: 'ROLL', dice: [2, 1] });
    check('3: a free town is offered', logic.snapshot?.hasTag('playerBuy') === true && logic.snapshot.context.at.player === 3);
    logic.send({ type: 'BUY' });
    await sleep(40);
    check('bought; Георги plays his turn; the player rolls again', logic.snapshot?.context.owners[3] === 'player' && logic.snapshot.hasTag('playerRoll') === true && logic.snapshot.context.round === 2);
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
