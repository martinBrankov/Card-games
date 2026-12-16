/** War logic: card order, single and repeated wars, shortage, normal end, the limit, restart, the 52-card invariant and double taps. Run with `node tools/check/logic.mjs`. */
import { WarLogic } from '../../../src/game/war/WarLogic';
import { collect, createContext, deal, playOne, judge, type Step } from '../../../src/game/war/moves';
import { fullDeck, type Side } from '../../../src/game/war/rules';
import type { WarContext, WarEmitted } from '../../../src/game/war/types';
import type { CardData, Rank, Suit } from '../../../src/components';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Waits until `ready()` holds, at most 3 s. The machine runs on real timers, and on a busy computer (parallel
 * simulations, a browser test) they fire late: a fixed sleep made these checks fail at random.
 */
const until = async (ready: () => boolean, ms = 3000) => {
    const end = Date.now() + ms;
    while (!ready() && Date.now() < end) await sleep(5);
};

const H = (text: string): CardData[] => (text ? text.split(' ') : []).map((t) => ({ rank: t.slice(0, -1) as Rank, suit: t.slice(-1) as Suit }));
const code = (cards: CardData[]) => cards.map((c) => c.rank + c.suit).join(' ');

function playCards(ctx: WarContext, count: number): Step {
    const events: WarEmitted[] = [];
    for (let i = 0; i < count; i++) {
        const step = playOne(ctx);
        ctx = step.context;
        events.push(...step.events);
    }
    return { context: ctx, events };
}
const flip = (ctx: WarContext) => playCards(ctx, 2);
const war = (ctx: WarContext) => playCards(ctx, 2 * (1 + ctx.rules.warDown));

/** Plays one full comparison with the pure rules: flip → judge → (collect | war → judge …). Returns the context and the announcements. */
function turn(ctx: WarContext): { ctx: WarContext; events: WarEmitted[] } {
    const events: WarEmitted[] = [];
    const apply = (step: Step) => { ctx = step.context; events.push(...step.events); };
    apply(flip(ctx));
    apply(judge(ctx));
    while (ctx.verdict === 'tie') { apply(war(ctx)); apply(judge(ctx)); }
    if (ctx.verdict === 'win') apply(collect(ctx));
    return { ctx, events };
}
const start = (you: string, georgi: string, rules = {}) => deal(createContext({ queues: { you: H(you), georgi: H(georgi) }, rules })).context;
const total = (c: WarContext) => [...c.decks.you, ...c.decks.georgi, ...c.stake].map((x) => x.rank + x.suit);

// ---- the deal: 26 : 26, 52 unique cards
const dealt = deal(createContext({ shuffle: () => fullDeck().reverse() })).context;
check('deal 26 : 26', dealt.decks.you.length === 26 && dealt.decks.georgi.length === 26);
check('deal has 52 unique cards', new Set(total(dealt)).size === 52);
check('nothing on the table at the start', dealt.stake.length === 0 && dealt.result === null);

// ---- ranks: K beats 9, A beats K, 10 beats 9, suits do not matter
let r = turn(start('KH 2S 3S', '9C 4S 5S'));
check('K♥ vs 9♣: player takes both', r.ctx.decks.you.length === 4 && r.ctx.decks.georgi.length === 2);
check('winner gets the pair in play order (player first)', code(r.ctx.decks.you) === '2S 3S KH 9C', code(r.ctx.decks.you));
r = turn(start('KS 2S', 'AH 4S'));
check('A beats K (Georgi wins, his card goes after the player\'s)', code(r.ctx.decks.georgi) === '4S KS AH', code(r.ctx.decks.georgi));
const answer = playOne(r.ctx);
check('previous winner leads alone', code(answer.context.stake) === '4S' && answer.context.table.you === null);
check('player answers second', code(playOne(answer.context).context.stake) === '4S 2S');
check('10 beats 9', turn(start('10S 2S', '9H 3S')).ctx.score.you === 1);
check('J < Q < K < A', ['JS QH', 'QS KH', 'KS AH'].every((p) => turn(start(p.split(' ')[0] + ' 2S', p.split(' ')[1] + ' 3S')).ctx.score.georgi === 1));
check('one flip reveals exactly one card each', flip(start('KH 2S', '9C 3S')).context.stake.length === 2);

