import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { WarLogic } from './WarLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'war',
    seats: 2,
    names: ['Георги'],
    logic: () => new WarLogic(),
    turns: [{ mine: 'ready', theirs: 'rivalReady' }, { mine: 'tie', theirs: 'rivalTie' }],
    turn: turner({ seats: 2, words: [['you', 'georgi']] }),
    hide: {
        seen: (context, events) => [context.table, events.flatMap((e) => (e.type === 'placed' && !e.faceDown ? [e.card] : e.type === 'revealed' ? [e.cards] : []))],
    },
});
