/** Baccarat logic: the drawing table, naturals, payouts, shoe handling, double press. Run with `node tools/check/logic.mjs baccarat`. */
import { BaccaratLogic, type BaccaratEmitted } from '../../../src/game/baccarat/BaccaratLogic';
import { bankerDraws, handTotal, maxBetFor, newShoe, payoutFor, DEFAULT_RULES } from '../../../src/game/baccarat/rules';
import type { CardData, Rank } from '../../../src/components';

const c = (rank: Rank, suit: CardData['suit'] = 'S'): CardData => ({ rank, suit });
/** Cards in deal order → shoe (dealt from the end), padded below with low cards. */
const stack = (...order: CardData[]) => () => [...Array(30).fill(c('2', 'C')), ...[...order].reverse()];
const FAST = { dealDelay: 1, resultDelay: 5, clearDelay: 1 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };

type Settled = Extract<BaccaratEmitted, { type: 'roundSettled' }>;

async function scenario(name: string, order: CardData[], play: (l: BaccaratLogic) => Promise<void>, expect: (l: BaccaratLogic, ev: BaccaratEmitted[]) => void, rules = {}) {
    const logic = new BaccaratLogic();
    const events: BaccaratEmitted[] = [];
    for (const t of ['shuffled', 'betPlaced', 'cardDealt', 'roundSettled', 'tableCleared', 'bankrupt', 'newGame'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { ...FAST, ...rules }, shuffle: stack(...order) });
    await play(logic);
    console.log(`— ${name}: state=${JSON.stringify(logic.snapshot!.value)}`);
    expect(logic, events);
    logic.destroy();
}
const settled = (ev: BaccaratEmitted[]) => ev.find((e) => e.type === 'roundSettled') as Settled | undefined;
const deal = async (l: BaccaratLogic, side: 'player' | 'banker' | 'tie', amount = 10) => { l.send({ type: 'SET_CHOICE', side }); l.send({ type: 'SET_BET', amount }); l.send({ type: 'DEAL' }); await sleep(80); };
const balance = (l: BaccaratLogic) => l.snapshot!.context.balance;

