import { World } from '../physics';
import { arcadeTable } from '../online/ArcadeTable';
import { turner } from '../online/turning';
import { createContext, goal } from './moves';
import { BOT_LEVELS, HOME, RINK, botTarget, buildRink, capPuck, clampToHalf, driveMallet, goalOf, servePuck, strayed, type RinkBodies } from './rink';
import type { AirHockeyContext, Ice } from './types';

const LEVEL = 'medium';
/** As on the player's own screen (`config.ts`). */
const PLAYER_SPEED = 2600;
const GOAL_PAUSE_S = 1.6;
const WOBBLE_S = 0.4;
const words = turner({ seats: 2, words: [['player', 'bot']] });

interface Rink {
    context: AirHockeyContext;
    world: World;
    rink: RinkBodies;
    aims: { player: { x: number; y: number }; bot: { x: number; y: number } };
    pause: number;
    wobble: number;
    wobbleTime: number;
    rival: boolean;
    random: () => number;
}

const facing = ({ x, y }: { x: number; y: number }) => ({ x: RINK.width - x, y: RINK.height - y });

function faceOff(s: Rink): void {
    servePuck(s.rink.puck, s.context.serve);
    for (const side of ['player', 'bot'] as const) {
        const mallet = s.rink.mallets[side];
        ({ x: mallet.x, y: mallet.y } = HOME[side]);
        mallet.setVelocity(0, 0, 0);
        s.aims[side] = HOME[side];
    }
}

function build(context: AirHockeyContext, random: () => number): Rink {
    const world = new World({ hz: RINK.hz, iterations: 8 });
    const s: Rink = { context, world, rink: buildRink(world), aims: { ...HOME }, pause: 0, wobble: 0.5, wobbleTime: 0, rival: false, random };
    world.beforeStep = (h) => {
        const { puck, mallets } = s.rink;
        if (s.pause > 0 || s.context.winner) {
            mallets.player.setVelocity(0, 0, 0);
            mallets.bot.setVelocity(0, 0, 0);
            return;
        }
        driveMallet(mallets.player, s.aims.player, PLAYER_SPEED, h);
        if (s.rival) driveMallet(mallets.bot, s.aims.bot, PLAYER_SPEED, h);
        else driveMallet(mallets.bot, botTarget(puck, mallets.bot, LEVEL, s.wobble), BOT_LEVELS[LEVEL].speed, h);
        capPuck(puck);
    };
    return s;
}

function turned(s: Rink): Rink {
    const out = build(words(s.context, 1), s.random);
    const copy = (from: { x: number; y: number; vx: number; vy: number }, to: RinkBodies['puck']) => {
        ({ x: to.x, y: to.y } = facing(from));
        to.setVelocity(-from.vx, -from.vy, 0);
    };
    copy(s.rink.puck, out.rink.puck);
    copy(s.rink.mallets.player, out.rink.mallets.bot);
    copy(s.rink.mallets.bot, out.rink.mallets.player);
    out.aims = { player: facing(s.aims.bot), bot: facing(s.aims.player) };
    return Object.assign(out, { pause: s.pause, rival: s.rival });
}

/** What the screens need of the ice; from the other side when `turn`. */
function iceOf(s: Rink, turn: boolean): Ice {
    const round = (v: number) => Math.round(v * 10) / 10;
    const at = (p: { x: number; y: number }) => (turn ? facing(p) : p);
    const { puck, mallets } = s.rink;
    const k = turn ? -1 : 1;
    const place = at(puck);
    const other = at(turn ? mallets.player : mallets.bot);
    return { puck: [round(place.x), round(place.y), round(k * puck.vx), round(k * puck.vy)], bot: [round(other.x), round(other.y)], paused: s.pause > 0 };
}

/** Played by two people on the server (`online/`), in real time. */
export const online = arcadeTable<Rink>({
    id: 'air-hockey',
    names: [['ГЕОРГИ', 'Георги']],
    create(random) {
        const s = build(createContext({ level: LEVEL }), random);
        faceOff(s);
        return s;
    },
    turn: turned,
    turnEvents: (events) => words(events, 1),
    input(s, event, side) {
        if (event.type === 'AIM' && Number.isFinite(event.x) && Number.isFinite(event.y)) {
            const aim = clampToHalf('player', { x: event.x, y: event.y });
            if (side === 0) s.aims.player = aim;
            else s.aims.bot = facing(aim);
        }
        return { state: s, events: [] };
    },
    tick(s, dt, rival) {
        s.rival = rival;
        s.wobbleTime -= dt;
        if (s.wobbleTime <= 0) {
            s.wobbleTime = WOBBLE_S;
            s.wobble = s.random();
        }
        const contacts = s.world.step(dt);
        const { puck } = s.rink;
        if (s.pause > 0) {
            s.pause -= dt;
            if (s.pause <= 0) faceOff(s);
            return { state: s, events: [] };
        }
        const events: any[] = contacts.began.some((c) => (c.a === puck || c.b === puck) && c.speed > 90) ? [{ type: 'hit' }] : [];
        if (strayed(puck)) servePuck(puck, puck.y > RINK.height / 2 ? 'player' : 'bot');
        const scorer = goalOf(puck);
        if (scorer) {
            puck.setVelocity(0, 0, 0);
            const step = goal(s.context, scorer);
            s.context = step.context;
            s.pause = GOAL_PAUSE_S;
            events.push(...step.events);
        }
        return { state: s, events };
    },
    view: (s, other) => ({ state: s.context.winner ? 'over' : 'playing', context: { ...(other ? words(s.context, 1) : s.context), ice: iceOf(s, other) } }),
    over: (s) => s.context.winner !== null,
    loud: ['goal', 'over'],
});
