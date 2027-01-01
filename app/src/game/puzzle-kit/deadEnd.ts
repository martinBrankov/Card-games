/**
 * Whether a patience can still go on. A move that changes nothing for good (a run put back and forth, the stock turned
 * once more) is no way on, so every table reachable by such moves is looked at until one `gains` something: a card turned
 * up, a card gone from the stock, a higher foundation.
 */
export interface Ways<T, M> {
    moves(table: T): Iterable<{ move: M; table: T }>;
    gains(table: T): boolean;
    /** The same text for tables that play the same (the order of the columns does not matter). */
    key(table: T): string;
}

/**
 * The first move of the shortest way on; `dead` = there is none at all; null = more than `limit` tables looked at
 * without an answer: the game goes on.
 */
export function wayOn<T, M>(start: T, { moves, gains, key }: Ways<T, M>, limit: number): { move: M } | 'dead' | null {
    const seen = new Set([key(start)]);
    const queue: { table: T; first?: { move: M } }[] = [{ table: start }];
    for (let i = 0; i < queue.length; i++) {
        for (const { move, table } of moves(queue[i].table)) {
            const first = queue[i].first ?? { move };
            if (gains(table)) return first;
            const k = key(table);
            if (seen.has(k)) continue;
            if (seen.size >= limit) return null;
            seen.add(k);
            queue.push({ table, first });
        }
    }
    return 'dead';
}
