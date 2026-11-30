/** Santase logic: rules checks and many full matches bot against bot. Run with `node tools/check/logic.mjs`. */
import { SantaseLogic } from '../../../src/game/santase/SantaseLogic';
import { playableCards, canExchange, canClose } from '../../../src/game/santase/moves';
import { legalCards, beats, trickWinner, gamePointsFor, DEFAULT_SANTASE_RULES as R, sortedIndex } from '../../../src/game/santase/rules';
import type { SantaseEmitted } from '../../../src/game/santase/types';
import type { CardData, Rank, Suit } from '../../../src/components';

const c = (rank: Rank, suit: Suit): CardData => ({ rank, suit });
let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FAST = { dealDelay: 0, drawDelay: 0, botDelay: 0, trickDelay: 0 };

// ---- pure rules
check('strict: must follow and beat', JSON.stringify(legalCards([c('9', 'H'), c('A', 'H'), c('K', 'S')], c('10', 'H'), 'S', true)) === JSON.stringify([c('A', 'H')]));
check('strict: follow suit when cannot beat', legalCards([c('9', 'H'), c('K', 'S')], c('10', 'H'), 'S', true).length === 1);
check('strict: trump when void', legalCards([c('9', 'S'), c('K', 'C')], c('10', 'H'), 'S', true)[0].suit === 'S');
check('open: anything', legalCards([c('9', 'S'), c('K', 'C')], c('10', 'H'), 'S', false).length === 2);
check('10 beats K', beats(c('10', 'H'), c('K', 'H'), 'S'));
check('trump 9 beats ace', beats(c('9', 'S'), c('A', 'H'), 'S'));
check('off-suit loses', !beats(c('A', 'C'), c('9', 'H'), 'S'));
check('leader wins off-suit', trickWinner([{ side: 'player', card: c('9', 'H') }, { side: 'bot', card: c('A', 'C') }], 'S') === 'player');
check('game points 3/2/1', gamePointsFor(0, 0, R) === 3 && gamePointsFor(20, 2, R) === 2 && gamePointsFor(40, 3, R) === 1);
check('sorted index', sortedIndex([c('9', 'S'), c('A', 'S'), c('J', 'H')], c('K', 'S')) === 1);

// ---- a whole match: the player plays its first legal card
async function playMatch(seed: number) {
    let rnd = seed;
    const random = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    const shuffle = () => { const d: CardData[] = []; for (const s of ['S', 'H', 'C', 'D'] as Suit[]) for (const r of ['9', 'J', 'Q', 'K', '10', 'A'] as Rank[]) d.push(c(r, s)); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
    const logic = new SantaseLogic();
    const events: SantaseEmitted[] = [];
    for (const t of ['handEnded', 'matchEnded', 'marriageDeclared', 'trumpExchanged', 'talonClosed', 'trickTaken'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: FAST, shuffle });
    let hands = 0, guard = 0, exchanges = 0;
    while (guard++ < 5000) {
        await sleep(1);
        const s = logic.snapshot!;
        if (s.hasTag('matchOver')) break;
        if (s.hasTag('handOver')) { hands++; logic.send({ type: 'NEXT_HAND' }); continue; }
        if (s.matches({ hand: 'playerMove' })) {
            if (canExchange(s.context, 'player') && exchanges < 3) { exchanges++; logic.send({ type: 'EXCHANGE_TRUMP' }); continue; }
            if (canClose(s.context, 'player') && random() < 0.08) { logic.send({ type: 'CLOSE' }); check('closed', logic.snapshot!.context.closedBy === 'player'); }
            const cards = playableCards(s.context, 'player');
            const pick = cards[Math.floor(random() * cards.length)];
            logic.send({ type: 'PLAY', card: pick });
        }
    }
    const s = logic.snapshot!;
    const ended = events.filter((e) => e.type === 'handEnded') as Extract<SantaseEmitted, { type: 'handEnded' }>[];
    const match = events.find((e) => e.type === 'matchEnded') as Extract<SantaseEmitted, { type: 'matchEnded' }> | undefined;
    const reasons = ended.map((e) => e.result.reason[0]).join('');
    check(`seed ${seed}: match finished`, !!match && s.hasTag('matchOver'), `hands=${ended.length} reasons=${reasons} score=${JSON.stringify(s.context.matchPoints)} marriages=${events.filter((e) => e.type === 'marriageDeclared').length} exch=${events.filter((e) => e.type === 'trumpExchanged').length} closes=${events.filter((e) => e.type === 'talonClosed').length}`);
    for (const e of ended) {
        const r = e.result; const sum = r.points.player + r.points.bot;
        if (sum > 120 + 10 + 40 + 60) check('points sane', false, JSON.stringify(r));
        if (r.reason === 'closeFailed' && r.gamePoints !== 3) check('close fail = 3', false);
        if (r.reason === 'reached66' && r.points[r.winner] < 66) check('winner has 66', false, JSON.stringify(r));
    }
    allReasons.push(reasons);
    const total = ended.reduce((a, e) => a + e.result.gamePoints, 0);
    check(`seed ${seed}: game points add up`, total === s.context.matchPoints.player + s.context.matchPoints.bot);
    // card points per hand never exceed 120 + marriages + 10
    logic.destroy();
}

const allReasons: string[] = [];
(async () => {
    for (let seed = 1; seed <= 25; seed++) await playMatch(seed * 7919);
    const joined = allReasons.join('');
    console.log('reasons: reached66', (joined.match(/r/g) || []).length, 'lastTrick', (joined.match(/l/g) || []).length, 'closeFailed', (joined.match(/c/g) || []).length);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
