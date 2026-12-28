import { machineTable } from '../online/MachineTable';
import { across, turner } from '../online/turning';
import { variantOf } from './rules';
import { TablaLogic } from './TablaLogic';

/** Points 1 … 24 (0 and 25 are off the board). */
const far = across(26);
/** The board from its other side; also the points of a won game, a plain number. */
const flip = (points: number[] | number) => (Array.isArray(points) ? [...points].reverse().map((n) => (n ? -n : 0)) : points);

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'tabla',
    seats: 2,
    input: (_, variant) => ({ rules: { variant: variantOf(variant) } }),
    names: ['Георги'],
    logic: () => new TablaLogic(),
    turns: [
        { mine: 'playerRoll', theirs: 'botThinks' },
        { mine: 'playerMove', theirs: 'botRolled' },
        { mine: 'passing', theirs: 'botPasses' },
        { mine: 'playerAnswer', theirs: 'botAnswers' },
        { mine: 'playerRoll', theirs: 'botThinksAgain' },
        { mine: 'playerMove', theirs: 'botMoves' },
    ],
    turn: turner({ seats: 2, words: [['w', 'b']], keys: { points: flip, from: far, to: far } }),
    align: ['opened'],
    onTurn: (context, state) => (state === 'opened' && context.turn === 'w' ? 0 : 1),
    // the steps of an unfinished turn are taken back
    takeover: (context) => ({ ...context, position: context.turnStart, done: [] }),
    over: ['matchOver'],
});