(async () => {
    // ---- pure rules: the whole table, every banker total against every third card
    const table: Record<number, (v: number) => boolean> = { 0: () => true, 1: () => true, 2: () => true, 3: (v) => v !== 8, 4: (v) => v >= 2 && v <= 7, 5: (v) => v >= 4 && v <= 7, 6: (v) => v === 6 || v === 7, 7: () => false };
    let tableOk = true;
    for (let total = 0; total <= 7; total++) for (let v = 0; v <= 9; v++) if (bankerDraws(total, v) !== table[total](v)) { tableOk = false; console.log('table mismatch', total, v); }
    check('banker table 0–7 × 0–9', tableOk);
    check('banker vs standing player: 0–5 draw, 6–7 stand', [0, 1, 2, 3, 4, 5].every((t) => bankerDraws(t, null)) && !bankerDraws(6, null) && !bankerDraws(7, null));
    check('modular sum 7+8 = 5', handTotal([c('7'), c('8')]) === 5);
    check('A=1, 10/J/Q/K=0', handTotal([c('A')]) === 1 && handTotal([c('10'), c('J'), c('Q'), c('K')]) === 0);
    check('payouts', payoutFor('player', 'player', 1000) === 2000 && payoutFor('banker', 'banker', 1000) === 1950 && payoutFor('tie', 'tie', 1000) === 9000 && payoutFor('player', 'tie', 1000) === 1000 && payoutFor('banker', 'player', 1000) === 0);
    check('max bet on the step', maxBetFor(20000, DEFAULT_RULES) === 100 && maxBetFor(5500, DEFAULT_RULES) === 50 && maxBetFor(999, DEFAULT_RULES) === 0 && maxBetFor(1000, DEFAULT_RULES) === 10);
    check('shoe is 8 × 52', newShoe(8).length === 416);

    // ---- bet validation and no deal without a choice
    await scenario('validation', [], async (l) => {
        check('no deal without a choice', !l.can({ type: 'DEAL' }));
        l.send({ type: 'SET_CHOICE', side: 'tie' }); check('deal with a choice', l.can({ type: 'DEAL' }));
        l.send({ type: 'SET_BET', amount: 15 }); check('15 rejected (off the step)', l.snapshot!.context.bet === 10);
        l.send({ type: 'SET_BET', amount: 5 }); check('5 rejected (below min)', l.snapshot!.context.bet === 10);
        l.send({ type: 'SET_BET', amount: 110 }); check('110 rejected (above max)', l.snapshot!.context.bet === 10);
        l.send({ type: 'SET_BET', amount: 100 }); check('100 accepted', l.snapshot!.context.bet === 100);
    }, () => {});

    // ---- the five balance cases (start 200, bet 10)
    await scenario('player wins → 210', [c('9'), c('2'), c('K'), c('K')], async (l) => { await deal(l, 'player'); },
        (l, ev) => { check('natural 9 vs 6', settled(ev)?.winner === 'player'); check('balance 210', balance(l) === 21000, String(balance(l))); });
    await scenario('banker wins → 209,50', [c('2'), c('9'), c('K'), c('K')], async (l) => { await deal(l, 'banker'); },
        (l, ev) => { check('banker natural 9 vs 2', settled(ev)?.winner === 'banker'); check('balance 209,50', balance(l) === 20950, String(balance(l))); });
    await scenario('tie bet wins → 280', [c('9'), c('9'), c('K'), c('K')], async (l) => { await deal(l, 'tie'); },
        (l, ev) => { check('tie 9–9', settled(ev)?.winner === 'tie'); check('balance 280', balance(l) === 28000, String(balance(l))); });
    await scenario('tie with player bet → 200', [c('8'), c('8'), c('K'), c('K')], async (l) => { await deal(l, 'player'); },
        (l, ev) => { check('tie 8–8', settled(ev)?.winner === 'tie'); check('balance 200', balance(l) === 20000, String(balance(l))); });
    await scenario('loss → 190', [c('9'), c('2'), c('K'), c('K')], async (l) => { await deal(l, 'banker'); },
        (l, ev) => { check('player wins, banker bet lost', settled(ev)?.winner === 'player'); check('balance 190', balance(l) === 19000, String(balance(l))); });

    // ---- dealing order, naturals stop, standing player, third cards
    await scenario('order P B P B and natural stops', [c('8', 'S'), c('2', 'H'), c('K', 'D'), c('3', 'C')], async (l) => { await deal(l, 'player'); },
        (l, ev) => {
            const dealt = ev.filter((e): e is Extract<BaccaratEmitted, { type: 'cardDealt' }> => e.type === 'cardDealt');
            check('four cards, P B P B', dealt.map((d) => d.to).join() === 'player,banker,player,banker', dealt.map((d) => d.to).join());
            check('natural: nobody draws', l.snapshot!.context.player.length === 2 && l.snapshot!.context.banker.length === 2);
        });
    await scenario('player stands on 6, banker 5 draws', [c('3'), c('2'), c('3'), c('3'), c('4')], async (l) => { await deal(l, 'player'); },
        (l) => { check('player kept 2 cards (6)', l.snapshot!.context.player.length === 2); check('banker (5) drew a third', l.snapshot!.context.banker.length === 3); });
    await scenario('player stands on 7, banker 6 stands', [c('3'), c('3'), c('4'), c('3')], async (l) => { await deal(l, 'player'); },
        (l) => { check('banker 6 stood', l.snapshot!.context.banker.length === 2 && l.snapshot!.context.player.length === 2); });
    await scenario('player draws, banker 3 vs third 8 stands', [c('2'), c('A'), c('3'), c('2'), c('8')], async (l) => { await deal(l, 'player'); },
        (l) => { check('player 5 drew', l.snapshot!.context.player.length === 3); check('banker 3 stood on 8', l.snapshot!.context.banker.length === 2, String(l.snapshot!.context.banker.length)); });
    await scenario('player draws, banker 3 vs third 7 draws', [c('2'), c('A'), c('3'), c('2'), c('7')], async (l) => { await deal(l, 'player'); },
        (l) => { check('banker 3 drew on 7', l.snapshot!.context.banker.length === 3); });

    // ---- double press, shoe handling, bankruptcy
    await scenario('double DEAL = one deal, one deduction', [c('9'), c('2'), c('K'), c('K')], async (l) => {
        l.send({ type: 'SET_CHOICE', side: 'tie' }); l.send({ type: 'DEAL' }); l.send({ type: 'DEAL' }); l.send({ type: 'DEAL' }); await sleep(80);
    }, (l, ev) => { check('one betPlaced', ev.filter((e) => e.type === 'betPlaced').length === 1); check('lost once: 190', balance(l) === 19000, String(balance(l))); check('one settlement', ev.filter((e) => e.type === 'roundSettled').length === 1); });

    await scenario('next round clears, keeps balance, shoe with 6 kept', [c('9'), c('2'), c('K'), c('K')], async (l) => {
        await deal(l, 'player'); l.send({ type: 'NEXT_ROUND' }); await sleep(30);
    }, (l, ev) => {
        const ctx = l.snapshot!.context;
        check('betting again', l.snapshot!.hasTag('betting')); check('cards, choice, result cleared', ctx.player.length + ctx.banker.length === 0 && ctx.choice === null && ctx.winner === null);
        check('balance kept (210), bet back to min', ctx.balance === 21000 && ctx.bet === 10);
        check('no new shoe', ev.filter((e) => e.type === 'shuffled').length === 1);
    });
    // 34 cards stacked… shoe of 4 + padding: after the first deal exactly 5 are left → the second deal reshuffles
    await scenario('shoe of 5 is replaced, 6 is kept', [c('9'), c('2'), c('K'), c('K')], async (l) => {
        await deal(l, 'player'); l.send({ type: 'NEXT_ROUND' }); await sleep(30);
        l.send({ type: 'SET_CHOICE', side: 'player' }); l.send({ type: 'DEAL' }); await sleep(30);
    }, (_l, ev) => { check('reshuffled before the second deal (2 shuffles)', ev.filter((e) => e.type === 'shuffled').length === 2); }, { reshuffleBelow: 31 });
    await scenario('shoe not replaced at the limit', [c('9'), c('2'), c('K'), c('K')], async (l) => {
        await deal(l, 'player'); l.send({ type: 'NEXT_ROUND' }); await sleep(30);
        l.send({ type: 'SET_CHOICE', side: 'player' }); l.send({ type: 'DEAL' }); await sleep(30);
    }, (_l, ev) => { check('one shuffle only', ev.filter((e) => e.type === 'shuffled').length === 1); }, { reshuffleBelow: 30 });

    await scenario('broke → „not enough chips“ → new game restores 200', [c('9'), c('2'), c('K'), c('K')], async (l) => {
        await deal(l, 'banker'); await sleep(30);
        check('game over', l.snapshot!.hasTag('gameOver')); check('no next round', !l.can({ type: 'NEXT_ROUND' }));
        l.send({ type: 'NEW_GAME' }); await sleep(10);
    }, (l, ev) => { check('back to betting', l.snapshot!.hasTag('betting')); check('starting balance restored (10 chips here)', balance(l) === 1000); check('bankrupt announced', ev.some((e) => e.type === 'bankrupt')); check('new shoe', ev.filter((e) => e.type === 'shuffled').length === 2); }, { startingChips: 10 });

    // ---- a long series with a fixed generator: every round settles exactly once and the money adds up
    let seed = 7;
    const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const logic = new BaccaratLogic();
    const events: BaccaratEmitted[] = [];
    for (const t of ['betPlaced', 'roundSettled', 'cardDealt'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { ...FAST, startingChips: 100000 }, shuffle: (d) => newShoe(d, random) });
    async function waitForPhase(phase: 'roundOver' | 'betting') {
        const deadline = Date.now() + 2000;
        while (!logic.snapshot?.hasTag(phase)) {
            if (Date.now() > deadline) throw new Error('Baccarat did not reach ' + phase);
            await sleep(2);
        }
    }
    let rounds = 0;
    for (; rounds < 300; rounds++) {
        logic.send({ type: 'SET_CHOICE', side: (['player', 'banker', 'tie'] as const)[rounds % 3] });
        logic.send({ type: 'DEAL' });
        await waitForPhase('roundOver');
        logic.send({ type: 'NEXT_ROUND' });
        await waitForPhase('betting');
    }
    const bets = events.filter((e) => e.type === 'betPlaced').length;
    const results = events.filter((e) => e.type === 'roundSettled') as Settled[];
    check('300 rounds: one bet and one settlement each', bets === 300 && results.length === 300, `${bets}/${results.length}`);
    const net = results.reduce((s, r) => s + r.net, 0);
    check('balance = start + Σ net', balance(logic) === 100000 * 100 + net);
    const cards = events.filter((e) => e.type === 'cardDealt').length;
    check('cards per round 4–6', cards >= 1200 && cards <= 1800, String(cards));
    logic.destroy();

    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
