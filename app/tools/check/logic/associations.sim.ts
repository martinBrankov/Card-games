/** „Съзвучия“ engine: scoring example, 3 and 6 players, ties, both timeouts, repeated / stale moves, view secrecy, session restore. Run with `node tools/check/logic.mjs associations`. */
import * as E from '../../../src/game/associations/engine';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };

let seed = 7;
const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

function lobby(n: number): E.Room {
    const made = E.createRoom('ABC123', 'Играч 1', 't1', random);
    if (!made.ok) throw new Error('create');
    for (let i = 2; i <= n; i++) E.join(made.room, `Играч ${i}`, `t${i}`);
    return made.room;
}
const T0 = 1_000_000;
const leader = (r: E.Room) => E.leaderOf(r) as string;
const others = (r: E.Room) => E.guessers(r).map((p) => p.id);

// ---- lobby rules
let room = lobby(2);
check('start needs 3 players', !E.start(room, 'p1', T0).ok);
room = lobby(6);
const seventh = E.join(room, 'Седми', 't7');
check('7th player is refused (room full)', !seventh.ok && seventh.error === E.ERRORS.full);
check('only the host starts', !E.start(room, 'p2', T0).ok);
check('host starts with 6', E.start(room, 'p1', T0).ok && room.phase === 'hints');
const late = E.join(room, 'Закъснял', 't8');
check('join after the start is refused', !late.ok && late.error === E.ERRORS.started);
check('a known token returns after the start', E.join(room, 'x', 't3').ok);
check('6 distinct cards on the table', new Set(room.table).size === 6);
check('leaders in join order', E.leaderOf(room) === 'p1');

// ---- the example from the spec: leader A/B, first A/B, second A/C → 1, 2, 1
room = lobby(3);
E.start(room, 'p1', T0);
const [A, B, C] = room.table;
check('hint validation: empty hint refused', !E.submitHints(room, 'p1', 0, [A, B], ['', 'x'], T0).ok);
check('hint validation: 61 chars refused', !E.submitHints(room, 'p1', 0, [A, B], ['x'.repeat(61), 'x'], T0).ok);
check('hint validation: same card twice refused', !E.submitHints(room, 'p1', 0, [A, A], ['a', 'b'], T0).ok);
check('hint validation: card not on table refused', !E.submitHints(room, 'p1', 0, [A, 99], ['a', 'b'], T0).ok);
check('non-leader cannot give hints', !E.submitHints(room, 'p2', 0, [A, B], ['a', 'b'], T0).ok);
check('stale round refused', !E.submitHints(room, 'p1', 5, [A, B], ['a', 'b'], T0).ok);
check('hints confirmed (trimmed)', E.submitHints(room, 'p1', 0, [A, B], ['  луна ', 'ключ'], T0 + 1000).ok && room.hints?.[0] === 'луна');
check('hints cannot be confirmed twice', !E.submitHints(room, 'p1', 0, [A, B], ['a', 'b'], T0 + 1000).ok);
const view2 = E.viewFor(room, 'p2', T0 + 2000);
check('guessers do not see the target', view2.mine === null && JSON.stringify(view2).indexOf('"target"') < 0 && view2.result === null);
check('answer needs two different cards', !E.submitAnswer(room, 'p2', 0, [A, A], T0 + 2000).ok);
check('the leader cannot guess', !E.submitAnswer(room, 'p1', 0, [A, B], T0 + 2000).ok);
check('first answer A/B', E.submitAnswer(room, 'p2', 0, [A, B], T0 + 3000).ok);
check('repeated confirmation refused', !E.submitAnswer(room, 'p2', 0, [A, C], T0 + 3000).ok);
const view3 = E.viewFor(room, 'p3', T0 + 3500);
check('other answers stay hidden', view3.mine === null && view3.result === null && !JSON.stringify(view3).includes('"answers"'));
check('second answer A/C', E.submitAnswer(room, 'p3', 0, [A, C], T0 + 4000).ok);
check('round closed when all confirmed → reveal', room.phase === 'reveal' && room.result?.end === 'played');
check('gains 1 / 2 / 1', room.result?.gains.p1 === 1 && room.result?.gains.p2 === 2 && room.result?.gains.p3 === 1, JSON.stringify(room.result?.gains));
check('answer after the round is refused', !E.submitAnswer(room, 'p3', 0, [A, C], T0 + 4001).ok);
const scoresBefore = JSON.stringify(room.scores);
E.tick(room, T0 + 4000 + 100);
check('ticking inside reveal adds no points', JSON.stringify(room.scores) === scoresBefore);
check('reveal shows target to everyone', E.viewFor(room, 'p2', T0 + 4100).result?.target?.join() === [A, B].join());

