/**
 * Who won a finished game at a common table, from the data of its machine: the relative seats (0 = the side the data is
 * seen from); none: a draw. One line per game, because every game writes its end in its own words.
 */
type Read = (context: any) => number[];

const only = (seat: number): number[] => (seat < 0 ? [] : [seat]);
/** The winner by the seats' words; anything else (null, „draw“): nobody. */
const word = (seats: readonly string[], key = 'winner'): Read => (c) => only(seats.indexOf(c[key]));
const words = word(['player', 'bot']);
const result: Read = (c) => (c.result === 'won' ? [0] : c.result === 'lost' ? [1] : []);
const number: Read = (c) => (typeof c.winner === 'number' ? [c.winner] : []);
/** Those with the most points. */
const best = (points: number[]): number[] => {
    const top = Math.max(...points);
    const seats = points.flatMap((p, seat) => (p === top ? [seat] : []));
    return seats.length === points.length ? [] : seats;
};
const CARDS = ['south', 'west', 'north', 'east'];
const colours: Read = (c) => (c.result?.winner ? [c.result.winner === c.rules.playerColor ? 0 : 1] : []);
const chips: Read = (c) => c.stacks.flatMap((chips: number, seat: number) => (chips > 0 ? [seat] : []));

const WINNERS: Record<string, Read> = {
    'air-hockey': words,
    'table-tennis': words,
    battleship: words,
    billiards: words,
    snooker: words,
    curling: words,
    penalties: words,
    cannons: number,
    ladders: number,
    ludo: number,
    runes: number,
    'black-peter': (c) => [0, 1, 2, 3].filter((seat) => seat !== c.loser),
    // the side's word in the score is turned with the table
    bridge: (c) => { const ours = c.score?.ns ?? -(c.score?.ew ?? 0); return ours > 0 ? [0, 2] : ours < 0 ? [1, 3] : []; },
    spades: (c) => (c.winner === 'us' ? [0, 2] : c.winner === 'them' ? [1, 3] : []),
    hearts: (c) => c.winners.map((seat: string) => CARDS.indexOf(seat)),
    '358': (c) => best(['south', 'east', 'west'].map((seat) => c.scores[seat])),
    macao: (c) => only(CARDS.indexOf(c.table.winner)),
    canasta: word(['you', 'georgi']),
    rummy: word(['you', 'georgi']),
    war: (c) => only(['you', 'georgi'].indexOf(c.result?.winner)),
    poker: word(['you', 'georgi', 'elena'], 'gameWinner'),
    svara: word(['you', 'georgi', 'maria'], 'gameWinner'),
    holdem: chips,
    omaha: chips,
    dominoes: word(['player', 'bot'], 'matchWinner'),
    santase: (c) => best([c.matchPoints.player, c.matchPoints.bot]),
    tabla: (c) => best([c.score.w, c.score.b]),
    dama: colours,
    morris: colours,
    ...Object.fromEntries(['connect-four', 'dots', 'estates', 'go', 'gomoku', 'halma', 'mancala', 'reversi', 'shogi', 'tic-tac-toe', 'word-board', 'xiangqi'].map((id) => [id, result])),
};

/** The winners' relative seats; null: this game does not say. */
export function winnersOf(game: string, context: any): number[] | null {
    return WINNERS[game]?.(context) ?? null;
}
