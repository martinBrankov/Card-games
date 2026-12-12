/**
 * Rules of „Боулинг“: ten frames of up to two rolls at ten pins; a strike (all ten with the first roll) scores 10
 * plus the next two rolls, a spare (all ten with two) 10 plus the next roll; the tenth frame gives the bonus rolls
 * at once (up to three rolls). Pure scoring and the frame flow; the pins' physics is in `lane.ts`.
 */

export const PINS = 10;
export const FRAMES = 10;

export interface Level {
    /** Kerbs instead of gutters. */
    bumpers: boolean;
    /** The lane's oil pulls the ball aside by up to this, px/s². */
    oil: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { bumpers: true, oil: 0 },
    medium: { bumpers: false, oil: 0 },
    hard: { bumpers: false, oil: 70 },
};

export interface Frame {
    rolls: number[];
    /** Its score so far counted (null until its bonus rolls are known). */
    total: number | null;
}

/** The frames of a list of rolls (pins down each roll), with running totals where they are known. */
export function frames(rolls: number[]): Frame[] {
    const out: Frame[] = [];
    let i = 0;
    let total = 0;
    for (let f = 0; f < FRAMES && i < rolls.length; f++) {
        const last = f === FRAMES - 1;
        if (!last) {
            if (rolls[i] === PINS) {
                const bonus = rolls.slice(i + 1, i + 3);
                total += PINS + bonus.reduce((a, b) => a + b, 0);
                out.push({ rolls: [PINS], total: bonus.length === 2 ? total : null });
                i += 1;
                continue;
            }
            const two = rolls.slice(i, i + 2);
            if (two.length < 2) {
                out.push({ rolls: two, total: null });
                i += two.length;
                continue;
            }
            const spare = two[0] + two[1] === PINS;
            const bonus = spare ? rolls.slice(i + 2, i + 3) : [];
            total += two[0] + two[1] + bonus.reduce((a, b) => a + b, 0);
            out.push({ rolls: two, total: spare && bonus.length < 1 ? null : total });
            i += 2;
            continue;
        }
        const rest = rolls.slice(i, i + 3);
        const done = tenthDone(rest);
        total += rest.reduce((a, b) => a + b, 0);
        out.push({ rolls: rest, total: done ? total : null });
        i += rest.length;
    }
    return out;
}

/** The tenth frame is over: two rolls without a mark, or three with one. */
export function tenthDone(rolls: number[]): boolean {
    if (rolls.length < 2) return false;
    if (rolls[0] === PINS || rolls[0] + rolls[1] === PINS) return rolls.length === 3;
    return true;
}

/** The total score of the rolls so far (counting known bonuses only). */
export function scoreOf(rolls: number[]): number {
    const f = frames(rolls);
    for (let k = f.length - 1; k >= 0; k--) if (f[k].total !== null) return f[k].total as number;
    return 0;
}

/** The game is over after the tenth frame. */
export function gameOver(rolls: number[]): boolean {
    const f = frames(rolls);
    return f.length === FRAMES && tenthDone(f[FRAMES - 1].rolls);
}

/** A frame written as on a score sheet: X strike, / spare, - nothing. */
export function marks(frame: Frame, tenth: boolean): string {
    const r = frame.rolls;
    const sign = (n: number) => (n === 0 ? '-' : String(n));
    if (!tenth) {
        if (r[0] === PINS) return 'X';
        if (r.length === 2) return `${sign(r[0])}${r[0] + r[1] === PINS ? '/' : sign(r[1])}`;
        return r.length ? sign(r[0]) : '';
    }
    let s = '';
    let standing = PINS;
    for (const n of r) {
        if (n === standing && standing === PINS) s += 'X';
        else if (n === standing) s += '/';
        else s += sign(n);
        standing = n === standing ? PINS : standing - n;
    }
    return s;
}
