import { LINES, SIZE, type Stone } from './rules';

/** Worth of a line of `count` own stones with `open` free ends (0–2), when the move completes it. */
function lineWorth(count: number, open: number): number {
    if (count >= 5) return 1_000_000;
    if (open === 0) return 0;
    if (count === 4) return open === 2 ? 100_000 : 12_000;
    if (count === 3) return open === 2 ? 8_000 : 600;
    if (count === 2) return open === 2 ? 300 : 40;
    return open === 2 ? 10 : 2;
}

/** How good it is for `color` to put a stone on `cell` (all four lines through it). */
export function cellWorth(board: readonly Stone[], cell: number, color: 1 | 2): number {
    const r0 = Math.floor(cell / SIZE);
    const c0 = cell % SIZE;
    let total = 0;
    for (const [dr, dc] of LINES) {
        let count = 1;
        let open = 0;
        for (const sign of [1, -1]) {
            let r = r0 + dr * sign;
            let c = c0 + dc * sign;
            while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === color) {
                count++;
                r += dr * sign;
                c += dc * sign;
            }
            if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === 0) open++;
        }
        total += lineWorth(count, open);
    }
    return total;
}

/** Empty crossings within two of a stone (the middle on an empty board). */
export function candidates(board: readonly Stone[]): number[] {
    if (board.every((s) => !s)) return [Math.floor((SIZE * SIZE) / 2)];
    const out: number[] = [];
    for (let cell = 0; cell < board.length; cell++) {
        if (board[cell]) continue;
        const r = Math.floor(cell / SIZE);
        const c = cell % SIZE;
        let near = false;
        for (let dr = -2; dr <= 2 && !near; dr++)
            for (let dc = -2; dc <= 2 && !near; dc++) {
                const rr = r + dr;
                const cc = c + dc;
                if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr * SIZE + cc]) near = true;
            }
        if (near) out.push(cell);
    }
    return out;
}

/** How much Георги cares about blocking the player, and how much chance there is, per level. */
const STYLE: Record<string, { defence: number; noise: number }> = {
    easy: { defence: 0.45, noise: 0.6 },
    medium: { defence: 0.9, noise: 0.08 },
    hard: { defence: 1.05, noise: 0 },
};

/** Георги's stone: the crossing best for attack and defence together. */
export function botMove(board: readonly Stone[], me: 1 | 2, level: string, random: () => number = Math.random): number {
    const them: 1 | 2 = me === 1 ? 2 : 1;
    const style = STYLE[level] ?? STYLE.medium;
    let best = -1;
    let bestScore = -Infinity;
    for (const cell of candidates(board)) {
        const attack = cellWorth(board, cell, me);
        const defence = cellWorth(board, cell, them) * style.defence;
        // a win now always; blocking the player's five next
        const score = (attack >= 1_000_000 ? 10_000_000 : attack) + defence + random() * (1 + (attack + defence) * style.noise);
        if (score > bestScore) {
            bestScore = score;
            best = cell;
        }
    }
    return best;
}
