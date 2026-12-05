/** „Руни“: pure rules, fixed tables for matching / Печат / Ехо / draw / reshuffle / tie / win, seeded rounds, the machine. Run with `node tools/check/logic.mjs runes`. */
import { RunesLogic, type RunesEmitted } from '../../../src/game/runes/RunesLogic';
import { allIds, botMove, canDraw, canEndTurn, createContext, deal, draw, endTurn, legalIds, play } from '../../../src/game/runes/moves';
import { DECK_SIZE, newDeck, isNormal, colorCode } from '../../../src/game/runes/rules';
import type { RuneCard, RuneSeat, RunesContext } from '../../../src/game/runes/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const seeded = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DECK = newDeck();
const byId = new Map(DECK.map((c) => [c.id, c]));
const k = (id: string): RuneCard => { const card = byId.get(id); if (!card) throw new Error(id); return card; };
const ks = (ids: string) => ids.split(' ').filter(Boolean).map(k);
const unique40 = (ctx: RunesContext) => { const ids = allIds(ctx); return ids.length === DECK_SIZE && new Set(ids).size === DECK_SIZE; };
/** A deck with these ids first, then the rest of the deck in its order. */
const stack = (ids: string) => { const first = ks(ids); const used = new Set(first.map((c) => c.id)); return [...first, ...DECK.filter((c) => !used.has(c.id))]; };
/** A hand-made table: hands, the played cards (last = top) and the draw pile. */
const table = (hands: string[], discard: string, drawPile = '', extra: Partial<RunesContext> = {}): RunesContext =>
    ({ ...createContext({ random: seeded(7) }), hands: hands.map(ks), discard: ks(discard), drawPile: ks(drawPile), round: 1, ...extra });

// ---- the deck
check('40 cards, unique ids', DECK.length === 40 && new Set(DECK.map((c) => c.id)).size === 40);
check('32 normal, 4 Печат, 4 Ехо', DECK.filter(isNormal).length === 32 && DECK.filter((c) => c.symbol === 'seal').length === 4 && DECK.filter((c) => c.symbol === 'echo').length === 4);
check('codes I – IV', ['amber', 'teal', 'iris', 'rose'].map((c) => colorCode(c as never)).join() === 'I,II,III,IV');

// ---- the deal
const dealt = deal(createContext({ stacked: () => stack(''), random: seeded(1) })).context;
check('deal: 4 × 5 cards, 1 open, 19 to draw', dealt.hands.every((h) => h.length === 5) && dealt.discard.length === 1 && dealt.drawPile.length === 19, dealt.hands.map((h) => h.length).join() + ` ${dealt.drawPile.length}`);
check('deal: you start, clean state', dealt.turn === 0 && dealt.seal === null && dealt.echo === null && dealt.passes === 0 && dealt.winner === null && !dealt.tie);
check('deal: 40 unique ids', unique40(dealt));
// the 21st – 23rd cards are special: they go back into the pile, the first normal card is the start
const specialFirst = stack('amber-sun-1 amber-sun-2 amber-moon-1 amber-moon-2 amber-star-1 teal-sun-1 teal-sun-2 teal-moon-1 teal-moon-2 teal-star-1 iris-sun-1 iris-sun-2 iris-moon-1 iris-moon-2 iris-star-1 rose-sun-1 rose-sun-2 rose-moon-1 rose-moon-2 rose-star-1 amber-seal teal-echo iris-seal rose-wave-1');
const dealt2 = deal(createContext({ stacked: () => specialFirst, random: seeded(2) })).context;
check('deal: special cards are not the start card', dealt2.discard.length === 1 && dealt2.discard[0].id === 'rose-wave-1' && dealt2.drawPile.length === 19 && unique40(dealt2));
check('deal: the set-aside specials are back in the draw pile', ['amber-seal', 'teal-echo', 'iris-seal'].every((id) => dealt2.drawPile.some((c) => c.id === id)));
const seededDeal = (seed: number) => deal(createContext({ random: seeded(seed) })).context;
check('same seed → same deal', JSON.stringify(seededDeal(5).hands) === JSON.stringify(seededDeal(5).hands) && JSON.stringify(seededDeal(5).hands) !== JSON.stringify(seededDeal(6).hands));

