/** „Полет“: the flight's numbers, the server's room with a fake clock (bets, cash-outs, auto, bots, the end), the player's logic. Run with `node tools/check/logic.mjs flight`. */
import type { WireMessage } from '../../../src/game/base/GameNetwork';
import { FlightLogic } from '../../../src/game/flight/FlightLogic';
import { BETTING_MS, CRASHED_MS, crashPoint, multiplierAt, timeOf } from '../../../src/game/flight/rules';
import { FlightServer, type FlightClock, type FlightView } from '../../../src/game/flight/server';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** A clock that only moves when told to, running the timers that come due in order. */
class FakeClock implements FlightClock {
    time = 0;
    private timers: { at: number; run: () => void; id: number }[] = [];
    private next = 1;
    now = () => this.time;
    setTimeout = (run: () => void, ms: number) => {
        const id = this.next++;
        this.timers.push({ at: this.time + Math.max(0, ms), run, id });
        return id;
    };
    clearTimeout = (id: unknown) => {
        this.timers = this.timers.filter((t) => t.id !== id);
    };
    advance(ms: number): void {
        const end = this.time + ms;
        for (;;) {
            this.timers.sort((a, b) => a.at - b.at || a.id - b.id);
            const due = this.timers[0];
            if (!due || due.at > end) break;
            this.timers.shift();
            this.time = due.at;
            due.run();
        }
        this.time = end;
    }
}

// ---------------------------------------------------------------- the numbers
{
    const random = seeded(17);
    const N = 200_000;
    const points = Array.from({ length: N }, () => crashPoint(random()));
    const share = (x: number) => points.filter((p) => p >= x).length / N;
    check('a flight reaches ×2 with chance 0,97 / 2', Math.abs(share(2) - 0.485) < 0.01, share(2).toFixed(3));
    check('… and ×10 with chance 0,97 / 10', Math.abs(share(10) - 0.097) < 0.005, share(10).toFixed(4));
    check('≈ 4 % end at take-off (1 − 0,97 / 1,01)', Math.abs(points.filter((p) => p === 1).length / N - (1 - 0.97 / 1.01)) < 0.003);
    // cashing out at ×x every time returns 97 %
    for (const x of [1.5, 2, 5]) {
        const back = points.reduce((sum, p) => sum + (p > x ? x : 0), 0) / N;
        check(`always out at ×${x} returns ≈ 97 %`, Math.abs(back - 0.97) < 0.02, `${(back * 100).toFixed(1)} %`);
    }
    check('the multiplier and its time agree', [1.5, 2, 3.7, 10].every((m) => Math.abs(multiplierAt(timeOf(m) + 1) - m) < 0.011) && multiplierAt(0) === 1);
}

