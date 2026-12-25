import { placesOf, playShot, readShot, tableOf } from '../cue-kit/online';
import { World } from '../physics';
import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { SnookerLogic } from './SnookerLogic';
import { chooseShot } from './bot';
import { settle } from './moves';
import { COLOUR_ID, colourOf, levelOf } from './rules';
import { SPEC, SPOTS, TABLE, addBall, colourSpot, cueSpot, numberOf, rack } from './table';

const LEVEL = 'medium';

function racked() {
    const world = new World({ hz: TABLE.hz });
    rack(world, levelOf(LEVEL).reds);
    return placesOf(world);
}

/** Played by two people on the server (`online/`): the server rolls the balls, both screens show the same shot. */
export const online = machineTable({
    id: 'snooker',
    seats: 2,
    names: [['ГЕОРГИ', 'Георги']],
    logic: () => new SnookerLogic(),
    input: () => ({ level: LEVEL, balls: racked() }),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['player', 'bot']] }),
    fresh: true,
    clean(event) {
        const shot = event.type === 'SHOOT' ? readShot(event.shot, TABLE.maxSpeed) : null;
        return shot && { type: 'SHOOT', shot };
    },
    drive(context, state, { bot, random }) {
        if (state === 'bot' && bot) {
            return { ms: 1200, event: () => ({ type: 'SHOOT', shot: chooseShot(tableOf(SPEC, context.balls), context.on, levelOf(context.level).bot, random) }) };
        }
        if (state !== 'rolling') return null;
        const { result, seconds, world } = playShot(SPEC, context.balls, context.shot);
        return {
            ms: seconds * 1000,
            event() {
                const after = settle(context, result).events.find((e) => e.type === 'settled')!;
                const cue = () => world.bodies.find((b) => numberOf(b) === 0);
                if (after.respottedBlack) {
                    for (const b of world.bodies.filter((body) => body.tag === 'ball')) world.remove(b);
                    addBall(world, COLOUR_ID.black, SPOTS.black.x, SPOTS.black.y);
                } else {
                    for (const ball of after.respot) {
                        const { x, y } = colourSpot(world, colourOf(ball)!);
                        addBall(world, ball, x, y);
                    }
                }
                if (!cue()) {
                    const { x, y } = cueSpot(world);
                    addBall(world, 0, x, y);
                }
                return { type: 'SETTLED', result, balls: placesOf(world) };
            },
        };
    },
    view: (view) => (view.events.some((e) => e.type === 'shot') ? { ...view, until: 'SETTLED', hold: 30_000 } : view),
});
