import { advance, bets, evaluate, fresh, input, offers, type State } from '../../../src/game/samurai/moves';
import { SamuraiLogic } from '../../../src/game/samurai/SamuraiLogic';
function check(ok: boolean, label: string) {
    if (!ok) throw new Error(label);
}
const board = () => Array.from({ length: 49 }, (_, i) => (i + (i % 7)) % 6);
const fixed = (cells: number[], rank: number) => board().map((v, i) => (cells.includes(i) ? rank : v));
check(!evaluate(fixed([0, 8, 16, 24, 32], 9)).tenths, 'no diagonal');
check(!evaluate(fixed([5, 6, 7, 8, 9], 9)).tenths, 'no edge wrap');
check(!evaluate(fixed([0, 1, 7, 8], 9)).tenths, 'four insufficient');
check(evaluate(fixed([0, 1, 7, 8, 14], 9)).tenths === 50, 'bent cluster');
const wild = fixed([0, 1, 3, 4], 9);
wild[2] = 10;
check(evaluate(wild).tenths === 50, 'wild bridge');
check(!evaluate(Array(49).fill(10)).tenths, 'wild alone');
const base = fresh(33);
for (const [count, tier] of [
    [5, 1],
    [6, 2],
    [8, 3],
    [10, 4],
]) {
    const spin = advance(
        {
            ...input(base, 'spin'),
            board: fixed(
                Array.from({ length: count }, (_, i) => i),
                9,
            ),
        },
        2,
    );
    check(spin.level === tier && advance(spin, 2).phase === 'big', 'win tier ' + tier);
}
const trigger = advance({ ...input(base, 'spin'), board: fixed([0, 18, 41], 11) }, 2);
check(trigger.trigger && !evaluate(fixed([3, 5], 11)).trigger, 'scatter count');
const feature = advance(trigger, 2);
check(feature.phase === 'intro' && feature.left === 10 && feature.mult === 2, 'natural trigger');
const retrigger = advance({ ...trigger, mult: 2, left: 0, rounds: 10 }, 2);
check(retrigger.left === 3 && retrigger.phase === 'free', 'last spin retrigger');
const menu = input(base, 'buy');
check(input(input(menu, 'plus'), 'close').bet === base.bet, 'cancel');
check(input({ ...menu, bank: 1 }, 'confirm').bank === 1, 'insufficient credits');
for (const i of [0, 1]) {
    const buy = input(input(input(menu, 'plus'), i ? 'second' : 'first'), 'confirm');
    const price = bets[buy.bet] * offers[i].cost * 10;
    check(buy.phase === 'intro' && buy.bank === base.bank - price && input(buy, 'confirm') === buy, 'single charge');
    check(buy.left === offers[i].spins && buy.mult === offers[i].mult, 'offer');
    let state: State = buy,
        rounds = 0,
        outro = false;
    for (let j = 0; j < 500 && state.phase !== 'idle'; j++) {
        if (state.phase === 'free') rounds++;
        if (state.phase === 'outro') outro = true;
        state = advance(state, 8);
    }
    check(
        outro &&
            state.phase === 'idle' &&
            rounds === state.rounds &&
            state.bank === base.bank - price + state.total &&
            state.total === state.won,
        'bonus settlement',
    );
}
const game = new SamuraiLogic();
game.start({ seed: 321 });
game.send({ type: 'action', a: 'spin' });
check(game.snapshot!.context.phase === 'spin', 'machine');
game.destroy();
console.log('✓ clusters, wild, scatter, 4 tiers, bonus choices, retrigger, settlement');
