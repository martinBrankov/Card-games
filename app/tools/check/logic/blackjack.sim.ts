/** Blackjack logic: scripted shoes (blackjack, bust, double, push…) and the payouts. Run with `node tools/check/logic.mjs`. */
import { BlackjackLogic, type BlackjackEmitted } from '../../../src/game/blackjack/BlackjackLogic';
import type { CardData, Rank } from '../../../src/components';

const c = (rank: Rank, suit: CardData['suit'] = 'S'): CardData => ({ rank, suit });
/** Cards in deal order → shoe (dealt from the end). Padded with low cards. */
const stack = (...order: CardData[]) => () => [...Array(20).fill(c('2', 'C')), ...order.reverse()];
const FAST = { dealDelay: 1, dealerDelay: 1, resultDelay: 5, clearDelay: 1 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(logic: BlackjackLogic, phase: 'playerTurn' | 'roundOver' | 'gameOver' | 'betting') {
    const deadline = Date.now() + 2000;
    while (!(phase === 'playerTurn' ? logic.snapshot?.matches('playerTurn') : logic.snapshot?.hasTag(phase))) {
        if (Date.now() > deadline) throw new Error('Blackjack did not reach ' + phase);
        await sleep(2);
    }
}
let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };

async function scenario(name: string, order: CardData[], play: (l: BlackjackLogic) => Promise<void>, expect: (l: BlackjackLogic, ev: BlackjackEmitted[]) => void, rules = {}) {
    const logic = new BlackjackLogic();
    const events: BlackjackEmitted[] = [];
    for (const t of ['shuffled', 'betPlaced', 'cardDealt', 'holeRevealed', 'roundSettled', 'tableCleared', 'bankrupt', 'newGame'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { ...FAST, ...rules }, shuffle: stack(...order) });
    await play(logic);
    console.log(`— ${name}: state=${JSON.stringify(logic.snapshot!.value)}`);
    expect(logic, events);
    logic.destroy();
}
const settled = (ev: BlackjackEmitted[]) => ev.find((e) => e.type === 'roundSettled') as Extract<BlackjackEmitted, { type: 'roundSettled' }> | undefined;

(async () => {
    await scenario('bet validation', [], async (l) => {
        l.send({ type: 'SET_BET', amount: 15 }); check('15 rejected', l.snapshot!.context.bet === 10);
        l.send({ type: 'SET_BET', amount: 50 }); check('50 accepted', l.snapshot!.context.bet === 50);
        l.send({ type: 'SET_BET', amount: 2000 }); check('2000 rejected', l.snapshot!.context.bet === 50);
        check('HIT not allowed while betting', !l.can({ type: 'HIT' }));
    }, () => {});

    await scenario('player blackjack 3:2', [c('A'), c('9'), c('K'), c('7')], async (l) => { l.send({ type: 'DEAL' }); await waitFor(l, 'roundOver'); },
        (l, ev) => { const s = settled(ev); check('outcome blackjack', s?.outcome === 'blackjack', JSON.stringify(s)); check('balance 1015', l.snapshot!.context.balance === 1015); check('hole revealed', ev.some((e) => e.type === 'holeRevealed')); });

    await scenario('stand and win', [c('10'), c('9'), c('9'), c('8'), c('5')], async (l) => { l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); check('player turn', l.snapshot!.matches('playerTurn')); l.send({ type: 'STAND' }); await waitFor(l, 'roundOver'); },
        (l, ev) => { check('win 19 vs 17', settled(ev)?.outcome === 'win'); check('balance 1010', l.snapshot!.context.balance === 1010); check('dealer stood on 17', l.snapshot!.context.dealer.length === 2); });

    await scenario('dealer draws and busts', [c('10'), c('10'), c('8'), c('6'), c('K')], async (l) => { l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); l.send({ type: 'STAND' }); await waitFor(l, 'roundOver'); },
        (l, ev) => { check('dealer bust', settled(ev)?.outcome === 'dealerBust'); check('dealer 3 cards', l.snapshot!.context.dealer.length === 3); });

    await scenario('double down', [c('6'), c('10'), c('5'), c('7'), c('10')], async (l) => { l.send({ type: 'SET_BET', amount: 100 }); l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); check('can double', l.can({ type: 'DOUBLE' })); l.send({ type: 'DOUBLE' }); await waitFor(l, 'roundOver'); },
        (l, ev) => { const s = settled(ev); check('double win 21 vs 17', s?.outcome === 'win' && s.bet === 200, JSON.stringify(s)); check('balance 1200', l.snapshot!.context.balance === 1200); });

    await scenario('hit and bust', [c('10'), c('7'), c('6'), c('10'), c('9')], async (l) => { l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); l.send({ type: 'HIT' }); await waitFor(l, 'roundOver'); },
        (l, ev) => { check('bust', settled(ev)?.outcome === 'bust'); check('dealer did not draw', l.snapshot!.context.dealer.length === 2); check('NEXT_ROUND ok', l.can({ type: 'NEXT_ROUND' })); });

    await scenario('push', [c('10'), c('10'), c('8'), c('8')], async (l) => { l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); l.send({ type: 'STAND' }); await waitFor(l, 'roundOver'); },
        (l, ev) => { check('push', settled(ev)?.outcome === 'push'); check('balance 1000', l.snapshot!.context.balance === 1000); });

    await scenario('broke → game over → new game', [c('10'), c('10'), c('6'), c('10'), c('9')], async (l) => {
        l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); l.send({ type: 'HIT' }); await waitFor(l, 'gameOver');
        check('game over', l.snapshot!.hasTag('gameOver')); check('no next round', !l.can({ type: 'NEXT_ROUND' }));
        l.send({ type: 'NEW_GAME' }); await waitFor(l, 'betting');
    }, (l, ev) => { check('back to betting', l.snapshot!.hasTag('betting')); check('chips reset', l.snapshot!.context.balance === 10); check('bankrupt announced', ev.some((e) => e.type === 'bankrupt')); check('cleared', ev.some((e) => e.type === 'tableCleared')); }, { startingChips: 10 });

    await scenario('next round + reshuffle when low', [c('10'), c('10'), c('8'), c('8')], async (l) => { l.send({ type: 'DEAL' }); await waitFor(l, 'playerTurn'); l.send({ type: 'STAND' }); await waitFor(l, 'roundOver'); l.send({ type: 'NEXT_ROUND' }); await waitFor(l, 'betting'); },
        (l, ev) => { check('betting again', l.snapshot!.hasTag('betting')); check('reshuffled (2 shuffles)', ev.filter((e) => e.type === 'shuffled').length === 2); check('hands empty', l.snapshot!.context.player.length === 0); }, { reshuffleBelow: 30 });

    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
