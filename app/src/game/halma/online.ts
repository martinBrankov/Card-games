import { machineTable } from '../online/MachineTable';
import { across, turner } from '../online/turning';
import { HalmaLogic } from './HalmaLogic';
import { HOLES } from './rules';

const far = across(HOLES.length);

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'halma',
    seats: 2,
    names: ['Георги'],
    logic: () => new HalmaLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['player', 'bot']], keys: { board: (board: number[]) => [...board].reverse().map((v) => (v ? 3 - v : 0)), path: far, lastPath: far, from: far, to: far } }),
    starter: 'keep',
});