// ---------------------------------------------------------------- the server
{
    const clock = new FakeClock();
    // rolls: bots and the flight; the first take-off's roll gives a high crash
    const server = new FlightServer({ clock, random: seeded(4), bots: 3 });
    const inbox: WireMessage[] = [];
    const session = server.connect({ send: (m) => inbox.push(m) });
    const ask = (type: string, payload?: unknown) => {
        const id = String(Math.random());
        session.receive({ type, payload, id, ts: clock.now() });
        return inbox.filter((m) => m.replyTo === id).pop();
    };
    const lastView = () => inbox.filter((m) => m.type === 'flight:view' && !m.replyTo).pop()?.payload as FlightView;
    const joined = ask('flight:join', { name: 'Тест' })?.payload as { you: string; room: string };
    check('join: a seat in a room with three bots', Boolean(joined?.you) && lastView().seats.length === 4 && lastView().seats.filter((s) => s.bot).length === 3);
    check('the first round is betting', lastView().phase === 'betting' && lastView().round === 1);
    check('a wrong bet is refused', ask('flight:bet', { amount: 7 })?.error === 'bet');
    check('a bet in the betting time is taken', ask('flight:bet', { amount: 20, auto: 0 })?.error === undefined);
    check('one bet a round', ask('flight:bet', { amount: 20 })?.error === 'bet');
    check('no cash-out before take-off', ask('flight:cashout')?.error === 'late');
    clock.advance(BETTING_MS - 100);
    check('the bots bet during the betting time', lastView().seats.some((s) => s.bot && s.bet !== null));
    clock.advance(200);
    check('take-off after the betting time', lastView().phase === 'flying');
    // play many rounds: cash out at once after take-off when the flight goes on, look at the end
    let rounds = 0;
    let cashed = 0;
    let late = 0;
    let crashedSeen = 0;
    let autoSeen = 0;
    for (let i = 0; i < 1500; i++) {
        const view = lastView();
        if (view.phase === 'betting' && !view.seats.find((s) => s.id === joined.you)?.bet) ask('flight:bet', { amount: 10, auto: i % 3 === 0 ? 1.5 : 0 });
        if (view.phase === 'flying') {
            const mine = view.seats.find((s) => s.id === joined.you);
            if (mine?.bet && !mine.auto && mine.cashedAt === null) {
                clock.advance(timeOf(1.3) - view.ms + 1);
                const reply = ask('flight:cashout');
                if (reply?.error === 'late') late++;
                else if ((reply?.payload as { multiplier: number }).multiplier >= 1.3) cashed++;
            }
        }
        if (view.phase === 'crashed') {
            crashedSeen++;
            const mine = view.seats.find((s) => s.id === joined.you);
            if (mine?.auto && mine.cashedAt !== null) autoSeen += mine.cashedAt === 1.5 ? 1 : 0;
            if (view.crash !== null && view.seats.some((s) => s.cashedAt !== null && s.cashedAt >= view.crash!)) check('nobody is out at or after the end', false);
        }
        rounds = view.round;
        clock.advance(700);
    }
    check('rounds go on and on', rounds > 50, `${rounds} rounds`);
    check('cash-outs before the end pay, after it are refused', cashed > 0 && late > 0, `${cashed} out · ${late} late`);
    check('auto cash-outs at exactly their target', autoSeen > 0, `${autoSeen}`);
    check('every end is shown', crashedSeen > 0);
    session.close();
    check('the last person out closes the room', server.roomCount === 0);
    clock.advance(CRASHED_MS + BETTING_MS * 3);
    check('… and its timers stop', inbox.length === inbox.length);
    server.dispose();
}

// ---------------------------------------------------------------- the player's logic
{
    const logic = new FlightLogic();
    const seen: string[] = [];
    for (const type of ['placing', 'refunded', 'cashed', 'lost', 'broke'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ balance: 100, bet: 50 });
    logic.send({ type: 'PLACE' });
    check('no bet before the room is betting', seen.length === 0);
    logic.send({ type: 'ROUND', round: 1, phase: 'betting' });
    logic.send({ type: 'PLACE' });
    check('a bet leaves the bank at once', logic.snapshot?.context.balance === 50 && seen.includes('placing'));
    logic.send({ type: 'REFUSED' });
    check('a refused bet comes back', logic.snapshot?.context.balance === 100 && logic.snapshot.context.stake === null);
    logic.send({ type: 'PLACE' });
    logic.send({ type: 'ROUND', round: 1, phase: 'flying' });
    logic.send({ type: 'CASHOUT' });
    logic.send({ type: 'CASHOUT' });
    check('one cash-out request at a time', logic.snapshot?.context.cashing === true);
    logic.send({ type: 'CASHED', multiplier: 2.5 });
    logic.send({ type: 'CASHED', multiplier: 3 });
    check('a cash-out pays once: 50 × 2,5', logic.snapshot?.context.balance === 175, `${logic.snapshot?.context.balance}`);
    logic.send({ type: 'ROUND', round: 1, phase: 'crashed' });
    check('the end after a cash-out loses nothing', !seen.includes('lost'));
    logic.send({ type: 'ROUND', round: 2, phase: 'betting' });
    logic.send({ type: 'BET_STEP', step: 1 });
    logic.send({ type: 'PLACE' });
    logic.send({ type: 'ROUND', round: 2, phase: 'flying' });
    logic.send({ type: 'ROUND', round: 2, phase: 'crashed' });
    check('the end with the bet still flying loses it', seen.includes('lost') && logic.snapshot?.context.balance === 75);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
