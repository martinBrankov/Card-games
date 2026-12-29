import { machineTable } from '../online/MachineTable';
import { TURN_MS } from '../online/meeting';
import { turner } from '../online/turning';
import { DamaLogic } from './DamaLogic';
import { agreeDraw } from './moves';

const swap = (color: 'w' | 'b') => (color === 'w' ? 'b' : 'w');

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'dama',
    seats: 2,
    names: ['Георги'],
    logic: () => new DamaLogic(),
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    turn: turner({ seats: 2, words: [['player', 'bot']], keys: { playerColor: swap } }),
    // whoever had the white pieces gets the black ones
    starter: 'keep',
    renew: (context) => ({ ...context, rules: { ...context.rules, playerColor: swap(context.rules.playerColor) } }),
    anytime: ['RESIGN'],
    offer: { event: 'OFFER_DRAW', agree: (context) => agreeDraw(context, Date.now()), state: 'over', declined: { type: 'drawDeclined' } },
    // the table's clock counts here (`TURN_MS` for a move): the machine's own, for the whole game, never ends
    input: { rules: { time: 86_400_000 } },
    view: (view) => ({ ...view, context: { ...view.context, clocks: { w: TURN_MS, b: TURN_MS }, now: Date.now() } }),
});
