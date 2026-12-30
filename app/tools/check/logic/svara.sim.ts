/** „Свара“ logic: the points of three cards (all the examples of the rules), betting, the svara on a tie, whole games with three bots. Run with `node tools/check/logic.mjs svara`. */
import type { CardData } from '../../../src/components';
import { SvaraLogic } from '../../../src/game/svara/SvaraLogic';
import { act, botTurn, createContext, legalBets, settle, startHand, turnOf } from '../../../src/game/svara/moves';
import { SEATS, bestSeats, evaluateHand, fullDeck, type Seat } from '../../../src/game/svara/rules';
import { winnersOf } from '../../../src/game/online/winners';
import type { SvaraContext } from '../../../src/game/svara/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const pts = (codes: string) => evaluateHand(codes.split(' ').map(c)).points;

// ---- the points (the examples of the rules)
check('32 cards, 7 to A', fullDeck().length === 32 && fullDeck().every((x) => !['2', '3', '4', '5', '6'].includes(x.rank)));
for (const [hand, want] of [
    ['10S 10D AC', 11], ['JS QD 10C', 10], ['8C KH 9D', 10], ['KH 9H QC', 19], ['AS AD 10C', 22], ['8S AD 7C', 22], ['10D 9D JD', 29],
    ['QC QH QD', 30], ['7C KH KD', 31], ['AC AH AD', 33], ['7C 7H 7D', 34], ['AH KH QH', 31], ['7C AH KH', 32], ['7H 7D 7S', 34], ['AS AH 7C', 33], ['9C 9D 9H', 27],
] as const) check(`${hand} = ${want}`, pts(hand) === want, `${pts(hand)}`);
check('three sevens beat three aces', pts('7S 7D 7H') > pts('AC AH AD'));

// ---- betting and the svara
const stacked = (hands: Record<Seat, string>): (() => CardData[]) => () => {
    // dealt from the end: one card to each seat in turn (you deal first: order georgi, maria, you), three rounds
    const order: Seat[] = ['georgi', 'maria', 'you'];
    const deck: CardData[] = [];
    for (let i = 0; i < 3; i++) for (const seat of order) deck.push(c(hands[seat].split(' ')[i]));
    const rest = fullDeck().filter((x) => !deck.some((d) => d.rank === x.rank && d.suit === x.suit));
    return [...rest, ...deck.reverse()];
};
{
    let ctx: SvaraContext = createContext({ shuffle: stacked({ you: 'AH KH QH', georgi: '8S 9D 10C', maria: 'JS JD 8C' }), random: () => 0.5 });
    ctx = startHand(ctx).context;
    check('the ante: 10 each, pot 30, three cards each', ctx.pot === 30 && SEATS.every((s) => ctx.balances[s] === 290 && ctx.hands[s].length === 3), `${ctx.hands.you.map((x) => x.rank + x.suit).join(' ')}`);
    check('the player (dealer) acts last: Георги first', ctx.dealer === 'you' && ctx.pending[0] === 'georgi');
    ctx = act(ctx, 'georgi', 'bet')!.context;
    ctx = act(ctx, 'maria', 'raise')!.context;
    check('a raise: everybody else answers it', ctx.pending.join() === 'you,georgi' && ctx.betting.currentBet === 20);
    ctx = act(ctx, 'you', 'raise')!.context;
    ctx = act(ctx, 'georgi', 'raise')!.context;
    check('at most three raises', !legalBets(ctx, 'maria').some((o) => o.kind === 'raise') && ctx.betting.raises === 3);
    ctx = act(ctx, 'maria', 'call')!.context;
    ctx = act(ctx, 'you', 'call')!.context;
    const end = settle(ctx);
    check('the most points take the pot (A♥ K♥ Q♥ = 31)', end.context.result?.winners.join() === 'you' && end.context.balances.you === 290 - 40 + 30 + 120, `${end.context.balances.you}`);
}
{
    let ctx: SvaraContext = createContext({ shuffle: stacked({ you: 'AH KH 7D', georgi: 'AS KS 8D', maria: '9C 8C 10D' }), random: () => 0.5 });
    ctx = startHand(ctx).context;
    for (const seat of ['georgi', 'maria', 'you'] as Seat[]) ctx = act(ctx, seat, 'check')!.context;
    const tie = settle(ctx);
    check('equal points (21 and 21): a svara, the pot stays', tie.context.result?.svara === true && tie.context.pot === 30 && tie.context.svara?.join() === 'georgi,you' && tie.context.balances.you === 290);
    const again = startHand({ ...tie.context, shuffle: stacked({ you: 'AH AD 7H', georgi: '8S 9S 10H', maria: '7S 8D 9H' }) });
    check('the svara: only the tied seats, no ante, the old pot', again.context.active.sort().join() === 'georgi,you' && again.context.pot === 30 && again.context.balances.you === 290 && again.events[0].type === 'handStarted' && (again.events[0] as { svara: boolean }).svara);
}
check('bestSeats: several when equal', bestSeats([{ seat: 'you', score: { points: 21, category: 'suit' } }, { seat: 'maria', score: { points: 21, category: 'suit' } }]).length === 2);

// ---- whole games through the pure rules (no timers): the player bets at random, all chips are kept
function game(seed: number): { over: boolean; hands: number; svaras: number } {
    let s = seed;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let ctx = createContext({ random });
    let hands = 0;
    let svaras = 0;
    for (; hands < 400 && !ctx.gameWinner; hands++) {
        ctx = startHand(ctx).context;
        for (let guard = 0; guard < 40 && ctx.active.length > 1 && ctx.pending.length; guard++) {
            const seat = turnOf(ctx)!;
            if (seat === 'you') {
                const options = legalBets(ctx, 'you');
                ctx = act(ctx, 'you', options[Math.floor(random() * options.length)].kind)!.context;
            } else ctx = botTurn(ctx)!.context;
        }
        ctx = settle(ctx).context;
        if (ctx.result?.svara) svaras++;
        const total = SEATS.reduce((sum, seat) => sum + ctx.balances[seat], 0) + ctx.pot;
        if (total !== 900 || SEATS.some((seat) => ctx.balances[seat] < 0)) {
            check(`game ${seed}: chips kept, never below 0`, false, `${total}`);
            break;
        }
    }
    return { over: ctx.gameWinner !== null, hands, svaras };
}
let over = 0;
let svaras = 0;
for (let seed = 1; seed <= 40; seed++) {
    const r = game(seed * 31337);
    if (r.over) over++;
    svaras += r.svaras;
}
check('40 whole games (400 hands at most): chips kept, never below 0, svaras happen, some games end', over > 0 && svaras > 0, `${over}/40 ended, ${svaras} svaras`);
{
    // the machine deals, a bot acts after its delay, the player's bet is taken
    const logic = new SvaraLogic();
    logic.start({ rules: { botDelay: 0, dealDelay: 0, resultDelay: 0 }, random: () => 0.3 });
    check('the machine starts dealing', logic.snapshot!.matches('dealing'));
    logic.destroy();
}
check('every seat can win an online game', SEATS.every((seat, i) => winnersOf('svara', { gameWinner: seat })?.join() === String(i)));
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
