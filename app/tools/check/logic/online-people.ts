/** What the simulated people at an online table try (`online.sim.ts`, `watch-server.ts`). */
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const pairs = (a: any[], b: any[]) => a.flatMap((x) => b.map((y) => [x, y]));
export const shuffled = <T>(list: T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};

/** What a person may try in each game, from the data on their screen; the machine's guards choose the legal ones. */
export const TRIES: Record<string, (c: any, state: string) => any[]> = {
    reversi: () => range(64).map((cell) => ({ type: 'PLAY', cell })),
    'connect-four': () => range(7).map((column) => ({ type: 'PLAY', column })),
    'tic-tac-toe': () => range(9).map((cell) => ({ type: 'PLAY', cell })),
    gomoku: () => range(225).map((cell) => ({ type: 'PLAY', cell })),
    go: (c) => (c.board.filter((v: number) => v).length > 45 || c.passed ? [{ type: 'PASS' }] : range(81).filter((p) => !c.board[p]).map((point) => ({ type: 'PLAY', point }))),
    dots: (c) => range(c.lines.length).map((line) => ({ type: 'DRAW', line })),
    mancala: () => range(6).map((pit) => ({ type: 'SOW', pit })),
    xiangqi: () => pairs(range(90), range(90)).map(([from, to]) => ({ type: 'MOVE', from, to })),
    halma: () => pairs(range(121), range(121)).map(([from, to]) => ({ type: 'MOVE', from, to })),
    shogi: () => pairs(range(81), range(81)).map(([from, to]) => ({ type: 'MOVE', move: { from, to, promote: false } })),
    ladders: (_, state) => state === 'choosing' ? range(100).map(i => ({ type: 'MOVE', square: i + 1 })) : [{ type: 'ROLL' }],
    dama: () => pairs(range(64), range(64)).map(([from, to]) => ({ type: 'MOVE', from, to })),
    morris: () => [...pairs([null, ...range(24)], range(24)).map(([from, to]) => ({ type: 'MOVE', from, to })), ...range(24).map((at) => ({ type: 'REMOVE', at }))],
    tabla: (c, state) =>
        state === 'playerMove'
            ? [{ type: 'COMMIT' }, ...pairs(['bar', ...range(26)], ['off', ...range(26)]).map(([from, to]) => ({ type: 'STEP', from, to }))]
            : [{ type: 'ROLL' }, { type: 'TAKE' }, ...(Math.random() < 0.1 ? [{ type: 'DOUBLE' }] : [])],
    santase: (c) => [...c.hands.player.map((card: any) => ({ type: 'PLAY', card })), { type: 'EXCHANGE_TRUMP' }, ...(Math.random() < 0.1 ? [{ type: 'CLOSE' }] : [])],
    dominoes: (c) => [...pairs(c.hands.player, ['left', 'right']).map(([t, end]) => ({ type: 'PLAY', id: `${t.a}${t.b}`, end })), { type: 'DRAW' }, { type: 'PASS' }],
    'word-board': (c) => [c.bag.length >= 7 && Math.random() < 0.4 ? { type: 'EXCHANGE' } : { type: 'PASS' }],
    estates: () => (Math.random() < 0.8 ? [{ type: 'ROLL', dice: [6, 6] }, { type: 'BUY' }] : [{ type: 'ROLL', dice: [6, 6] }, { type: 'SKIP' }]),
    rummy: (c) => (c.step === 'draw' ? [{ type: 'DRAW', from: 'stock' }, { type: 'DRAW', from: 'discard' }] : c.hands.you.flatMap((card: any) => [{ type: 'KNOCK', card }, { type: 'DISCARD', card }])),
    canasta: (c) => (c.table.step === 'draw' ? [{ type: 'DRAW_STOCK' }] : c.table.hands.you.map((card: any) => ({ type: 'DISCARD', id: card.id }))),
    hearts: (c, state) => (state === 'passing' ? [{ type: 'PASS', cards: shuffled(c.hands.south).slice(0, 3) }] : c.hands.south.map((card: any) => ({ type: 'PLAY', card }))),
    spades: (c) => [{ type: 'BID', tricks: 3 }, ...c.hands.south.map((card: any) => ({ type: 'PLAY', card }))],
    macao: (c) => [...c.table.hands.south.map((card: any) => ({ type: 'PLAY', card, choice: { suit: 'S', rank: '8' } })), { type: c.table.drawn ? 'PASS' : 'DRAW' }],
    bridge: (c) => [
        ...(c.calls.length < 4 ? [{ type: 'BID', call: { type: 'bid', level: 1, strain: 'H' } }] : []),
        { type: 'BID', call: { type: 'pass' } },
        ...['south', 'north'].flatMap((seat) => c.hands[seat].map((card: any) => ({ type: 'PLAY', seat, card }))),
    ],
    '358': (c) => [
        ...c.hands.south.flatMap((card: any) => [{ type: 'PLAY', card }, { type: 'GIVE', card }]),
        { type: 'TRUMP', trump: 'H' },
        { type: 'DISCARD', cards: shuffled(c.hands.south).slice(0, 4) },
    ],
    poker: () => [...['check', 'call', 'raise', 'bet', 'fold'].map((kind) => ({ type: 'BET', kind })), { type: 'DRAW', discard: [0, 1] }],
    svara: () => ['check', 'call', 'raise', 'bet', 'fold'].map((kind) => ({ type: 'BET', kind })),
    holdem: (c) => [{ type: 'CALL' }, { type: 'FOLD' }, { type: 'RAISE', to: c.stacks[0] + c.bets[0] }],
    omaha: (c) => [{ type: 'CALL' }, { type: 'FOLD' }, { type: 'RAISE', to: c.stacks[0] + c.bets[0] }, { type: 'RAISE', to: c.currentBet + c.minRaise }],
    war: (_, state) => [{ type: state === 'tie' ? 'WAR' : 'FLIP' }],
    ludo: () => [{ type: 'ROLL' }, ...range(4).map((piece) => ({ type: 'MOVE', piece }))],
    'black-peter': () => range(14).map((index) => ({ type: 'PICK', index })),
    runes: (c) => [...c.hands[0].map((card: any) => ({ type: 'PLAY', seat: 0, id: card.id })), { type: 'DRAW', seat: 0 }, { type: 'END_TURN', seat: 0 }],
    battleship: (c, state) => (state === 'placing' ? (c.placements[0] ? [{ type: 'START' }] : [{ type: 'RANDOMIZE' }]) : c.target === null ? range(100).map((cell) => ({ type: 'TARGET', cell })) : [{ type: 'FIRE' }]),
    billiards: () => [{ type: 'SHOOT', shot: { angle: Math.random() * 6.3, speed: 900 + Math.random() * 700 } }],
    snooker: () => [{ type: 'SHOOT', shot: { angle: Math.random() * 6.3, speed: 700 + Math.random() * 700, spin: { x: 0.3, y: 0.4 } } }],
    cannons: (c) => [Math.random() < 0.3 ? { type: 'MOVE', dir: 1 } : Math.random() < 0.5 ? { type: 'AIM', shot: { angle: 0.6 + Math.random() * 0.5, power: 0.6 + Math.random() * 0.4 } } : { type: 'FIRE' }],
    curling: (c) => (c.moving ? [] : [{ type: 'THROW', throw: { angle: (Math.random() - 0.5) * 0.1, speed: 200 + Math.random() * 30, turn: 1 } }]),
    penalties: (c) => [c.turn === 'shoot' ? { type: 'SHOOT', x: Math.random() * 6 - 3, y: 1, power: 0.6 } : { type: 'DIVE', x: Math.random() * 6 - 3, y: 1, start: 0.1 }],
};
/** Events that everybody agrees to. */
export const SHARED = ['DONE', 'NEXT', 'NEXT_HAND', 'NEXT_ROUND', 'NEXT_GAME', 'CONFIRM'];

/** The innermost state of a machine. */
export const leaf = (v: any): string => (typeof v === 'string' ? v : leaf(Object.values(v)[0]));
