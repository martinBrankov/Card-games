/** Belot logic: rules, declarations and scoring checks, then many full games of four bots. Run with `node tools/check/logic.mjs`. */
import { BelotLogic } from '../../../src/game/belot/BelotLogic';
import { legalCalls, matchWinner, playableCards } from '../../../src/game/belot/moves';
import { chooseCall, chooseCard } from '../../../src/game/belot/bot';
import { legalCards, winningPlay, type Contract } from '../../../src/game/belot/rules';
import { findDeclarations, declarationPoints } from '../../../src/game/belot/declarations';
import { toGamePoints } from '../../../src/game/belot/scoring';
import type { BelotEmitted } from '../../../src/game/belot/types';
import type { CardData, Rank, Suit } from '../../../src/components';

const c = (code: string): CardData => ({ rank: code.slice(0, -1) as Rank, suit: code.slice(-1) as Suit });
const cs = (codes: string) => codes.split(' ').map(c);
const codes = (cards: CardData[]) => cards.map((k) => k.rank + k.suit).join(' ');
let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- rules
const hearts: Contract = { bid: 'H', bidder: 'south', multiplier: 1 };
const at: Contract = { bid: 'AT', bidder: 'south', multiplier: 1 };
const nt: Contract = { bid: 'NT', bidder: 'south', multiplier: 1 };
// end of the game (to 151): ahead at the target wins; equal → one more hand; never on a capot hand
{
    const game = (us: number, them: number, capot: 'us' | 'them' | null = null) =>
        matchWinner({ matchPoints: { us, them }, rules: { target: 151 }, score: capot ? { capot } : null } as unknown as Parameters<typeof matchWinner>[0]);
    check('game: 151 ahead wins', game(151, 120) === 'us');
    check('game: both over, more wins', game(160, 155) === 'us' && game(152, 170) === 'them');
    check('game: under 151 goes on', game(150, 100) === null);
    check('game: equal over 151 → one more hand', game(160, 160) === null);
    check('game: capot hand never ends it', game(200, 100, 'us') === null && game(100, 200, 'us') === null);
}
check('trump led: must go higher', codes(legalCards(cs('7H 9H KS'), [{ seat: 'east', card: c('AH') }], hearts, 'north')) === '9H');
check('trump led: cannot go higher → any trump', codes(legalCards(cs('7H 8H KS'), [{ seat: 'east', card: c('AH') }], hearts, 'north')) === '7H 8H');
check('plain led: follow, no need to go higher', codes(legalCards(cs('7S AS KH'), [{ seat: 'east', card: c('10S') }], hearts, 'north')) === '7S AS');
check('void: must trump', codes(legalCards(cs('7H AD KC'), [{ seat: 'east', card: c('10S') }], hearts, 'north')) === '7H');
check('void, partner winning: free', legalCards(cs('7H AD KC'), [{ seat: 'south', card: c('AS') }, { seat: 'east', card: c('7S') }], hearts, 'north').length === 3);
check('void: over-trump', codes(legalCards(cs('7H JH AD'), [{ seat: 'east', card: c('10S') }, { seat: 'north', card: c('9H') }], hearts, 'west')) === 'JH');
check('void: cannot over-trump → any', legalCards(cs('7H 8H AD'), [{ seat: 'east', card: c('10S') }, { seat: 'north', card: c('9H') }], hearts, 'west').length === 3);
check('AT: must go higher in suit', codes(legalCards(cs('9S 7S AD'), [{ seat: 'east', card: c('AS') }], at, 'north')) === '9S');
check('NT: just follow suit', codes(legalCards(cs('9S 7S AD'), [{ seat: 'east', card: c('AS') }], nt, 'north')) === '9S 7S');
check('trump wins', winningPlay([{ seat: 'east', card: c('AS') }, { seat: 'north', card: c('7H') }], hearts).seat === 'north');
check('J beats 9 in trumps', winningPlay([{ seat: 'east', card: c('9H') }, { seat: 'north', card: c('JH') }], hearts).seat === 'north');
check('10 beats K plain', winningPlay([{ seat: 'east', card: c('KS') }, { seat: 'north', card: c('10S') }], hearts).seat === 'north');

