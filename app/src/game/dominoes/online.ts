import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { DominoesLogic } from './DominoesLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'dominoes',
    seats: 2,
    names: ['Георги'],
    logic: () => new DominoesLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['player', 'bot']], keys: { playerLacks: () => [] } }),
    hide: {
        key: (value) => (typeof value.a === 'number' && typeof value.b === 'number' ? `${value.a}${value.b}` : null),
        seen: (context, events) => [context.hands.player, context.line, events.filter((e) => e.type === 'roundOver'), context.roundResult && context.hands.bot],
    },
});
