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
    check('same slot cannot be used twice', ask('flight:bet', { amount: 20 })?.error === 'bet');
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
    for (let i = 0; i < 2200; i++) {
        const view = lastView();
        if (view.phase === 'betting' && !view.seats.find((s) => s.id === joined.you)?.bet) ask('flight:bet', { amount: 10, auto: i % 3 === 0 ? 1.5 : 0 });
        if (view.phase === 'flying') {
            const mine = view.seats.find((s) => s.id === joined.you);
            if (mine?.bet && !mine.auto && mine.cashedAt === null && mine.crashedAt === null) {
                clock.advance(Math.max(0, timeOf(1.3) - view.ms + 1));
                const reply = ask('flight:cashout');
                if (reply?.error === 'late') late++;
                else if ((reply?.payload as { multiplier: number }).multiplier >= 1.3) cashed++;
            }
        }
        if (view.phase === 'crashed') {
            crashedSeen++;
            const mine = view.seats.find((s) => s.id === joined.you);
            if (mine?.auto && mine.cashedAt !== null) autoSeen += mine.cashedAt === 1.5 ? 1 : 0;
            if (view.seats.some((s) => s.cashedAt !== null && s.crashedAt !== null)) check('nobody is out at or after the end', false);
        }
        rounds = view.round;
        clock.advance(700);
    }
    check('rounds go on and on', rounds > 50, `${rounds} rounds`);
    check('cash-outs before the end pay, after it are refused', cashed > 0 && late > 0, `${cashed} out · ${late} late`);
    check('auto cash-outs at exactly their target', autoSeen > 0, `${autoSeen}`);
    check('every end is shown', crashedSeen > 0);
    session.close();
    const closedCount = inbox.length;
    check('the last person out closes the room', server.roomCount === 0);
    clock.advance(CRASHED_MS + BETTING_MS * 3);
    check('… and its timers stop', inbox.length === closedCount);
    server.dispose();
}

// A private round has no other pilots and no countdown before a valid bet.
{
    const clock = new FakeClock();
    const server = new FlightServer({ clock, random: () => 0.6, bots: 4 });
    const connect = (solo: boolean) => {
        let view!: FlightView;
        const session = server.connect({ send: (msg) => {
            if (msg.type === 'flight:view') view = msg.payload as FlightView;
        } });
        let seq = 0;
        const send = (type: string, payload: unknown) => session.receive({ type, payload, id: String(++seq), ts: clock.now() });
        send('flight:join', { solo });
        return { send, view: () => view };
    };
    const a = connect(true);
    const b = connect(true);
    const shared = connect(false);
    check('solo rooms exclude other sessions and public matchmaking', new Set([a.view().room, b.view().room, shared.view().room]).size === 3);
    check('solo rooms never add bots', a.view().seats.length === 1 && !a.view().seats[0].bot);
    a.send('flight:bet', { amount: 7 });
    clock.advance(60000);
    check('invalid bets do not start a solo countdown', a.view().round === 1 && a.view().waitingForBet === true);
    a.send('flight:bet', { slot: 2, amount: 20 });
    clock.advance(BETTING_MS - 1);
    a.send('flight:bet', { slot: 0, amount: 10 });
    check('another plane does not reset the timer', a.view().phase === 'betting' && a.view().ms === 1);
    clock.advance(1);
    check('only the pilot who placed a bet takes off', a.view().phase === 'flying' && b.view().waitingForBet === true);
    a.send('flight:next', { round: 1 });
    check('a restart cannot interrupt an active flight', a.view().phase === 'flying');
    a.send('flight:cashout', { slot: 0 });
    a.send('flight:cashout', { slot: 2 });
    check('the last cash-out ends a private flight', a.view().phase === 'crashed');
    a.send('flight:next', { round: 1 });
    a.send('flight:next', { round: 1 });
    check('a replay skips the pause exactly once', a.view().round === 2 && a.view().waitingForBet === true);
    clock.advance(CRASHED_MS + BETTING_MS * 2);
    check('the next solo round waits for a new bet', a.view().round === 2 && a.view().waitingForBet === true && b.view().round === 1);
    server.dispose();
}

