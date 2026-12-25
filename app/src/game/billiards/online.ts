import { placesOf, playShot, readShot, tableOf } from '../cue-kit/online';
import { World } from '../physics';
import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { BilliardsLogic } from './BilliardsLogic';
import { chooseShot } from './bot';
import { left, settle } from './moves';
import { FOOT_SPOT, HEAD_SPOT, SPEC, TABLE, addBall, freeSpot, numberOf, rack } from './table';

/** A racked table with the cue ball on its place. */
function racked(random: () => number) {
    const world = new World({ hz: TABLE.hz });
    rack(world, random);
    addBall(world, 0, HEAD_SPOT.x, HEAD_SPOT.y);
    return placesOf(world);
}

/** Played by two people on the server (`online/`): the server rolls the balls, both screens show the same shot. */
export const online = machineTable({
    id: 'billiards',
    seats: 2,
    names: [['ГЕОРГИ', 'Георги']],
    logic: () => new BilliardsLogic(),
    input: (random) => ({ level: 'medium', balls: racked(random) }),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['player', 'bot']] }),
    fresh: true,
    clean(event) {
        const shot = event.type === 'SHOOT' ? readShot(event.shot, TABLE.maxSpeed) : null;
        return shot && { type: 'SHOOT', shot };
    },
    drive(context, state, { bot, random }) {
        if (state === 'bot' && bot) {
            const group = context.groups.bot;
            return { ms: 1200, event: () => ({ type: 'SHOOT', shot: chooseShot(tableOf(SPEC, context.balls), group, left(context, group), context.level, random) }) };
        }
        if (state !== 'rolling') return null;
        const { result, seconds, world } = playShot(SPEC, context.balls, context.shot);
        return {
            ms: seconds * 1000,
            event() {
                const after = settle(context, result).events.find((e) => e.type === 'settled')!;
                if (!world.bodies.some((b) => numberOf(b) === 0)) {
                    const { x, y } = freeSpot(world, HEAD_SPOT);
                    addBall(world, 0, x, y);
                }
                if (after.respot8) {
                    const { x, y } = freeSpot(world, FOOT_SPOT);
                    addBall(world, 8, x, y);
                }
                return { type: 'SETTLED', result, balls: placesOf(world) };
            },
        };
    },
    // everybody sees the shot to its end before the next change
    view: (view) => (view.events.some((e) => e.type === 'shot') ? { ...view, until: 'SETTLED', hold: 30_000 } : view),
});