// ---- declarations
const d1 = findDeclarations(cs('7S 8S 9S 10S JD QD KD AD'));
check('quarte + quarte', d1.map((d) => d.kind).join() === 'quarte,quarte', JSON.stringify(d1.map((d) => d.kind)));
const d2 = findDeclarations(cs('JS JH JD JC QS KS AS 7D'));
check('carré J (200) + tierce Q-K-A (the J is not reused)', d2.length === 2 && d2[0].kind === 'carre' && d2[0].points === 200 && d2[1].kind === 'tierce' && d2[1].length === 3, JSON.stringify(d2.map((d) => d.kind)));
const pts = declarationPoints({ south: findDeclarations(cs('7S 8S 9S AD AH AC KC QH')), east: findDeclarations(cs('9D 10D JD QD KD 7H 8C 7C')), north: [], west: [] });
check('longer sequence wins, carré-free', pts.us === 0 && pts.them === 100, JSON.stringify(pts));
check('rounding suit 96→10, 65→6', toGamePoints(96, hearts) === 10 && toGamePoints(65, hearts) === 6);
check('rounding AT 64→6? no: 4 up → 6.4→7', toGamePoints(64, at) === 7 && toGamePoints(63, at) === 6);

// ---- whole matches, every seat played by the bot strategy
async function playMatch(seed: number) {
    let rnd = seed;
    const random = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    const shuffle = () => { const d: CardData[] = []; for (const s of ['S', 'H', 'D', 'C'] as Suit[]) for (const r of ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as Rank[]) d.push({ rank: r, suit: s }); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
    const logic = new BelotLogic();
    const events: BelotEmitted[] = [];
    for (const t of ['handEnded', 'matchEnded', 'allPassed', 'declared', 'belot', 'contractSet', 'trickTaken'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { dealDelay: 0, botDelay: 0, trickDelay: 0, redealDelay: 0 }, shuffle });
    let guard = 0;
    while (guard++ < 20000) {
        await sleep(0);
        const s = logic.snapshot!;
        if (s.hasTag('matchOver')) break;
        if (s.hasTag('handOver')) { logic.send({ type: 'NEXT_HAND' }); continue; }
        const ctx = s.context;
        if (s.matches({ hand: { bidding: 'playerCall' } })) {
            logic.send({ type: 'BID', call: chooseCall({ seat: 'south', hand: ctx.hands.south, contract: ctx.contract, legal: legalCalls(ctx, 'south') }) });
        } else if (s.matches({ hand: 'playerMove' })) {
            const played = [...ctx.won.us, ...ctx.won.them, ...ctx.trick.map((p) => p.card)];
            logic.send({ type: 'PLAY', card: chooseCard({ seat: 'south', hand: ctx.hands.south, legal: playableCards(ctx, 'south'), trick: ctx.trick, contract: ctx.contract!, played }) });
        }
    }
    const ended = events.filter((e) => e.type === 'handEnded') as Extract<BelotEmitted, { type: 'handEnded' }>[];
    const match = events.find((e) => e.type === 'matchEnded') as Extract<BelotEmitted, { type: 'matchEnded' }> | undefined;
    let bad = 0;
    for (const e of ended) {
        const sc = e.score; const cardSum = sc.cards.us + sc.cards.them;
        const expected = sc.contract.bid === 'NT' ? 260 : sc.contract.bid === 'AT' ? 258 : 162;
        if (cardSum !== expected) { bad++; console.log('  card sum', sc.contract.bid, cardSum, expected); }
    }
    const tricks = events.filter((e) => e.type === 'trickTaken').length;
    const outcomes: Record<string, number> = {}; ended.forEach((e) => (outcomes[e.score.outcome] = (outcomes[e.score.outcome] ?? 0) + 1));
    const bids: Record<string, number> = {}; ended.forEach((e) => (bids[e.score.contract.bid + (e.score.contract.multiplier > 1 ? 'x' + e.score.contract.multiplier : '')] = (bids[e.score.contract.bid] ?? 0) + 1));
    check(`seed ${seed}: match over`, !!match && logic.snapshot!.hasTag('matchOver'), `hands=${ended.length} score=${JSON.stringify(logic.snapshot!.context.matchPoints)} redeals=${events.filter((e) => e.type === 'allPassed').length} decl=${events.filter((e) => e.type === 'declared').length} belots=${events.filter((e) => e.type === 'belot').length} capots=${ended.filter((e) => e.score.capot).length} outcomes=${JSON.stringify(outcomes)} bids=${JSON.stringify(bids)}`);
    check(`seed ${seed}: card points add up`, bad === 0);
    check(`seed ${seed}: 8 tricks per hand`, tricks === ended.length * 8, `${tricks} vs ${ended.length * 8}`);
    logic.destroy();
}

(async () => {
    for (const seed of [11, 222, 3333, 44444, 98765]) await playMatch(seed);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
