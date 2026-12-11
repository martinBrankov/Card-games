/**
 * Pure „Зарове“ rules (craps, three bets): two dice. „Пас“ wins on 7 or 11 at the come-out roll, loses on 2, 3,
 * 12; any other sum becomes the point – then the point again wins, a 7 loses. „Не пас“ is the opposite (12 at
 * the come-out is a push). „Поле“ is one roll: 3, 4, 9, 10, 11 pay 1 : 1, 2 pays 2 : 1, 12 pays 3 : 1, the rest lose.
 */

export type BetKind = 'pass' | 'dontPass' | 'field';
export type Outcome = 'win' | 'lose' | 'push';

export interface Stakes {
    pass: number;
    dontPass: number;
    field: number;
}

export interface BetResult {
    bet: BetKind;
    outcome: Outcome;
    /** What comes back to the bank (the stake included; 0 when lost). */
    returned: number;
}

export interface RollResult {
    point: number | null;
    results: BetResult[];
    /** The point was set by this roll. */
    pointSet: boolean;
}

/** What a field bet returns for a sum (0 = lost). */
export function fieldReturn(sum: number, stake: number): number {
    if (sum === 2) return stake * 3;
    if (sum === 12) return stake * 4;
    if ([3, 4, 9, 10, 11].includes(sum)) return stake * 2;
    return 0;
}

/** Resolves one roll of two dice against the stakes and the point. */
export function resolve(point: number | null, stakes: Stakes, d1: number, d2: number): RollResult {
    const sum = d1 + d2;
    const results: BetResult[] = [];
    if (stakes.field > 0) {
        const back = fieldReturn(sum, stakes.field);
        results.push({ bet: 'field', outcome: back ? 'win' : 'lose', returned: back });
    }
    const line = (passWins: boolean | null, dontPush = false) => {
        if (stakes.pass > 0) results.push(passWins === null ? { bet: 'pass', outcome: 'push', returned: stakes.pass } : { bet: 'pass', outcome: passWins ? 'win' : 'lose', returned: passWins ? stakes.pass * 2 : 0 });
        if (stakes.dontPass > 0) {
            if (dontPush) results.push({ bet: 'dontPass', outcome: 'push', returned: stakes.dontPass });
            else if (passWins !== null) results.push({ bet: 'dontPass', outcome: passWins ? 'lose' : 'win', returned: passWins ? 0 : stakes.dontPass * 2 });
        }
    };
    if (point === null) {
        if (sum === 7 || sum === 11) line(true);
        else if (sum === 2 || sum === 3) line(false);
        else if (sum === 12) line(false, true);
        else return { point: sum, results, pointSet: true };
        return { point: null, results, pointSet: false };
    }
    if (sum === point) {
        line(true);
        return { point: null, results, pointSet: false };
    }
    if (sum === 7) {
        line(false);
        return { point: null, results, pointSet: false };
    }
    return { point, results, pointSet: false };
}