// ---- matching
const m = table(['amber-moon-1 teal-sun-1 teal-moon-1', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1', 'iris-star-2');
check('colour match is legal', legalIds(m, 0).includes('amber-moon-1'));
check('symbol match is legal', legalIds(m, 0).includes('teal-sun-1'));
check('no match is not legal', !legalIds(m, 0).includes('teal-moon-1'));
check('not matching card: state unchanged', play(m, 0, 'teal-moon-1').context === m);
check('someone else\'s card: state unchanged', play(m, 0, 'iris-wave-1').context === m);
check('out of turn: state unchanged', play(m, 1, 'iris-wave-1').context === m && draw(m, 1).context === m && endTurn(m, 0).context === m);
check('unknown id: state unchanged', play(m, 0, 'nope').context === m);
const m1 = play(m, 0, 'amber-moon-1');
check('play: card on top, turn to seat 1', m1.context.discard.at(-1)?.id === 'amber-moon-1' && m1.context.turn === 1 && m1.context.hands[0].length === 2 && m1.events[0].type === 'played');
check('tapping the played card again does nothing', play(m1.context, 0, 'amber-moon-1').context === m1.context);
check('draw only without a valid card', !canDraw(m, 0) && draw(m, 0).context === m);
const m2 = table(['teal-moon-1', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1', 'iris-star-2 rose-sun-1');
const m3 = draw(m2, 0);
check('draw without a valid card: +1 card, turn passes', canDraw(m2, 0) && m3.context.hands[0].length === 2 && m3.context.turn === 1 && m3.context.drawPile.length === 1 && m3.events[0].type === 'drew');

// ---- Печат
const s = table(['amber-seal amber-wave-1', 'teal-seal amber-wave-2 iris-moon-1', 'teal-wave-1 rose-moon-1', 'iris-sun-1'], 'amber-sun-1', 'rose-star-1 rose-star-2');
const s1 = play(s, 0, 'amber-seal').context;
check('Печат: seal on the next move', s1.seal === 'amber' && s1.turn === 1);
check('Печат blocks a symbol-only match (another Печат)', !legalIds(s1, 1).includes('teal-seal') && legalIds(s1, 1).join() === 'amber-wave-2' && play(s1, 1, 'teal-seal').context === s1);
const s2 = play(s1, 1, 'amber-wave-2').context;
check('Печат expires after that move', s2.seal === null && s2.turn === 2 && legalIds(s2, 2).includes('teal-wave-1'));
const s3 = table(['amber-seal amber-wave-1', 'teal-moon-1', 'teal-seal rose-moon-2', 'iris-sun-1'], 'amber-sun-1', 'rose-star-1');
const s4 = draw(play(s3, 0, 'amber-seal').context, 1).context;
check('Печат expires after a draw too', s4.seal === null && s4.turn === 2 && legalIds(s4, 2).includes('teal-seal'));
const s5 = play(s4, 2, 'teal-seal').context;
check('a new Печат makes a new seal', s5.seal === 'teal' && s5.turn === 3 && legalIds(s5, 3).length === 0);
const s6 = table(['amber-seal amber-wave-1', 'teal-moon-1', 'teal-seal', 'iris-sun-1'], 'amber-sun-1', '');
const s7 = draw({ ...play(s6, 0, 'amber-seal').context, discard: ks('amber-seal') }, 1);
check('Печат expires after a skip too', s7.events.some((e) => e.type === 'skipped') && s7.context.seal === null && s7.context.turn === 2);

// ---- Ехо
const e = table(['amber-echo amber-moon-1 teal-sun-1 amber-star-1 amber-seal', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1', 'rose-star-1');
const e1 = play(e, 0, 'amber-echo').context;
check('Ехо: same player, bonus in amber', e1.turn === 0 && e1.echo === 'amber');
check('Ехо: only normal cards of the colour', legalIds(e1, 0).join() === 'amber-moon-1,amber-star-1');
check('Ехо: no draw, „Край на хода“ allowed', !canDraw(e1, 0) && canEndTurn(e1, 0) && !canEndTurn(e, 0));
const e2 = play(e1, 0, 'amber-moon-1');
check('Ехо: the bonus card is the new top, turn passes', e2.context.discard.at(-1)?.id === 'amber-moon-1' && e2.context.turn === 1 && e2.context.echo === null && e2.events[0].type === 'played' && (e2.events[0] as { bonus: boolean }).bonus);
check('Ехо: exactly one bonus card', play(e2.context, 0, 'amber-star-1').context === e2.context);
const e3 = endTurn(e1, 0).context;
check('Ехо: voluntary end', e3.turn === 1 && e3.echo === null && e3.discard.at(-1)?.id === 'amber-echo');
const e4 = play(table(['amber-echo teal-sun-1 amber-seal', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1'), 0, 'amber-echo').context;
check('Ехо without a bonus card: turn passes by itself', e4.turn === 1 && e4.echo === null);
const w1 = play(table(['amber-echo', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1'), 0, 'amber-echo');
check('win with Ехо as the last card', w1.context.winner === 0 && w1.events.at(-1)?.type === 'roundOver');
const w2a = play(table(['amber-echo amber-moon-1', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1'), 0, 'amber-echo').context;
const w2 = play(w2a, 0, 'amber-moon-1');
check('win with the Ехо bonus card', w2a.echo === 'amber' && w2.context.winner === 0);
const w3 = play(table(['amber-seal', 'iris-wave-1', 'rose-wave-1', 'iris-star-1'], 'amber-sun-1'), 0, 'amber-seal');
check('win with Печат as the last card', w3.context.winner === 0 && w3.context.seal === null);
check('after the win nothing moves', legalIds(w3.context, 1).length === 0 && !canDraw(w3.context, 1) && botMove(w3.context).context === w3.context);

// ---- reshuffle, skip, tie
const full = (() => {
    const hands = ['teal-moon-1 iris-star-1', 'iris-moon-1', 'rose-moon-1', 'teal-moon-2'];
    const used = new Set(hands.join(' ').split(' ').concat('amber-sun-1'));
    const under = DECK.filter((c) => !used.has(c.id)).map((c) => c.id).join(' ');
    return table(hands, `${under} amber-sun-1`, '');
})();
const r1 = draw(full, 0);
check('reshuffle: the top card stays', r1.context.discard.length === 1 && r1.context.discard[0].id === 'amber-sun-1' && r1.events[0].type === 'reshuffled');
check('reshuffle: 40 unique ids, one card drawn', unique40(full) && unique40(r1.context) && r1.context.hands[0].length === 3 && r1.context.drawPile.length === full.discard.length - 2);
let t = table(['teal-moon-1', 'iris-moon-1', 'rose-moon-1', 'teal-moon-2'], 'amber-sun-1', '');
const skips: number[] = [];
for (const seat of [0, 1, 2, 3] as RuneSeat[]) { t = draw(t, seat).context; skips.push(t.passes); }
check('four skips in a row = tie', skips.join() === '1,2,3,4' && t.tie && t.winner === null && botMove(t).context === t);
const p = table(['amber-moon-1', 'iris-moon-1 amber-star-2', 'rose-moon-1', 'teal-moon-2'], 'amber-sun-1', '', { passes: 3 });
check('a played card resets the skips', play(p, 0, 'amber-moon-1').context.passes === 0 && play(p, 0, 'amber-moon-1').context.winner === 0);
const p2 = table(['teal-moon-1', 'amber-moon-1 amber-star-2', 'rose-moon-1', 'teal-moon-2'], 'amber-sun-1', 'iris-sun-1', { passes: 3 });
check('a drawn card resets the skips', draw(p2, 0).context.passes === 0 && !draw(p2, 0).context.tie);

// ---- the bot
const b = table(['teal-moon-1', 'teal-sun-1 amber-echo amber-star-1 amber-moon-1', 'rose-moon-1', 'teal-moon-2'], 'amber-sun-1', 'iris-sun-1', { turn: 1 });
const b1 = botMove(b).context;
check('bot: the first allowed card in hand order', b1.discard.at(-1)?.id === 'teal-sun-1' && b1.turn === 2);
const b2 = botMove({ ...b, hands: [b.hands[0], ks('amber-echo teal-moon-2 amber-star-1'), b.hands[2], ks('iris-moon-1')] }).context;
const b3 = botMove(b2).context;
check('bot: uses the Ехо bonus', b2.echo === 'amber' && b2.turn === 1 && b3.discard.at(-1)?.id === 'amber-star-1' && b3.turn === 2);
check('bot: draws without a card', botMove({ ...b, hands: [b.hands[0], ks('iris-moon-1'), b.hands[2], b.hands[3]] }).context.hands[1].length === 2);

// ---- seeded rounds: after every move the order, the legality and the 40 ids hold
let wins = 0, ties = 0, bad = '';
for (let seed = 1; seed <= 300 && !bad; seed++) {
    const rand = seeded(seed);
    let ctx = deal(createContext({ random: rand })).context;
    for (let moves = 0; ctx.winner === null && !ctx.tie; moves++) {
        if (moves > 3000) { bad = `seed ${seed}: no end`; break; }
        const seat = ctx.turn;
        const other = ((seat + 1) % 4) as RuneSeat;
        if (play(ctx, other, ctx.hands[other][0]?.id ?? '').context !== ctx || draw(ctx, other).context !== ctx) { bad = `seed ${seed}: move out of turn accepted`; break; }
        const before = ctx;
        // seat 0 picks at random among the legal moves, the bots use their rule
        if (seat === 0) {
            const ids = legalIds(ctx, 0);
            if (ids.length) ctx = play(ctx, 0, ids[Math.floor(rand() * ids.length)]).context;
            else ctx = canEndTurn(ctx, 0) ? endTurn(ctx, 0).context : draw(ctx, 0).context;
        } else ctx = botMove(ctx).context;
        if (ctx === before) { bad = `seed ${seed}: stuck at seat ${seat}`; break; }
        if (!unique40(ctx)) { bad = `seed ${seed}: ids not conserved`; break; }
        const expected = ctx.winner !== null || ctx.tie || ctx.echo ? seat : (seat + 1) % 4;
        if (ctx.turn !== expected) { bad = `seed ${seed}: turn ${seat} → ${ctx.turn}`; break; }
    }
    if (ctx.winner !== null) wins++;
    else if (ctx.tie) ties++;
}
check('300 seeded rounds: clockwise order, only legal moves, 40 unique ids, every round ends', !bad && wins + ties === 300, bad || `(${wins} won, ${ties} tie)`);

// ---- the machine
async function machine() {
    const logic = new RunesLogic();
    const events: RunesEmitted[] = [];
    for (const type of ['dealt', 'played', 'drew', 'skipped', 'reshuffled', 'echoEnded', 'roundOver'] as const) logic.on$(type).subscribe((ev) => events.push(ev));
    const deck = stack('amber-sun-1 amber-moon-1 teal-star-1 iris-wave-1 rose-moon-1');
    logic.start({ stacked: () => deck, random: seeded(3), botDelay: 15 });
    const ctx = () => logic.snapshot!.context;
    check('machine: your move first, 4 × 5 / 1 / 19', logic.snapshot!.hasTag('humanTurn') && ctx().hands.every((h) => h.length === 5) && ctx().discard.length === 1 && ctx().drawPile.length === 19);
    const top = ctx().discard[0];
    const bad = ctx().hands[0].find((c) => !legalIds(ctx(), 0).includes(c.id));
    const before = ctx();
    if (bad) logic.send({ type: 'PLAY', seat: 0, id: bad.id });
    logic.send({ type: 'PLAY', seat: 1, id: ctx().hands[1][0].id });
    logic.send({ type: 'END_TURN', seat: 0 });
    check('machine: illegal / foreign / out-of-turn events are ignored', ctx() === before, `top ${top.id}`);
    const legal = legalIds(ctx(), 0);
    if (legal.length) logic.send({ type: 'PLAY', seat: 0, id: legal[0] });
    else logic.send({ type: 'DRAW', seat: 0 });
    const afterYou = ctx();
    logic.send({ type: 'PLAY', seat: 0, id: legal[0] ?? 'x' });
    check('machine: your move done, bots next; a second tap is ignored', logic.snapshot!.hasTag('botTurn') && ctx() === afterYou);
    // „Нов рунд“ while a bot is thinking: no late move of the old round
    logic.send({ type: 'NEW_ROUND' });
    const round = ctx().round;
    events.length = 0;
    await sleep(80);
    check('machine: new round during a bot move – clean state, no late move', logic.snapshot!.hasTag('humanTurn') && round === 2 && ctx().hands.every((h) => h.length === 5) && events.length === 0, events.map((x) => x.type).join());
    // play the round to its end
    for (let i = 0; i < 3000 && !logic.snapshot!.hasTag('roundOver'); i++) {
        const snap = logic.snapshot!;
        if (snap.hasTag('humanTurn') || snap.hasTag('humanEcho')) {
            const ids = legalIds(snap.context, 0);
            if (ids.length) logic.send({ type: 'PLAY', seat: 0, id: ids[0] });
            else logic.send({ type: snap.hasTag('humanEcho') ? 'END_TURN' : 'DRAW', seat: 0 });
        } else await sleep(20);
    }
    const end = ctx();
    check('machine: the round ends', logic.snapshot!.hasTag('roundOver') && (end.winner !== null || end.tie) && events.some((x) => x.type === 'roundOver'), `winner ${end.winner}`);
    logic.send({ type: 'DRAW', seat: 0 });
    await sleep(40);
    check('machine: after the end nothing changes', ctx() === end);
    logic.send({ type: 'NEW_ROUND' });
    check('machine: new round starts clean', logic.snapshot!.hasTag('humanTurn') && ctx().winner === null && !ctx().tie && ctx().passes === 0 && unique40(ctx()) && ctx().round === 3);
    logic.destroy();
}

machine().then(() => {
    console.log(failures ? `\n${failures} failed` : '\nall runes checks passed');
    process.exit(failures ? 1 : 0);
});
