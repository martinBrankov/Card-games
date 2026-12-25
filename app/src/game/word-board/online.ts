import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { WordBoardLogic } from './WordBoardLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'word-board',
    seats: 2,
    names: ['Георги'],
    logic: () => new WordBoardLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['player', 'bot']] }),
    // against people only words of the dictionary count
    clean: (event) => (event.type === 'PLAY' ? { type: 'PLAY', placements: Array.isArray(event.placements) ? event.placements.slice(0, 7) : [] } : event),
    view: (view) => ({
        ...view,
        context: { ...view.context, bag: view.context.bag.map(() => '?'), racks: { ...view.context.racks, bot: view.context.racks.bot.map(() => '?') } },
    }),
    turnMs: 120_000,
});
