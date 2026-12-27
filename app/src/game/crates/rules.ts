/**
 * „Бутни сандъците“ (a warehouse puzzle) as pure functions: a worker walks a room and pushes crates – one at a
 * time, never pulls – until every crate stands on a goal. A breadth-first solver finds the fewest moves (for
 * the hint and the test).
 */
import { ROOMS } from './levels';

export interface Room {
    width: number;
    height: number;
    walls: boolean[];
    goals: number[];
    crates: number[];
    player: number;
}

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export function parseRoom(rows: readonly string[]): Room {
    const width = Math.max(...rows.map((r) => r.length));
    const height = rows.length;
    const walls = new Array<boolean>(width * height).fill(false);
    const goals: number[] = [];
    const crates: number[] = [];
    let player = -1;
    rows.forEach((row, r) => {
        for (let c = 0; c < width; c++) {
            const ch = row[c] ?? ' ';
            const i = r * width + c;
            if (ch === '#') walls[i] = true;
            if (ch === '.' || ch === '*' || ch === '+') goals.push(i);
            if (ch === '$' || ch === '*') crates.push(i);
            if (ch === '@' || ch === '+') player = i;
        }
    });
    // Padding outside an irregular outline is not playable floor.
    const frontier = [player];
    const inside = new Set(frontier);
    for (const i of frontier) {
        for (const dir of DIRS) {
            const next = i + step(width, dir);
            if (walls[next] !== false || inside.has(next)) continue;
            inside.add(next);
            frontier.push(next);
        }
    }
    for (let i = 0; i < walls.length; i++) walls[i] = !inside.has(i);
    return { width, height, walls, goals, crates: crates.sort((a, b) => a - b), player };
}

export const roomCount = (level: string) => (ROOMS[level] ?? []).length;
export const roomOf = (level: string, index: number) => parseRoom((ROOMS[level] ?? ROOMS.easy)[index] ?? ROOMS.easy[0]);

export function step(width: number, dir: Dir): number {
    return dir === 'up' ? -width : dir === 'down' ? width : dir === 'left' ? -1 : 1;
}

/** A move: walk, or push a crate one square (not into a wall or another crate). null when blocked. */
export function tryMove(room: Room, crates: readonly number[], player: number, dir: Dir): { player: number; crates: number[]; pushed: number | null } | null {
    const d = step(room.width, dir);
    const to = player + d;
    if (room.walls[to]) return null;
    const k = crates.indexOf(to);
    if (k < 0) return { player: to, crates: [...crates], pushed: null };
    const beyond = to + d;
    if (room.walls[beyond] || crates.includes(beyond)) return null;
    const next = [...crates];
    next[k] = beyond;
    return { player: to, crates: next.sort((a, b) => a - b), pushed: beyond };
}

export const solvedBy = (room: Room, crates: readonly number[]) => crates.every((c) => room.goals.includes(c));

/** The fewest moves from here to the end (breadth first), or null when there is none within `limit` states. */
export function solve(room: Room, crates: readonly number[], player: number, limit = 400_000): Dir[] | null {
    const key = (p: number, cs: readonly number[]) => `${p}|${cs.join(',')}`;
    const start = key(player, crates);
    const prev = new Map<string, { from: string; dir: Dir } | null>([[start, null]]);
    let frontier: { p: number; cs: number[] }[] = [{ p: player, cs: [...crates] }];
    while (frontier.length) {
        const next: { p: number; cs: number[] }[] = [];
        for (const s of frontier) {
            if (solvedBy(room, s.cs)) {
                const path: Dir[] = [];
                let k = key(s.p, s.cs);
                for (let link = prev.get(k); link; link = prev.get(k)) {
                    path.push(link.dir);
                    k = link.from;
                }
                return path.reverse();
            }
            for (const dir of DIRS) {
                const m = tryMove(room, s.cs, s.p, dir);
                if (!m) continue;
                const k = key(m.player, m.crates);
                if (prev.has(k)) continue;
                prev.set(k, { from: key(s.p, s.cs), dir });
                if (prev.size > limit) return null;
                next.push({ p: m.player, cs: m.crates });
            }
        }
        frontier = next;
    }
    return null;
}

/** The walk (no pushes) from the worker to a square, shortest first; null when it cannot be reached. */
export function walkTo(room: Room, crates: readonly number[], player: number, target: number): Dir[] | null {
    if (target === player) return [];
    const blocked = (i: number) => room.walls[i] || crates.includes(i);
    if (blocked(target)) return null;
    const prev = new Map<number, { from: number; dir: Dir } | null>([[player, null]]);
    let frontier = [player];
    while (frontier.length) {
        const next: number[] = [];
        for (const p of frontier)
            for (const dir of DIRS) {
                const q = p + step(room.width, dir);
                if (q < 0 || q >= room.walls.length || blocked(q) || prev.has(q)) continue;
                prev.set(q, { from: p, dir });
                if (q === target) {
                    const path: Dir[] = [];
                    for (let k = q, link = prev.get(k); link; k = link.from, link = prev.get(k)) path.push(link.dir);
                    return path.reverse();
                }
                next.push(q);
            }
        frontier = next;
    }
    return null;
}
