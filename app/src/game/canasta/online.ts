import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { CanastaLogic } from './CanastaLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'canasta',
    seats: 2,
    names: ['Георги'],
    logic: () => new CanastaLogic(),
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    turn: turner({ seats: 2, words: [['you', 'georgi']] }),
    hide: {
        seen: ({ table: t }, events) => [t.hands.you, t.melds, t.redThrees, t.pile, (t.out || t.ended) && t.hands, events],
    },
    turnMs: 90_000,
});