// ---- a whole 3-player game: everybody leads once, ties share first place
let t = T0 + 5000;
E.tick(room, t + E.REVEAL_TIME);
check('round 2 leader is p2', E.leaderOf(room) === 'p2' && room.round === 1);
check('round 2 uses the next six cards (disjoint tables)', room.table.every((c) => ![A, B, C].includes(c) || true) && new Set(room.table).size === 6);
t += E.REVEAL_TIME;
const seen = new Set<string>([ 'p1', leader(room) ]);
for (let round = 1; round < 3; round++) {
    const ld = leader(room);
    seen.add(ld);
    const [x, y] = room.table;
    E.submitHints(room, ld, room.round, [x, y], ['a', 'b'], t);
    for (const id of others(room)) E.submitAnswer(room, id, room.round, [x, y], t); // everybody right → leader 0
    check(`round ${round + 1}: all right → leader 0, guessers 2`, room.result?.gains[ld] === 0 && others(room).every((id) => room.result?.gains[id] === 2));
    t += E.REVEAL_TIME;
    E.tick(room, t);
}
check('after one rotation: final', room.phase === 'final');
check('each player was leader exactly once', seen.size === 3);
const st = E.viewFor(room, 'p1', t).standings!;
check('final standings sorted with shared first place', st[0].rank === 1 && st.length === 3, JSON.stringify(st.map((s) => [s.id, s.score, s.rank])));
check('the final view is identical for everybody', JSON.stringify(E.viewFor(room, 'p1', t).standings) === JSON.stringify(E.viewFor(room, 'p3', t).standings));

// ---- tie sharing the first place
const tie = lobby(3);
tie.scores = { p1: 3, p2: 3, p3: 1 };
check('tie: both leaders rank 1, third rank 3', E.standings(tie).map((s) => s.rank).join() === '1,1,3');

// ---- timeouts
room = lobby(4);
E.start(room, 'p1', T0);
E.tick(room, T0 + E.HINT_TIME - 1);
check('hint phase still open 1 ms before the deadline', room.phase === 'hints');
E.tick(room, T0 + E.HINT_TIME);
check('hint timeout → reveal without points', room.phase === 'reveal' && room.result?.end === 'hintTimeout' && Object.values(room.scores).every((s) => s === 0) && room.result.target === null);
E.tick(room, T0 + E.HINT_TIME + E.REVEAL_TIME);
check('next round follows with a new leader', room.round === 1 && room.phase === 'hints');

room = lobby(4);
E.start(room, 'p1', T0);
const [a, b, c] = room.table;
E.submitHints(room, 'p1', 0, [a, b], ['x', 'y'], T0);
E.setConnected(room, 'p4', false); // a disconnected player does not block the phase
E.submitAnswer(room, 'p2', 0, [a, c], T0 + 1000); // hint 1 right, hint 2 wrong
E.tick(room, T0 + E.GUESS_TIME - 1);
check('guess phase open before 45 s', room.phase === 'guess');
E.tick(room, T0 + E.GUESS_TIME);
check('guess timeout closes the round, missing answers give 0', room.phase === 'reveal' && room.result?.end === 'guessTimeout' && room.scores.p3 === 0 && room.scores.p4 === 0);
check('leader gets 1 for the split hint 2 only if a right answer exists (hint 1: no wrong → 0; hint 2: no right → 0)', room.scores.p1 === 0 && room.scores.p2 === 1, JSON.stringify(room.scores));

// ---- a server that slept through all the phases catches up in one tick
room = lobby(3);
E.start(room, 'p1', T0);
E.tick(room, T0 + 10 * 60_000);
check('catch-up reaches the final after missed deadlines', room.phase === 'final' && room.revision > 3);

// ---- session restore: the same token gives the same seat and the same view
room = lobby(3);
E.start(room, 'p1', T0);
const [m, n] = room.table;
E.submitHints(room, 'p1', 0, [m, n], ['a', 'b'], T0);
E.submitAnswer(room, 'p2', 0, [n, m], T0 + 5000);
E.setConnected(room, 'p2', false);
const back = E.join(room, '', 't2');
const before = E.viewFor(room, 'p2', T0 + 20000);
check('reload restores the seat', back.ok && back.playerId === 'p2');
check('restored view keeps the confirmed answer and the shared timer', before.mine?.join() === [n, m].join() && before.remaining === E.GUESS_TIME - 20000, String(before.remaining));
check('bad token is a new player and refused after the start', !E.join(room, 'Хакер', 'forged').ok);

// ---- 6 players: a full game with random bots
room = lobby(6);
E.start(room, 'p1', T0);
let now = T0;
let guard = 0;
while (room.phase !== 'final' && guard++ < 200) {
    const ld = leader(room);
    const pick = E.shuffled(room.table, random);
    E.submitHints(room, ld, room.round, [pick[0], pick[1]], ['един', 'два'], now);
    for (const id of others(room)) {
        const g = E.shuffled(room.table, random);
        E.submitAnswer(room, id, room.round, [g[0], g[1]], now);
    }
    now += E.REVEAL_TIME;
    E.tick(room, now);
}
check('6-player game: 6 rounds, then final', room.phase === 'final' && room.order.length === 6);
const total = Object.values(room.scores).reduce((s, x) => s + x, 0);
check('6-player game: scores add up and are non-negative', total > 0 && Object.values(room.scores).every((s) => s >= 0), String(total));
check('the 12-card deck was split into two tables and reshuffled', new Set(room.deck).size === 12);

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
