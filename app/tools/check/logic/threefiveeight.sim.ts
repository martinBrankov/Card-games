/** 3-5-8 logic: rules checks and full games (you play random legal cards, bots play theirs). Run with `node tools/check/logic.mjs threefiveeight`. */
import { ThreeFiveEightLogic } from '../../../src/game/threefiveeight/ThreeFiveEightLogic';
import { createContext, give, playableCards } from '../../../src/game/threefiveeight/moves';
import { SEATS, exchangesFor, legalCards, quotasFor, winningPlay, DEFAULT_RULES, type Seat } from '../../../src/game/threefiveeight/rules';
import type { ThreeFiveEightEmitted } from '../../../src/game/threefiveeight/types';
import type { CardData, Rank, Suit } from '../../../src/components';

const c = (code: string): CardData => ({ rank: code.slice(0, -1) as Rank, suit: code.slice(-1) as Suit });
let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FAST = { dealDelay: 0, botDelay: 0, trickDelay: 0 };

// ---- pure rules
check('follow suit', legalCards([c('2H'), c('AS'), c('KH')], [{ seat: 'east', card: c('9H') }]).length === 2);
check('void: anything', legalCards([c('2S'), c('AC')], [{ seat: 'east', card: c('9H') }]).length === 2);
check('ace high', winningPlay([{ seat: 'east', card: c('KH') }, { seat: 'west', card: c('AH') }, { seat: 'south', card: c('2H') }], 'S').seat === 'west');
check('trump wins', winningPlay([{ seat: 'east', card: c('AH') }, { seat: 'west', card: c('2S') }, { seat: 'south', card: c('KH') }], 'S').seat === 'west');
check('no trumps: off-suit loses', winningPlay([{ seat: 'east', card: c('3H') }, { seat: 'west', card: c('AS') }, { seat: 'south', card: c('2H') }], null).seat === 'east');
const q = quotasFor('south', DEFAULT_RULES);
check('quotas 8 / 5 / 3', q.south === 8 && q.east === 5 && q.west === 3);
const ex = exchangesFor({ south: 2, east: -1, west: -1 } as Record<Seat, number>);
check('exchanges: 2 over → 1 to each under', ex.length === 2 && ex.every((e) => e.from === 'south') && ex.some((e) => e.to === 'east') && ex.some((e) => e.to === 'west'));
check('exchanges: first deal none', exchangesFor(null).length === 0);

const gift = {
    ...createContext(), exchanges: ex,
    hands: { south: [c('2H')], east: [c('KH')], west: [c('AH')] },
};
const picked = give(gift, c('2H'), 'west').context;
check('choose the second recipient and take their highest heart', picked.lastSwap?.to === 'west' && picked.hands.south[0].rank === 'A');
check('only the chosen exchange is consumed', picked.exchanges.length === 1 && picked.exchanges[0].to === 'east' && gift.exchanges.length === 2);
check('a settled recipient cannot take another card', give(picked, c('AH'), 'west').context === picked);
check('self exchange is rejected', give(gift, c('2H'), 'south').context === gift);

// ---- whole games
async function playGame(seed: number) {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const shuffle = () => {
        const d: CardData[] = [];
        for (const s of ['S', 'H', 'C', 'D'] as Suit[]) for (const r of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as Rank[]) d.push({ rank: r, suit: s });
        for (let i = d.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [d[i], d[j]] = [d[j], d[i]];
        }
        return d;
    };
    const logic = new ThreeFiveEightLogic();
    const events: ThreeFiveEightEmitted[] = [];
    for (const t of ['handEnded', 'matchEnded', 'swapped', 'trickTaken', 'discarded'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: FAST, shuffle });
    let guard = 0;
    let handOk = true;
    while (guard++ < 20000) {
        await sleep(1);
        const s = logic.snapshot!;
        const ctx = s.context;
        if (s.hasTag('matchOver')) break;
        if (s.hasTag('handOver')) {
            logic.send({ type: 'NEXT_HAND' });
            continue;
        }
        if (s.matches({ hand: 'playerConfirms' })) logic.send({ type: 'CONFIRM' });
        else if (s.matches({ hand: 'playerGives' })) logic.send({ type: 'GIVE', to: ctx.exchanges.filter((e) => e.from === 'south').at(-1)?.to, card: ctx.hands.south[Math.floor(random() * ctx.hands.south.length)] });
        else if (s.matches({ hand: 'playerTrump' })) logic.send({ type: 'TRUMP', trump: random() < 0.2 ? null : (['S', 'H', 'D', 'C'] as Suit[])[Math.floor(random() * 4)] });
        else if (s.matches({ hand: 'playerDiscards' })) {
            if (ctx.hands.south.length !== 20) handOk = false;
            logic.send({ type: 'DISCARD', cards: ctx.hands.south.slice(0, 4) });
        } else if (s.matches({ hand: 'playerMove' })) {
            const cards = playableCards(ctx, 'south');
            logic.send({ type: 'PLAY', card: cards[Math.floor(random() * cards.length)] });
        } else if (s.matches({ hand: 'nextTurn' }) || s.hasTag('playing')) {
            const sizes = SEATS.map((x) => ctx.hands[x].length + ctx.trick.filter((p) => p.seat === x).length + 0);
            if (ctx.trick.length === 0 && new Set(sizes).size !== 1) handOk = false;
        }
    }
    const s = logic.snapshot!;
    const hands = events.filter((e) => e.type === 'handEnded') as Extract<ThreeFiveEightEmitted, { type: 'handEnded' }>[];
    const match = events.find((e) => e.type === 'matchEnded') as Extract<ThreeFiveEightEmitted, { type: 'matchEnded' }> | undefined;
    const tricks = events.filter((e) => e.type === 'trickTaken').length;
    const swaps = events.filter((e) => e.type === 'swapped').length;
    check(`seed ${seed}: game finished`, !!match && s.hasTag('matchOver'), `deals=${hands.length} tricks=${tricks} swaps=${swaps} scores=${JSON.stringify(s.context.scores)} winners=${match?.winners.join(',')}`);
    check(`seed ${seed}: 9 deals × 16 tricks`, hands.length === 9 && tricks === 9 * 16);
    check(`seed ${seed}: every deal balances (Σ tricks − quota = 0)`, hands.every((h) => SEATS.reduce((a, x) => a + h.result[x], 0) === 0));
    check(`seed ${seed}: hands even, dealer had 20 before laying down`, handOk);
    logic.destroy();
}

(async () => {
    for (let seed = 1; seed <= 12; seed++) await playGame(seed * 7919);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
