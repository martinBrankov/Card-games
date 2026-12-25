import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { EstatesLogic } from './EstatesLogic';

const die = (random: () => number) => 1 + Math.floor(random() * 6);

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'estates',
    seats: 2,
    names: ['Георги'],
    logic: () => new EstatesLogic(),
    turns: [
        { mine: 'roll', theirs: 'bot', when: (context) => context.phase === 'roll' },
        { mine: 'buy', theirs: 'bot' },
    ],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['player', 'bot']] }),
    // the server throws the dice
    clean: (event, random) => (event.type === 'ROLL' ? { type: 'ROLL', dice: [die(random), die(random)] } : event),
    view: (view) => ({ ...view, context: { ...view.context, deck: view.context.deck.map(() => 0) } }),
});