// ---- a single war: 9 : 9, then 3 down + 1 up each
let ctx = start('9H 1S 2S 3S QS 5S 6S', '9C 4S 5S 6S 7S 8S 2D'.replace('1S', '2C'));
ctx = { ...ctx, decks: { you: H('9H 2S 3S 4S QS 5S 6S'), georgi: H('9C 2H 3H 4H JD 5H 6H') } };
let step = flip(ctx); ctx = step.context;
step = judge(ctx); ctx = step.context;
check('equal ranks of different suits start a war', ctx.verdict === 'tie' && step.events[0].type === 'tie' && ctx.stake.length === 2);
step = war(ctx); ctx = step.context;
check('war adds 3 down + 1 up each: stake 10', ctx.stake.length === 10 && ctx.decks.you.length === 2 && ctx.decks.georgi.length === 2);
check('stake order: pairs, player first', code(ctx.stake) === '9H 9C 2S 2H 3S 3H 4S 4H QS JD', code(ctx.stake));
ctx = judge(ctx).context;
check('war: Q beats J', ctx.verdict === 'win' && ctx.winner === 'you');
step = collect(ctx); ctx = step.context;
check('winner takes the whole stake in play order', code(ctx.decks.you) === '5S 6S 9H 9C 2S 2H 3S 3H 4S 4H QS JD' && ctx.decks.georgi.length === 2, code(ctx.decks.you));
check('52-card style invariant (no card lost or doubled)', new Set(total(ctx)).size === 14 && total(ctx).length === 14);

// ---- two ties in a row: 2 → 10 → 18, then one winner takes all 18
ctx = start('8S 2S 3S 4S 9S 3C 4C 5C 6C KS 2H', '8H 2D 3D 4D 9H 3H 4H 5H 7H 2C');
const sizes: number[] = [];
ctx = flip(ctx).context; ctx = judge(ctx).context; sizes.push(ctx.stake.length);
ctx = war(ctx).context; ctx = judge(ctx).context; sizes.push(ctx.stake.length);
check('second tie keeps the whole stake', ctx.verdict === 'tie');
ctx = war(ctx).context; ctx = judge(ctx).context; sizes.push(ctx.stake.length);
check('stake grows 2 → 10 → 18', sizes.join() === '2,10,18', sizes.join());
check('next compare with different ranks: winner takes all 18', ctx.verdict === 'win' && collect(ctx).events[0].type === 'collected' && (collect(ctx).events[0] as { won: number }).won === 18);
check('18 on the table keep unique cards', new Set(total(ctx)).size === total(ctx).length && total(ctx).length === 21);


// ---- shortage
ctx = start('9S 2S 3S', '9H 2H 3H 4H 5H');
ctx = flip(ctx).context; let s2 = judge(ctx);
check('only the player is short: Georgi wins', s2.context.result?.winner === 'georgi' && s2.context.result?.reason === 'shortage');
ctx = start('9S 2S 3S 4S 5S', '9H 2H');
s2 = judge(flip(ctx).context);
check('only Georgi is short: the player wins', s2.context.result?.winner === 'you' && s2.context.result?.reason === 'shortage');
ctx = start('9S 2S 3S', '9H 2H');
s2 = judge(flip(ctx).context);
check('both short: a draw', s2.context.result?.winner === null && s2.context.result?.reason === 'bothShort');
ctx = start('9S 2S 3S 4S 5S', '9H 2H 3H 4H 5H');
check('exactly four cards each is enough for war', judge(flip(ctx).context).context.verdict === 'tie');

