export const ranks = ['9', '10', 'J', 'Q', 'K', 'A', 'Ветрило', 'Кицуне', 'Дракон', 'Шлем', 'Wild', 'Scatter'];
export const pay = [0.4, 0.5, 0.6, 0.7, 0.8, 1, 1.5, 2, 3, 5].map((x) =>
    [x, x * 2, x * 5, x * 12, x * 30].map((v) => Math.round(v * 10) / 10),
);
export const offers = [
    { name: 'Лунен лотос', cost: 20, spins: 10, mult: 2 },
    { name: 'Златен дракон', cost: 50, spins: 15, mult: 3 },
];
export const tiers = [5, 10, 25, 50];
export const bets = [1, 2, 5, 10, 20, 50, 100];
export type Action = 'spin' | 'plus' | 'minus' | 'buy' | 'first' | 'second' | 'confirm' | 'close' | 'help' | 'pay' | 'skip';
export type Phase = 'idle' | 'spin' | 'show' | 'big' | 'intro' | 'free' | 'outro';
export interface State {
    phase: Phase;
    page: 'help' | 'pay' | 'buy' | '';
    elapsed: number;
    seed: number;
    board: number[];
    hits: number[];
    bank: number;
    bet: number;
    draft: number;
    offer: number;
    left: number;
    mult: number;
    total: number;
    won: number;
    trigger: boolean;
    level: number;
    rounds: number;
}
export function fresh(seed: number): State {
    return {
        phase: 'idle',
        page: '',
        elapsed: 0,
        seed,
        board: [
            6, 3, 7, 5, 4, 0, 9, 2, 8, 1, 11, 3, 6, 5, 5, 0, 4, 7, 9, 2, 1, 8, 6, 3, 10, 5, 8, 4, 1, 9, 2, 6, 0, 7, 3, 4, 3, 8, 5, 1, 11, 2,
            7, 5, 0, 9, 4, 2, 6,
        ],
        hits: [],
        bank: 100000,
        bet: 1,
        draft: 1,
        offer: 0,
        left: 0,
        mult: 1,
        total: 0,
        won: 0,
        trigger: false,
        level: 0,
        rounds: 0,
    };
}
// Orthogonal connected components per rank. A wild can link different ranks but never pays on its own.
export function evaluate(board: number[]) {
    const hits = new Set<number>();
    let tenths = 0;
    for (let rank = 0; rank < 10; rank++) {
        const seen = new Set<number>();
        for (let i = 0; i < 49; i++) {
            if (board[i] !== rank || seen.has(i)) continue;
            const group = [i];
            seen.add(i);
            for (const p of group) {
                for (const q of [p - 7, p + 7, p % 7 ? p - 1 : -1, p % 7 < 6 ? p + 1 : -1]) {
                    if ((board[q] === rank || board[q] === 10) && !seen.has(q)) {
                        group.push(q);
                        seen.add(q);
                    }
                }
            }
            const n = group.length;
            if (n >= 5) {
                tenths += Math.round(pay[rank][n >= 12 ? 4 : n >= 10 ? 3 : n >= 8 ? 2 : n >= 6 ? 1 : 0] * 10);
                group.forEach((p) => hits.add(p));
            }
        }
    }
    const trigger = board.filter((x) => x === 11).length >= 3;
    if (trigger)
        board.forEach((v, i) => {
            if (v === 11) hits.add(i);
        });
    return { tenths, hits: [...hits], trigger };
}
function stage(s: State, phase: Phase) {
    s.phase = phase;
    s.elapsed = 0;
}
function bonus(s: State, index: number) {
    const item = offers[index];
    s.mult = item.mult;
    s.left = s.rounds = item.spins;
    s.total = 0;
    s.trigger = false;
    s.hits = [];
    stage(s, 'intro');
}
function spin(s: State) {
    s.won = 0;
    s.hits = [];
    s.level = 0;
    s.trigger = false;
    s.board = Array.from({ length: 49 }, () => {
        s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
        const r = s.seed / 4294967296;
        return r < 0.008 ? 11 : r < 0.048 ? 10 : Math.floor(((r - 0.048) / 0.952) * 10);
    });
    stage(s, 'spin');
}
export function input(old: State, a: Action): State {
    const s = { ...old };
    if (a === 'skip' && ['big', 'intro', 'outro'].includes(s.phase) && s.elapsed > 0.45) return advance(s, 10);
    if (s.phase !== 'idle') return old;
    if (a === 'close') {
        s.page = '';
        return s;
    }
    if ((a === 'help' || a === 'pay') && s.page !== 'buy') {
        s.page = a;
        return s;
    }
    if (s.page === 'pay' || s.page === 'help') return old;
    if (a === 'plus' || a === 'minus') {
        const key = s.page === 'buy' ? 'draft' : 'bet';
        s[key] = Math.max(0, Math.min(bets.length - 1, s[key] + (a === 'plus' ? 1 : -1)));
        return s;
    }
    if (s.page === 'buy') {
        if (a === 'first' || a === 'second') s.offer = a === 'first' ? 0 : 1;
        if (a === 'confirm') {
            const price = offers[s.offer].cost * bets[s.draft] * 10;
            if (price > s.bank) return old;
            s.bank -= price;
            s.bet = s.draft;
            s.won = 0;
            s.page = '';
            bonus(s, s.offer);
        }
        return s;
    }
    if (a === 'buy') {
        s.page = 'buy';
        s.draft = s.bet;
        s.offer = 0;
    }
    if (a === 'spin' && s.bank >= bets[s.bet] * 10) {
        s.bank -= bets[s.bet] * 10;
        spin(s);
    }
    return s;
}
function next(s: State) {
    if (s.mult > 1) {
        if (s.trigger) {
            s.left += 3;
            s.rounds += 3;
            s.trigger = false;
        }
        stage(s, s.left ? 'free' : 'outro');
    } else if (s.trigger) bonus(s, 0);
    else stage(s, 'idle');
}
export function advance(old: State, dt: number) {
    if (old.phase === 'idle') return old;
    const s = { ...old, elapsed: old.elapsed + dt };
    switch (s.phase) {
        case 'spin':
            if (s.elapsed >= 1.08) {
                const result = evaluate(s.board);
                s.hits = result.hits;
                s.trigger = result.trigger;
                s.won = result.tenths * bets[s.bet] * s.mult;
                s.bank += s.won;
                if (s.mult > 1) s.total += s.won;
                s.level = tiers.filter((x) => s.won >= x * bets[s.bet] * 10).length;
                stage(s, 'show');
            }
            break;
        case 'show':
            if (s.elapsed >= (s.hits.length ? 1.12 : 0.25)) {
                if (s.level) stage(s, 'big');
                else next(s);
            }
            break;
        case 'big':
            if (s.elapsed >= 2.6 + s.level * 0.35) next(s);
            break;
        case 'intro':
            if (s.elapsed >= 3.3) stage(s, 'free');
            break;
        case 'free':
            if (s.elapsed >= 0.45) {
                s.left--;
                spin(s);
            }
            break;
        case 'outro':
            if (s.elapsed >= 3.6) {
                s.won = s.total;
                s.mult = 1;
                s.hits = [];
                stage(s, 'idle');
            }
            break;
    }
    return s;
}