// Each plane has its own server deadline. No future crash is sent to clients.
{
    const clock = new FakeClock();
    let rolls: number[] = [];
    const server = new FlightServer({ clock, random: () => rolls.shift() ?? 0.5, bots: 0 });
    const inbox: WireMessage[] = [];
    const session = server.connect({ send: (m) => inbox.push(m) });
    let seq = 0;
    const ask = (type: string, payload: unknown) => {
        const id = String(++seq);
        session.receive({ type, payload, id, ts: clock.now() });
        return inbox.find((m) => m.replyTo === id);
    };
    const view = () => inbox.filter((m) => m.type === 'flight:view').pop()?.payload as FlightView;
    ask('flight:join', {});
    for (let slot = 0; slot < 3; slot++) check('accept plane ' + slot, !ask('flight:bet', { slot, round: 1, amount: 10, auto: slot === 2 ? 1.2 : 0 })?.error);
    check('fourth plane denied', ask('flight:bet', { slot: 3, amount: 10 })?.error === 'bet');
    check('duplicate denied', ask('flight:bet', { slot: 2, amount: 10 })?.error === 'bet');
    check('cancel while betting', !ask('flight:cancel', { slot: 1, round: 1 })?.error);
    check('no double refund', ask('flight:cancel', { slot: 1, round: 1 })?.error === 'none');
    check('can rebet', !ask('flight:bet', { slot: 1, round: 1, amount: 10 })?.error);
    rolls = [0, 0.6, 0.5];
    clock.advance(BETTING_MS + 1);
    check('no cancellation after takeoff', ask('flight:cancel', { slot: 1, round: 1 })?.error === 'phase');
    check('only the first aircraft falls', view().seats.filter((s) => s.crashedAt !== null).length === 1 && view().phase === 'flying');
    check('cannot collect a fallen aircraft', ask('flight:cashout', { slot: 0 })?.error === 'late');
    check('cash out the second aircraft', !ask('flight:cashout', { slot: 1 })?.error);
    check('cannot collect twice', ask('flight:cashout', { slot: 1 })?.error === 'none');
    clock.advance(timeOf(1.2) + 2);
    check('third auto pays alone', view().seats.find(s => s.slot === 2)?.cashedAt === 1.2);

    check('round ends after last plane', view().phase === 'crashed');
    clock.advance(CRASHED_MS);
    check('fresh planes, no carried wagers', view().seats.length === 1 && view().seats[0].bet === null);
    check('no delayed placement into next round', ask('flight:bet', { amount: 10, round: 1, slot: 1 })?.error === 'phase');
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
    check('a refused bet comes back', logic.snapshot?.context.balance === 100 && logic.snapshot.context.planes[0] === null);
    logic.send({ type: 'PLACE' });
    logic.send({ type: 'ROUND', round: 1, phase: 'flying' });
    logic.send({ type: 'CASHOUT' });
    logic.send({ type: 'CASHOUT' });
    check('one cash-out request at a time', logic.snapshot?.context.planes[0]?.cashing === true);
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
    logic.start({ balance: 100, bet: 20 });
    logic.send({ type: 'ROUND', phase: 'betting', round: 1 });
    for (let slot = 0; slot < 5; slot++) logic.send({ type: 'PLACE', slot });
    logic.send({ type: 'PLACE', slot: 0 });
    check('only three stakes debit once', logic.snapshot?.context.balance === 40);
    logic.send({ type: 'ROUND', phase: 'flying', round: 1 });
    logic.send({ type: 'FELL', slot: 0, round: 1, multiplier: 1.2 });
    logic.send({ type: 'CASHED', slot: 0, round: 1, multiplier: 2 });
    logic.send({ type: 'CASHED', slot: 1, round: 1, multiplier: 2 });
    logic.send({ type: 'CASHED', slot: 2, round: 1, multiplier: 3 });
    check('mixed results preserve independent wins', logic.snapshot?.context.balance === 140 && logic.snapshot.context.lastWin === 100);
    logic.send({ type: 'ROUND', phase: 'betting', round: 2 });
    logic.send({ type: 'PLACE', slot: 0 });
    logic.send({ type: 'CASHED', slot: 0, round: 1, multiplier: 2 });
    logic.send({ type: 'REFUSED', slot: 0, round: 1 });
    check('late replies do not affect a new round', logic.snapshot?.context.balance === 120);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