// ---- normal end
r = turn(start('AS', '2S'));
check('empty deck after collecting: the other wins', r.ctx.result?.winner === 'you' && r.ctx.result?.reason === 'empty' && r.events.some((e) => e.type === 'ended'));
r = turn(start('2S', 'AS'));
check('player out of cards: Georgi wins', r.ctx.result?.winner === 'georgi');

// ---- limit: the tie / limit counts war reveals too; a win by the rules comes first
r = turn(start('2S 3S 4S', '3H 2H 4H', { limit: 1 }));
check('limit reached with cards left: a draw', r.ctx.result?.winner === null && r.ctx.result?.reason === 'limit', JSON.stringify(r.ctx.result));
r = turn(start('AS', '2H', { limit: 1 }));
check('at the limit the rules win comes first', r.ctx.result?.winner === 'you' && r.ctx.result?.reason === 'empty');
ctx = start('9S 2S 3S 4S 5S 6S', '9H 2H 3H 4H 5H 6H', { limit: 2 });
ctx = judge(flip(ctx).context).context;
ctx = judge(war(ctx).context).context;
check('war reveals count as comparisons (2 = limit)', ctx.comparisons === 2);
ctx = start('9S 2S 3S 4S 5S 6S', '9H 2H 3H 4H 5H 6H', { limit: 1 });
check('a tie at the limit ends in a draw', judge(flip(ctx).context).context.result?.reason === 'limit');
// shortage beats the limit
ctx = start('9S 2S', '9H 2H 3H 4H 5H', { limit: 1 });
check('shortage win comes before the limit', judge(flip(ctx).context).context.result?.reason === 'shortage');

// ---- a real cyclic game ends at the limit (bots always flip)
{
    let c = deal(createContext({ queues: { you: H('2S 3S 6S'), georgi: H('4H 7H 5H') }, rules: { limit: 40 } })).context;
    for (let i = 0; i < 100 && !c.result; i++) c = turn(c).ctx;
    check('cyclic game ends at the limit', c.result?.reason === 'limit' && c.comparisons === 40, `${c.comparisons} ${JSON.stringify(c.result)}`);
}

// ---- random full games: invariant at every step
{
    let bad = '';
    let ended = 0;
    for (let seed = 1; seed <= 30; seed++) {
        let x = seed * 9301 + 49297;
        const random = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
        let c = deal(createContext({ random })).context;
        while (!c.result && !bad) {
            c = turn(c).ctx;
            const all = total(c);
            if (all.length !== 52 || new Set(all).size !== 52) bad = `seed ${seed}: ${all.length} cards, ${new Set(all).size} unique`;
        }
        if (c.result) ended++;
    }
    check('30 random games finish with 52 unique cards in every step', ended === 30 && !bad, bad);
}

