/** „Тенис на маса“: the flight over the net, bounces, hits, points (out, missed, own side), serves, the score, and whole games between a following player and the opponent. Run with `node tools/check/logic.mjs table-tennis`. */
import { TableTennisLogic } from '../../../src/game/table-tennis/TableTennisLogic';
import { advance, createContext, serve } from '../../../src/game/table-tennis/moves';
import { GRAVITY, LEVELS, NET_HEIGHT, NET_Y, TABLE, flight, serverAfter, winnerOf } from '../../../src/game/table-tennis/rules';
import type { TableTennisContext } from '../../../src/game/table-tennis/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    const f = flight({ x: 180, y: 480, z: 20 }, 200, 120, 0.8);
    const tNet = (NET_Y - 480) / f.vy;
    const zNet = 20 + f.vz * tNet - (GRAVITY * tNet * tNet) / 2;
    const zLand = 20 + f.vz * 0.8 - (GRAVITY * 0.8 * 0.8) / 2;
    check('a flight clears the net and lands where aimed', zNet > NET_HEIGHT && Math.abs(zLand) < 1e-6 && Math.abs(180 + f.vx * 0.8 - 200) < 1e-6, `over the net by ${Math.round(zNet - NET_HEIGHT)} px`);
    const low = flight({ x: 180, y: 300, z: 5 }, 180, 220, 0.2);
    const tn = (NET_Y - 300) / low.vy;
    check('…even a short flat one is lifted over', 5 + low.vz * tn - (GRAVITY * tn * tn) / 2 > NET_HEIGHT);
    check('the serve changes every two points, every point from 10 : 10', serverAfter(0, 'player', [0, 0]) === 'player' && serverAfter(2, 'player', [1, 1]) === 'bot' && serverAfter(4, 'player', [2, 2]) === 'player' && serverAfter(20, 'player', [10, 10]) === 'player' && serverAfter(21, 'player', [11, 10]) === 'bot' && serverAfter(22, 'player', [11, 11]) === 'player');
    check('11 points and two clear win', winnerOf([11, 9]) === 'player' && winnerOf([11, 10]) === null && winnerOf([10, 12]) === 'bot');
}
{
    let c = createContext({ level: 'easy', seed: 4 });
    c = serve(c).context;
    check('a serve sends the ball over the net', !c.waiting && c.ball.vy < 0 && c.hitBy === 'player');
    let bounced = false;
    for (let k = 0; k < 240 && !bounced; k++) {
        const s = advance(c, 1 / 60);
        bounced = s.events.some((e) => e.type === 'bounce');
        c = s.context;
    }
    check('it bounces on the far side', bounced && c.ball.y < NET_Y);
    // the ball aimed off the table: out, a point to the receiver
    const out: TableTennisContext = { ...createContext({ level: 'easy', seed: 4 }), waiting: false, hitBy: 'player', bounces: 0, ball: flight({ x: 180, y: 470, z: 20 }, TABLE.right + 60, 120, 0.8) };
    let s = advance(out, 1);
    let p = s.events.find((e) => e.type === 'point');
    check('a ball landing off the table is out', p?.type === 'point' && p.to === 'bot' && p.reason === 'out');
    // a ball landing on the hitter's own side
    const own: TableTennisContext = { ...out, ball: flight({ x: 180, y: 470, z: 20 }, 180, 420, 0.5) };
    s = advance(own, 1);
    p = s.events.find((e) => e.type === 'point');
    check('a ball landing on your own side loses the point', p?.type === 'point' && p.to === 'bot' && p.reason === 'own');
    // the player stands far away: it bounces twice
    const away: TableTennisContext = { ...createContext({ level: 'easy', seed: 4 }), waiting: false, hitBy: 'bot', bounces: 0, target: { x: 20, y: 520 }, player: { x: 20, y: 520, vx: 0, vy: 0 }, ball: flight({ x: 180, y: 60, z: 20 }, 300, 400, 0.9) };
    s = advance(away, 2);
    p = s.events.find((e) => e.type === 'point');
    check('a ball the player never reaches is his loss', p?.type === 'point' && p.to === 'bot' && p.reason === 'missed' && s.context.score[1] === 1);
}

/** The player follows the ball (where it will cross his line), hits it, serves at once. */
function play(level: string, seed: number, skill: number): { score: [number, number]; rallies: number; reasons: string } {
    const logic = new TableTennisLogic();
    logic.start({ level, seed });
    const reasons: Record<string, number> = {};
    logic.on$('point').subscribe((e) => (reasons[`${e.to === 'player' ? 'won' : 'lost'}-${e.reason}`] = (reasons[`${e.to === 'player' ? 'won' : 'lost'}-${e.reason}`] ?? 0) + 1));
    let rallies = 0;
    let maxRally = 0;
    for (let k = 0; k < 60 * 60 * 20 && logic.snapshot!.hasTag('playing'); k++) {
        const ctx = logic.snapshot!.context;
        if (ctx.waiting && ctx.server === 'player') logic.send({ type: 'SERVE' });
        const b = ctx.ball;
        const lineY = TABLE.bottom + 10;
        const t = b.vy > 0 ? Math.max(0, (lineY - b.y) / b.vy) : 0;
        // a human-like aim: a little off, a bit late
        const x = b.x + b.vx * t + Math.sin(k / 23) * skill;
        logic.send({ type: 'AIM', x, y: lineY });
        logic.send({ type: 'TICK', dt: 1 / 60 });
        maxRally = Math.max(maxRally, logic.snapshot!.context.rally);
        if (logic.snapshot!.context.rally === 0 && ctx.rally > 0) rallies++;
    }
    const score = logic.snapshot!.context.score;
    logic.destroy();
    return { score, rallies: maxRally, reasons: JSON.stringify(reasons) };
}

for (const level of Object.keys(LEVELS)) {
    const good = play(level, 11 + level.length, 6);
    const poor = play(level, 17 + level.length, 40);
    const ended = (s: [number, number]) => winnerOf(s) !== null;
    check(`${level}: whole games end 11 up (two clear), with real rallies`, ended(good.score) && ended(poor.score) && good.rallies >= 4, `good player ${good.score.join(':')} (longest rally ${good.rallies}, ${good.reasons}), poor player ${poor.score.join(':')} (${poor.reasons})`);
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
