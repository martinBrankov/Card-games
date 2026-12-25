import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { MorrisLogic } from './MorrisLogic';
import { agreeDraw } from './moves';

const swap = (color: 'w' | 'b') => (color === 'w' ? 'b' : 'w');

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'morris',
    seats: 2,
    names: ['Георги'],
    logic: () => new MorrisLogic(),
    turns: [
        { mine: 'playerRemove', theirs: 'botTurn', when: (context) => context.pending !== null },
        { mine: 'playerTurn', theirs: 'botTurn' },
    ],
    turn: turner({ seats: 2, words: [['player', 'bot']], keys: { playerColor: swap } }),
    // whoever had the white pieces gets the black ones
    starter: 'keep',
    renew: (context) => ({ ...context, rules: { ...context.rules, playerColor: swap(context.rules.playerColor) } }),
    anytime: ['RESIGN'],
    offer: { event: 'OFFER_DRAW', agree: (context) => agreeDraw(context), state: 'over', declined: { type: 'drawDeclined' } },
    takeover: (context) => ({ ...context, pending: null }),
});