(async () => {
    // ---- the machine: phases, double taps, restart
    const events: string[] = [];
    const logic = new WarLogic();
    logic.on$('placed').subscribe((event) => events.push(event.side));
    logic.on$('revealed').subscribe(() => events.push('revealed'));
    logic.on$('collected').subscribe(() => events.push('collected'));
    logic.on$('ended').subscribe(() => events.push('ended'));
    logic.start({ rules: { stepDelay: 5, revealDelay: 20, collectDelay: 20, warDelay: 20 }, queues: { you: H('KH 2S 3S'), georgi: H('9C 4S 5S') } });
    check('starts ready on 3 : 3', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.decks.you.length === 3);
    logic.send({ type: 'FLIP' }); logic.send({ type: 'FLIP' }); logic.send({ type: 'WAR' });
    check('double tap: only your card was turned', logic.snapshot?.context.stake.length === 1 && logic.snapshot.context.comparisons === 0 && events.join() === 'you');
    check('busy while the cards move', logic.snapshot?.hasTag('busy') === true);
    await until(() => events.join() === 'you,georgi,revealed,collected' && logic.snapshot?.hasTag('ready') === true);
    check('then collected and ready again', events.join() === 'you,georgi,revealed,collected' && logic.snapshot?.hasTag('ready') === true);

    events.length = 0;
    logic.start({ rules: { stepDelay: 5, revealDelay: 5, collectDelay: 5 }, queues: { you: H('2H AS 3S'), georgi: H('KS 4S 5S') } });
    logic.send({ type: 'FLIP' });
    await until(() => logic.snapshot?.hasTag('ready') === true && events.join() === 'you,georgi,revealed,collected,georgi');
    check('bot wins and leads, then waits for a tap', logic.snapshot?.hasTag('ready') === true && events.join() === 'you,georgi,revealed,collected,georgi');
    logic.send({ type: 'FLIP' });
    await until(() => logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.stake.length === 0 && logic.snapshot.context.winner === 'you');
    check('lead returns to player', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.stake.length === 0 && logic.snapshot.context.winner === 'you');

    // war through the machine
    logic.start({ rules: { stepDelay: 5, revealDelay: 5, collectDelay: 5, warDelay: 5 }, queues: { you: H('9S 2S 3S 4S 5S 6S'), georgi: H('9H 2H 3H 4H 5H 6H') } });
    logic.send({ type: 'FLIP' });
    await until(() => logic.snapshot?.hasTag('tie') === true);
    check('tie waits for first hidden card', logic.snapshot?.hasTag('tie') === true);
    logic.send({ type: 'FLIP' });
    check('FLIP is ignored in a tie', logic.snapshot?.hasTag('tie') === true && logic.snapshot.context.comparisons === 1);
    for (let i = 0; i < 3; i++) {
        logic.send({ type: 'WAR' }); logic.send({ type: 'WAR' });
        check('one hidden card per tap', logic.snapshot?.context.stake.length === 3 + 2 * i && logic.snapshot.context.table.you === null);
        await until(() => logic.snapshot?.hasTag('tie') === true && logic.snapshot.context.stake.length === 4 + 2 * i && logic.snapshot.context.comparisons === 1);
        check('wait for the next pair', logic.snapshot?.hasTag('tie') === true && logic.snapshot.context.stake.length === 4 + 2 * i && logic.snapshot.context.comparisons === 1);
    }
    logic.send({ type: 'WAR' });
    await until(() => logic.snapshot?.hasTag('over') === true && logic.snapshot.context.result?.reason === 'bothShort' && logic.snapshot.context.wars === 1);
    check('after the final reveal a repeated tie with one card each is a draw', logic.snapshot?.hasTag('over') === true && logic.snapshot.context.result?.reason === 'bothShort' && logic.snapshot.context.wars === 1);
    logic.send({ type: 'FLIP' });
    check('no moves after the end', logic.snapshot?.hasTag('over') === true);

    // restart clears everything
    logic.send({ type: 'NEW_GAME' });
    const c = logic.snapshot!.context;
    check('new game: cleared stake, score, counters, result', logic.snapshot?.hasTag('ready') === true && c.stake.length === 0 && c.comparisons === 0 && c.wars === 0 && c.result === null && c.score.you === 0);

    // restart during an animation cancels the pending delay
    logic.start({ rules: { stepDelay: 5, revealDelay: 30, collectDelay: 30, warDelay: 30 }, queues: { you: H('KH 2S 3S'), georgi: H('9C 4S 5S') } });
    logic.send({ type: 'FLIP' });
    logic.start({ rules: { stepDelay: 5, revealDelay: 30, collectDelay: 30, warDelay: 30 }, queues: { you: H('KH 2S 3S'), georgi: H('9C 4S 5S') } });
    await sleep(80);
    check('restart mid-animation: the old timer does nothing', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.comparisons === 0);
    logic.destroy();

    // full 26 : 26 deal through the machine
    const full = new WarLogic();
    full.start({});
    const side = (s: Side) => full.snapshot!.context.decks[s].length;
    check('new game starts at 26 : 26', side('you') === 26 && side('georgi') === 26);
    full.destroy();

    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
